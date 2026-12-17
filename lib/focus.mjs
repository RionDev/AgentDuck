// 타일을 누르면 이 PC 의 Orca 화면을 그 세션으로 전환한다.
// 빠른 길: 이 PC Orca 앱과 열어 둔 연결(desktopCall, 수 ms). 안 되면 orca CLI (한 번에 0.5초 남짓).
import { orca, raiseOrca, revealOnDesktop, desktopCall } from './orca.mjs';

const splitPane = (paneKey = '') => {
  const i = paneKey.lastIndexOf(':');
  return i < 0 ? null : { tabId: paneKey.slice(0, i), leafId: paneKey.slice(i + 1) };
};

const listTerms = (r, tile) => (Array.isArray(r?.terminals) ? r.terminals.filter((t) => t.worktreeId === tile.worktreeId || !t.worktreeId) : []);
const pickTerm = (terms, pane) => (pane && terms.find((t) => t.tabId === pane.tabId && t.leafId === pane.leafId))
  || terms.find((t) => t.connected) || terms[0];

/**
 * 타일은 에이전트 하나 (agents[0]). 그 에이전트의 paneKey(tabId:leafId) = 터미널의 tabId:leafId.
 * - 원격: paneKey 로 바로 이 PC 앱에 띄운다 (terminal.reveal). 안 되면 terminal switch --environment
 *   (이 경우 원격 서버의 창이 먼저 바뀐다)
 * - 이 PC: terminal.list → terminal.focus
 * - 터미널이 없으면(Chat 세션 등) worktree activate
 */
export async function focusTile(host, tile) {
  const env = host.env;
  const sel = `id:${tile.worktreeId}`;
  const pane = splitPane(tile.agents[0]?.paneKey);

  if (env) {
    if (pane && await revealOnDesktop(env, { worktreeId: tile.worktreeId, ...pane })) return done('reveal');
  } else {
    try {
      const term = pickTerm(listTerms(await desktopCall('terminal.list', { worktree: sel }), tile), pane);
      if (term?.handle) {
        await desktopCall('terminal.focus', { terminal: term.handle, navigation: 'host' });
        return done('switch');
      }
    } catch { /* CLI 로 */ }
  }

  const term = pickTerm(listTerms(await orca(['terminal', 'list', '--worktree', sel], { env }).catch(() => null), tile), pane);
  if (env && term?.tabId && (term.tabId !== pane?.tabId || term.leafId !== pane?.leafId)
    && await revealOnDesktop(env, { worktreeId: tile.worktreeId, tabId: term.tabId, leafId: term.leafId })) return done('reveal');
  if (term?.handle) {
    await orca(['terminal', 'switch', '--terminal', term.handle], { env });
    return done('switch');
  }
  await orca(['worktree', 'activate', '--worktree', sel], { env });
  return done('activate');
}

function done(how) {
  raiseOrca();
  return { ok: true, how };
}

/** Orca worktree 메모·작업 상태 변경 (worktree 단위라 같은 worktree 의 에이전트 타일이 함께 바뀐다) */
export async function setMeta(host, tile, { comment, status }) {
  const args = ['worktree', 'set', '--worktree', `id:${tile.worktreeId}`];
  // `--comment=값` 형태: 빈 값(지우기)과 '-' 로 시작하는 값도 안전하게 전달
  if (typeof comment === 'string') args.push(`--comment=${comment.replace(/[\r\n]+/g, ' ').slice(0, 300)}`);
  if (typeof status === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(status)) args.push('--workspace-status', status);
  if (args.length === 4) return { ok: true };
  await orca(args, { env: host.env });
  return { ok: true };
}
