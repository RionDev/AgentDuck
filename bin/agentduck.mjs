#!/usr/bin/env node
// Agent.D (agentduck): 장비 없이 쓰는 Orca 용 스트림덱
import { loadConfig, DATA_DIR, LOG_PATH } from '../lib/config.mjs';
import { orca, orcaBin } from '../lib/orca.mjs';
import { L } from '../lib/lang.mjs';
import { writeFileSync, mkdirSync, openSync, accessSync, appendFileSync, constants } from 'node:fs';
import { format } from 'node:util';
import { join, dirname, resolve, delimiter } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';

const SCRIPT = resolve(fileURLToPath(import.meta.url));
const [cmd, ...args] = process.argv.slice(2);
const cfg = loadConfig();
const BASE = `http://127.0.0.1:${cfg.port}`;

const HELP = L(`Agent.D: a Stream Deck for Orca, no hardware required

Usage:
  agentduck              Start the server in the background and open the board window on this PC
  agentduck start        Start the server in the background only (keeps running after you close the terminal)
  agentduck serve        Run the server in this terminal (stops when you close the terminal)
  agentduck open         Open the board window (starts the server if needed)
  agentduck stop         Stop the background server
  agentduck restart      Restart the server (after installing an update)
  agentduck url          Print the addresses for phones, tablets and other devices
  agentduck autostart    Start the server when you log in
  agentduck doctor       Check the orca CLI, the Orca connection, remote Orcas and the port

agentd works as a short name too.`, `Agent.D — 장비 없이 쓰는 Orca 용 스트림덱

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

짧게 agentd 로도 실행할 수 있습니다.`);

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
    // --log: 출력을 로그 파일로 (Windows 백그라운드·자동 실행은 출력을 받아 줄 곳이 없다)
    if (args.includes('--log')) {
      mkdirSync(DATA_DIR, { recursive: true });
      const w = (...a) => { try { appendFileSync(LOG_PATH, format(...a) + '\n'); } catch {} };
      console.log = w; console.error = w;
    }
    lifecycleLog();
    const { serve } = await import('../lib/server.mjs');
    await serve().catch(portBusy);
    if (process.stdout.isTTY) console.log(L('(Stops when you close this terminal. To keep it running, press Ctrl+C and run agentduck start)', '(이 터미널을 닫으면 꺼집니다. 계속 켜 두려면 Ctrl+C 후 agentduck start)'));
    break;
  }
  case 'open': await open(); break;
  // fetch 직후 process.exit 는 Windows 에서 libuv 오류로 죽는다(0xC0000409). exitCode 만 두고 자연히 끝낸다
  case 'stop': if (!(await stop())) process.exitCode = 1; break;
  case 'restart':
    if (!(await stop())) { process.exitCode = 1; break; }
    if (await startBackground()) console.log(L(`Restarted: ${BASE}/`, `다시 켰습니다: ${BASE}/`)); else process.exitCode = 1;
    break;
  case 'url': {
    const { connectUrls } = await import('../lib/connect.mjs');
    const c = await connectUrls((await import('../lib/config.mjs')).loadConfig());
    const urls = [...c.https, ...c.tailnet, ...c.lan];
    if (!urls.length) console.log(L('No network address found. Check your Wi-Fi or Tailscale connection.', '네트워크 주소를 찾지 못했습니다. Wi-Fi 또는 Tailscale 연결을 확인하세요.'));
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
    console.error(L(`Port ${cfg.port} is already in use. If Agent.D is already running, open its window with \`agentduck open\`.`,
      `포트 ${cfg.port} 를 이미 쓰고 있습니다. Agent.D 가 이미 켜져 있으면 \`agentduck open\` 으로 창만 여세요.`));
    process.exit(portBusyCode()); // Windows 자동 실행 반복은 이 코드면 멈춘다 (이미 다른 서버가 돎)
  }
  console.error(e?.message || e);
  process.exit(1);
}
// 아래 도우미는 모두 function 선언: switch 가 모듈 위쪽에서 먼저 돌아 const 는 아직 초기화 전이다
function portBusyCode() { return 3; }

