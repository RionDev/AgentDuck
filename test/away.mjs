// 비운 사이 요약의 재료(lib/away.mjs): 언제 적고 언제 안 적는지. 실행: node test/away.mjs
import assert from 'node:assert/strict';
import { createAway } from '../lib/away.mjs';

let clock = 1e12, st = {};
const a = createAway({ now: () => clock });
const tiles = () => Object.entries(st).map(([key, state]) => ({ key, state: state.replace('!', ''), offline: state.endsWith('!'), name: `n-${key}`, tab: '', hostId: 'local', hostName: '', task: 'SECRET', agents: [{ command: 'SECRET' }] }));
const go = (s = {}, sec = 5) => { Object.assign(st, s); let ch = a.check(tiles(), ['local']); for (let i = 0; i < sec; i++) { clock += 1000; ch = a.check(tiles(), ['local']) || ch; } return ch; };
const now = () => a.list().map((e) => `${e.key}:${e.kind}`);

assert.equal(go({ a: 'done', b: 'needs_input', c: 'working', d: 'working', e: 'idle' }), false, '켤 때 이미 있던 일은 새 일이 아님');
const t0 = clock;
assert.equal(go({ c: 'done' }), true);
assert.deepEqual(now(), ['c:done']);
assert.equal(a.list()[0].at, t0, '적은 때가 아니라 끝난 때');
assert.equal(go(), false, '같은 상태가 이어지면 다시 적지 않음');
assert.equal(go({ d: 'needs_input' }, 2) || go({ d: 'working' }), false, '잠깐 스친 상태는 넣지 않음');
go({ d: 'needs_input' }); go({ d: 'working' }); go({ d: 'done' });
assert.deepEqual(now(), ['c:done', 'd:stop', 'd:done'], '막힌 때와 끝난 때는 따로');
go({ c: 'working' }); go({ c: 'done' });
assert.deepEqual(now(), ['d:stop', 'd:done', 'c:done'], '세션마다 마지막 것만');
assert.equal(go({ e: 'done', f: 'done', g: 'error' }), true);
assert.deepEqual(now().slice(3), ['g:stop'], '쉬던 세션·처음 본 세션의 완료는 빼고, 새로 막힌 것은 넣음');
assert.equal(go({ g: 'needs_input!' }), false, '연결이 끊긴 PC 는 그대로 둠');
delete st.c; go();
assert.ok(now().includes('c:done'), '닫힌 세션도 끝난 기록은 남음');
assert.doesNotMatch(JSON.stringify(a.list()), /SECRET/);
assert.deepEqual(Object.keys(a.list()[0]).sort(), ['at', 'hostId', 'hostName', 'key', 'kind', 'name', 'tab']);
clock += 24 * 3600000; assert.equal(go(), true); assert.deepEqual(now(), [], '하루가 지나면 지움');
console.log('away OK');
