// 실제 Orca 없이 전체 흐름 확인: 가짜 orca CLI 로 서버를 띄우고 API 결과를 검사한다.
// 실행: node test/smoke.mjs   (macOS / Windows / Linux)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(join(tmpdir(), 'agentduck-'));
const PORT = String(17000 + Math.floor(Math.random() * 1000));
const LOG = join(tmp, 'calls.log');
let npmHits = 0, npmBody = JSON.stringify({ version: '999.0.0' });
const npm = http.createServer((q, r) => { npmHits++; r.end(npmBody); });
await new Promise((ok) => npm.listen(0, '127.0.0.1', ok));
const env = {
  AGENTDUCK_NPM_URL: `http://127.0.0.1:${npm.address().port}/`,
  ...process.env, AGENTDUCK_LANG: 'ko', AGENTDUCK_HOME: join(tmp, 'home'), AGENTDUCK_PORT: PORT,
  TAILSCALE_BIN: join(ROOT, 'test', 'fake-tailscale.cjs'),
  ORCA_BIN: join(ROOT, 'test', 'fake-orca.cjs'), ORCA_CLIENT_JS: join(ROOT, 'test', 'fake-orca-client.cjs'), FAKE_ORCA_LOG: LOG, FAKE_ORCA_STATE: join(tmp, 'meta.json'), FAKE_ORCA_WINDOWS: join(tmp, 'windows.json'), FAKE_ORCA_SCREEN: join(tmp, 'screen.json'),
};
const BASE = `http://127.0.0.1:${PORT}`;
const get = async (p) => (await fetch(BASE + p)).json();
const post = (p, body, headers = { 'content-type': 'application/json' }) =>
  fetch(BASE + p, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body ?? {}) });
const calls = () => (existsSync(LOG) ? readFileSync(LOG, 'utf8') : '');
const cfgToken = () => JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8')).token;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let step = '';
const check = (name) => { step = name; };