/** 서버가 언제 왜 꺼졌는지 로그에 남긴다. 아무 기록 없이 사라지면 밖에서 강제로 끝낸 것 (터미널 닫힘·작업 관리자 등) */
function lifecycleLog() {
  const t = () => new Date().toISOString();
  console.error(`[${t()}] start pid=${process.pid} node=${process.version} args=${process.argv.slice(2).join(' ')}`);
  process.on('exit', (code) => console.error(`[${t()}] exit code=${code}`));
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    try { process.on(sig, () => { console.error(`[${t()}] signal ${sig}`); process.exit(0); }); } catch {}
  }
  process.on('uncaughtException', (e) => { console.error(`[${t()}] uncaught exception: ${e?.stack || e}`); process.exit(1); });
  process.on('unhandledRejection', (e) => { console.error(`[${t()}] unhandled rejection: ${e?.stack || e}`); process.exit(1); });
}

// ---------- 앱 모드 창 ----------
async function open() {
  if (await startBackground()) openWindow(); else process.exitCode = 1;
}

/** 백그라운드 서버의 접속 주소 (serve 가 터미널에 찍는 것과 같은 형식) */
async function printUrls() {
  const { lanUrls } = await import('../lib/server.mjs');
  console.log(L(`Agent.D is running (port ${cfg.port}, in the background. Stop it with agentduck stop)`, `Agent.D 실행 중 (포트 ${cfg.port}, 백그라운드. 끄기: agentduck stop)`));
  console.log(L(`This PC: ${BASE}/`, `이 PC:   ${BASE}/`));
  for (const u of lanUrls()) console.log(L(`Mobile:  ${u}`, `모바일:  ${u}`));
}

// switch 가 모듈 위쪽에서 먼저 돌기 때문에 const 가 아닌 function 선언으로 (끌어올림)
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** 서버가 꺼져 있으면 백그라운드로 켜고 응답할 때까지 기다린다 */
async function startBackground() {
  if (await isUp()) return true;
  mkdirSync(DATA_DIR, { recursive: true });
  if (!(process.platform === 'win32' && winStartBackground())) {
    const log = openSync(LOG_PATH, 'a');
    spawn(process.execPath, [SCRIPT, 'serve'], { detached: true, stdio: ['ignore', log, log], windowsHide: true }).unref();
  }
  // Windows 반복 스크립트가 다시 켜는 경우 5초 쉬고 켜므로 넉넉히 15초
  for (let i = 0; i < 60 && !(await isUp()); i++) await sleep(250);
  if (await isUp()) return true;
  console.error(L(`Couldn't start the server. Log: ${LOG_PATH}`, `서버를 켜지 못했습니다. 로그: ${LOG_PATH}`));
  return false;
}

