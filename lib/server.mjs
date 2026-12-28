// Agent.D 서버: Orca(이 PC + 짝 맺은 원격)의 세션을 타일로 모아 보드에 SSE 로 보낸다.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { networkInterfaces, hostname } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, timingSafeEqual } from 'node:crypto';
import { loadConfig, saveConfig, sanitizeBoard, DATA_DIR, REMOTE_SECS } from './config.mjs';
import { createHosts, PRIORITY } from './hosts.mjs';
import { createPush } from './push.mjs';
import { createUsage } from './usage.mjs';
import { createAway } from './away.mjs';
import { createPerf } from './perf.mjs';
import { about, checkUpdate } from './about.mjs';
import { focusTile, setMeta } from './focus.mjs';
import { readAsk, answerAsk } from './approve.mjs';
import { say, cleanPhrases } from './say.mjs';
import { connectUrls } from './connect.mjs';
import { L } from './lang.mjs';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/lang.js': ['lang.js', 'text/javascript; charset=utf-8'],
  '/themes.js': ['themes.js', 'text/javascript; charset=utf-8'],
  '/qr.js': ['qr.js', 'text/javascript; charset=utf-8'],
  '/usage.js': ['usage.js', 'text/javascript; charset=utf-8'],
  '/alerts.js': ['alerts.js', 'text/javascript; charset=utf-8'],
  '/away.js': ['away.js', 'text/javascript; charset=utf-8'],
  '/about.js': ['about.js', 'text/javascript; charset=utf-8'],
  '/perf.js': ['perf.js', 'text/javascript; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/icon.png': ['icon.png', 'image/png'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};
const MAX_BODY = 1e6;
const MAX_ORDER = 500;

const cfg = loadConfig();
const clients = new Set();
let lastSig = '';

const hosts = createHosts({ onChange: () => { noteAway(); broadcast(); alertDevices(); }, remoteMs: cfg.remoteSec * 1000, approve: cfg.approve });

// 알림은 보드가 닫혀 있어도 보낸다
const push = createPush({ file: join(DATA_DIR, 'push.json') });
function alertDevices() {
  push.check(hosts.tiles().map((t) => ({ ...t, command: !!t.agents[0]?.command })), hosts.status().filter((h) => h.up).map((h) => h.id))
    .catch((e) => console.error(`push: ${e?.message || e}`));
}

// 비운 사이 끝난 것·막힌 것. 보드가 닫혀 있어도 적어 둔다
const away = createAway();
const noteAway = () => away.check(hosts.tiles(), hosts.status().filter((h) => h.up).map((h) => h.id));

// 사용량은 보드가 열려 있을 때만 읽는다
const usage = createUsage({ onChange: () => broadcast(), active: () => clients.size > 0 });

// ---------- 타일 순서 (스트림덱처럼 자리 고정) ----------
let orderDirty = null;
function remember(keys) {
  let added = false;
  for (const k of keys) if (!cfg.order.includes(k)) { cfg.order.push(k); added = true; }
  if (cfg.order.length > MAX_ORDER) { cfg.order = cfg.order.slice(-MAX_ORDER); added = true; }
  if (added && !orderDirty) orderDirty = setTimeout(() => { orderDirty = null; saveConfig(cfg); }, 1000);
}

function view() {
  const tiles = hosts.tiles();
  remember(tiles.map((t) => t.key));
  const pos = new Map(cfg.order.map((k, i) => [k, i]));
  // 보드로는 paneKey 를 보내지 않는다 (서버 내부용)
  const out = tiles.map(({ agents, ...t }) => ({ ...t, pos: pos.get(t.key) ?? MAX_ORDER, agents: agents.map(({ paneKey, ask, command, ...a }) => a) }));
  out.sort((a, b) => a.pos - b.pos);
  const count = (s) => out.filter((t) => t.state === s && !t.offline).length;
  return {
    now: Date.now(),
    pc: hostname().replace(/\.local$/, '').slice(0, 60), // 보드의 PC 목록에서 기본 이름으로 씀
    hosts: hosts.status(),
    board: cfg.board,
    remoteSec: cfg.remoteSec,
    approve: cfg.approve,
    say: cfg.say,
    phrases: cfg.phrases,
    usage: usage.list(),
    away: away.list(),
    tiles: out,
    counts: { needs_input: count('needs_input'), error: count('error'), working: out.filter((t) => t.state === 'working' && t.work !== 'bg' && !t.offline).length, done: count('done') },
  };
}

function broadcast(force = false) {
  const data = JSON.stringify(view());
  const sig = data.replace(/"now":\d+,/, '').replace(/"lastOk":\d+/g, '');
  if (!force && sig === lastSig) return;
  lastSig = sig;
  for (const res of clients) res.write(`data: ${data}\n\n`);
}

// ---------- 요청 처리 ----------
// 같은 PC 의 프록시(tailscale serve 등)를 거친 요청은 주소가 루프백이어도 원격으로 본다
const PROXY_HEADERS = ['x-forwarded-for', 'forwarded', 'x-real-ip', 'tailscale-user-login'];
const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  && !PROXY_HEADERS.some((h) => h in req.headers);
function sameKey(a) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(cfg.token);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** 다른 주소(origin)의 웹페이지가 보낸 요청인가. 여러 PC 를 한 보드에서 쓸 때 다른 PC 의 보드가 보낸다 */
function crossOrigin(req) {
  const o = req.headers.origin;
  if (!o) return false;
  try { return new URL(o).host !== req.headers.host; } catch { return true; }
}
/**
 * 루프백은 토큰 없이. 단 다른 주소의 페이지가 보낸 요청은 이 PC 에서 왔어도 토큰이 있어야 한다
 * (이 PC 브라우저에 열린 아무 웹페이지가 127.0.0.1 로 보내는 요청을 막는다)
 */
function authed(req, url) {
  if (isLoopback(req) && !crossOrigin(req)) return true;
  return sameKey(url.searchParams.get('k') || req.headers['x-agentd-key']);
}

class HttpError extends Error { constructor(code, msg) { super(msg); this.status = code; } }

function body(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return Promise.reject(new HttpError(415, 'content-type must be application/json'));
  return new Promise((ok, bad) => {
    let s = '', over = false;
    req.on('data', (c) => {
      if (over) return;
      s += c;
      if (s.length > MAX_BODY) { over = true; bad(new HttpError(413, 'body too large')); }
    });
    req.on('end', () => { if (over) return; try { ok(s ? JSON.parse(s) : {}); } catch { bad(new HttpError(400, 'bad json')); } });
    req.on('error', bad);
  });
}
const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};

