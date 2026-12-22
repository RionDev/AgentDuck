// Claude·Codex 등의 사용량 한도. Orca 가 이미 읽어 둔 값을 가져와 보드에 필요한 것만 추린다.
// 계정 이메일·조직·계정 id·오류 원문은 여기서 버리고 보드로 보내지 않는다.
import { orca, desktopCall } from './orca.mjs';

const POLL_MS = 60000;        // Orca 가 가진 값 다시 읽기
const STALE_MS = 10 * 60000;  // 이보다 오래된 값이면 Orca 에 새로 읽어 달라고 한다 (서비스에 요청이 나감)
// Orca rateLimits 의 키 → 보드가 쓰는 id. 여기 없는 서비스는 보내지 않는다
const IDS = { claude: 'claude', codex: 'codex', gemini: 'gemini', copilot: 'copilot', cursor: 'cursor', grok: 'grok', antigravity: 'antigravity',
  opencodeGo: 'opencode', kimi: 'kimi', minimax: 'minimax', zcode: 'zcode', muse: 'muse', deepseek: 'deepseek', mistralVibe: 'mistral' };

/** 300 → 5h, 10080 → 7d */
export const windowName = (min) => (min < 1440 ? `${Math.round(min / 60)}h` : `${Math.round(min / 1440)}d`);

/** Orca rateLimits → [{ id, at, limits: [{ win, min, model, used, resetsAt }] }]. 값을 못 읽은 서비스는 limits 가 빈 배열 */
export function toUsage(rl) {
  const out = [];
  for (const [key, id] of Object.entries(IDS)) {
    const p = rl?.[key];
    if (!p || typeof p !== 'object') continue;
    const limits = [];
    for (const [k, v] of Object.entries(p)) {
      if (!v || typeof v !== 'object' || !Number.isFinite(v.usedPercent) || !(v.windowMinutes > 0)) continue;
      const m = /^([a-z]+)Weekly$/.exec(k); // fableWeekly 처럼 모델별 한도
      if (!m && !['session', 'weekly', 'monthly'].includes(k)) continue;
      limits.push({ win: windowName(v.windowMinutes), min: v.windowMinutes, model: m ? m[1][0].toUpperCase() + m[1].slice(1) : '',
        used: Math.max(0, Math.min(100, Math.round(v.usedPercent))), resetsAt: Number.isFinite(v.resetsAt) ? v.resetsAt : null });
    }
    limits.sort((a, b) => a.min - b.min || (a.model < b.model ? -1 : a.model > b.model ? 1 : 0));
    // unavailable 은 로그인하지 않은 서비스라 뺀다. 로그인했는데 못 읽은 것(error)만 빈 목록으로 알린다
    if (limits.length || p.status === 'error') out.push({ id, at: Number.isFinite(p.updatedAt) ? p.updatedAt : 0, limits });
  }
  return out;
}

/** active() 가 true 일 때만(보드가 하나라도 열려 있을 때) 읽는다 */
export function createUsage({ onChange = () => {}, active = () => true } = {}) {
  let list = [], last = 0, busy = null, timer = null;
  async function read(refresh) {
    try { return (await desktopCall('accounts.list', refresh ? {} : { refreshUsage: false }, 20000))?.rateLimits; } catch (e) {
      if (e?.code !== 'no_desktop') throw e;
      return (await orca(['account', 'list'], { timeout: 20000 }))?.rateLimits;
    }
  }
  function poll() {
    if (busy) return busy;
    last = Date.now();
    busy = (async () => {
      try {
        let next = toUsage(await read(false));
        if (!next.length || next.some((p) => Date.now() - p.at > STALE_MS)) next = toUsage(await read(true));
        list = next;
        onChange();
      } catch { /* 계정 기능이 없는 Orca 이거나 꺼져 있음: 마지막 값을 그대로 둔다 */ } finally { busy = null; }
    })();
    return busy;
  }
  return {
    start() { timer = setInterval(() => { if (active()) void poll(); }, POLL_MS); },
    stop() { clearInterval(timer); },
    /** 보드가 새로 열렸을 때: 읽은 지 오래됐으면 바로 읽는다 */
    wake() { if (Date.now() - last > POLL_MS - 1000) void poll(); },
    list: () => list,
  };
}