/** 이 PC 에서 도는 서버에 종료 요청 (터미널에서 직접 켠 서버도 꺼짐). 꺼졌으면 true */
async function stop() {
  if (!(await isUp())) { console.log(L('The server is not running.', '서버가 꺼져 있습니다.')); return true; }
  let r;
  try {
    r = await fetch(`${BASE}/api/quit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(3000) });
  } catch (e) { console.error(L(`Couldn't ask the server to stop: ${e.message}`, `종료 요청 실패: ${e.message}`)); return false; }
  if (r.status === 404) {
    console.error(L('The running server is an old version without a stop command. Press Ctrl+C in its terminal or end its node process.',
      '지금 켜진 서버는 종료 명령이 없는 옛 버전입니다. 그 터미널에서 Ctrl+C 를 누르거나 작업 관리자에서 node 를 끄세요.'));
    return false;
  }
  if (!r.ok) { console.error(L(`The server refused to stop (${r.status})`, `종료 요청 거절 (${r.status})`)); return false; }
  for (let i = 0; i < 20 && (await isUp()); i++) await sleep(250);
  if (await isUp()) { console.error(L('The server is still responding. Try again in a moment.', '서버가 아직 응답합니다. 잠시 뒤 다시 시도하세요.')); return false; }
  console.log(L('Stopped the server.', '서버를 껐습니다.'));
  if (process.platform === 'win32' && exists(winStartup())) console.log(L('(If the autostart script is running, it starts the server again in 5 seconds)', '(자동 실행 스크립트가 돌고 있으면 5초 뒤 다시 켜집니다)'));
  return true;
}
/**
 * Windows: 터미널에서 띄운 프로세스는 detached 여도 그 터미널(Orca 탭 등)에 묶여 탭을 닫거나 Orca 가 다시 켜질 때 같이 꺼진다(실사용 2026-12-20, 로그에 오류 없이 사라짐).
 * 그래서 WMI(Win32_Process.Create)로 띄워 터미널과 떼어 놓는다. 자동 실행이 등록돼 있으면 그 반복 스크립트(죽으면 5초 뒤 다시)를,
 * 아니면 한 번만 띄우는 스크립트를. WMI 로 띄운 프로세스는 이 터미널의 환경 변수를 못 받으므로 필요한 것은 스크립트에 넣는다.
 * 띄우지 못하면 false (예전 방식으로)
 */
function winStartBackground() {
  try {
    const startup = winStartup();
    let target;
    if (exists(startup)) {
      writeVbs(startup, winLoopVbs()); // 설치 경로·형식이 바뀌었을 수 있어 늘 새로 쓴다
      if (winLoopRunning()) return true;   // 반복 스크립트가 돌고 있으면 그게 곧 다시 켠다
      target = startup;
    } else {
      target = join(DATA_DIR, 'run-server.vbs');
      const pass = Object.entries(process.env).filter(([k]) => /^(AGENTDUCK_|ORCA_|FAKE_ORCA_)/.test(k) || k.toUpperCase() === 'PATH');
      writeVbs(target, ['Set sh = CreateObject("WScript.Shell")', 'Set env = sh.Environment("Process")',
        ...pass.map(([k, v]) => `env(${vbStr(k)}) = ${vbStr(v)}`),
        `sh.Run ${vbStr(winServeCmd())}, 0, False`, ''].join('\r\n'));
    }
    return ps(`$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ${psStr(`wscript.exe "${target}"`)} }; exit $r.ReturnValue`) === 0;
  } catch { return false; }
}
/** VBS 는 UTF-16(BOM)으로 써야 한글 경로(사용자 이름 등)가 안 깨진다. UTF-8 은 wscript 가 ANSI 로 읽음 */
function writeVbs(path, text) { writeFileSync(path, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])); }
function vbStr(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
function psStr(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
function winServeCmd() { return `"${process.execPath}" "${SCRIPT}" serve --log`; }
/** 자동 실행 반복: 서버가 죽으면 5초 뒤 다시. 이미 다른 서버가 포트를 쓰고 있으면 멈춘다 */
function winLoopVbs() {
  return ['Set sh = CreateObject("WScript.Shell")', 'Do', `  rc = sh.Run(${vbStr(winServeCmd())}, 0, True)`,
    `  If rc = ${portBusyCode()} Then Exit Do`, '  WScript.Sleep 5000', 'Loop', ''].join('\r\n');
}
function winLoopRunning() {
  return ps(`if (Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" | Where-Object { $_.CommandLine -like ${psStr('*' + winStartup() + '*')} }) { exit 0 } else { exit 1 }`) === 0;
}
/** PowerShell 실행 → 종료 코드 (따옴표 문제를 피하려고 인코딩해서 넘김) */
function ps(script) {
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { stdio: 'ignore', windowsHide: true, timeout: 20000 });
    return 0;
  } catch (e) { return typeof e.status === 'number' ? e.status : -1; }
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
  console.log(L('Agent.D check', 'Agent.D 점검'));
  console.log(L(`Data folder: ${DATA_DIR}`, `데이터 폴더: ${DATA_DIR}`));
  console.log(`orca CLI: ${orcaBin()}`);
  try {
    const s = await orca(['status']);
    const rt = s?.runtime || {};
    if (rt.reachable) ok(L(`Connected to Orca (version ${rt.appVersion || '?'})`, `Orca 연결됨 (버전 ${rt.appVersion || '?'})`));
    else bad(L(`Can't reach the Orca runtime (${rt.state || 'unknown'}). Start Orca.`, `Orca 런타임에 연결 못 함 (${rt.state || '알 수 없음'}). Orca 를 켜 두세요.`));
  } catch (e) {
    bad(L(`Couldn't run the orca CLI: ${e.message}`, `orca CLI 실행 실패: ${e.message}`));
    info(L('Register the orca command in Orca → Settings → Experimental → CLI, or set its path in ORCA_BIN.', 'Orca → Settings → Experimental → CLI 에서 orca 명령을 등록하거나, ORCA_BIN 에 경로를 지정하세요.'));
    return;
  }
  try {
    const ps = await orca(['worktree', 'ps']);
    ok(L(`Sessions on this PC: ${ps?.worktrees?.length ?? 0}`, `이 PC 세션 ${ps?.worktrees?.length ?? 0}개`));
  } catch (e) { bad(L(`worktree ps failed: ${e.message}`, `worktree ps 실패: ${e.message}`)); }
  try {
    const r = await orca(['environment', 'list']);
    const envs = r?.environments || [];
    if (!envs.length) info(L('No paired remote Orcas (showing this PC only)', '짝 맺은 원격 Orca 없음 (이 PC 만 표시)'));
    for (const e of envs) {
      try {
        const ps = await orca(['worktree', 'ps'], { env: e.id, timeout: 15000 });
        ok(L(`Sessions on remote "${e.name}": ${ps?.worktrees?.length ?? 0}`, `원격 "${e.name}" 세션 ${ps?.worktrees?.length ?? 0}개`));
      } catch (err) { bad(L(`No response from remote "${e.name}": ${err.message}`, `원격 "${e.name}" 응답 없음: ${err.message}`)); }
    }
  } catch { info(L('Couldn\'t read the list of remote Orcas (this Orca version may not support it)', '원격 Orca 목록을 읽지 못함 (이 Orca 버전이 지원하지 않을 수 있음)')); }
  if (await isUp()) ok(L(`Board server is running: ${BASE}/`, `보드 서버 실행 중: ${BASE}/`));
  else info(L(`Board server is not running (port ${cfg.port}). Start it with agentduck`, `보드 서버 꺼짐 (포트 ${cfg.port}). agentduck 또는 agentduck serve 로 실행`));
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
    console.log(L(`Registered: ${plist}\nTo undo: launchctl unload "${plist}", then delete the file`, `등록 완료: ${plist}\n해제: launchctl unload "${plist}" 후 파일 삭제`));
  } else if (process.platform === 'win32') {
    const startup = winStartup();
    // 콘솔 창 없이 백그라운드 실행. 서버가 죽으면 5초 뒤 다시 실행, 출력은 로그 파일로
    mkdirSync(dirname(startup), { recursive: true });
    writeVbs(startup, winLoopVbs());
    console.log(L(`Registered: ${startup}\nTo start it now: agentduck start. To undo: end wscript in Task Manager, then delete the file`, `등록 완료: ${startup}\n지금 바로 켜려면 agentduck start. 해제: 작업 관리자에서 wscript 종료 후 파일 삭제`));
  } else {
    const unit = join(homedir(), '.config', 'systemd', 'user', 'agentduck.service');
    mkdirSync(dirname(unit), { recursive: true });
    writeFileSync(unit, `[Unit]\nDescription=Agent.D\n\n[Service]\nExecStart="${node}" "${SCRIPT}" serve\nRestart=always\n\n[Install]\nWantedBy=default.target\n`);
    execFileSync('systemctl', ['--user', 'daemon-reload']);
    execFileSync('systemctl', ['--user', 'enable', '--now', 'agentduck.service']);
    console.log(L(`Registered: ${unit}\nTo undo: systemctl --user disable --now agentduck`, `등록 완료: ${unit}\n해제: systemctl --user disable --now agentduck`));
  }
}
