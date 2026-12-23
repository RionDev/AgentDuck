// 끝난 세션에 정해 둔 문구 보내기 (설정에서 켰을 때만, 기본 꺼짐). 목록에 있는 문구만 보낸다.
// Orca 는 입력창에 쓰다 만 글이 있어도 그 뒤에 붙여 보낸다(실측 1.4.318). 그래서 보내기 직전에 화면을 읽어
// 세션이 쉬고 있고 입력창이 비어 있을 때만 보낸다. 모르는 모양이면 보내지 않는다.
import { desktopCall } from './orca.mjs';
import { readPane } from './approve.mjs';

const AGENTS = ['claude', 'codex']; // 실제로 보내 본 것만
export const MAX_PHRASES = 12, MAX_LEN = 200;
const err = (status, msg) => Object.assign(new Error(msg), { status });

/** 문구 목록 검사. 한 줄 글자만, 겹치면 하나로. 잘못된 값이면 null */
export function cleanPhrases(list) {
  if (!Array.isArray(list) || list.length > MAX_PHRASES) return null;
  const out = [];
  for (const p of list) {
    if (typeof p !== 'string' || /[\p{Cc}\u2028\u2029]/u.test(p)) return null;
    const s = p.trim();
    if (!s || s.length > MAX_LEN) return null;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export const canSay = (a) => AGENTS.includes(a.type) && a.state === 'done';

/** 화면 → 'ready'(빈 입력창) | 'ghost'(흐린 글이거나, 옛 Orca 라면 쓰던 글) | 'draft'(쓰다 만 글) | 'busy'(다른 화면·일하는 중) */
export function inputState(type, screen) {
  const lines = (Array.isArray(screen?.tail) ? screen.tail : []).map((l) => String(l).trimEnd());
  if (screen?.source !== 'screen') return 'busy';
  if (typeof screen.draft === 'string' && screen.draft) return 'draft';
  if (lines.slice(-8).some((l) => /\besc to (interrupt|cancel)\b/i.test(l))) return 'busy';
  let input;
  if (type === 'claude') { // 가로줄 둘 사이의 한 줄
    const rules = lines.flatMap((l, i) => (/^─{10}/.test(l) ? [i] : [])).slice(-2);
    if (rules.length < 2 || rules[1] - rules[0] !== 2 || lines.length - rules[1] > 12) return 'busy';
    input = /^❯(.*)$/.exec(lines[rules[0] + 1]);
  } else { // 맨 아래 상태 줄 바로 위
    const at = lines.findLastIndex((l) => /^›/.test(l));
    if (at < 0 || lines.slice(at + 1).filter(Boolean).length > 1) return 'busy';
    input = /^›(.*)$/.exec(lines[at]);
  }
  if (!input) return 'busy'; // ! 로 시작하는 명령 모드 등
  const text = input[1].trim();
  return !text || /^Try "/.test(text) || text === 'Ask Codex to do anything' ? 'ready' : 'ghost';
}

/** 쓰다 만 글을 draft 로 따로 알려 주는 Orca 인지 (1.4.318 에서 확인) */
export function tellsDraft(version) {
  const v = /^(\d+)\.(\d+)\.(\d+)/.exec(version || '')?.slice(1).map(Number);
  if (!v) return false;
  const d = [v[0] - 1, v[1] - 4, v[2] - 318];
  return (d.find((n) => n !== 0) ?? 0) >= 0;
}

const busy = new Set();
export async function say(host, tile, text, phrases) {
  if (typeof text !== 'string' || !phrases.includes(text)) throw err(400, 'text must be one of the saved phrases');
  if (!tile.say) throw err(409, 'the session is not finished');
  if (busy.has(tile.key)) throw err(409, 'already sending');
  busy.add(tile.key);
  try {
    const { handle, screen } = await readPane(host, tile);
    let st = inputState(tile.type, screen);
    if (st === 'ghost') { // Claude 가 흐리게 띄운 제안은 쓰다 만 글이 아니다
      const s = await desktopCall('status.get', {}, 8000, host.env).catch(() => null);
      st = tellsDraft(s?.appVersion ?? s?.runtime?.appVersion) ? 'ready' : 'draft';
    }
    if (st === 'draft') throw Object.assign(err(409, 'there is unsent text in the input box'), { code: 'draft' });
    if (st !== 'ready') throw err(409, 'the session is not waiting for a prompt');
    const r = await desktopCall('terminal.send', { terminal: handle, text, enter: true, agentPrompt: true, client: { id: 'agentduck', type: 'desktop' } }, 15000, host.env);
    if (r?.send?.accepted !== true) throw err(502, 'Orca did not accept the phrase');
    return { ok: true };
  } finally { busy.delete(tile.key); }
}
