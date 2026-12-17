// 테스트용 가짜 Orca CLI RuntimeClient (ORCA_CLIENT_JS 로 지정). lib/orca-desktop.cjs 작업자가 불러 쓴다.
// 데이터는 fake-orca.cjs 와 같은 것을 쓴다 (그 스크립트를 실행해 결과를 받음). 호출은 "desktop <method> ..." 로 기록.
// terminal.reveal 은 tabId 가 'mtab' 일 때만 성공 (나머지는 이 PC 앱이 못 띄운 경우를 흉내).
// 창에 떠 있는 세션(window.list)은 처음엔 shop-web 의 두 번째 칸, 이후 focus/reveal 한 곳.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const FAKE = path.join(__dirname, 'fake-orca.cjs');
const log = (s) => process.env.FAKE_ORCA_LOG && fs.appendFileSync(process.env.FAKE_ORCA_LOG, s + '\n');
const cli = (args) => JSON.parse(execFileSync(process.execPath, [FAKE, ...args, '--json'], { env: { ...process.env, FAKE_ORCA_LOG: '' } }));
let shown = { hostId: 'local', worktreeId: 'r2::C:/git/shop-web', tabId: 'tabB', leafId: 'leaf2' };

class RuntimeClient {
  async call(method, p) {
    if (method === 'terminal.reveal') {
      log(`desktop terminal.reveal ${p.worktreeId} ${p.tabId} ${p.leafId} ${p.executionHostId}`);
      const ok = p.tabId === 'mtab';
      if (ok) shown = { hostId: p.executionHostId, worktreeId: p.worktreeId, tabId: p.tabId, leafId: p.leafId };
      return { ok: true, result: { reveal: { ...p, navigated: ok } } };
    }
    if (method === 'worktree.ps') return cli(['worktree', 'ps']);
    if (method === 'window.list') {
      return { ok: true, result: { windows: [{ windowKey: 'main', kind: 'main', view: { activeWorkspace: { hostId: shown.hostId, workspaceKey: shown.worktreeId } } }] } };
    }
    if (method === 'terminal.list') {
      log(`desktop terminal.list ${p.worktree}`);
      const r = cli(['terminal', 'list', ...(p.worktree ? ['--worktree', p.worktree] : [])]);
      if (p.includeVisualLayouts && shown.hostId === 'local') {
        r.result.visualLayouts = [{ worktreeId: shown.worktreeId, root: { type: 'group', activeTabId: shown.tabId,
          tabs: [{ tabId: shown.tabId, activeLeafId: shown.leafId, panes: { type: 'split', children: [] } }] } }];
      }
      return r;
    }
    if (method === 'terminal.focus') {
      log(`desktop terminal.focus ${p.terminal} ${p.navigation}`);
      const t = cli(['terminal', 'list']).result.terminals.find((x) => x.handle === p.terminal);
      if (t) shown = { hostId: 'local', worktreeId: t.worktreeId, tabId: t.tabId, leafId: t.leafId };
      return { ok: true, result: { focus: { handle: p.terminal, navigated: true } } };
    }
    return { ok: false, error: { code: 'unknown_method', message: method } };
  }
}
module.exports = { RuntimeClient };
