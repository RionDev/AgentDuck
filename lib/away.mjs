// 비운 사이 요약의 재료: 세션이 끝난 때와 막힌 때. 자리를 비웠는지는 기기마다 보드(public/away.js)가 정한다.
// 메모리에만 두므로 서버를 다시 켜면 비워진다. 이름·상태·시각만 담고 대화 내용은 담지 않는다.
const SETTLE_MS = 4000;       // 잠깐 스친 상태는 넣지 않는다 (알림과 같음)
const KEEP_MS = 24 * 3600000;
const MAX = 200;
const KIND = { needs_input: 'stop', error: 'stop', done: 'done' };

export function createAway({ now = Date.now } = {}) {
  const track = new Map();  // 타일 키 → { state, at, told: 새로 생긴 일인지, kept: 적었는지 }
  const ready = new Set();  // 첫 목록을 받은 PC. 켤 때 이미 끝났거나 막혀 있던 세션은 새 일이 아니다
  let list = [];            // [{ key, kind, at, name, tab, hostId, hostName }], 세션마다 끝난 것·막힌 것 하나씩(마지막 것)
  return {
    /** 타일이 바뀔 때와 1초마다. 목록이 바뀌었으면 true */
    check(tiles, upHosts) {
      const at = now(), keys = new Set(), before = list;
      for (const t of tiles) {
        keys.add(t.key);
        if (t.offline) continue;
        const old = track.get(t.key), kind = KIND[t.state];
        if (old?.state !== t.state) {
          const told = old ? t.state !== 'done' || old.state === 'working' || old.state === 'needs_input' : ready.has(t.hostId) && t.state !== 'done';
          track.set(t.key, { state: t.state, at, told: told && !!kind, kept: false });
        }
        const e = track.get(t.key);
        if (!e.told || e.kept || at - e.at < SETTLE_MS) continue;
        e.kept = true;
        list = [...list.filter((x) => x.key !== t.key || x.kind !== kind), { key: t.key, kind, at: e.at, name: t.name, tab: t.tab, hostId: t.hostId, hostName: t.hostName }].slice(-MAX);
      }
      for (const id of upHosts) ready.add(id);
      for (const k of track.keys()) if (!keys.has(k)) track.delete(k);
      if (list.some((x) => at - x.at > KEEP_MS)) list = list.filter((x) => at - x.at <= KEEP_MS);
      return list !== before;
    },
    list: () => list,
  };
}
