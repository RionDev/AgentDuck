// 설정/데이터 폴더: Windows는 %APPDATA%\agentduck, 그 외 ~/.agentduck (AGENTDUCK_HOME 으로 변경)
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

export const DATA_DIR = process.env.AGENTDUCK_HOME || (process.platform === 'win32'
  ? join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'agentduck')
  : join(homedir(), '.agentduck'));
export const CONFIG_PATH = join(DATA_DIR, 'config.json');
export const LOG_PATH = join(DATA_DIR, 'server.log');

/** 원격 Orca 를 묻는 간격(초). 한 번 묻는 데 orca CLI 로 1초 남짓이라 2초보다 짧게는 두지 않는다 */
export const REMOTE_SECS = [2, 3, 5, 10];

export function loadConfig() {
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  let cfg = {};
  if (existsSync(CONFIG_PATH)) {
    try { cfg = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')); } catch {}
  }
  let changed = false;
  if (!cfg.token) { cfg.token = randomBytes(12).toString('hex'); changed = true; }
  if (!cfg.port) { cfg.port = 7878; changed = true; }
  if (!Array.isArray(cfg.order)) { cfg.order = []; changed = true; }
  cfg.board = sanitizeBoard(cfg.board);
  if (!REMOTE_SECS.includes(cfg.remoteSec)) { cfg.remoteSec = 3; changed = true; }
  cfg.names = sanitizeNames(cfg.names);
  cfg.approve = cfg.approve === true; // 보드에서 허용·거부: 켠 사람만
  if (changed) saveConfig(cfg);
  cfg.filePort = cfg.port; // 환경변수로 바꾼 포트는 파일에 쓰지 않는다
  if (process.env.AGENTDUCK_PORT) cfg.port = Number(process.env.AGENTDUCK_PORT);
  return cfg;
}

export function saveConfig(cfg) {
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const { token, order, board, remoteSec, approve, names } = cfg;
  const port = cfg.filePort ?? cfg.port;
  const tmp = CONFIG_PATH + '.tmp';
  writeFileSync(tmp, JSON.stringify({ port, token, remoteSec, approve, names, order, board }, null, 2), { mode: 0o600 });
  renameSync(tmp, CONFIG_PATH);
}

/** 보드에서 바꾼 PC 이름 { 호스트 id: 이름 } */
export function sanitizeNames(n) {
  const out = Object.create(null);
  for (const [id, v] of Object.entries(n && typeof n === 'object' ? n : {}).slice(0, 100)) {
    const name = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    if (name && id.length <= 100) out[id] = name;
  }
  return out;
}

/**
 * 보드 배치 (타일 자리·폴더). 보드 화면이 계산해 통째로 보내고, 서버는 검사만 해서 저장한다.
 * {
 *   folders: { <폴더id>: { name, keys: [타일 키...] } },        // 폴더 소속은 배열 크기와 상관없이 하나
 *   grids:   { "4x3" | "auto": { top: { <타일 키 | "f:<폴더id>">: 칸 번호 }, inner: { <폴더id>: { <타일 키>: 칸 번호 } } } }
 * }
 */
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const GRID = /^(auto|\d{1,2}x\d{1,2})$/;
const okKey = (k) => typeof k === 'string' && k.length > 0 && k.length <= 1200;
const okSlot = (n) => Number.isInteger(n) && n >= 0 && n < 10000;
function slotMap(m, max = 2000) {
  const out = {};
  if (!m || typeof m !== 'object') return out;
  for (const [k, v] of Object.entries(m).slice(0, max)) if (okKey(k) && okSlot(v)) out[k] = v;
  return out;
}
export function sanitizeBoard(b) {
  const out = { folders: {}, grids: {} };
  if (!b || typeof b !== 'object') return out;
  for (const [id, f] of Object.entries(b.folders || {}).slice(0, 200)) {
    if (!ID.test(id) || !f || typeof f !== 'object') continue;
    const keys = Array.isArray(f.keys) ? [...new Set(f.keys.filter(okKey))].slice(0, 500) : [];
    out.folders[id] = { name: typeof f.name === 'string' ? f.name.replace(/[\r\n]+/g, ' ').slice(0, 40) : 'Folder', keys };
  }
  for (const [g, v] of Object.entries(b.grids || {}).slice(0, 30)) {
    if (!GRID.test(g) || !v || typeof v !== 'object') continue;
    const inner = {};
    for (const [id, m] of Object.entries(v.inner || {}).slice(0, 200)) if (out.folders[id]) inner[id] = slotMap(m);
    out.grids[g] = { top: slotMap(v.top), inner };
  }
  return out;
}