const server = spawn(process.execPath, [join(ROOT, 'bin', 'agentduck.mjs'), 'serve'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let stderr = '';
server.stderr.on('data', (d) => { stderr += d; });
try {
  check('서버 기동 + 이 PC·원격 타일 수집');
  let s = null;
  for (let i = 0; i < 60; i++) {
    try { s = await get('/api/state'); if (s.tiles.some((t) => t.hostId === 'local') && s.tiles.some((t) => t.hostName === 'Mac mini') && s.hosts.some((h) => h.id === 'env-dead' && h.error)) break; } catch {}
    await sleep(250);
  }
  assert.ok(s, '서버 응답 없음');
  const by = Object.fromEntries(s.tiles.map((t) => [t.worktreeId, t]));

  check('에이전트 하나당 타일 하나');
  const web = s.tiles.filter((t) => t.worktreeId === 'r2::C:/git/shop-web');
  assert.equal(web.length, 2, '에이전트 2개인 세션은 타일 2개');
  assert.deepEqual(web.map((t) => t.state).sort(), ['done', 'working']);
  assert.deepEqual(web.map((t) => `${t.nth}/${t.siblings}`).sort(), ['1/2', '2/2']);
  assert.notEqual(web[0].key, web[1].key);
  assert.equal(s.tiles.filter((t) => t.worktreeId === 'r3::C:/git/docs').length, 1, '에이전트 없는 세션은 타일 1개');

  check('작업 중 나누기: 서브 에이전트·백그라운드');
  const m3 = by['m3::/Users/me/git/i18n'], m4 = by['m4::/Users/me/git/notes'];
  assert.deepEqual([m3.state, m3.work, m3.subs], ['working', 'sub', 2]);
  assert.deepEqual([m4.state, m4.work, m4.subs], ['working', 'bg', undefined]);
  assert.ok(s.tiles.filter((t) => t.state === 'working').length - s.counts.working === 1, '백그라운드는 작업 중 개수에서 뺌');
  assert.ok(web.every((t) => !t.work), '메인이 일하면 그냥 작업 중');

  check('상태 매핑');
  assert.equal(by['r1::C:/git/shop-api'].state, 'needs_input');
  assert.equal(by['r1::C:/git/shop-api'].unread, true);
  // 안 읽음은 에이전트마다: shop-web 은 worktree 가 unread 여도 1번(작업 중)은 아니고 2번(완료)만
  const sw = s.tiles.filter((t) => t.worktreeId === 'r2::C:/git/shop-web').sort((a, b) => a.nth - b.nth);
  assert.deepEqual(sw.map((t) => t.unread), [false, true], '안 읽음은 에이전트 단위');
  assert.deepEqual(sw.map((t) => t.tab), ['로그인 버그', ''], '탭 이름은 에이전트마다 (없으면 빈 값)');
  // 세션은 읽었는데 활동 목록에만 안 읽음이 남은 경우는 안 읽음이 아님
  assert.equal(by['r4::C:/git/infra'].unread, false, 'worktree 를 읽었으면 activity.unread 가 남아도 안 읽음 아님');
  assert.equal(by['r3::C:/git/docs'].state, 'idle');
  assert.equal(by['r4::C:/git/infra'].state, 'error', 'done + outcome failure → 오류');
  assert.equal(by['r5::C:/git/chat'].task, '결제 리팩터링');
  assert.equal(by['r1::C:/git/shop-api'].name, 'fix/token-refresh', 'displayName 이 없으면 브랜치');
  assert.equal(by['r3::C:/git/docs'].name, 'docs', 'main 같은 기본 브랜치면 폴더 이름');

  check('원격 호스트');
  const m1 = by['m1::/Users/me/git/app'];
  assert.equal(m1.hostName, 'Mac mini');
  assert.equal(m1.state, 'needs_input', 'blocked → 입력 대기');
  const dead = s.hosts.find((h) => h.id === 'env-dead');
  assert.equal(dead.up, false, '응답 없는 원격은 끊김 표시');
  assert.equal(s.counts.needs_input, 2);
  assert.equal(s.counts.error, 1);

  check('사용량 한도: 보드가 열려 있을 때만 읽고 계정 정보는 안 보냄');
  assert.deepEqual(s.usage, [], '보드가 열리기 전에는 읽지 않음');
  assert.doesNotMatch(calls(), /accounts\.list/);
  const watch = new AbortController();
  await fetch(BASE + '/api/stream', { signal: watch.signal });
  for (let i = 0; i < 40 && !s.usage.length; i++) { await sleep(150); s = await get('/api/state'); }
  watch.abort();
  assert.deepEqual(s.usage.map((u) => [u.id, u.limits.map((l) => `${l.win}${l.model} ${l.used}`)]),
    [['claude', ['5h 64', '7d 39', '7dFable 6']], ['codex', ['7d 95']], ['kimi', []]], '로그인 안 한 서비스는 빼고, 못 읽은 서비스는 빈 목록');
  assert.deepEqual(Object.keys(s.usage[0].limits[0]).sort(), ['min', 'model', 'resetsAt', 'used', 'win']);
  assert.match(calls(), /accounts\.list \{"refreshUsage":false\}/, 'Orca 가 이미 가진 값을 읽음');
  assert.doesNotMatch(calls(), /accounts\.list \{\}/, '값이 새것이면 서비스에 다시 묻지 않음');

  check('대화 내용·내부 키 비노출');
  const text = JSON.stringify(s);
  assert.ok(!/SECRET/.test(text), '대화 내용 필드가 응답에 있으면 안 됨');
  assert.ok(!/paneKey/.test(text), 'paneKey 는 서버 내부용');

  check('지금 Orca 창에 떠 있는 세션 표시');
  const activeKeys = () => get('/api/state').then((x) => x.tiles.filter((t) => t.active).map((t) => t.key));
  await sleep(1300);
  assert.deepEqual(await activeKeys(), [web.find((t) => t.state === 'done').key],
    '보이는 탭(tabC)의 타일만, 다른 탭의 에이전트는 아님');
  {
    const { visiblePanes } = await import('../lib/hosts.mjs');
    const term = (tab, leaf) => ({ type: 'terminal', tabId: tab, leafId: leaf });
    // 화면 두 칸(그룹 둘) + 왼쪽 탭 안 분할: 보이는 칸 모두, 가려진 탭은 아님
    const root = { type: 'split', children: [
      { type: 'group', activeTabId: 't1', tabs: [
        { tabId: 't1', activeLeafId: 'a', panes: { type: 'split', children: [term('t1', 'a'), term('t1', 'b')] } },
        { tabId: 't2', activeLeafId: 'c', panes: term('t2', 'c') }] },
      { type: 'group', activeTabId: 't3', tabs: [{ tabId: 't3', activeLeafId: 'd', panes: term('t3', 'd') }] }] };
    assert.deepEqual([...visiblePanes(root)].sort(), ['t1:a', 't1:b', 't3:d'], '분할 화면이면 보이는 칸 모두');
    const { agentState } = await import('../lib/hosts.mjs');
    assert.equal(agentState({ state: 'working', mainAgent: { state: 'done' } }), 'working', '메인은 끝났어도 서브 에이전트가 일하면 작업 중');
    assert.equal(agentState({ state: 'done', mainAgent: { state: 'done' }, programStatus: { state: 'working' } }), 'working', '터미널이 일하는 중이면 작업 중');
    for (const main of ['working', 'done']) assert.equal(agentState({ state: 'waiting', mainAgent: { state: main } }), 'needs_input', '서브 에이전트가 허락을 기다려도 입력 대기');
    assert.equal(agentState({ state: 'done', mainAgent: { state: 'waiting' }, programStatus: { state: 'working' } }), 'needs_input', '입력 대기가 먼저');
  }

  check('포커스: 이 PC (paneKey 에 맞는 터미널)');
  let r = await (await post('/api/focus', { key: by['r1::C:/git/shop-api'].key })).json();
  assert.equal(r.how, 'switch');
  assert.match(calls(), /desktop terminal.focus h1 host/, "이 PC 는 열어 둔 연결로 전환");
  assert.ok(!/terminal reveal/.test(calls()), '1.4.310 에 없는 terminal reveal 을 쓰면 안 됨');
  assert.deepEqual(await activeKeys(), [by['r1::C:/git/shop-api'].key], '누른 타일이 바로 보는 중');
  await sleep(1300);
  assert.deepEqual(await activeKeys(), [by['r1::C:/git/shop-api'].key], 'Orca 창 상태를 다시 읽어도 그대로');

  check('포커스: 같은 세션의 두 번째 에이전트');
  const done2 = web.find((t) => t.state === 'done');
  r = await (await post('/api/focus', { key: done2.key })).json();
  assert.equal(r.how, 'switch');
  assert.match(calls(), /desktop terminal.focus h3 host/);

  check('포커스: 원격 → 이 PC 앱에 띄움');
  r = await (await post('/api/focus', { key: m1.key })).json();
  assert.equal(r.how, 'reveal');
  assert.match(calls(), /desktop terminal\.reveal m1::\/Users\/me\/git\/app mtab mleaf runtime:env-mac/);
  assert.ok(!/terminal switch --terminal mh1/.test(calls()), '이 PC 앱에 띄웠으면 원격 창은 건드리지 않음');
  await sleep(1300);
  assert.deepEqual(await activeKeys(), [m1.key], '원격 세션도 보는 중 표시 (어느 칸인지는 마지막으로 누른 타일)');

  check('포커스: 원격, 이 PC 앱이 못 띄우면 원격 쪽으로');
  r = await (await post('/api/focus', { key: by['m2::/Users/me/git/site'].key })).json();
  assert.equal(r.how, 'activate');
  assert.match(calls(), /worktree activate --worktree id:m2::\/Users\/me\/git\/site --environment env-mac/);
  assert.deepEqual(await activeKeys(), [m1.key], '원격 창만 바뀐 경우 이 PC 창 표시는 그대로');

  check('포커스: 터미널 없는 세션 (Chat)');
  r = await (await post('/api/focus', { key: by['r5::C:/git/chat'].key })).json();
  assert.equal(r.how, 'activate');
  assert.match(calls(), /worktree activate --worktree id:r5::C:\/git\/chat/);

  check('포커스: Orca 창이 여럿이면 세션이 든 창을 앞으로');
  {
    const focused = () => (calls().match(/window\.focus .*/g) || []).map((l) => l.split(' ')[1]);
    assert.deepEqual(focused(), [], '창이 하나면 부르지 않음');
    const view = (hostId, k) => ({ activeWorkspace: { hostId, workspaceKey: k } });
    const API = 'r1::C:/git/shop-api', WEB = 'r2::C:/git/shop-web', APP = 'm1::/Users/me/git/app';
    const many = { ownerByWorkspace: { [`local|${API}`]: 'w-proj', [`runtime:env-mac|${APP}`]: 'w-mac' },
      snapshots: [{ tabGroups: [{ id: 'g0', tabOrder: ['tabB'] }, { id: 'g1', tabOrder: ['tabC'] }] }],
      windows: [{ windowKey: 'main', kind: 'main', focused: false, claims: [], view: view('local', WEB) },
        { windowKey: 'w-proj', kind: 'project', focused: false, claims: [{ kind: 'project' }], view: view('local', API) },
        { windowKey: 'w-mac', kind: 'project', focused: false, claims: [{ kind: 'project' }], view: view('runtime:env-mac', APP) },
        { windowKey: 'w-tab', kind: 'tab', focused: false, claims: [{ kind: 'group', groupId: 'g1' }], view: view('local', WEB) }] };
    writeFileSync(env.FAKE_ORCA_WINDOWS, JSON.stringify(many));
    const go = async (key) => { const j = await (await post('/api/focus', { key })).json(); assert.ok(j.ok && !('window' in j)); };
    await go(by[API].key);
    await sleep(1300);
    assert.deepEqual(await activeKeys(), [by[API].key], '새 창의 세션도 보는 중 표시가 남는다');
    await go(m1.key); await go(web.find((t) => t.state === 'done').key); await go(web.find((t) => t.state === 'working').key);
    assert.deepEqual(focused(), ['w-proj', 'w-mac', 'w-tab', 'main'], '프로젝트 창·원격 프로젝트 창·떼어 낸 탭 창·메인 창');
    rmSync(env.FAKE_ORCA_WINDOWS);
  }

  check('정해 둔 문구 보내기: 끝난 세션, 빈 입력창, 저장한 문구만');
  {
    const { inputState, cleanPhrases, tellsDraft } = await import('../lib/say.mjs');
    const L = '─'.repeat(60), cl = (input, ...foot) => ({ source: 'screen', tail: ['⏺ ok', L, input, L, '  status', ...foot] });
    const cx = (input, ...above) => ({ source: 'screen', tail: ['• ok', ...above, input, '  gpt · ~/app'] });
    const is = (type, scr, want, why) => assert.equal(inputState(type, scr), want, why);
    is('claude', cl('❯'), 'ready'); is('claude', cl('❯ Try "fix lint errors"'), 'ready'); is('claude', cl('❯ run the tests'), 'ghost', '흐린 제안');
    is('claude', { ...cl('❯'), draft: 'half' }, 'draft', '쓰다 만 글'); is('claude', cl('❯', '  esc to interrupt'), 'busy', '일하는 중');
    is('claude', cl('! ls'), 'busy', '명령 모드'); is('claude', { ...cl('❯'), source: 'stream' }, 'busy'); is('claude', { source: 'screen', tail: ['$ '] }, 'busy', '셸');
    is('claude', { source: 'screen', tail: [L, ' Do you want to proceed?', ' ❯ 1. Yes', ' esc to cancel'] }, 'busy', '확인 창');
    is('codex', cx('› Ask Codex to do anything'), 'ready'); is('codex', cx('›'), 'ready'); is('codex', cx('› Ask Codex to do anything', '• Working (1s • esc to interrupt)'), 'busy');
    is('codex', { source: 'screen', tail: ['› 1. Yes, proceed (y)', '  2. No', '  3. x'] }, 'busy', '메뉴');
    assert.deepEqual(['1.4.317', '1.4.318', '1.5.0', '2.0.0', '1.3.999', ''].map(tellsDraft), [false, true, true, true, false, false]);
    assert.deepEqual(cleanPhrases([' a ', 'a', 'b']), ['a', 'b']);
    for (const bad of ['a', [''], ['a\nb'], ['\x1b'], [1], ['x'.repeat(201)], Array(13).fill('a')]) assert.equal(cleanPhrases(bad), null);

    const st0 = await get('/api/state'), K = st0.tiles.find((t) => t.worktreeId.startsWith('r2::') && t.state === 'done').key, W = st0.tiles.find((t) => t.worktreeId.startsWith('r2::') && t.state === 'working').key;
    const screen = (o) => writeFileSync(env.FAKE_ORCA_SCREEN, JSON.stringify(o)), sent = () => (calls().match(/terminal\.send .*/g) || []), go = (key, text) => post('/api/say', { key, text });
    assert.equal(st0.say, false, '기본은 꺼짐');
    assert.equal((await go(K, 'go on')).status, 403);
    for (const bad of [{ say: 'yes' }, { phrases: ['a\nb'] }]) assert.equal((await post('/api/settings', bad)).status, 400);
    assert.equal((await post('/api/settings', { say: true, phrases: ['go on', 'commit'] })).status, 200);
    screen({ h3: cl('❯').tail });
    assert.equal((await go(K, 'rm -rf /')).status, 400, '저장한 문구가 아니면 안 보냄');
    assert.equal((await go(W, 'go on')).status, 409, '일하는 세션에는 안 보냄');
    screen({ h3: { tail: cl('❯').tail, draft: 'half' } });
    const dr = await go(K, 'go on'); assert.equal(dr.status, 409); assert.equal((await dr.json()).code, 'draft');
    screen({ h3: ['$ '] }); assert.equal((await go(K, 'go on')).status, 409, '셸에는 안 보냄');
    assert.deepEqual(sent(), []);
    screen({ h3: cl('❯').tail });
    assert.deepEqual((await Promise.all([go(K, 'go on'), go(K, 'go on')])).map((r) => r.status).sort(), [200, 409], '동시에 두 번 눌러도 한 번만');
    assert.deepEqual(sent(), ['terminal.send h3 "go on" local enter']);
    const saved = JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8'));
    assert.deepEqual([saved.say, saved.phrases], [true, ['go on', 'commit']]);
    assert.equal((await post('/api/settings', { say: false })).status, 200);
  }

  check('허용·거부: 확인 창 읽기');
  const B = '─'.repeat(60), D = '╌'.repeat(60), FOOT = [' tab to amend · ctrl+x r to report unwanted prompt · esc to cancel'];
  const bash = (...cmd) => ['❯ run it', B, ' Bash command', ' Say what it does', D, ...cmd.map((c) => ' │ ' + c), D, ' Do you want to proceed?', ' ❯ 1. Yes', '   2. Yes, and switch to auto mode', '   3. No', ...FOOT];
  {
    const { readPrompt } = await import('../lib/approve.mjs');
    const pick = (t) => { const p = readPrompt(t); return p && [p.tool, p.text]; };
    assert.deepEqual(pick(bash('rm -rf dist && \\', '  npm run build')), ['Bash', 'rm -rf dist && \\\n  npm run build'], '여러 줄 명령 전체');
    assert.notEqual(readPrompt(bash('ls a')).id, readPrompt(bash('ls b')).id);
    const file = (head, path) => [B, ' ' + head, ' ' + path, D, '  1 hi', D, ` Do you want to create ${path}?`, ' ❯ 1. Yes', '   2. No', ...FOOT];
    assert.deepEqual(pick(file('Create file', 'src/a.js')), ['Write', 'src/a.js']);
    assert.deepEqual(pick(file('Edit file', '../b.js')), ['Edit', '../b.js']);
    assert.deepEqual(pick([B, ' Fetch · from the web-fetch agent', ' Claude wants to fetch content from example.com', ' url: https://example.com/', ' Do you want to allow Claude to fetch this content?', ' ❯ 1. Yes', '   2. No', ' enter to confirm · esc to cancel']), ['WebFetch', 'https://example.com/']);
    assert.deepEqual(pick(['• Running touch a', '  Would you like to run the following command?', '  Reason: test', '  $ touch a', '› 1. Yes, proceed (y)', '  2. Yes, and don\'t ask again (p)', '  3. No (esc)', '  Press enter to confirm or esc to cancel']), ['Bash', 'touch a'], 'Codex');
    const none = {
      '계획 승인 (1번이 자동 모드)': [B, " Here is Claude's plan:", ' Would you like to proceed?', ' ❯ 1. Yes, and use auto mode', '   2. Yes, manually approve edits', ...FOOT],
      '계획 모드 나가기': [B, ' Exit plan mode?', ' Claude wants to exit plan mode', ' ❯ 1. Yes, and switch to default (ask each time) for this session', '   2. No', ' enter to confirm · esc to cancel'],
      '폴더 신뢰': [B, ' Trust this folder?', ' ❯ No, exit', '   Yes'],
      '질문': [' Ask · Toppings', ' Pick toppings', ' ❯ 1. [ ] Ham', ' 2. [ ] Corn', ' ↑/↓ to navigate · esc to cancel'],
      '선택지가 Yes 인 질문': [B, ' Ask · Deploy', ' Deploy now?', ' ❯ 1. Yes', '   2. No', ' enter to confirm · esc to cancel'],
      '모르는 도구': [B, ' Tool use', '   some-mcp (MCP)', ' Do you want to proceed?', ' ❯ 1. Yes', '   2. No', ...FOOT],
      '이미 답한 창': [...bash('ls'), ...Array(20).fill('output')],
      '위가 잘린 긴 창': bash('ls').slice(5),
      '일부만 보이는 명령': bash('echo a', '… +12 lines'),
      '빈 화면': [],
    };
    for (const [n, t] of Object.entries(none)) assert.equal(readPrompt(t), null, n + ' 에는 답하지 않음');
    const { askOf } = await import('../lib/approve.mjs');
    const ag = (o) => askOf({ agentType: 'claude', toolName: 'Bash', toolInput: 'ls', programStatus: { kind: 'permission' }, ...o });
    for (const o of [{}, { programStatus: undefined }]) assert.deepEqual(ag(o), { tool: 'Bash', text: 'ls' });
    for (const o of [{ toolName: 'ExitPlanMode' }, { toolName: null }, { toolName: 'AskUserQuestion' }, { programStatus: { kind: 'question' } }, { agentType: 'gemini' }, { agentType: 'codex', toolName: 'apply_patch' }]) assert.equal(ag(o), null, JSON.stringify(o));
  }

  check('허용·거부: 켰을 때만, 화면이 그대로일 때만');
  {
    const K = by['r1::C:/git/shop-api'].key, screen = (o) => writeFileSync(env.FAKE_ORCA_SCREEN, JSON.stringify(o));
    const sent = () => (calls().match(/terminal\.send .*/g) || []);
    screen({ h1: bash('npm run deploy'), mh1: bash('git push') });
    assert.equal((await get('/api/state')).approve, false, '기본은 꺼짐');
    assert.equal((await post('/api/ask', { key: K })).status, 403);
    assert.equal((await post('/api/answer', { key: K, id: 'x', allow: true })).status, 403);
    assert.equal((await post('/api/settings', { approve: 'yes' })).status, 400);
    assert.equal((await post('/api/settings', { approve: true })).status, 200);
    let st;
    for (let i = 0; i < 40; i++) { st = await get('/api/state'); if (st.tiles.filter((t) => t.ask).length === 2) break; await sleep(200); }
    assert.deepEqual(st.tiles.filter((t) => t.ask).map((t) => t.worktreeId).sort(), ['m1::/Users/me/git/app', 'r1::C:/git/shop-api'], '허락을 기다리는 타일에만');
    assert.ok(!/SECRET-(PROMPT|MESSAGE|PREVIEW|APPROVE)|paneKey/.test(JSON.stringify(st)), '켜도 명령 말고는 안 보냄');
    assert.equal(st.remoteSec, 3, '다른 설정은 그대로');
    const ask = await (await post('/api/ask', { key: K })).json();
    assert.deepEqual([ask.tool, ask.text], ['Bash', 'npm run deploy'], '화면에서 읽은 명령');
    screen({ h1: bash('rm -rf /'), mh1: bash('git push') });
    assert.equal((await post('/api/answer', { key: K, id: ask.id, allow: true })).status, 409, '그 사이 다른 요청이 뜨면 안 보냄');
    screen({ h1: ['$ '], mh1: bash('git push') });
    assert.equal((await post('/api/answer', { key: K, id: ask.id, allow: true })).status, 409, '요청이 없어졌으면 안 보냄');
    assert.ok(!sent().some((l) => /h1 /.test(l)));
    screen({ h1: bash('npm run deploy'), mh1: bash('git push') });
    assert.equal((await post('/api/answer', { key: K, id: ask.id })).status, 400, '허용인지 거부인지 없으면 안 보냄');
    assert.equal((await post('/api/answer', { key: K, id: ask.id, allow: true })).status, 200);
    const two = await Promise.all([1, 2].map(() => post('/api/answer', { key: K, id: ask.id, allow: false }).then((x) => x.status)));
    assert.deepEqual(two.sort(), [200, 409], '동시에 두 번 눌러도 한 번만');
    const M = by['m1::/Users/me/git/app'].key, ma = await (await post('/api/ask', { key: M })).json();
    assert.equal(ma.text, 'git push');
    assert.equal((await post('/api/answer', { key: M, id: ma.id, allow: true })).status, 200);
    assert.deepEqual(sent().filter((l) => /h1 /.test(l)), ['terminal.send h1 "1" local', 'terminal.send h1 "\\u001b" local', 'terminal.send mh1 "1" env-mac'], '허용은 1, 거부는 Esc, 원격은 그 PC 로');
    assert.equal((await post('/api/ask', { key: by['r5::C:/git/chat'].key })).status, 409, '기다리는 요청이 없는 세션');
    assert.equal(JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8')).approve, true, '설정 파일에 저장');
    assert.equal((await post('/api/settings', { approve: false })).status, 200);
    assert.ok(!(await get('/api/state')).tiles.some((t) => t.ask), '끄면 바로 명령이 사라짐');
  }

  check('메모·작업 상태 변경 → Orca 반영');
  const res = await post('/api/meta', { key: by['r2::C:/git/shop-web'].key, comment: '3/5 · 테스트 작성 중', status: 'in-review' });
  assert.equal(res.status, 200);
  assert.match(calls(), /worktree set --worktree id:r2::C:\/git\/shop-web --comment=3\/5 · 테스트 작성 중 --workspace-status in-review/);
  // 다음 폴링 결과를 기다림 (바로 읽으면 이전 폴링 값일 수 있음)
  let w2;
  for (let i = 0; i < 30; i++) {
    s = await get('/api/state');
    w2 = s.tiles.find((t) => t.worktreeId === 'r2::C:/git/shop-web');
    if (w2.comment) break;
    await sleep(200);
  }
  assert.equal(w2.comment, '3/5 · 테스트 작성 중');
  assert.equal(w2.status, 'in-review');

  check('타일 자리 저장');
  const order = s.tiles.map((t) => t.key).reverse();
  assert.equal((await post('/api/layout', { order })).status, 200);
  s = await get('/api/state');
  assert.deepEqual(s.tiles.map((t) => t.key), order);
  const saved = JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8'));
  assert.equal(saved.order[0], order[0]);
  assert.equal(saved.port, 7878, '환경변수 포트는 설정 파일에 쓰지 않음');

  check('보드 배치(빈칸 자리·폴더) 저장');
  const k1 = by['r1::C:/git/shop-api'].key, k4 = by['r4::C:/git/infra'].key;
  const boardIn = {
    folders: { fwork: { name: '회사\n일', keys: [k1, k4, k1] }, 'bad id!': { name: 'x', keys: [] } },
    grids: { '4x2': { top: { 'f:fwork': 0, [by['m1::/Users/me/git/app'].key]: 9, bad: -1 }, inner: { fwork: { [k1]: 0, [k4]: 3 }, nope: { [k1]: 0 } } }, '../x': { top: {} } },
  };
  check('원격 갱신 간격 설정');
  assert.equal((await get('/api/state')).remoteSec, 3, '기본 3초');
  assert.equal((await post('/api/settings', { remoteSec: 5 })).status, 200);
  assert.equal((await get('/api/state')).remoteSec, 5);
  assert.equal((await post('/api/settings', { remoteSec: 1 })).status, 400, '2초보다 짧게는 안 됨');
  assert.equal((await post('/api/settings', { remoteSec: '3' })).status, 400);
  assert.equal((await post('/api/board', { board: boardIn })).status, 200);
  const bd = (await get('/api/state')).board;
  assert.deepEqual(bd.folders, { fwork: { name: '회사 일', keys: [k1, k4] } }, '잘못된 폴더 id 는 버리고 중복 키 제거');
  assert.deepEqual(Object.keys(bd.grids), ['4x2'], '잘못된 배열 이름은 버림');
  assert.equal(bd.grids['4x2'].top[by['m1::/Users/me/git/app'].key], 9, '빈칸을 건너뛴 자리(9)도 그대로');
  assert.equal(bd.grids['4x2'].top.bad, undefined, '음수 칸은 버림');
  assert.deepEqual(Object.keys(bd.grids['4x2'].inner), ['fwork'], '없는 폴더의 안쪽 배치는 버림');
  assert.deepEqual(JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8')).board, bd, '설정 파일에 저장');

  check('플러그인 ping');
  r = await (await post('/api/ping', {})).json();
  assert.equal(r.needs_input, 2);

  check('보안');
  assert.equal((await post('/api/ping', '{}', { 'content-type': 'text/plain' })).status, 415, 'JSON 이 아닌 POST 거부');
  assert.equal((await post('/api/ping', {}, { 'content-type': 'application/json', origin: 'http://evil.example' })).status, 401, '다른 출처는 이 PC 에서 와도 토큰 필요');
  assert.equal((await post('/api/ping', {}, { 'content-type': 'application/json', origin: BASE })).status, 200, '같은 출처 허용');
  assert.equal((await fetch(BASE + '/api/focus')).status, 405);
  assert.equal((await fetch(BASE + '/api/state', { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 401, '프록시 경유 요청은 토큰 필요');
  const token = JSON.parse(readFileSync(join(tmp, 'home', 'config.json'), 'utf8')).token;

  check('다른 PC 의 보드 (다른 출처 + 토큰)');
  const OTHER = 'https://other-pc.example.ts.net';
  let x = await fetch(BASE + '/api/state', { headers: { origin: OTHER } });
  assert.equal(x.status, 401, '다른 출처 GET 도 토큰 필요');
  assert.deepEqual(await x.json(), { error: 'bad key' }, '토큰이 없으면 오류만 (보드가 토큰 오류를 알릴 수 있게 읽을 수는 있음)');
  x = await fetch(BASE + '/api/state?k=' + token, { headers: { origin: OTHER } });
  assert.equal(x.status, 200);
  assert.equal(x.headers.get('access-control-allow-origin'), OTHER, '토큰이 맞으면 그 출처가 읽을 수 있음');
  assert.equal(typeof (await x.json()).pc, 'string', 'PC 이름 (목록 기본 이름)');
  x = await fetch(BASE + '/api/focus', { method: 'OPTIONS', headers: { origin: OTHER, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,x-agentd-key' } });
  assert.equal(x.status, 204, '사전 확인 요청');
  assert.equal(x.headers.get('access-control-allow-origin'), OTHER);
  assert.match(x.headers.get('access-control-allow-headers'), /x-agentd-key/);
  assert.equal((await fetch(BASE + '/api/focus', { method: 'OPTIONS' })).status, 405, '같은 출처엔 사전 확인 없음');
  x = await post('/api/ping', {}, { 'content-type': 'application/json', origin: OTHER, 'x-agentd-key': token });
  assert.equal(x.status, 200, '토큰이 맞는 다른 출처 POST 허용');
  assert.equal(x.headers.get('access-control-allow-origin'), OTHER);
  x = await fetch(BASE + '/api/stream?k=' + token, { headers: { origin: OTHER } });
  assert.equal(x.headers.get('access-control-allow-origin'), OTHER, '실시간 연결(SSE)도 다른 출처에서');
  await x.body.cancel();
  assert.equal((await post('/api/quit', {}, { 'content-type': 'application/json', origin: OTHER, 'x-agentd-key': token })).status, 403, '다른 출처 보드는 서버를 못 끔');
  assert.equal((await fetch(BASE + '/api/state?k=' + token, { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 200, '토큰이 있으면 허용');
  const startUrl = async (q) => (await (await fetch(BASE + '/manifest.webmanifest' + q)).json()).start_url;
  assert.equal(await startUrl('?k=' + token), '/?k=' + token, '맞는 토큰이면 홈 화면 시작 주소에 토큰');
  assert.equal(await startUrl('?k=wrong'), undefined, '틀린 토큰이면 start_url 없음 (지금 주소가 시작 주소)');
  assert.equal(await startUrl(''), undefined, '토큰 없으면 start_url 없음');
  assert.match(await (await fetch(BASE + '/?k=' + token)).text(), new RegExp('manifest\\.webmanifest\\?k=' + token), 'HTML 의 manifest 주소에 토큰');
  assert.doesNotMatch(await (await fetch(BASE + '/?k=wrong')).text(), /href="\/manifest\.webmanifest\?k=/, '틀린 토큰은 HTML 에 안 넣음');
  assert.equal((await post('/api/layout', 'x'.repeat(1.2e6))).status, 413, '큰 본문 거부');
  assert.equal((await post('/api/focus', { key: 'nope' })).status, 404);

  check('화면 문구: 언어마다 같은 키, 보드에 문구표 밖 한국어 없음');
  {
    const w = {}, src = readFileSync(join(ROOT, 'public', 'lang.js'), 'utf8'), html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
    new Function('window', 'navigator', 'document', 'localStorage', src)(w, { languages: ['fr-FR', 'ko-KR'] }, { documentElement: {} }, { getItem: () => null });
    assert.equal(w.I18N.lang, 'ko', '브라우저 언어 중 지원하는 첫 언어');
    const { en, ...rest } = w.I18N.LANGS;
    for (const [l, d] of Object.entries(rest)) assert.deepEqual(Object.keys(d).sort(), Object.keys(en).sort(), `${l} 문구 키가 영어와 같아야 함`);
    const aboutJs = readFileSync(join(ROOT, 'public', 'about.js'), 'utf8');
    for (const [, k] of aboutJs.matchAll(/'(ab[A-Z]\w+)'/g)) assert.ok(k in en || html.includes(`id="${k}"`), `about.js 문구 ${k}`);
    const awayJs = readFileSync(join(ROOT, 'public', 'away.js'), 'utf8');
    for (const [, k] of awayJs.matchAll(/'(aw[A-Z]\w+)'/g)) assert.ok(k in en || html.includes(`id="${k}"`), `away.js 문구 ${k}`);
    const perfJs = readFileSync(join(ROOT, 'public', 'perf.js'), 'utf8');
    for (const [, k] of perfJs.matchAll(/'(pf[A-Z]\w+)'/g)) assert.ok(k in en || html.includes(`id="${k}"`), `perf.js 문구 ${k}`);
    const used = [...html.matchAll(/\bT\('(\w+)'|data-th?="(\w+)"/g)].map((m) => m[1] || m[2])
      .concat([...html.matchAll(/data-ta="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((p) => p.split(':')[1])));
    assert.ok(used.length > 100);
    assert.deepEqual(used.filter((k) => !(k in en)), [], '보드가 쓰는 문구는 모두 문구표에');
    const code = html.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    assert.doesNotMatch(code, /[가-힣]/, '화면 문구는 public/lang.js 에');
  }

  check('PC 성능: 토큰이 있어야 하고, 이 PC 값과 원격 메모리, 프로세스는 이름만');
  {
    assert.equal((await fetch(BASE + '/api/perf', { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 401);
    let p = await get('/api/perf');
    for (let i = 0; i < 40 && !p.others.length; i++) { await new Promise((r) => setTimeout(r, 250)); p = await get('/api/perf'); }
    assert.ok(p.cpu >= 0 && p.cpu <= 100 && p.cores > 0, JSON.stringify(p));
    assert.ok(p.mem.used > 0 && p.mem.used < p.mem.total, JSON.stringify(p.mem));
    assert.ok(p.disk.used > 0 && p.disk.used <= p.disk.total, JSON.stringify(p.disk));
    assert.equal(p.id, 'rt-local', '같은 PC 를 알아보는 id');
    assert.deepEqual(p.others, [{ id: 'rt-mac', name: 'Mac mini', mem: { used: 11360000000, total: 16e9 } }], '연결 안 되는 원격은 빠짐');
    assert.equal(p.top, undefined, '목록은 물을 때만');
    const { top } = await get('/api/perf?top=1');
    assert.ok(top.length > 5, `프로세스 ${top.length}개`);
    for (const x of top) { assert.deepEqual(Object.keys(x).sort(), ['cpu', 'mem', 'name', 'pid']); assert.ok(x.name && x.pid > 0 && x.cpu >= 0 && x.mem >= 0, JSON.stringify(x)); }
    assert.ok(top.some((x) => /node/i.test(x.name)) || top.some((x) => x.mem > 1e7), '메모리 값이 있어야 함');
  }

  check('알림 등록: 토큰이 있어야 하고, 푸시 서버 주소만 받고, 목록·키는 안 내줌');
  {
    const { key } = await get('/api/push');
    assert.equal(Buffer.from(key, 'base64url').length, 65);
    assert.equal((await fetch(BASE + '/api/push', { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 401);
    const sub = (endpoint) => ({ id: 'device-01', sub: { endpoint, keys: { p256dh: key, auth: Buffer.alloc(16, 1).toString('base64url') } }, opts: {} });
    for (const u of ['http://web.push.apple.com/x', 'https://127.0.0.1/x', 'https://evil.example/x', 'https://push.apple.com.evil.example/x', 'https://web.push.apple.com:8443/x']) assert.equal((await post('/api/push', sub(u))).status, 400, u);
    assert.equal((await post('/api/push/test', { id: 'device-01' })).status, 404);
    assert.equal((await (await post('/api/push/seen', { id: 'device-01', visible: true })).json()).known, false);
    assert.equal((await post('/api/push', sub('https://web.push.apple.com/x'))).status, 200);
    assert.equal((await (await post('/api/push/seen', { id: 'device-01', visible: true })).json()).known, true);
    assert.equal((await post('/api/push/off', { id: 'device-01' })).status, 200);
    assert.deepEqual(JSON.parse(readFileSync(join(tmp, 'home', 'push.json'), 'utf8')).subs, []);
    assert.doesNotMatch(await (await fetch(BASE + '/api/state')).text(), /push\.apple|"command"/);
  }

  check('다른 기기 연결 주소: 이 PC 에서만');
  {
    const r = await fetch(BASE + '/api/connect'); const c = await r.json();
    assert.equal(r.status, 200);
    assert.deepEqual(c.https, [`https://desk.example.ts.net:8443/?k=${cfgToken()}`], '이 포트로 이어지는 serve 주소만');
    assert.equal(c.serve, `tailscale serve --bg --https=8443 ${PORT}`, '443 을 다른 프로그램이 쓰면 덮어쓰지 않는 명령');
    assert.ok([...c.lan, ...c.tailnet].every((u) => u.startsWith('http://') && u.endsWith('/?k=' + cfgToken())));
    assert.equal((await fetch(BASE + '/api/connect?k=' + cfgToken(), { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 403, '원격에는 토큰이 있어도 안 줌');
    assert.equal((await fetch(BASE + '/api/connect?k=' + cfgToken(), { headers: { origin: 'http://evil.example' } })).status, 403, '다른 출처에는 안 줌');
    const rebind = await new Promise((ok, bad) => http.get({ host: '127.0.0.1', port: PORT, path: '/api/connect', headers: { host: 'evil.example' } }, (x) => { x.resume(); ok(x.statusCode); }).on('error', bad));
    assert.equal(rebind, 403, '다른 이름으로 온 요청에는 안 줌 (DNS 리바인딩)');
  }

  check('테마: 모든 색이 있고 작은 글자가 읽힘');
  {
    const ds = {}, w = {}, el = { dataset: ds, classList: { toggle() {} } };
    new Function('window', 'document', 'localStorage', readFileSync(join(ROOT, 'public', 'themes.js'), 'utf8'))(w,
      { documentElement: el, createElement: () => ({}), head: { append() {} }, querySelector: () => null }, { getItem: (k) => (k === 'theme' ? 'nope' : null) });
    assert.equal(ds.theme, 'agentd', '모르는 테마면 기본');
    const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const cr = (a, b) => { const [x, y] = [lum(a) + 0.05, lum(b) + 0.05]; return Math.max(x, y) / Math.min(x, y); };
    assert.equal(w.THEMES.LIST.length, 12);
    for (const { id, c } of w.THEMES.LIST.slice(1)) {
      assert.equal(Object.values(c).filter((v) => /^#[0-9a-f]{6}$/.test(v)).length, 19, id + ' 색 19개');
      for (const k of ['text', 'dim', 'mute', 'need', 'err', 'work', 'done']) assert.ok(cr(c[k], c.key) >= 4.5, `${id} ${k} 대비 ${cr(c[k], c.key).toFixed(1)}`);
    }
  }

  check('정보 탭: 버전과 업데이트 확인');
  {
    const v = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
    const a = await (await fetch(BASE + '/api/about')).json();
    assert.equal(a.version, v); assert.ok(a.pc); assert.match(a.orca, /^1\.4\.3/);
    assert.equal((await fetch(BASE + '/api/about', { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 401);
    assert.equal(npmHits, 0, '버튼을 누르기 전에는 npm 에 묻지 않음');
    assert.deepEqual(await (await post('/api/update', {})).json(), { version: v, latest: '999.0.0', newer: true });
    npmBody = JSON.stringify({ version: v }); assert.equal((await (await post('/api/update', {})).json()).newer, false);
    npmBody = '<html>'; assert.equal((await post('/api/update', {})).status, 502);
    assert.equal(npmHits, 3);
    const { newer } = await import('../lib/about.mjs');
    assert.ok(newer('1.10.0', '1.9.9')); assert.ok(!newer('1.0.0', '1.0.1')); assert.ok(!newer('1.0.0-beta', '0.9.0'));
  }

  check('정적 파일');
  assert.match((await (await fetch(BASE + '/api/ver')).json()).ver, /^[0-9a-f]{12}$/, '떠 있던 보드가 업데이트를 알아챌 지문');
  assert.equal((await fetch(BASE + '/api/ver', { headers: { 'x-forwarded-for': '100.64.0.9' } })).status, 401);
  for (const f of ['themes.js', 'qr.js', 'usage.js', 'alerts.js', 'away.js', 'perf.js', 'about.js', 'sw.js']) assert.match((await fetch(`${BASE}/${f}`)).headers.get('content-type'), /javascript/);
  assert.match((await fetch(BASE + '/lang.js')).headers.get('content-type'), /javascript/);
  assert.equal((await fetch(BASE + '/icon.png')).headers.get('content-type'), 'image/png');
  assert.equal((await fetch(BASE + '/icon.svg')).headers.get('content-type'), 'image/svg+xml');
  assert.match(await (await fetch(BASE + '/')).text(), /Agent\.D/);

  check('start / stop / restart 명령');
  assert.equal((await post('/api/quit', {}, { 'content-type': 'application/json', 'x-forwarded-for': '100.64.0.9', 'x-agentd-key': token })).status, 403, '원격에서는 토큰이 있어도 못 끔');
  const cli = (c, more = {}) => new Promise((ok) => {
    const p = spawn(process.execPath, [join(ROOT, 'bin', 'agentduck.mjs'), c], { env: { ...env, ...more }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('exit', (code) => ok({ code, out }));
  });
  const up = async () => { try { return (await fetch(BASE + '/api/state')).ok; } catch { return false; } };
  let c = await cli('stop');
  assert.equal(c.code, 0, 'stop: ' + c.out);
  assert.equal(await up(), false, 'stop 뒤 서버 꺼짐');
  c = await cli('restart');
  assert.equal(c.code, 0, 'restart: ' + c.out);
  assert.equal(await up(), true, 'restart 뒤 서버 켜짐');
  c = await cli('stop');
  assert.equal(c.code, 0, '다시 stop: ' + c.out);
  assert.equal(await up(), false, '백그라운드 서버도 꺼짐');
  c = await cli('start');
  assert.equal(c.code, 0, 'start: ' + c.out);
  assert.match(c.out, /백그라운드/, 'start 는 주소를 알려 줌');
  assert.equal(await up(), true, 'start 뒤 서버 켜짐 (명령은 끝남)');
  c = await cli('stop');
  assert.equal(c.code, 0, 'start 뒤 stop: ' + c.out);
  assert.match((await cli('stop')).out, /꺼져 있습니다/, '이미 꺼졌으면 알림');
  for (const c of ['help', 'stop', 'doctor']) assert.doesNotMatch((await cli(c, { AGENTDUCK_LANG: 'en' })).out.replace('Old box 에 연결할 수 없습니다', ''), /[가-힣]/, `영어면 ${c} 에 한국어 없음`);
  const pj = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8')), man = pj('orca-plugin/orca-plugin.json');
  assert.equal(man.version, pj('package.json').version, '플러그인과 패키지 버전이 같음');
  for (const i of [man.icon, man.cover.path, ...man.screenshots.map((x) => x.path)]) assert.ok(existsSync(join(ROOT, 'orca-plugin', i)), `플러그인 그림 ${i}`);
  // 백그라운드 서버는 언제 켜지고 꺼졌는지 로그에 남긴다 (Windows 는 WMI 로 띄운 serve --log)
  const slog = readFileSync(join(tmp, 'home', 'server.log'), 'utf8');
  assert.match(slog, /\] start pid=\d+/, '로그에 시작 기록');
  assert.match(slog, /\] exit code=0/, '로그에 종료 기록');
  if (process.platform === 'win32') assert.match(slog, /args=serve --log/, 'Windows 백그라운드는 WMI 로 띄운 serve --log (터미널과 떨어짐)');

  console.log('smoke OK', s.counts, `hosts=${s.hosts.map((h) => `${h.name}:${h.up ? 'up' : 'down'}`).join(',')}`);
} catch (e) {
  console.error(`실패 단계: ${step}`);
  if (stderr) console.error('서버 stderr:\n' + stderr);
  throw e;
} finally {
  server.kill(); npm.close();
  await sleep(200);
  rmSync(tmp, { recursive: true, force: true });
}
