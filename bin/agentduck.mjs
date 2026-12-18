#!/usr/bin/env node
// Agent.D (agentduck): 장비 없이 쓰는 Orca 용 스트림덱
import { loadConfig, DATA_DIR, LOG_PATH } from '../lib/config.mjs';
import { orca, orcaBin } from '../lib/orca.mjs';
import { writeFileSync, mkdirSync, openSync, accessSync, constants } from 'node:fs';
import { join, dirname, resolve, delimiter } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';

const SCRIPT = resolve(fileURLToPath(import.meta.url));
const [cmd, ...args] = process.argv.slice(2);
const cfg = loadConfig();
const BASE = `http://127.0.0.1:${cfg.port}`;

const HELP = `Agent.D — 장비 없이 쓰는 Orca 용 스트림덱

사용법:
  agentduck              서버를 백그라운드로 켜고 이 PC 에 앱 창 열기
  agentduck start        서버만 백그라운드로 켜기 (터미널을 닫아도 계속 돎)
  agentduck serve        서버를 이 터미널에서 실행 (터미널을 닫으면 꺼짐)
  agentduck open         앱 창 열기 (서버가 꺼져 있으면 백그라운드로 켬)
  agentduck stop         백그라운드 서버 끄기
  agentduck restart      서버 다시 켜기 (업데이트 설치 뒤)
  agentduck url          모바일·다른 기기 접속 주소 출력
  agentduck autostart    로그인 시 서버 자동 실행 등록
  agentduck doctor       orca CLI, Orca 연결, 원격 Orca, 포트 점검

짧게 agentd 로도 실행할 수 있습니다.`;

