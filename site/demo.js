// 라이브 데모: 보드(public/index.html)를 그대로 쓰고 서버만 흉내 낸다. EventSource 와 fetch 를 가짜로 바꾼다.
// 세션은 모두 지어낸 것. 바깥 페이지(site/index.html)의 Orca 모형과 postMessage 로 주고받는다.
(() => {
  window.AGENTDUCK_DEMO = true;
  const ko = I18N.lang === 'ko';
  const L = (en, k) => (ko ? k : en);
  try {
    if (!localStorage.getItem('size')) localStorage.setItem('size', 'fill');
    if (!localStorage.getItem('grid')) localStorage.setItem('grid', innerWidth < 480 ? '2x5' : '4x3');
  } catch {}
  const now = Date.now(), M = 60000;
  const HOSTS = [['local', ''], ['mac', 'Mac mini'], ['gpu', 'gpu-box']];
  // host, 저장소, 브랜치, 탭 이름, 에이전트, 상태, 지난 분, 메모, 안 읽음
  const ROWS = [
    ['local', 'shop-web', 'feat/checkout', L('Checkout form validation', '결제 폼 검증'), 'claude', 'needs_input', 2, L('4/5 · waiting on schema', '4/5 · 스키마 확인'), 0],
    ['local', 'shop-api', 'fix/token-refresh', L('Fix token refresh loop', '토큰 갱신 반복 수정'), 'claude', 'working', 6, L('2/4 · writing tests', '2/4 · 테스트 작성'), 0],
    ['local', 'shop-api', 'feat/refunds', L('Refund endpoint', '환불 API'), 'codex', 'working', 1, '', 0],
    ['mac', 'ios-app', 'fix/cold-start', L('Cold start crash', '첫 실행 크래시'), 'claude', 'done', 4, L('3/3 · ready to review', '3/3 · 검토 대기'), 1],
    ['mac', 'ios-app', 'chore/xcode-27', L('Upgrade the toolchain', '빌드 도구 올리기'), 'codex', 'error', 9, '', 0],
    ['gpu', 'search', 'exp/reranker', L('Reranker experiment', '재정렬 실험'), 'claude', 'working', 41, L('epoch 3/10', '에폭 3/10'), 0],
    ['local', 'docs', 'docs/quickstart', L('Rewrite the quick start', '빠른 시작 다시 쓰기'), 'claude', 'done', 18, '', 0],
    ['local', 'docs', 'docs/i18n', L('Translate the guides', '가이드 번역'), 'claude', 'working', 3, '', 0],
    ['gpu', 'infra', 'chore/k8s', L('Move jobs to the new cluster', '새 클러스터로 작업 이전'), 'codex', 'done', 25, '', 0],
    ['mac', 'design-tokens', 'feat/dark', L('Dark palette', '어두운 색상표'), 'claude', 'working', 12, '', 0],
  ];
  const tiles = ROWS.map(([hostId, repo, branch, tab, type, state, min, comment, unread], i) => ({
    key: `${hostId}|${repo}/${branch}`, hostId, hostName: HOSTS.find((h) => h[0] === hostId)[1], worktreeId: `${repo}/${branch}`,
    name: branch, repo, branch, folder: repo, tab, type, state, since: now - min * M, comment, unread: !!unread,
    status: 'in-progress', task: '', nth: 1, siblings: 1, pos: i, active: i === 1,
  }));
  const [d1, d2] = tiles.filter((t) => t.repo === 'docs').map((t) => t.key);
  let board = { folders: { fdocs: { name: L('Docs', '문서'), keys: [d1, d2] } }, grids: {} };
  let remoteSec = 3, approve = false, say = false, phrases = []; // 허용·거부는 실제처럼 꺼진 채로, 설정에서 켜 볼 수 있다
  const askOf = (t) => (approve && t.state === 'needs_input' && t.repo === 'shop-web' ? { tool: 'Bash', text: 'npx prisma migrate dev --name add_checkout' } : undefined);
  const lim = (win, min, used, inMin, model = '') => ({ win, min, model, used, resetsAt: now + inMin * M });
  const usage = [
    { id: 'claude', at: now, limits: [lim('5h', 300, 64, 95), lim('7d', 10080, 39, 8300)] },
    { id: 'codex', at: now, limits: [lim('5h', 300, 22, 212), lim('7d', 10080, 83, 6700)] },
  ];
  const away = []; // 비운 사이 요약의 재료 (서버의 lib/away.mjs 대신)
  const view = () => {
    const n = (s) => tiles.filter((t) => t.state === s).length;
    return { now: Date.now(), pc: 'demo', remoteSec, approve, say, phrases, board, usage, away,
      hosts: HOSTS.map(([id, name]) => ({ id, name, remote: id !== 'local', up: true, error: '' })),
      tiles: tiles.map((t) => ({ ...t, ask: askOf(t), say: t.state === 'done', agents: [{ type: t.type, state: t.state, since: t.since, task: '' }] })),
      counts: { needs_input: n('needs_input'), error: n('error'), working: n('working'), done: n('done') } };
  };
  // PC 성능: 물을 때마다 조금씩 움직인다
  const G = 2 ** 30, load = { cpu: 28, mem: 52 };
  const PROCS = [['claude', 41, .61], ['node', 28, 1.4], ['Orca', 12, .9], ['codex', 9, .42], ['Google Chrome', 7, 1.8], ['tsserver', 5, .7], ['postgres', 1.2, .2], ['WindowServer', 4, .3]];
  const perf = (top) => {
    load.cpu = Math.max(6, Math.min(80, load.cpu + (Math.random() - .5) * 20)); load.mem = Math.max(48, Math.min(60, load.mem + (Math.random() - .5) * 2));
    return { id: 'demo', cpu: Math.round(load.cpu), cores: 8, mem: { used: load.mem * .16 * G, total: 16 * G }, disk: { used: 372 * G, total: 494 * G },
      others: [{ id: 'mac', name: 'Mac mini', mem: { used: 11.4 * G, total: 16 * G } }, { id: 'gpu', name: 'gpu-box', mem: { used: 24.3 * G, total: 64 * G } }],
      ...(top && { top: PROCS.map(([name, cpu, m], i) => ({ pid: 400 + i, name, cpu: Math.max(0, cpu + (Math.random() - .5) * cpu), mem: m * G })) }) };
  };
  let es = null;
  const push = () => {
    const d = view();
    es?.onmessage?.({ data: JSON.stringify(d) });
    if (parent !== window) parent.postMessage({ agentduck: 'state', tiles: d.tiles }, location.origin);
  };
  const set = (t, state) => {
    const kind = state === 'done' ? 'done' : state === 'working' ? '' : 'stop', i = away.findIndex((e) => e.key === t.key && e.kind === kind);
    if (i >= 0) away.splice(i, 1);
    if (kind) away.push({ key: t.key, kind, at: Date.now(), name: t.name, tab: t.tab, hostId: t.hostId, hostName: t.hostName });
    t.state = state; t.since = Date.now(); t.unread = state === 'done' && !t.active;
  };

  window.EventSource = class { constructor() { es = this; setTimeout(() => { this.onopen?.(); push(); }, 0); } close() {} };
  const real = window.fetch.bind(window);
  window.fetch = async (url, o = {}) => {
    const path = new URL(url, location.href).pathname;
    if (!path.startsWith('/api/')) return real(url, o);
    const b = o.body ? JSON.parse(o.body) : {}, t = tiles.find((x) => x.key === b.key);
    if (path === '/api/focus' && t) { tiles.forEach((x) => { x.active = x === t; }); t.unread = false; }
    if (path === '/api/meta' && t) { if ('comment' in b) t.comment = b.comment; if (b.status) t.status = b.status; }
    if (path === '/api/board') board = b.board;
    if (path === '/api/settings') { if ('approve' in b) approve = b.approve; else if ('say' in b || 'phrases' in b) { say = b.say ?? say; phrases = b.phrases ?? phrases; } else remoteSec = b.remoteSec; }
    if (path === '/api/ask') return new Response(JSON.stringify(t && askOf(t) ? { ...askOf(t), id: 'demo' } : {}), { status: t && askOf(t) ? 200 : 409 });
    if (path === '/api/say' && t) set(t, 'working');
    if (path === '/api/answer' && t) set(t, b.allow ? 'working' : 'done');
    setTimeout(push, 60);
    return new Response(JSON.stringify(path === '/api/state' ? view() : path === '/api/perf' ? perf(url.includes('top=1')) : path === '/api/about' ? { version: '__VERSION__', pc: L('Demo PC', '데모 PC'), orca: '1.4.319' } : path === '/api/update' ? { version: '__VERSION__', latest: '__VERSION__', newer: false } : { ok: true, how: 'switch' }), { headers: { 'content-type': 'application/json' } });
  };

  // 바깥 페이지의 Orca 모형에서 답하면 그 세션이 다시 일한다
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.agentduck !== 'answer') return;
    const t = tiles.find((x) => x.key === e.data.key);
    if (t) { set(t, 'working'); push(); }
  });
  // 5초마다 한 세션이 움직인다. 기다리는 세션은 한 번에 둘까지
  setInterval(() => {
    const pick = (s) => { const l = tiles.filter((t) => t.state === s && !t.active); return l[Math.floor(Math.random() * l.length)]; };
    const waiting = tiles.filter((t) => t.state === 'needs_input').length, working = tiles.filter((t) => t.state === 'working').length;
    if (working < 4) { const t = pick('done') || pick('error'); if (t) set(t, 'working'); }
    else { const t = pick('working'); if (t) set(t, waiting < 2 ? 'needs_input' : 'done'); }
    push();
  }, 5000);
})();
