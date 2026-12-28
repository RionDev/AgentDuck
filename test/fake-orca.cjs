#!/usr/bin/env node
// 테스트용 가짜 orca CLI. 실제 Orca 없이 서버를 돌려볼 때 ORCA_BIN 으로 지정.
// 출력 형식은 Orca 1.4.310 실측 기준 (worktree ps / terminal list / environment list 등).
// 원격: env-mac(정상), env-dead(응답 실패). 대화 내용 필드에는 SECRET 을 넣어 유출 여부를 검사한다.
const fs = require('fs');
const raw = process.argv.slice(2).filter((x) => x !== '--json');
const opt = (name) => { const i = raw.indexOf(name); return i >= 0 ? raw[i + 1] : null; };
const env = opt('--environment');
const words = [];
for (const x of raw) { if (x.startsWith('--')) break; words.push(x); }
const k = words.slice(0, 2).join(' ');
const now = Date.now();
const STATE = process.env.FAKE_ORCA_STATE;
const meta = STATE && fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
if (process.env.FAKE_ORCA_LOG) fs.appendFileSync(process.env.FAKE_ORCA_LOG, raw.join(' ') + '\n');
const out = (r) => console.log(JSON.stringify({ id: 'x', ok: true, result: r }));
const fail = (code, message) => { console.log(JSON.stringify({ id: 'x', ok: false, error: { code, message } })); process.exit(1); };

const agent = (paneKey, state, extra = {}) => ({
  paneKey, address: 'term_x', orcaSessionId: 'sess', state, agentType: 'claude', stateStartedAt: now - 60000,
  prompt: 'SECRET-PROMPT', lastAssistantMessage: 'SECRET-MESSAGE', toolInput: 'SECRET-TOOL', updatedAt: now,
  ...extra,
});
const wt = (worktreeId, path, branch, agents, extra = {}) => ({
  workspaceKind: 'git', worktreeId, repoId: worktreeId.split('::')[0], hostId: 'local', repo: path.split('/')[2], path, branch,
  displayName: '', workspaceStatus: 'in-progress', comment: meta[worktreeId]?.comment ?? '', unread: false, isActive: false, isPinned: false,
  preview: 'SECRET-PREVIEW', status: 'active', agents, environment: { id: 'local', name: 'local' }, ...extra,
  ...(meta[worktreeId]?.status ? { workspaceStatus: meta[worktreeId].status } : {}),
});

// 권한 요청 대기 (1.4.318 실측 모양). 명령은 허용·거부를 켰을 때만 보드에 나와야 한다
const ASKING = { toolName: 'Bash', programStatus: { state: 'blocked', kind: 'permission', message: 'SECRET-APPROVE' } };
const LOCAL = [
  wt('r1::C:/git/shop-api', 'C:/git/shop-api', 'fix/token-refresh', [agent('tabA:leaf1', 'waiting', ASKING)], { unread: true }),
  wt('r2::C:/git/shop-web', 'C:/git/shop-web', 'feat/checkout', [
    agent('tabB:leaf1', 'working', { conversationName: '로그인 버그', mainAgent: { state: 'working', stateStartedAt: now - 400000 }, activity: { status: 'working', unread: false } }),
    agent('tabC:leaf2', 'done', { activity: { status: 'done', unread: true } })], { unread: true }),
  wt('r3::C:/git/docs', 'C:/git/docs', 'main', []),
  wt('r4::C:/git/infra', 'C:/git/infra', 'chore/k8s', [agent('tabD:l', 'done', { mainAgent: { state: 'done', outcome: 'failure', stateStartedAt: now - 5000 }, activity: { unread: true } })]),
  wt('r5::C:/git/chat', 'C:/git/chat', 'feat/chat-only', [agent('chatX:l', 'working', { taskTitle: '결제 리팩터링' })]),
];
const MAC = [
  wt('m1::/Users/me/git/app', '/Users/me/git/app', 'fix/ios-crash', [agent('mtab:mleaf', 'blocked', ASKING)]),
  wt('m2::/Users/me/git/site', '/Users/me/git/site', 'feat/blog', [agent('mtab2:l', 'working')]),
  // 메인은 끝났고 서브 에이전트만 일함 / 예약·셸만 남음 (1.4.318 실측 모양)
  wt('m3::/Users/me/git/i18n', '/Users/me/git/i18n', 'docs/i18n', [agent('mtab3:l', 'working', { mainAgent: { state: 'done', stateStartedAt: now - 240000 }, subagents: [{ state: 'working', description: 'SECRET-SUB' }, { state: 'working' }, { state: 'done' }] })]),
  wt('m4::/Users/me/git/notes', '/Users/me/git/notes', 'chore/notes', [agent('mtab4:l', 'working', { workingMode: 'monitoring', mainAgent: { state: 'done', stateStartedAt: now - 9e6 }, programStatus: { state: 'done' } })]),
];
const TERMS = {
  local: [
    { handle: 'h1', worktreeId: 'r1::C:/git/shop-api', worktreePath: 'C:/git/shop-api', tabId: 'tabA', leafId: 'leaf1', connected: true },
    { handle: 'h2', worktreeId: 'r2::C:/git/shop-web', worktreePath: 'C:/git/shop-web', tabId: 'tabB', leafId: 'leaf1', connected: true },
    { handle: 'h3', worktreeId: 'r2::C:/git/shop-web', worktreePath: 'C:/git/shop-web', tabId: 'tabC', leafId: 'leaf2', connected: true },
  ],
  'env-mac': [{ handle: 'mh1', worktreeId: 'm1::/Users/me/git/app', worktreePath: '/Users/me/git/app', tabId: 'mtab', leafId: 'mleaf', connected: true }],
};