const isUp = async () => {
  try { return (await fetch(`${BASE}/api/state`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
};

switch (cmd) {
  // 터미널을 닫아도 꺼지지 않게 기본은 백그라운드. serve 는 앞에서 도는 방식 (autostart·launchd·systemd 가 씀)
  case undefined:
    if (await startBackground()) { await printUrls(); openWindow(); } else process.exitCode = 1;
    break;
  case 'start':
    if (await startBackground()) await printUrls(); else process.exitCode = 1;
    break;
  case 'serve': {
    const { serve } = await import('../lib/server.mjs');
    await serve().catch(portBusy);
    if (process.stdout.isTTY) console.log('(이 터미널을 닫으면 꺼집니다. 계속 켜 두려면 Ctrl+C 후 agentduck start)');
    break;
  }
  case 'open': await open(); break;
  // fetch 직후 process.exit 는 Windows 에서 libuv 오류로 죽는다(0xC0000409). exitCode 만 두고 자연히 끝낸다
  case 'stop': if (!(await stop())) process.exitCode = 1; break;
  case 'restart':
    if (!(await stop())) { process.exitCode = 1; break; }
    if (await startBackground()) console.log(`다시 켰습니다: ${BASE}/`); else process.exitCode = 1;
    break;
  case 'url': {
    const { lanUrls } = await import('../lib/server.mjs');
    const urls = lanUrls();
    if (!urls.length) console.log('네트워크 주소를 찾지 못했습니다. Wi-Fi 또는 Tailscale 연결을 확인하세요.');
    for (const u of urls) console.log(u);
    process.exit(0);
  }
  case 'autostart': autostart(); break;
  case 'doctor': await doctor(); process.exit(0);
  case 'help': case '-h': case '--help': console.log(HELP); break;
  default: console.log(HELP); process.exit(1);
}

function portBusy(e) {
  if (e?.code === 'EADDRINUSE') {
    console.error(`포트 ${cfg.port} 를 이미 쓰고 있습니다. Agent.D 가 이미 켜져 있으면 \`agentduck open\` 으로 창만 여세요.`);
  } else console.error(e?.message || e);
  process.exit(1);
}

// ---------- 앱 모드 창 ----------
async function open() {
  if (await startBackground()) openWindow(); else process.exitCode = 1;
}

/** 백그라운드 서버의 접속 주소 (serve 가 터미널에 찍는 것과 같은 형식) */
async function printUrls() {
  const { lanUrls } = await import('../lib/server.mjs');
  console.log(`Agent.D 실행 중 (포트 ${cfg.port}, 백그라운드. 끄기: agentduck stop)`);
  console.log(`이 PC:   ${BASE}/`);
  for (const u of lanUrls()) console.log(`모바일:  ${u}`);
}

// switch 가 모듈 위쪽에서 먼저 돌기 때문에 const 가 아닌 function 선언으로 (끌어올림)
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** 서버가 꺼져 있으면 백그라운드로 켜고 응답할 때까지 기다린다 */
async function startBackground() {
  if (await isUp()) return true;
  mkdirSync(DATA_DIR, { recursive: true });
  const log = openSync(LOG_PATH, 'a');
  spawn(process.execPath, [SCRIPT, 'serve'], { detached: true, stdio: ['ignore', log, log], windowsHide: true }).unref();
  for (let i = 0; i < 40 && !(await isUp()); i++) await sleep(250);
  if (await isUp()) return true;
  console.error(`서버를 켜지 못했습니다. 로그: ${LOG_PATH}`);
  return false;
}

/** 이 PC 에서 도는 서버에 종료 요청 (터미널에서 직접 켠 서버도 꺼짐). 꺼졌으면 true */
async function stop() {
  if (!(await isUp())) { console.log('서버가 꺼져 있습니다.'); return true; }
  let r;
  try {
    r = await fetch(`${BASE}/api/quit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(3000) });
  } catch (e) { console.error(`종료 요청 실패: ${e.message}`); return false; }
  if (r.status === 404) {
    console.error('지금 켜진 서버는 종료 명령이 없는 옛 버전입니다. 그 터미널에서 Ctrl+C 를 누르거나 작업 관리자에서 node 를 끄세요.');
    return false;
  }
  if (!r.ok) { console.error(`종료 요청 거절 (${r.status})`); return false; }
  for (let i = 0; i < 20 && (await isUp()); i++) await sleep(250);
  if (await isUp()) { console.error('서버가 아직 응답합니다. 잠시 뒤 다시 시도하세요.'); return false; }
  console.log('서버를 껐습니다.');
  if (process.platform === 'win32' && exists(winStartup())) console.log('(자동 실행 스크립트가 돌고 있으면 5초 뒤 다시 켜집니다)');
  return true;
}
function winStartup() { return join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'agentduck.vbs'); }

function exists(p) { try { accessSync(p, constants.F_OK); return true; } catch { return false; } }
function onPath(names) {
  for (const dir of (process.env.PATH || '').split(delimiter))
    for (const n of names) { const p = join(dir, n); if (exists(p)) return p; }
  return null;
}

/** 주소창·탭 없는 단독 창 (Chromium 계열 --app). 없으면 기본 브라우저 */
function openWindow() {
  const url = `${BASE}/`;
  const env = process.env;
  let bin = null;
  if (process.platform === 'win32') {
    bin = [
      `${env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${env.ProgramFiles || 'C:\\Program Files'}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${env.LOCALAPPDATA || ''}\\Google\\Chrome\\Application\\chrome.exe`,
      `${env.ProgramFiles || 'C:\\Program Files'}\\Google\\Chrome\\Application\\chrome.exe`,
    ].find(exists);
  } else if (process.platform === 'darwin') {
    bin = ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser']
      .map((a) => `/Applications/${a}.app/Contents/MacOS/${a}`).find(exists);
  } else {
    bin = onPath(['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']);
  }
  const detach = (file, argv) => spawn(file, argv, { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  if (bin) return detach(bin, [`--app=${url}`, '--window-size=560,820']);
  if (process.platform === 'win32') return detach('explorer.exe', [url]);
  if (process.platform === 'darwin') return detach('open', [url]);
  return detach('xdg-open', [url]);
}

// ---------- 점검 ----------
async function doctor() {
  const ok = (m) => console.log(`  ✓ ${m}`), bad = (m) => console.log(`  ✗ ${m}`), info = (m) => console.log(`    ${m}`);
  console.log('Agent.D 점검');
  console.log(`데이터 폴더: ${DATA_DIR}`);
  console.log(`orca CLI: ${orcaBin()}`);
  try {
    const s = await orca(['status']);
    const rt = s?.runtime || {};
    if (rt.reachable) ok(`Orca 연결됨 (버전 ${rt.appVersion || '?'})`);
    else bad(`Orca 런타임에 연결 못 함 (${rt.state || '알 수 없음'}). Orca 를 켜 두세요.`);
  } catch (e) {
    bad(`orca CLI 실행 실패: ${e.message}`);
    info('Orca → Settings → Experimental → CLI 에서 orca 명령을 등록하거나, ORCA_BIN 에 경로를 지정하세요.');
    return;
  }
  try {
    const ps = await orca(['worktree', 'ps']);
    ok(`이 PC 세션 ${ps?.worktrees?.length ?? 0}개`);
  } catch (e) { bad(`worktree ps 실패: ${e.message}`); }
  try {
    const r = await orca(['environment', 'list']);
    const envs = r?.environments || [];
    if (!envs.length) info('짝 맺은 원격 Orca 없음 (이 PC 만 표시)');
    for (const e of envs) {
      try {
        const ps = await orca(['worktree', 'ps'], { env: e.id, timeout: 15000 });
        ok(`원격 "${e.name}" 세션 ${ps?.worktrees?.length ?? 0}개`);
      } catch (err) { bad(`원격 "${e.name}" 응답 없음: ${err.message}`); }
    }
  } catch { info('원격 Orca 목록을 읽지 못함 (이 Orca 버전이 지원하지 않을 수 있음)'); }
  if (await isUp()) ok(`보드 서버 실행 중: ${BASE}/`);
  else info(`보드 서버 꺼짐 (포트 ${cfg.port}). agentduck 또는 agentduck serve 로 실행`);
}

// ---------- 자동 실행 ----------
function autostart() {
  const node = process.execPath;
  if (process.platform === 'darwin') {
    const plist = join(homedir(), 'Library', 'LaunchAgents', 'dev.agentduck.plist');
    mkdirSync(dirname(plist), { recursive: true });
    writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>dev.agentduck</string>
  <key>ProgramArguments</key><array><string>${node}</string><string>${SCRIPT}</string><string>serve</string></array>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${LOG_PATH}</string><key>StandardErrorPath</key><string>${LOG_PATH}</string>
</dict></plist>
`);
    try { execFileSync('launchctl', ['unload', plist], { stdio: 'ignore' }); } catch {}
    execFileSync('launchctl', ['load', plist]);
    console.log(`등록 완료: ${plist}\n해제: launchctl unload "${plist}" 후 파일 삭제`);
  } else if (process.platform === 'win32') {
    const startup = winStartup();
    // 콘솔 창 없이 백그라운드 실행. 서버가 죽으면 5초 뒤 다시 실행
    writeFileSync(startup, [
      'Set sh = CreateObject("WScript.Shell")',
      'Do',
      `  sh.Run """${node}"" ""${SCRIPT}"" serve", 0, True`,
      '  WScript.Sleep 5000',
      'Loop', ''].join('\r\n'));
    console.log(`등록 완료: ${startup}\n지금 바로 켜려면 그 파일을 더블클릭하세요. 해제: 작업 관리자에서 wscript 종료 후 파일 삭제`);
  } else {
    const unit = join(homedir(), '.config', 'systemd', 'user', 'agentduck.service');
    mkdirSync(dirname(unit), { recursive: true });
    writeFileSync(unit, `[Unit]\nDescription=Agent.D\n\n[Service]\nExecStart="${node}" "${SCRIPT}" serve\nRestart=always\n\n[Install]\nWantedBy=default.target\n`);
    execFileSync('systemctl', ['--user', 'daemon-reload']);
    execFileSync('systemctl', ['--user', 'enable', '--now', 'agentduck.service']);
    console.log(`등록 완료: ${unit}\n해제: systemctl --user disable --now agentduck`);
  }
}
