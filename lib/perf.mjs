// PC 성능: 이 PC 의 CPU·메모리·디스크와 프로세스 목록(top), 짝 맺은 원격 Orca 의 메모리.
// 보드가 물을 때만 잰다. 프로세스는 이름만 보내고 실행 인자·경로·사용자는 보내지 않는다.
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { orca, desktopCall } from './orca.mjs';

const FRESH_MS = 1000;       // 보드 여럿이 물어도 이 안에는 같은 값을 준다
const REMOTE_MS = 15000;     // 원격 Orca 메모리: 원격이 프로세스를 다 훑으므로(윈도우 1.7초) 드물게
const ID_MS = 60000;
const TOP = 40;

const run = (file, args, timeout = 8000) => new Promise((ok, bad) => {
  execFile(file, args, { timeout, maxBuffer: 8e6, windowsHide: true, encoding: 'utf8', env: { ...process.env, LC_ALL: 'en_US.UTF-8' } }, (e, out) => (e ? bad(e) : ok(out)));
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (n) => Math.max(0, Math.min(100, Math.round(n)));

/** 겹친 요청은 하나로 합치고, ms 안에는 같은 값을 준다 */
function cached(ms, fn) {
  let at = 0, val, busy = null;
  return () => {
    if (busy) return busy;
    if (val !== undefined && Date.now() - at < ms) return Promise.resolve(val);
    return (busy = fn().then((v) => { val = v; at = Date.now(); return v; }).finally(() => { busy = null; }));
  };
}

const ticks = () => os.cpus().reduce((s, c) => { const t = Object.values(c.times).reduce((a, b) => a + b, 0); return { all: s.all + t, idle: s.idle + c.times.idle }; }, { all: 0, idle: 0 });
let last = null;
async function cpu() {
  if (!last || Date.now() - last.at > 10000) { last = { at: Date.now(), ...ticks() }; await wait(300); }
  const now = { at: Date.now(), ...ticks() }, d = now.all - last.all;
  const v = d > 0 ? pct(100 * (1 - (now.idle - last.idle) / d)) : 0;
  last = now;
  return v;
}

async function memory() {
  const total = os.totalmem();
  let free = os.freemem(); // Windows 는 이 값이 쓸 수 있는 메모리
  // macOS·Linux 의 freemem 은 캐시로 쓰는 메모리를 빼서 늘 꽉 찬 것처럼 보인다
  if (process.platform === 'darwin') { const m = /percentage:\s*(\d+)%/.exec(await run('/usr/bin/memory_pressure', ['-Q']).catch(() => '')); if (m) free = total * m[1] / 100; }
  if (process.platform === 'linux') { try { const m = /^MemAvailable:\s+(\d+) kB/m.exec(readFileSync('/proc/meminfo', 'utf8')); if (m) free = m[1] * 1024; } catch {} }
  return { used: Math.round(total - free), total };
}

async function disk() {
  try { const s = await statfs(os.homedir()); return { used: (s.blocks - s.bavail) * s.bsize, total: s.blocks * s.bsize }; } catch { return null; }
}

const base = (s) => String(s).trim().split('/').pop().slice(0, 60);
/** macOS `ps -Aceo pid=,pcpu=,rss=,comm=` */
export const parsePs = (out) => out.split('\n').map((l) => /^\s*(\d+)\s+([\d.]+)\s+(\d+)\s+(.+)$/.exec(l)).filter(Boolean)
  .map((m) => ({ pid: +m[1], cpu: +m[2], mem: m[3] * 1024, name: base(m[4]) }));
/** Windows PowerShell 이 탭으로 나눠 준 줄. 같은 이름이 여럿이면 뒤에 붙는 #1 은 뗀다 */
export const parseWin = (out) => out.split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c.length === 4 && +c[0] > 0)
  .map(([pid, c, mem, name]) => ({ pid: +pid, cpu: +c || 0, mem: +mem || 0, name: name.trim().replace(/#\d+$/, '').slice(0, 60) }));

function procTimes() {
  const m = new Map();
  for (const pid of readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue;
    try { // 이름에 괄호·빈칸이 들어갈 수 있어 마지막 ) 뒤부터 나눈다
      const s = readFileSync(`/proc/${pid}/stat`, 'utf8'), e = s.lastIndexOf(')'), f = s.slice(e + 2).split(' ');
      m.set(+pid, { t: +f[11] + +f[12], mem: f[21] * 4096, name: s.slice(s.indexOf('(') + 1, e) });
    } catch {}
  }
  return { at: Date.now(), m };
}
let lastProc = null;
async function procs() {
  if (process.platform === 'darwin') return parsePs(await run('/bin/ps', ['-Aceo', 'pid=,pcpu=,rss=,comm=']));
  if (process.platform === 'win32') return parseWin(await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.IDProcess -gt 0 } | ForEach-Object { \"$($_.IDProcess)`t$($_.PercentProcessorTime)`t$($_.WorkingSetPrivate)`t$($_.Name)\" }"], 20000));
  if (!lastProc || Date.now() - lastProc.at > 10000) { lastProc = procTimes(); await wait(500); }
  const a = lastProc, b = procTimes(), sec = Math.max(.1, (b.at - a.at) / 1000);
  lastProc = b;
  return [...b.m].map(([pid, p]) => ({ pid, cpu: Math.max(0, p.t - (a.m.get(pid)?.t ?? p.t)) / sec, mem: p.mem, name: p.name.slice(0, 60) })); // 1초에 100 틱 = 한 코어 100%
}
/** CPU 상위와 메모리 상위를 합친 목록 */
export function pickTop(list, n = TOP) {
  const by = (k) => [...list].sort((a, b) => b[k] - a[k]).slice(0, n);
  return [...new Set([...by('cpu'), ...by('mem')])].map((p) => ({ ...p, cpu: Math.round(p.cpu * 10) / 10 }));
}

/** envs(): 짝 맺은 원격 [{ id, name, env, runtimeId, up }] */
export function createPerf({ envs = () => [] } = {}) {
  const self = cached(FRESH_MS, async () => { const [c, mem, d] = await Promise.all([cpu(), memory(), disk()]); return { cpu: c, cores: os.cpus().length, mem, disk: d }; });
  const top = cached(FRESH_MS, async () => pickTop(await procs()));
  // 같은 PC 가 Orca 와 Agent.D 양쪽으로 이어져 있으면 보드가 이 id 로 한 줄로 합친다
  const myId = cached(ID_MS, () => orca(['status']).then((r) => String(r?.runtime?.runtimeId || ''), () => ''));
  const mem = new Map(); // env → { at, busy, used, total }
  function remote(h) {
    const r = mem.get(h.env) || { at: 0 };
    mem.set(h.env, r);
    if (!r.busy && Date.now() - r.at > REMOTE_MS) {
      r.busy = desktopCall('diagnostics.memory', {}, 15000, h.env).catch(() => orca(['diagnostics', 'memory'], { env: h.env, timeout: 15000 }))
        .then((d) => { const x = d?.host || {}; r.total = x.totalMemory > 0 ? x.totalMemory : 0; r.used = Number.isFinite(x.memoryUsagePercent) ? Math.round(r.total * x.memoryUsagePercent / 100) : 0; }, () => { r.total = 0; })
        .finally(() => { r.busy = null; r.at = Date.now(); });
    }
    return h.up && r.total ? { id: h.runtimeId || '', name: h.name, mem: { used: r.used, total: r.total } } : null;
  }
  return {
    async read(withTop) {
      const [s, id, procList] = await Promise.all([self(), myId(), withTop ? top().catch(() => []) : null]);
      return { id, ...s, others: envs().map(remote).filter(Boolean), ...(procList ? { top: procList } : {}) };
    },
  };
}
