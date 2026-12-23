// Orca 창이 여럿일 때(새 창에서 프로젝트 열기, 탭 떼어 내기): 세션이 든 창을 찾아 앞으로 가져온다.
// terminal.focus·terminal.reveal 은 맞는 창 안에서 세션을 바꾸지만 그 창을 앞으로 가져오지는 않는다(실측 1.4.318).
import { desktopCall } from './orca.mjs';

/** 보드의 hostId(local, 원격 환경 id) → Orca 의 실행 호스트 id */
const execHost = (hostId) => (hostId === 'local' ? 'local' : `runtime:${hostId}`);

/** window.list 결과에서 그 세션이 든 창의 windowKey. groupId 는 그 탭이 든 탭 그룹 */
export function ownerWindow(list, hostId, worktreeId, groupId = null) {
  const tab = groupId && (list?.windows || []).find((w) => (w.claims || []).some((c) => c.kind === 'group' && c.groupId === groupId));
  return tab?.windowKey || list?.ownerByWorkspace?.[`${execHost(hostId)}|${worktreeId}`] || 'main';
}

/** 세션이 든 창을 앞으로. 창이 하나뿐이거나 옛 Orca 면 아무것도 하지 않는다. 돌려주는 값은 그 창의 windowKey (모르면 null) */
export async function raiseWindow(hostId, worktreeId, tabId) {
  try {
    const list = await desktopCall('window.list', {}, 3000);
    if (!(list?.windows?.length > 1)) return null;
    let group = null;
    if (tabId && list.windows.some((w) => w.kind === 'tab')) {
      const all = await desktopCall('session.tabs.listAll', null, 3000).catch(() => null);
      group = (all?.snapshots || []).flatMap((s) => s.tabGroups || []).find((g) => g.tabOrder?.includes(tabId))?.id || null;
    }
    const windowKey = ownerWindow(list, hostId, worktreeId, group);
    await desktopCall('window.focus', { windowKey }, 3000);
    return windowKey;
  } catch { return null; }
}
