// 권한 요청에 보드에서 답하기 (설정에서 켰을 때만, 기본 꺼짐).
// Orca 가 상태로 알려 주는 명령(toolInput)은 160자에서 잘리고, 요청이 동시에 뜨면 화면과 다른 요청일 때도 있다(실측 1.4.318).
// 그래서 터미널 화면의 확인 창을 읽어 보여 주고, 답할 때 다시 읽어 그대로일 때만 키를 보낸다.
// 모르는 모양이면 답하지 않는다: 질문·계획 승인·폴더 신뢰는 1번이 "허용"이 아닐 수 있다.
import { createHash } from 'node:crypto';
import { desktopCall } from './orca.mjs';

const TOOLS = { claude: ['Bash', 'Write', 'Edit', 'WebFetch'], codex: ['Bash'] }; // 실제로 답해 본 것만
const ALLOW = '1', DENY = '\x1b';
const err = (status, msg) => Object.assign(new Error(msg), { status });

/** worktree ps 의 에이전트 → 보드 타일에 보일 요청 { tool, text } (답할 수 있는 종류가 아니면 null) */
export function askOf(a) {
  if (!TOOLS[a.agentType]?.includes(a.toolName)) return null;
  if (a.programStatus?.kind === 'question') return null; // kind 는 늦거나 빠질 때가 있어 permission 인지는 따지지 않는다. 답할 수 있는지는 화면(readPrompt)이 정한다
  const s = typeof a.toolInput === 'string' ? a.toolInput.slice(0, 160) : '';
  return { tool: a.toolName, text: /^(Write|Edit)$/.test(a.toolName) ? s.split(/[\\/]/).slice(-2).join('/') : s };
}

const lastIndex = (lines, re, end = lines.length) => { for (let i = end - 1; i >= 0; i--) if (re.test(lines[i])) return i; return -1; };

/** 터미널 화면 → 지금 떠 있는 확인 창 { tool, text, id }. 아는 모양이 아니면 null */
export function readPrompt(tail) {
  const lines = (Array.isArray(tail) ? tail : []).map((l) => String(l).trimEnd());
  // 1번이 그냥 "Yes" 인 메뉴만. 화면 맨 아래에 떠 있어야 한다
  const menu = lastIndex(lines, /^\s*[❯›]?\s*1\. Yes(, proceed \(y\))?$/);
  if (menu < 0) return null;
  const foot = lines.slice(menu + 1).filter(Boolean);
  if (foot.length > 14 || !foot.some((l) => /esc to cancel/.test(l))) return null;
  const codex = /proceed \(y\)$/.test(lines[menu]);
  const top = lastIndex(lines, codex ? /^\s*Would you like to run the following command\?$/ : /^\s*─{20,}$/, menu);
  if (top < 0) return null; // 창이 화면보다 길어 위가 잘렸다
  const box = lines.slice(top + 1, menu);
  let tool = '', text = '';
  if (codex) {
    const i = box.findIndex((l) => /^\s*\$ /.test(l));
    if (i >= 0) { tool = 'Bash'; text = box.slice(i).map((l) => l.replace(/^ {2}(\$ )?/, '')).join('\n'); }
  } else {
    if (!/^\s*Do you want to /.test(box.filter(Boolean).at(-1) || '')) return null;
    const i = box.findIndex(Boolean), head = (box[i] || '').trim(), rest = box.slice(i + 1);
    if (/^Bash command\b/.test(head)) { tool = 'Bash'; text = rest.filter((l) => /^\s*│/.test(l)).map((l) => l.replace(/^\s*│ ?/, '')).join('\n'); }
    else if (/^(Create|Edit|Overwrite) file\b/.test(head)) {
      const end = rest.findIndex((l) => /^\s*╌{20,}$/.test(l));
      tool = head[0] === 'E' ? 'Edit' : 'Write'; text = rest.slice(0, Math.max(0, end)).map((l) => l.trim()).join('');
    } else if (/^Fetch\b/.test(head)) { tool = 'WebFetch'; text = (rest.find((l) => /^\s*url: /.test(l)) || '').replace(/^\s*url: /, ''); }
  }
  text = text.trim();
  if (!text || text.length > 8000 || /…$|^… /m.test(text)) return null; // 일부만 보이면 답하지 않는다
  return { tool, text, id: createHash('sha256').update(box.join('\n')).digest('hex').slice(0, 24) };
}

/** 타일의 터미널 칸을 찾아 지금 화면을 읽는다 */
export async function readPane(host, tile) {
  const env = host.env, pane = tile.agents[0]?.paneKey;
  if (!pane) throw err(409, 'terminal not found');
  const r = await desktopCall('terminal.list', { worktree: `id:${tile.worktreeId}` }, 8000, env);
  const term = (r?.terminals || []).find((t) => `${t.tabId}:${t.leafId}` === pane); // 정확히 그 칸만
  if (!term?.handle) throw err(409, 'terminal not found');
  return { handle: term.handle, screen: (await desktopCall('terminal.read', { terminal: term.handle, screen: true }, 8000, env))?.terminal };
}

async function readScreen(host, tile) {
  if (!tile.ask) throw err(409, 'no request to answer');
  const { handle, screen } = await readPane(host, tile);
  const p = screen?.source === 'screen' ? readPrompt(screen.tail) : null;
  if (!p) throw err(409, 'could not read the request on the screen');
  return { handle, p };
}

/** 지금 화면에 떠 있는 요청 */
export const readAsk = async (host, tile) => (await readScreen(host, tile)).p;

const busy = new Set();
/** id 가 지금 화면의 요청과 같을 때만 답한다 */
export async function answerAsk(host, tile, { id, allow }) {
  if (typeof id !== 'string' || typeof allow !== 'boolean') throw err(400, 'id and allow are required');
  if (busy.has(tile.key)) throw err(409, 'already answering');
  busy.add(tile.key);
  try {
    const { handle, p } = await readScreen(host, tile);
    if (p.id !== id) throw err(409, 'the request on the screen has changed');
    const r = await desktopCall('terminal.send', { terminal: handle, text: allow ? ALLOW : DENY }, 8000, host.env);
    if (r?.send?.accepted !== true) throw err(502, 'Orca did not accept the answer');
    return { ok: true };
  } finally { busy.delete(tile.key); }
}
