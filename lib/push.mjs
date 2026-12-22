// 휴대폰·태블릿 알림: 표준 웹 푸시(RFC 8030)를 Node 내장 crypto 로 직접 보낸다. 가입할 서비스나 의존성 없음.
// 내용은 기기만 풀 수 있게 암호화한다(RFC 8291 aes128gcm). Apple·Google 등의 푸시 서버는 전달만 한다.
// 명령·대화 내용은 넣지 않는다: 세션 이름, 탭 이름, 상태만.
import { createCipheriv, createECDH, createHash, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const SUBJECT = 'https://github.com/RionDev/AgentDuck'; // 푸시 서버가 요구하는 연락처. 사용자의 이메일은 넣지 않는다
const SETTLE_MS = 4000;      // 이만큼 그 상태로 있어야 알린다 (금방 답했거나 스쳐 간 상태는 빼고)
const SEEN_MS = 45000;       // 보드를 보는 기기는 20초마다 알려 온다
const MAX_SUBS = 20;
const AGAIN = [0, 10, 30, 60];
const KIND = { needs_input: 'need', error: 'err', done: 'done' };
// 아무 주소로나 요청을 보내지 않게, 브라우저들이 쓰는 푸시 서버만
const HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|google\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const b64 = (b) => Buffer.from(b).toString('base64url');
const un64 = (s) => Buffer.from(s, 'base64url');
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

const TEXT = {
  en: { need: 'Waiting for your input.', cmd: 'Waiting for your input. It needs permission to run a command.', err: 'Stopped with an error.', done: 'Finished.',
    again: (m) => `Still waiting after ${m >= 120 ? `${Math.floor(m / 60)} hours` : `${m} minutes`}.`, test: 'This is a test notification.',
    count: { need: (n) => `${n} waiting for input`, err: (n) => `${n} with errors`, done: (n) => `${n} finished` } },
  ko: { need: '입력을 기다립니다.', cmd: '입력을 기다립니다. 명령 실행을 허락해야 합니다.', err: '오류로 멈췄습니다.', done: '작업을 마쳤습니다.',
    again: (m) => `${m >= 120 ? `${Math.floor(m / 60)}시간` : `${m}분`}째 입력을 기다립니다.`, test: '시험 알림입니다.',
    count: { need: (n) => `입력 대기 ${n}개`, err: (n) => `오류 ${n}개`, done: (n) => `완료 ${n}개` } },
};

/** 기기의 공개키로 암호화한 본문. salt·키는 시험용으로만 지정한다 */
export function encrypt(text, p256dh, auth, { salt = randomBytes(16), priv } = {}) {
  const ec = createECDH('prime256v1');
  if (priv) ec.setPrivateKey(priv); else ec.generateKeys();
  const ua = un64(p256dh), me = ec.getPublicKey();
  const ikm = hkdfSync('sha256', ec.computeSecret(ua), un64(auth), Buffer.concat([Buffer.from('WebPush: info\0'), ua, me]), 32);
  const key = hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12);
  const c = createCipheriv('aes-128-gcm', Buffer.from(key), Buffer.from(nonce));
  const head = Buffer.alloc(5); head.writeUInt32BE(4096); head[4] = me.length;
  return Buffer.concat([salt, head, me, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}

/** 지금이 그 기기의 조용한 시간인가. from > to 면 자정을 넘긴다 */
export function isQuiet(o, at = Date.now()) {
  if (!o.quiet || o.from === o.to) return false;
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: o.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  return o.from < o.to ? now >= o.from && now < o.to : now >= o.from || now < o.to;
}

function cleanSub(b) {
  const { id, sub, opts: o = {} } = b;
  if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) throw bad('bad device id');
  let u; try { u = new URL(sub?.endpoint); } catch { throw bad('bad endpoint'); }
  if (u.protocol !== 'https:' || u.port || !HOSTS.test(u.hostname) || u.href.length > 2000) throw bad('unknown push service');
  const p256dh = String(sub.keys?.p256dh || ''), auth = String(sub.keys?.auth || '');
  if (un64(p256dh).length !== 65 || un64(p256dh)[0] !== 4 || un64(auth).length !== 16) throw bad('bad push keys');
  const time = (v, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
  let tz = 'UTC'; try { new Intl.DateTimeFormat('en', { timeZone: String(o.tz) }); tz = String(o.tz); } catch {}
  return { id, endpoint: u.href, p256dh, auth, opts: {
    what: ['need', 'err', 'done'].filter((k) => Array.isArray(o.what) && o.what.includes(k)),
    again: AGAIN.includes(o.again) ? o.again : 30, name: o.name !== false,
    quiet: o.quiet === true, from: time(o.from, '23:00'), to: time(o.to, '08:00'), tz, lang: o.lang === 'ko' ? 'ko' : 'en',
  } };
}

/** file: 서명 키와 기기 목록을 두는 곳. fetch·now 는 시험에서 바꾼다 */
export function createPush({ file, fetch: send = globalThis.fetch, now = Date.now, retryMs = 5000, log = console.error }) {
  let db = {};
  try { db = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  db.subs = Array.isArray(db.subs) ? db.subs : [];
  const save = () => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file + '.tmp', JSON.stringify(db, null, 2), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  };
  /** 서명 키는 처음 켤 때 만든다 */
  function publicKey() {
    if (!db.key) {
      const j = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
      db.key = { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d };
      save();
    }
    return b64(Buffer.concat([Buffer.from([4]), un64(db.key.x), un64(db.key.y)]));
  }
  const tokens = new Map(); // 푸시 서버마다 서명을 11시간 다시 쓴다 (너무 자주 바꾸면 Apple 이 거절)
  function token(aud) {
    let t = tokens.get(aud);
    if (!t || t.until < now()) {
      const part = (o) => b64(JSON.stringify(o));
      const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud, exp: Math.floor(now() / 1000) + 12 * 3600, sub: SUBJECT })}`;
      const sig = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: db.key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
      tokens.set(aud, t = { jwt: `${body}.${b64(sig)}`, until: now() + 11 * 3600e3 });
    }
    return t.jwt;
  }

  /** 한 기기로 보내고 HTTP 상태를 돌려준다 (0 = 닿지 않음). 없어진 기기는 지운다 */
  async function deliver(s, msg, retry = true) {
    let status = 0;
    try {
      const pub = publicKey();
      const r = await send(s.endpoint, { method: 'POST', body: encrypt(JSON.stringify(msg), s.p256dh, s.auth), redirect: 'manual', signal: AbortSignal.timeout(10000), headers: {
        authorization: `vapid t=${token(new URL(s.endpoint).origin)}, k=${pub}`,
        'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high', topic: msg.tag } });
      status = r.status;
      if (status >= 400) log(`push: ${new URL(s.endpoint).hostname} answered ${status} ${(await r.text().catch(() => '')).slice(0, 120)}`);
      else await r.body?.cancel();
    } catch (e) { log(`push: ${new URL(s.endpoint).hostname} ${String(e?.cause?.code || e?.name || e)}`); }
    if (status === 404 || status === 410) { db.subs = db.subs.filter((x) => x.endpoint !== s.endpoint); save(); }
    if (retry && (!status || status === 429 || status >= 500)) {
      await new Promise((ok) => setTimeout(ok, retryMs));
      if (db.subs.includes(s)) return deliver(s, msg, false);
    }
    return status;
  }

  const seen = new Map(); // 기기 → 보드를 보고 있는 것으로 치는 시각
  const joined = new Map(); // 기기 → 켜거나 설정을 바꾼 때. 그 전에 생긴 일은 새 알림이 아니다
  const looking = (id) => (seen.get(id) || 0) > now();
  /** 타일 키 → { state, at: 그 상태가 된 때, told: 알릴 일로 볼지, sent: { 기기: 마지막으로 처리한 때 } } */
  const track = new Map();
  const ready = new Set(); // 첫 목록을 받은 PC. 켤 때 이미 기다리던 세션은 새 일이 아니다

  const tagOf = (key) => createHash('sha256').update(key).digest('base64url').slice(0, 24);
  function messages(s, list, tiles) {
    const t = TEXT[s.opts.lang];
    if (!s.opts.name) {
      const n = (k) => tiles.filter((x) => !x.offline && KIND[x.state] === k).length;
      const body = s.opts.what.filter((k) => n(k)).map((k) => t.count[k](n(k))).join(', ');
      return body ? [{ title: 'Agent.D', body, tag: 'agentduck' }] : [];
    }
    return list.map(({ tile, again }) => ({
      title: [tile.name, tile.tab].filter(Boolean).join(' · ').slice(0, 160),
      body: again ? t.again(again) : tile.state === 'needs_input' && tile.command ? t.cmd : t[KIND[tile.state]],
      tag: tagOf(tile.key),
    }));
  }

  return {
    publicKey,
    add(b) {
      const s = cleanSub(b), i = db.subs.findIndex((x) => x.id === s.id || x.endpoint === s.endpoint);
      if (i < 0 && db.subs.length >= MAX_SUBS) throw bad('too many devices', 409);
      joined.set(s.id, now());
      if (i < 0) db.subs.push(s); else db.subs[i] = s;
      save();
    },
    remove(id) { const n = db.subs.length; db.subs = db.subs.filter((s) => s.id !== id); if (db.subs.length !== n) save(); seen.delete(id); },
    /** 보드를 보는 중이거나 닫았다고 알려 옴. 모르는 기기면 false (보드가 다시 등록) */
    see(id, visible) {
      if (!db.subs.some((s) => s.id === id)) return false;
      if (visible === true) seen.set(id, now() + SEEN_MS); else seen.delete(id);
      return true;
    },
    async test(id) {
      const s = db.subs.find((x) => x.id === id);
      if (!s) throw bad('device not registered', 404);
      const status = await deliver(s, { title: 'Agent.D', body: TEXT[s.opts.lang].test, tag: 'test' }, false);
      if (status < 200 || status >= 300) throw bad(`push service answered ${status || 'nothing'}`, 502);
    },
    /** 타일이 바뀔 때와 1초마다. upHosts: 지금 연결된 PC */
    check(tiles, upHosts) {
      const at = now(), keys = new Set();
      for (const t of tiles) {
        keys.add(t.key);
        if (t.offline) continue;
        const old = track.get(t.key);
        if (old?.state === t.state) continue;
        // 새로 생긴 세션은 막혔을 때만, 완료는 하던 일이 끝났을 때만
        const told = old ? t.state !== 'done' || old.state === 'working' || old.state === 'needs_input' : ready.has(t.hostId) && t.state !== 'done';
        track.set(t.key, { state: t.state, at, told, sent: {} });
      }
      for (const id of upHosts) ready.add(id);
      for (const k of track.keys()) if (!keys.has(k)) track.delete(k);
      const jobs = [];
      for (const s of db.subs) {
        const list = [], quiet = isQuiet(s.opts, at);
        for (const tile of tiles) {
          const e = track.get(tile.key), kind = KIND[tile.state];
          if (tile.offline || !e || !kind || !s.opts.what.includes(kind) || at - e.at < SETTLE_MS) continue;
          if (!(s.id in e.sent)) {
            e.sent[s.id] = at; // 보는 중이거나 조용한 시간이면 넘긴 것으로 친다. 계속 기다리면 "다시 알림" 이 챙긴다
            if (e.told && e.at > (joined.get(s.id) || 0) && !quiet && !looking(s.id)) list.push({ tile });
          } else if (kind === 'need' && s.opts.again && !quiet && !looking(s.id) && at - e.sent[s.id] >= s.opts.again * 60000) {
            e.sent[s.id] = at;
            list.push({ tile, again: Math.max(1, Math.round((at - Math.min(e.at, tile.since || e.at)) / 60000)) });
          }
        }
        if (list.length) for (const m of messages(s, list, tiles)) jobs.push(deliver(s, m));
      }
      return Promise.all(jobs);
    },
  };
}
