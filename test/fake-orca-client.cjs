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
let shown = { hostId: 'local', worktreeId: 'r2::C:/git/shop-web', tabId: 'tabC', leafId: 'leaf2' };

// 터미널 화면: FAKE_ORCA_SCREEN 파일의 { 핸들: [줄...] }
const screens = () => { try { return JSON.parse(fs.readFileSync(process.env.FAKE_ORCA_SCREEN, 'utf8')); } catch { return {}; } };

class RuntimeClient {
  constructor(dir, timeout, pairing, env) { this.env = env; }
  async call(method, p) {
    if (method === 'terminal.read') return { ok: true, result: { terminal: { handle: p.terminal, source: p.screen ? 'screen' : 'stream', tail: [].concat(screens()[p.terminal]?.tail ?? screens()[p.terminal] ?? []), ...(screens()[p.terminal]?.draft && { draft: screens()[p.terminal].draft }) } } };
    if (method === 'status.get') return { ok: true, result: { appVersion: '1.4.318' } };
    if (method === 'terminal.send') {
      log(`desktop terminal.send ${p.terminal} ${JSON.stringify(p.text)} ${this.env || 'local'}${p.enter ? ' enter' : ''}`);
      return { ok: true, result: { send: { handle: p.terminal, accepted: true, bytesWritten: 1 } } };
    }
    if (method === 'terminal.list' && this.env) return cli(['terminal', 'list', '--worktree', p.worktree, '--environment', this.env]);
    if (method === 'terminal.reveal') {
      log(`desktop terminal.reveal ${p.worktreeId} ${p.tabId} ${p.leafId} ${p.executionHostId}`);
      const ok = p.tabId === 'mtab';
      if (ok) shown = { hostId: p.executionHostId, worktreeId: p.worktreeId, tabId: p.tabId, leafId: p.leafId };
      return { ok: true, result: { reveal: { ...p, navigated: ok } } };
    }
    if (method === 'accounts.list') { log(`desktop accounts.list ${JSON.stringify(p)}`); return cli(['account', 'list']); }
    if (method === 'worktree.ps') return cli(['worktree', 'ps']);
    let many = null; try { many = JSON.parse(fs.readFileSync(process.env.FAKE_ORCA_WINDOWS, 'utf8')); } catch {}
    if (method === 'window.focus') { log(`desktop window.focus ${p.windowKey}`); return { ok: true, result: { focused: true } }; }
    if (method === 'session.tabs.listAll' && many) return { ok: true, result: { snapshots: many.snapshots || [] } };
    if (method === 'window.list' && many) return { ok: true, result: many };
    if (method === 'window.list') {
      return { ok: true, result: { windows: [{ windowKey: 'main', kind: 'main', view: { activeWorkspace: { hostId: shown.hostId, workspaceKey: shown.worktreeId } } }] } };
    }
    if (method === 'terminal.list') {
      log(`desktop terminal.list ${p.worktree}`);
      const r = cli(['terminal', 'list', ...(p.worktree ? ['--worktree', p.worktree] : [])]);
      if (p.includeVisualLayouts && shown.hostId === 'local') {
        // 실제 Orca 형식: 탭 그룹 → 탭마다 panes(터미널 하나 또는 분할). 같은 탭의 칸들은 화면 분할이라 함께 보인다
        const terms = r.result.terminals.filter((t) => t.worktreeId === shown.worktreeId);
        const tabIds = [...new Set(terms.map((t) => t.tabId))];
        const node = (t) => ({ type: 'terminal', handle: t.handle, tabId: t.tabId, leafId: t.leafId, connected: true });
        r.result.visualLayouts = [{ worktreeId: shown.worktreeId, root: { type: 'group', activeTabId: shown.tabId,
          tabs: tabIds.map((id) => { const ts = terms.filter((t) => t.tabId === id);
            return { tabId: id, activeLeafId: id === shown.tabId ? shown.leafId : ts[0].leafId,
              panes: ts.length === 1 ? node(ts[0]) : { type: 'split', direction: 'horizontal', children: ts.map(node) } }; }) } }];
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
