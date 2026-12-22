// 알림(lib/push.mjs): 암호화·서명이 표준대로인지, 언제 보내고 언제 안 보내는지. 바깥으로는 아무것도 보내지 않는다.
import assert from 'node:assert/strict';
import { createECDH, createDecipheriv, createPublicKey, hkdfSync, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPush, encrypt, isQuiet } from '../lib/push.mjs';

const un64 = (s) => Buffer.from(s, 'base64url');
// RFC 8291 부록 A 의 예시와 글자까지 같아야 한다
assert.equal(encrypt('When I grow up, I want to be a watermelon',
  'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg',
  { salt: un64('DGv6ra1nlYgDCS1FRnbzlw'), priv: un64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw') }).toString('base64url'),
'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');

const at = (h, m = 0) => Date.UTC(2026, 11, 22, h, m), q = { quiet: true, from: '23:00', to: '08:00', tz: 'Asia/Seoul' };
assert.deepEqual([at(13, 59), at(14), at(22, 59), at(23)].map((t) => isQuiet(q, t)), [false, true, true, false], '기기 시간대로, 자정을 넘겨서');
assert.equal(isQuiet({ ...q, quiet: false }, at(15)), false);

const dir = mkdtempSync(join(tmpdir(), 'agentduck-push-')), file = join(dir, 'push.json');
try {
  const ec = createECDH('prime256v1'), auth = Buffer.alloc(16, 7); ec.generateKeys();
  const sent = []; let status = 201, clock = at(3);
  const open = (b) => { // 기기가 하는 일: 풀기
    const salt = b.subarray(0, 16), pub = b.subarray(21, 86), data = b.subarray(86);
    const ikm = hkdfSync('sha256', ec.computeSecret(pub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ec.getPublicKey(), pub]), 32);
    const d = createDecipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12)));
    d.setAuthTag(data.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(data.subarray(0, -16)), d.final()]).toString().replace(/\x02$/, ''));
  };
  const make = () => createPush({ file, now: () => clock, retryMs: 0, log() {}, fetch: async (url, o) => { sent.push({ url, ...o, msg: open(o.body) }); return new Response(null, { status }); } });
  let p = make();
  const reg = (opts = {}, id = 'device-01') => p.add({ id, sub: { endpoint: `https://web.push.apple.com/${id}`, keys: { p256dh: ec.getPublicKey('base64url'), auth: auth.toString('base64url') } },
    opts: { what: ['need', 'err'], again: 30, name: true, lang: 'ko', tz: 'Asia/Seoul', ...opts } });
  let state = {};
  /** 타일 상태를 바꾸고 sec 초를 흘려보낸 뒤 그동안 온 알림의 본문 */
  const run = async (more, sec = 6, up = ['local']) => {
    Object.assign(state, more); sent.length = 0;
    for (let i = 0; i < sec; i++) { clock += 1000; await p.check(Object.entries(state).map(([key, s]) => ({ key, hostId: 'local', name: key, tab: '탭', state: s.replace('!', ''), command: s.endsWith('!'), since: null })), up); }
    return sent.map((x) => x.msg.body);
  };
  reg();
  assert.deepEqual(await run({ a: 'needs_input', b: 'working', c: 'working' }), [], '켤 때 이미 기다리던 세션은 안 알림');
  assert.deepEqual(await run({ b: 'needs_input!' }), ['입력을 기다립니다. 명령 실행을 허락해야 합니다.']);
  assert.equal(sent[0].msg.title, 'b · 탭');
  const h = sent[0].headers, [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h.authorization), [x, y, z] = jwt.split('.'), raw = un64(k);
  const claim = JSON.parse(un64(y));
  assert.equal(claim.aud, 'https://web.push.apple.com'); assert.match(claim.sub, /^https:/); assert.ok(claim.exp - clock / 1000 <= 86400);
  assert.ok(verify('sha256', Buffer.from(`${x}.${y}`), { key: createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } }), dsaEncoding: 'ieee-p1363' }, un64(z)), '서명');
  assert.match(h.topic, /^[\w-]{1,32}$/); assert.equal(h['content-encoding'], 'aes128gcm');
  assert.deepEqual(await run({}, 60), [], '같은 일은 한 번만');
  assert.deepEqual(await run({ c: 'needs_input' }, 2), []); assert.deepEqual(await run({ c: 'working' }), [], '바로 답하면 안 알림');
  assert.deepEqual(await run({ c: 'done' }), [], '완료는 고른 기기만');
  assert.deepEqual(await run({ a: 'working', b: 'working', c: 'error' }), ['오류로 멈췄습니다.']);
  assert.deepEqual(await run({ d: 'needs_input' }), ['입력을 기다립니다.'], '새로 생긴 세션');
  clock += 29 * 60000; assert.deepEqual(await run({}, 30), []);
  assert.deepEqual(await run({}, 40), ['30분째 입력을 기다립니다.'], '다시 알림은 입력 대기만');
  reg({ what: ['need', 'done'], again: 0 });
  assert.deepEqual(await run({ e: 'done' }), [], '설정을 바꿔도 지난 일을 한꺼번에 보내지 않음');
  assert.deepEqual(await run({ a: 'done' }), ['작업을 마쳤습니다.']);
  clock += 90 * 60000; assert.deepEqual(await run({}, 10), [], '다시 알림 끔');

  reg({ again: 10 }); assert.equal(p.see('device-01', true), true);
  assert.deepEqual(await run({ b: 'needs_input' }), [], '보드를 보는 중');
  p.see('device-01', false); clock += 10 * 60000;
  assert.deepEqual((await run({ d: 'working' })), ['10분째 입력을 기다립니다.'], '안 보고 있으면 다시 알림');
  p.see('device-01', true); clock += 60000;
  assert.deepEqual(await run({ a: 'needs_input' }), ['입력을 기다립니다.'], '소식이 끊긴 기기는 안 보는 것으로');

  reg({ name: false, lang: 'en' });
  assert.deepEqual(await run({ d: 'needs_input' }), ['3 waiting for input, 1 with errors'], '이름을 숨기면 개수만');
  assert.equal(sent[0].msg.title, 'Agent.D');
  clock = at(15); reg({ quiet: true, from: '23:00', to: '08:00' });
  assert.deepEqual(await run({ e: 'error' }), [], '조용한 시간');

  status = 500; reg(); await assert.rejects(p.test('device-01'), { status: 502 });
  assert.deepEqual((await run({ e: 'working' }), await run({ e: 'needs_input' })), ['입력을 기다립니다.', '입력을 기다립니다.'], '실패하면 한 번 더');
  const key = p.publicKey(); p = make(); assert.equal(p.publicKey(), key, '다시 켜도 같은 키');
  status = 410; await assert.rejects(p.test('device-01'), { status: 502 });
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).subs, [], '없어진 기기는 지움');
  if (process.platform !== 'win32') assert.equal((await import('node:fs')).statSync(file).mode & 0o777, 0o600);
  console.log('push OK');
} finally { rmSync(dir, { recursive: true, force: true }); }