function findTile(key) {
  const t = hosts.tiles().find((x) => x.key === key);
  if (!t) throw new HttpError(404, 'session not found');
  const h = hosts.host(t.hostId);
  if (!h) throw new HttpError(404, 'host not found');
  return { t, h };
}

// iOS 홈 화면 앱은 Safari 와 저장소가 따로라 토큰을 못 가져간다. 맞는 토큰으로 받은 manifest 에만 시작 주소에 토큰을 넣고,
// 아니면 start_url 을 빼서 지금 열린 주소(보드가 ?k= 를 남겨 둠)가 시작 주소가 되게 한다
const manifest = (k) => JSON.stringify({
  name: 'Agent.D', short_name: 'Agent.D', description: 'A Stream Deck for Orca, no hardware required',
  display: 'standalone', background_color: '#0d1117', theme_color: '#0d1117',
  ...(sameKey(k) ? { start_url: `/?k=${encodeURIComponent(k)}` } : {}),
  icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
});

const perf = createPerf({ envs: () => hosts.envs() });

// 화면 파일의 지문. 업데이트하면 바뀌고, 떠 있던 보드(홈 화면 앱)가 보고 스스로 새로 읽는다
const VER = createHash('sha256').update(Object.values(STATIC).map(([f]) => readFileSync(join(PUBLIC, f), 'base64')).join('\n')).digest('hex').slice(0, 12);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    const st = STATIC[url.pathname];
    if (st && req.method === 'GET') {
      res.writeHead(200, { 'content-type': st[1], 'cache-control': 'no-store' });
      let file = readFileSync(join(PUBLIC, st[0]));
      // Safari 는 HTML 을 읽을 때 manifest 를 받아 둔다. 그때부터 토큰이 붙도록 HTML 에 바로 넣는다 (맞는 토큰일 때만)
      const k = url.searchParams.get('k');
      if (st[0] === 'index.html' && sameKey(k)) {
        file = file.toString('utf8').replace('href="/manifest.webmanifest"', `href="/manifest.webmanifest?k=${encodeURIComponent(k)}"`);
      }
      return res.end(file);
    }
    if (url.pathname === '/manifest.webmanifest') {
      res.writeHead(200, { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' });
      return res.end(manifest(url.searchParams.get('k')));
    }
    if (!url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' });
    const cross = crossOrigin(req);
    if (req.method === 'OPTIONS') {
      // 다른 PC 보드의 사전 확인 요청. 토큰은 실제 요청에서 검사한다
      if (!cross) return send(res, 405, { error: 'method not allowed' });
      res.writeHead(204, {
        'access-control-allow-origin': req.headers.origin, 'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'content-type, x-agentd-key', 'access-control-allow-private-network': 'true',
        'access-control-max-age': '600', vary: 'Origin',
      });
      return res.end();
    }
    // 다른 주소의 보드도 응답을 읽게 한다. 내용은 토큰이 맞아야 나가고, 틀리면 "bad key" 만 (보드가 토큰 오류를 알릴 수 있게)
    if (cross) { res.setHeader('access-control-allow-origin', req.headers.origin); res.setHeader('vary', 'Origin'); }
    if (!authed(req, url)) return send(res, 401, { error: 'bad key' });

    if (req.method === 'GET' && url.pathname === '/api/stream') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify(view())}\n\n`);
      clients.add(res);
      usage.wake();
      const ka = setInterval(() => res.write(': ka\n\n'), 20000);
      req.on('close', () => { clients.delete(res); clearInterval(ka); });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/ver') return send(res, 200, { ver: VER });
    if (req.method === 'GET' && url.pathname === '/api/about') return send(res, 200, await about());
    if (req.method === 'GET' && url.pathname === '/api/perf') return send(res, 200, await perf.read(url.searchParams.get('top') === '1'));
    if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, view());

    if (req.method === 'GET' && url.pathname === '/api/push') return send(res, 200, { key: push.publicKey() });

    if (req.method === 'GET' && url.pathname === '/api/connect') {
      // 토큰이 든 주소를 알려 주므로 이 PC 의 앱 창에만. Host 도 확인해 다른 이름을 127.0.0.1 로 돌린 웹페이지(DNS 리바인딩)를 막는다
      if (!isLoopback(req) || cross || !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return send(res, 403, { error: 'local only' });
      return send(res, 200, await connectUrls(cfg));
    }

    if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
    const b = await body(req);

    if (url.pathname === '/api/ping') { await hosts.pollLocal(); return send(res, 200, view().counts); }
    if (url.pathname === '/api/update') return send(res, 200, await checkUpdate()); // 버튼을 눌렀을 때만 npm 에 묻는다
    if (url.pathname === '/api/quit') {
      // agentduck stop/restart 용. 이 PC 에서 직접 온 요청만 (토큰이 있어도 원격에서는 끌 수 없음)
      if (!isLoopback(req) || cross) return send(res, 403, { error: 'local only' });
      send(res, 200, { ok: true, pid: process.pid });
      for (const c of clients) c.end();
      server.close();
      setTimeout(() => process.exit(0), 200).unref();
      return;
    }
    if (url.pathname === '/api/focus') {
      const { t, h } = findTile(b.key);
      const { window, ...r } = await focusTile(h, t);
      if (!h.env || r.how === 'reveal') hosts.noteFocus(t, window); // 원격 창이 바뀐 경우(switch/activate --environment)는 이 PC 창 그대로
      return send(res, 200, r);
    }
    if (url.pathname === '/api/ask' || url.pathname === '/api/answer') {
      if (!cfg.approve) throw new HttpError(403, 'answering from the board is off');
      const { t, h } = findTile(b.key);
      if (url.pathname === '/api/ask') return send(res, 200, await readAsk(h, t));
      const r = await answerAsk(h, t, b);
      void hosts.poll(h.id);
      return send(res, 200, r);
    }
    if (url.pathname === '/api/say') {
      if (!cfg.say) throw new HttpError(403, 'sending phrases from the board is off');
      const { t, h } = findTile(b.key);
      const r = await say(h, t, b.text, cfg.phrases);
      void hosts.poll(h.id);
      return send(res, 200, r);
    }
    if (url.pathname.startsWith('/api/push')) {
      const does = { '/api/push': () => push.add(b), '/api/push/off': () => push.remove(b.id), '/api/push/seen': () => ({ known: push.see(b.id, b.visible) }), '/api/push/test': () => push.test(b.id) };
      if (Object.hasOwn(does, url.pathname)) return send(res, 200, { ok: true, ...(await does[url.pathname]()) });
    }
    if (url.pathname === '/api/meta') {
      const { t, h } = findTile(b.key);
      const r = await setMeta(h, t, b);
      await hosts.poll(h.id);
      return send(res, 200, r);
    }
    if (url.pathname === '/api/board') {
      cfg.board = sanitizeBoard(b.board);
      saveConfig(cfg);
      broadcast(true);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/settings') {
      if ('approve' in b) {
        if (typeof b.approve !== 'boolean') throw new HttpError(400, 'approve must be true or false');
        cfg.approve = b.approve;
        hosts.setApprove(cfg.approve);
      } else if ('say' in b || 'phrases' in b) {
        const list = 'phrases' in b ? cleanPhrases(b.phrases) : cfg.phrases;
        if (!list) throw new HttpError(400, 'phrases must be up to 12 single lines of 1-200 characters');
        if ('say' in b && typeof b.say !== 'boolean') throw new HttpError(400, 'say must be true or false');
        cfg.phrases = list;
        if ('say' in b) cfg.say = b.say;
      } else {
        if (!REMOTE_SECS.includes(b.remoteSec)) throw new HttpError(400, `remoteSec must be one of ${REMOTE_SECS.join(', ')}`);
        cfg.remoteSec = b.remoteSec;
        hosts.setRemoteMs(cfg.remoteSec * 1000);
      }
      saveConfig(cfg);
      broadcast(true);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === '/api/layout') {
      if (!Array.isArray(b.order) || !b.order.every((k) => typeof k === 'string')) throw new HttpError(400, 'order must be string[]');
      const rest = cfg.order.filter((k) => !b.order.includes(k));
      cfg.order = [...b.order, ...rest].slice(0, MAX_ORDER);
      saveConfig(cfg);
      broadcast(true);
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, e.status || 500, { error: String(e?.message || e).slice(0, 300), ...(e?.code === 'draft' && { code: 'draft' }) });
  }
});

export function lanUrls() {
  const out = [];
  for (const list of Object.values(networkInterfaces()))
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(`http://${n.address}:${cfg.port}/?k=${cfg.token}`);
  return out;
}

export function serve({ quiet = false } = {}) {
  return new Promise((ok, bad) => {
    server.once('error', bad);
    server.listen(cfg.port, '0.0.0.0', () => {
      if (!quiet) {
        console.log(L(`Agent.D is running (port ${cfg.port})`, `Agent.D 실행 중 (포트 ${cfg.port})`));
        console.log(L(`This PC: http://127.0.0.1:${cfg.port}/`, `이 PC:   http://127.0.0.1:${cfg.port}/`));
        for (const u of lanUrls()) console.log(L(`Mobile:  ${u}`, `모바일:  ${u}`));
      }
      hosts.start();
      usage.start();
      setInterval(() => { if (noteAway()) broadcast(); alertDevices(); }, 1000); // 상태가 그대로여도 시간이 지나면 알릴 것이 있다
      ok();
    });
  });
}

export { PRIORITY };