if (env === 'env-dead') fail('environment_unreachable', 'Old box 에 연결할 수 없습니다');
const rows = env === 'env-mac' ? MAC : LOCAL;
const sel = (opt('--worktree') || '').replace(/^id:/, '');

if (k === 'diagnostics memory') out({ host: { totalMemory: 16e9, memoryUsagePercent: 71 }, worktrees: [{ sessions: [{ sessionId: 'SECRET' }] }] });
else if (k === 'status') out({ app: { running: true }, runtime: { state: 'ready', reachable: true, runtimeId: 'rt-local', appVersion: '1.4.310-fake' } });
else if (k === 'environment list') out({ environments: [{ id: 'env-mac', name: 'Mac mini', runtimeId: 'rt-mac' }, { id: 'env-dead', name: 'Old box' }] });
else if (k === 'worktree ps') out({ worktrees: rows, totalCount: rows.length, truncated: false });
else if (k === 'account list') {
  const lim = (usedPercent, windowMinutes, h) => ({ usedPercent, windowMinutes, resetsAt: now + h * 3600000, resetDescription: 'SECRET-DESC' });
  const meta = { attemptedAccount: { accountId: 'SECRET-ACCOUNT' } };
  out({ claude: { accounts: [{ id: 'SECRET-ACCOUNT', email: 'SECRET@example.com', organizationName: 'SECRET-ORG' }] },
    rateLimits: {
      claude: { provider: 'claude', status: 'ok', session: lim(64.4, 300, 2), weekly: lim(39, 10080, 100), fableWeekly: lim(6, 10080, 100), monthly: null, extraUsage: null, updatedAt: now, error: null, planType: 'SECRET-PLAN', usageMetadata: meta },
      codex: { provider: 'codex', status: 'ok', session: null, weekly: lim(95, 10080, 60), updatedAt: now, error: null },
      grok: { provider: 'grok', status: 'unavailable', session: null, weekly: null, updatedAt: now, error: 'SECRET-ERROR' },
      kimi: { provider: 'kimi', status: 'error', session: null, weekly: null, updatedAt: now, error: 'SECRET-ERROR' },
      claudeTarget: { runtime: 'host' }, grokAuthConfigured: false,
    } });
}
else if (k === 'terminal list') out({ terminals: (TERMS[env || 'local'] || []).filter((t) => !sel || t.worktreeId === sel), truncated: false });
else if (k === 'terminal switch') out({ switched: true });
else if (k === 'worktree activate') out({ activated: true });
else if (k === 'worktree set') {
  const m = (meta[sel] ||= {});
  const c = raw.find((x) => x.startsWith('--comment='));
  if (c !== undefined) m.comment = c.slice('--comment='.length);
  if (opt('--workspace-status')) m.status = opt('--workspace-status');
  if (STATE) fs.writeFileSync(STATE, JSON.stringify(meta));
  out({ worktree: { id: sel } });
}
else fail('unknown_command', `Unknown command: ${k}`); // terminal reveal 등 (1.4.310 에 없음)
