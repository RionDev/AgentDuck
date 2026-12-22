// `orca` CLI 호출 (macOS/Linux/Windows). Orca 앱 번들 안의 CLI를 먼저 찾고, 없으면 PATH의 orca.
import { execFile, spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function candidates() {
  const h = homedir(), env = process.env;
  if (process.platform === 'darwin') return [
    '/Applications/Orca.app/Contents/Resources/bin/orca',
    `${h}/Applications/Orca.app/Contents/Resources/bin/orca`,
    '/usr/local/bin/orca', '/opt/homebrew/bin/orca'];
  if (process.platform === 'win32') return [
    `${env.LOCALAPPDATA || `${h}\\AppData\\Local`}\\Programs\\orca\\resources\\bin\\orca.exe`,
    `${env.ProgramFiles || 'C:\\Program Files'}\\Orca\\resources\\bin\\orca.exe`];
  return ['/opt/Orca/resources/bin/orca', '/opt/orca/resources/bin/orca',
    '/usr/lib/orca/resources/bin/orca', `${h}/.local/bin/orca`, '/usr/local/bin/orca'];
}

let BIN = null;
export function orcaBin() {
  if (BIN) return BIN;
  if (process.env.ORCA_BIN) return (BIN = process.env.ORCA_BIN);
  for (const c of candidates()) {
    try { accessSync(c, process.platform === 'win32' ? constants.F_OK : constants.X_OK); return (BIN = c); } catch {}
  }
  return (BIN = 'orca');
}

const SAFE = /^[A-Za-z0-9_@.,:=+\\/-]+$/;

/**
 * orca <args> --json 실행 후 result 반환. 실패 시 throw (err.code 에 orca 오류 코드).
 * env: 짝 맺은 원격 Orca 의 환경 id (없으면 이 PC).
 */
export function orca(args, { env = null, timeout = 8000 } = {}) {
  const full = [...args, ...(env ? ['--environment', env] : []), '--json'];
  let file = orcaBin(), argv = full, opts = { timeout, maxBuffer: 32 * 1024 * 1024, windowsHide: true };
  // 테스트용: ORCA_BIN 이 JS 파일이면 현재 node로 실행 (모든 OS)
  if (/\.(c|m)?js$/i.test(file)) { argv = [file, ...full]; file = process.execPath; }
  // Windows에서 PATH의 orca(.cmd)는 execFile로 직접 못 돌리므로 cmd.exe 경유 (안전한 인자만)
  if (process.platform === 'win32' && file !== process.execPath && !/\.exe$/i.test(file)) {
    if (!full.every((a) => SAFE.test(a))) return Promise.reject(new Error('orca.cmd cannot take arguments with spaces or special characters (set ORCA_BIN to the path of orca.exe)'));
    argv = ['/d', '/s', '/c', `"${[file, ...full].join(' ')}"`];
    file = process.env.ComSpec || 'cmd.exe';
    opts.windowsVerbatimArguments = true;
  }
  return new Promise((resolve, reject) => {
    execFile(file, argv, opts, (err, stdout) => {
      if (err && !stdout) return reject(err);
      try {
        const j = JSON.parse(stdout);
        if (j && j.ok === false) {
          const e = new Error(j.error?.message || 'orca error');
          e.code = j.error?.code;
          return reject(e);
        }
        resolve(j?.result ?? j);
      } catch (e) { reject(err || e); }
    });
  });
}

/** Orca 앱 번들 안의 CLI RuntimeClient 모듈 경로 (없으면 null). ORCA_CLIENT_JS 로 지정 가능 */
export function orcaClientModule() {
  if (process.env.ORCA_CLIENT_JS) return process.env.ORCA_CLIENT_JS;
  const bin = orcaBin();
  if (!isAbsolute(bin)) return null;
  const p = join(dirname(bin), '..', 'app.asar.unpacked', 'out', 'cli', 'runtime', 'client.js');
  try { accessSync(p, constants.R_OK); return p; } catch { return null; }
}

const DESKTOP = join(dirname(fileURLToPath(import.meta.url)), 'orca-desktop.cjs');

// ---- 이 PC Orca 앱과의 상시 연결 (lib/orca-desktop.cjs 작업자) ----
let worker = null;       // { proc, pending: Map, ready: Promise<boolean> }
let workerDownUntil = 0; // 실패하면 잠시 CLI 로만
let seq = 0;

function startWorker() {
  const mod = orcaClientModule();
  if (!mod) return null;
  const proc = spawn(process.execPath, [DESKTOP, mod], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const w = { proc, pending: new Map() };
  let buf = '', readyFn;
  w.ready = new Promise((r) => { readyFn = r; });
  const t = setTimeout(() => readyFn(false), 5000);
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.id === 0) { clearTimeout(t); readyFn(m.ok === true); continue; }
      const p = w.pending.get(m.id); if (!p) continue;
      w.pending.delete(m.id); clearTimeout(p.timer);
      if (m.ok) p.resolve(m.result);
      else { const e = new Error(m.error || 'orca error'); e.code = m.code; p.reject(e); }
    }
  });
  const dead = () => {
    clearTimeout(t); readyFn(false);
    for (const p of w.pending.values()) { clearTimeout(p.timer); p.reject(new Error('orca connection worker exited')); }
    w.pending.clear();
    if (worker === w) { worker = null; workerDownUntil = Date.now() + 30000; }
  };
  proc.on('exit', dead);
  proc.on('error', dead);
  proc.stdin.on('error', () => {});
  return w;
}

/**
 * 이 PC Orca 앱 런타임에 RPC 를 보낸다 (수 ms). 작업자를 쓸 수 없으면 err.code = 'no_desktop' 으로 실패
 * → 호출한 쪽이 orca CLI 로 돌아간다.
 */
export async function desktopCall(method, params = {}, timeout = 8000, env = null) {
  if (process.env.AGENTDUCK_NO_DESKTOP === '1' || Date.now() < workerDownUntil) throw Object.assign(new Error('no desktop'), { code: 'no_desktop' });
  if (!worker) worker = startWorker();
  const w = worker;
  if (!w || !(await w.ready)) {
    if (w) { try { w.proc.kill(); } catch {} }
    if (worker === w) { worker = null; workerDownUntil = Date.now() + 30000; }
    throw Object.assign(new Error('no desktop'), { code: 'no_desktop' });
  }
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { w.pending.delete(id); reject(Object.assign(new Error('orca timed out'), { code: 'timeout' })); }, timeout);
    w.pending.set(id, { resolve, reject, timer });
    w.proc.stdin.write(JSON.stringify({ id, method, params, ...(env ? { env } : {}) }) + '\n');
  });
}

export function stopDesktop() { if (worker) { try { worker.proc.kill(); } catch {} worker = null; } }

/** 원격 세션의 터미널(paneKey = tabId:leafId)을 이 PC 의 Orca 앱에 띄운다. 성공하면 true */
export async function revealOnDesktop(envId, { worktreeId, tabId, leafId }) {
  if (!envId || !worktreeId || !tabId || !leafId) return false;
  try {
    const r = await desktopCall('terminal.reveal', { worktreeId, tabId, leafId, executionHostId: `runtime:${envId}` }, 10000);
    return r?.reveal?.navigated === true;
  } catch { return false; }
}

/** Orca 창을 앞으로 (가능한 OS에서만). Windows는 terminal switch 가 창을 올린다고 가정 (실측 필요) */
export function raiseOrca() {
  if (process.platform === 'darwin') execFile('open', ['-b', 'com.stablyai.orca'], () => {});
  else if (process.platform === 'linux') execFile('wmctrl', ['-a', 'Orca'], () => {});
}
