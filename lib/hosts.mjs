// 호스트(이 PC + 짝 맺은 원격 Orca) 발견과 폴링. 세션(worktree)을 타일 정보로 바꾼다.
// 에이전트 대화 내용(lastAssistantMessage, prompt, toolInput, preview 등)은 읽어서 버리고 어디에도 남기지 않는다.
// 예외: 보드에서 허용·거부를 켰으면 허락을 기다리는 명령(ask)만.
import { orca, desktopCall } from './orca.mjs';
import { askOf } from './approve.mjs';
import { canSay } from './say.mjs';

const LOCAL_MS = 1000;      // 이 PC: Orca 앱 연결(수 ms)이 되면 1초마다
const LOCAL_CLI_MS = 2000;  // CLI 로 읽을 때는 2초마다 (한 번에 0.5초 남짓)
const ENV_LIST_MS = 60000;
export const PRIORITY = { needs_input: 0, error: 1, working: 2, done: 3, idle: 4 };

const WAIT = ['waiting', 'blocked'];
/** Orca 에이전트 → 보드 상태 */
export function agentState(a) {
  const st = a.mainAgent?.state ?? a.state;
  const asks = typeof a.interactivePrompt === 'string' && /"(questions|approval)"\s*:/.test(a.interactivePrompt);
  // 서브 에이전트가 허락을 기다리면 mainAgent 는 working·done 이고 전체 state 만 waiting 이다 (실측 1.4.318)
  if (WAIT.includes(st) || WAIT.includes(a.state)) return 'needs_input';
  if (st === 'working') return asks ? 'needs_input' : 'working';
  // 메인 에이전트는 턴을 끝냈어도 서브 에이전트나 터미널이 아직 일하는 중이면 작업 중
  // (state 는 에이전트 전체, programStatus 는 Orca 가 터미널에서 관찰한 상태)
  if (a.state === 'working' || a.programStatus?.state === 'working') return 'working';
  if (st === 'done') return a.mainAgent?.outcome === 'failure' ? 'error' : 'done';
  return 'idle';
}

/**
 * 작업 중(working)을 나눈다: 'sub' = 메인은 턴을 끝냈고 서브 에이전트가 일함, 'bg' = 셸·예약만 남음, null = 메인이 일함·모름.
 * Orca 는 예약(cron)이나 백그라운드 셸만 남아도 state 를 working 으로 두고 workingMode: monitoring 을 붙인다 (실측 2026-12-28)
 */
export function workKind(a) {
  if (agentState(a) !== 'working' || a.mainAgent?.state !== 'done') return null;
  if (a.workingMode === 'monitoring') return 'bg';
  return subCount(a) ? 'sub' : null;
}
const subCount = (a) => (Array.isArray(a.subagents) ? a.subagents : []).filter((x) => x?.state === 'working' || x?.state === 'waiting').length;

const DEFAULT_BRANCH = /^(main|master|develop|dev|trunk)$/;
const str = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');

const workOf = (a) => { const work = workKind(a); return work ? { work, ...(work === 'sub' ? { subs: subCount(a) } : {}) } : {}; };

/**
 * worktree ps 한 줄 → 타일 목록 (허용한 필드만 복사).
 * 에이전트 하나당 타일 하나 (한 worktree 에 에이전트가 여럿이면 타일도 여럿). 에이전트가 없으면 worktree 타일 하나.
 */
export function toTiles(host, w, approve = false) {
  const agents = (Array.isArray(w.agents) ? w.agents : []).map((a) => ({
    paneKey: str(a.paneKey),
    type: str(a.agentType, 40) || null,
    state: agentState(a),
    ...workOf(a),
    since: (WAIT.includes(a.state) ? a.stateStartedAt : null) ?? a.mainAgent?.stateStartedAt ?? a.stateStartedAt ?? null,
    task: str(a.taskTitle, 120),
    // 탭 이름: 에이전트 이름(Orca 에서 붙인 것) → 대화 이름(탭에 보이는 이름, 직접 바꾸지 않으면 Claude Code 가 붙임)
    tab: str(a.displayName, 160) || str(a.conversationName, 160),
    // 안 읽음: Orca 가 세션(worktree)을 안 읽음으로 볼 때만. 그 안에서 어느 에이전트인지는 activity.unread 로 가림
    // (activity.unread 만 보면 이미 본 세션도 활동 목록에서 안 지운 항목이 남아 계속 안 읽음으로 나옴)
    unread: !!w.unread && a.activity?.unread !== false,
    command: a.programStatus?.kind === 'permission' && a.toolName === 'Bash', // 알림 문구용 (무슨 명령인지는 넣지 않음)
    ask: approve && agentState(a) === 'needs_input' ? askOf(a) : null,
  })).sort((x, y) => (x.paneKey < y.paneKey ? -1 : x.paneKey > y.paneKey ? 1 : 0)); // 번호가 바뀌지 않게 고정 순서
  const path = str(w.path, 500);
  const folder = path ? path.split(/[\\/]/).filter(Boolean).pop() : '';
  const branch = str(w.branch, 160).replace(/^refs\/heads\//, '');
  const base = {
    hostId: host.id,
    hostName: host.name,
    worktreeId: str(w.worktreeId, 600),
    // main 같은 기본 브랜치 이름은 세션 구분이 안 되니 폴더 이름을 쓴다
    name: [str(w.displayName, 120), branch, folder].find((n) => n && !DEFAULT_BRANCH.test(n))
      || folder || branch || str(w.worktreeId, 60),
    repo: str(w.repo, 120),
    branch,
    folder,
    comment: str(w.comment, 300),
    status: str(w.workspaceStatus, 40),
    unread: !!w.unread,
    siblings: agents.length,
  };
  if (!agents.length) return [{ ...base, key: `${host.id}|${w.worktreeId}`, nth: 0, state: 'idle', since: null, task: '', tab: '', type: null, agents: [] }];
  return agents.map((a, i) => ({
    ...base,
    key: `${host.id}|${w.worktreeId}|${a.paneKey || i}`,
    nth: i + 1,
    state: a.state,
    ...(a.work ? { work: a.work } : {}),
    ...(a.subs ? { subs: a.subs } : {}),
    since: a.since,
    task: a.task,
    tab: a.tab,
    type: a.type,
    unread: a.unread,
    ...(a.ask ? { ask: a.ask } : {}),
    ...(canSay(a) ? { say: true } : {}), // 정해 둔 문구를 보낼 수 있는 상태 (켰는지는 보드가 cfg 로 앎)
    agents: [a],
  }));
}

/**
 * visualLayouts 트리에서 화면에 보이는 터미널 칸들 → Set<paneKey(tabId:leafId)>.
 * 화면 분할(그룹 여러 개)이면 그룹마다 활성 탭, 탭 안 분할이면 그 탭의 칸 모두.
 */
export function visiblePanes(node, out = new Set(), depth = 0) {
  if (!node || typeof node !== 'object' || depth > 16) return out;
  if (Array.isArray(node)) { for (const k of node) visiblePanes(k, out, depth + 1); return out; }
  if (node.type === 'terminal' && node.tabId && node.leafId) { out.add(`${node.tabId}:${node.leafId}`); return out; }
  if (node.activeTabId && Array.isArray(node.tabs)) { // 탭 그룹: 활성 탭만 보인다
    const tab = node.tabs.find((t) => t.tabId === node.activeTabId);
    if (tab) visiblePanes(tab.panes ?? tab, out, depth + 1);
    return out;
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') visiblePanes(v, out, depth + 1);
  return out;
}

/**
 * hosts.start() 후 hosts.tiles() 로 타일 목록, hosts.status() 로 호스트 상태.
 * onChange 는 어떤 호스트든 새 결과가 오면 호출된다.
 */
export function createHosts({ onChange = () => {}, remoteMs = 3000, approve = false } = {}) {
  /** id → { id, name, env, up, error, rows, busy, lastOk } */
  const hosts = new Map([['local', { id: 'local', name: '이 PC', env: null, up: false, error: '', rows: [], busy: null, lastOk: 0 }]]);
  const timers = [];
  let remoteTimer = null;
  let shown = null;     // Orca 창에 지금 떠 있는 세션 { hostId, worktreeId, panes: Set<paneKey>|null(모름) }
  let lastWin = null;   // 마지막으로 앞에 있던 Orca 창 (다른 앱을 보는 동안에는 focused 인 창이 없다)
  let lastFocus = null; // 보드에서 마지막으로 누른 타일 (원격은 Orca 가 어느 창인지 안 알려줘서 이걸로)

  /** 이 PC Orca 창이 지금 보여주는 세션 (Agent.D 로 바꿨든 Orca 에서 직접 바꿨든) */
  async function readShown() {
    try {
      const wl = await desktopCall('window.list', {}, 3000);
      const wins = Array.isArray(wl?.windows) ? wl.windows : [];
      const front = wins.find((w) => w.focused) || wins.find((w) => w.windowKey === lastWin) || wins.find((w) => w.kind === 'main') || wins[0];
      lastWin = front?.windowKey ?? null;
      const aw = front?.view?.activeWorkspace;
      if (!aw?.workspaceKey) { shown = null; return; }
      const hostId = !aw.hostId || aw.hostId === 'local' ? 'local' : String(aw.hostId).replace(/^runtime:/, '');
      let panes = null;
      try {
        // 원격 세션도 executionHostId 를 주면 이 PC 창의 배치를 알려 준다
        const tl = await desktopCall('terminal.list', { worktree: `id:${aw.workspaceKey}`, includeVisualLayouts: true,
          ...(hostId === 'local' ? {} : { executionHostId: aw.hostId }) }, 3000);
        const ls = tl?.visualLayouts || [];
        const layout = ls.find((l) => l.worktreeId === aw.workspaceKey) || (ls.length === 1 ? ls[0] : null);
        if (layout) panes = visiblePanes(layout.root);
      } catch {}
      if (!panes && lastFocus?.hostId === hostId && lastFocus.worktreeId === aw.workspaceKey && lastFocus.paneKey) panes = new Set([lastFocus.paneKey]);
      shown = { hostId, worktreeId: aw.workspaceKey, panes };
    } catch { shown = null; }
  }

  async function pollHost(h) {
    if (h.busy) return h.busy; // 진행 중이면 그 결과를 같이 기다린다
    h.busy = (async () => {
      try {
        let ps = null;
        if (!h.env) { try { ps = await desktopCall('worktree.ps', {}); h.viaCli = false; } catch { h.viaCli = true; } }
        ps ||= await orca(['worktree', 'ps'], { env: h.env, timeout: h.env ? 15000 : 8000 });
        const list = Array.isArray(ps?.worktrees) ? ps.worktrees : [];
        // 원격 행은 그 환경 것만 (이 PC 결과에 원격이 섞여 오면 원격 폴링 쪽에 맡긴다)
        h.rows = list.filter((w) => (h.env ? true : !w.environment || w.environment.id === 'local' || !envIds().has(w.environment.id)))
          .flatMap((w) => toTiles(h, w, approve));
        h.up = true; h.error = ''; h.lastOk = Date.now();
        if (!h.env && !h.viaCli) await readShown();
      } catch (e) {
        h.up = false; h.error = String(e?.message || e).slice(0, 200);
      } finally {
        h.busy = null;
      }
      onChange();
    })();
    return h.busy;
  }

  const envIds = () => new Set([...hosts.values()].filter((h) => h.env).map((h) => h.env));

  async function discover() {
    try {
      const r = await orca(['environment', 'list']);
      const envs = Array.isArray(r?.environments) ? r.environments : [];
      const seen = new Set();
      for (const e of envs) {
        if (typeof e?.id !== 'string') continue;
        seen.add(e.id);
        const name = str(e.name, 60) || e.id.slice(0, 8);
        const h = hosts.get(e.id);
        const runtimeId = str(e.runtimeId, 60); // 같은 PC 의 Agent.D 를 알아보는 데 쓴다 (lib/perf.mjs)
        if (h) Object.assign(h, { name, runtimeId });
        else { hosts.set(e.id, { id: e.id, name, runtimeId, env: e.id, up: false, error: '', rows: [], busy: null, lastOk: 0 }); void pollHost(hosts.get(e.id)); }
      }
      for (const id of [...hosts.keys()]) if (id !== 'local' && !seen.has(id)) hosts.delete(id);
      onChange();
    } catch {
      // 원격 기능이 없는 Orca 버전이거나 Orca 가 꺼져 있음: 이 PC 만 본다
    }
  }

  return {
    start() {
      void discover();
      void pollHost(hosts.get('local'));
      timers.push(setInterval(() => {
        const h = hosts.get('local');
        if (h.viaCli && Date.now() - h.lastTry < LOCAL_CLI_MS - 100) return;
        h.lastTry = Date.now();
        void pollHost(h);
      }, LOCAL_MS));
      // 원격: 간격은 설정에서 바뀔 수 있어 매번 다시 잡는다
      const remoteTick = () => { for (const h of hosts.values()) if (h.env) void pollHost(h); remoteTimer = setTimeout(remoteTick, remoteMs); };
      remoteTimer = setTimeout(remoteTick, remoteMs);
      timers.push(setInterval(discover, ENV_LIST_MS));
    },
    stop() { timers.forEach(clearInterval); clearTimeout(remoteTimer); },
    /** 원격 간격 바꾸기 (다음 차례부터) */
    setRemoteMs(ms) { remoteMs = ms; },
    /** 보드에서 허용·거부 켜고 끄기. 끄면 갖고 있던 명령도 바로 버린다 */
    setApprove(on) { approve = on; if (!on) for (const h of hosts.values()) for (const t of h.rows) { delete t.ask; for (const a of t.agents) a.ask = null; } },
    /** 이 PC 를 즉시 다시 읽고 끝날 때까지 기다린다 */
    pollLocal: () => pollHost(hosts.get('local')),
    /** 호스트 하나를 즉시 다시 읽고 끝날 때까지 기다린다 */
    poll: (id) => (hosts.get(id) ? pollHost(hosts.get(id)) : Promise.resolve()),
    host: (id) => hosts.get(id),
    envs: () => [...hosts.values()].filter((h) => h.env),
    /** 보드에서 타일을 눌러 전환했을 때 (다음 폴링 전에 바로 표시) */
    noteFocus(tile, windowKey = null) {
      if (windowKey) lastWin = windowKey;
      lastFocus = { hostId: tile.hostId, worktreeId: tile.worktreeId, paneKey: tile.agents[0]?.paneKey || null };
      shown = { hostId: tile.hostId, worktreeId: tile.worktreeId, panes: lastFocus.paneKey ? new Set([lastFocus.paneKey]) : null };
      onChange();
    },
    tiles() {
      const out = [];
      for (const h of hosts.values()) for (const t of h.rows) {
        // 지금 Orca 창의 세션. 화면에 보이는 칸(분할이면 여러 개)의 에이전트만. 칸을 모르면 그 세션의 타일 모두
        const active = !!shown && shown.hostId === t.hostId && shown.worktreeId === t.worktreeId
          && (!shown.panes || !t.agents.length || shown.panes.has(t.agents[0].paneKey));
        out.push({ ...t, active, ...(h.up ? {} : { offline: true }) });
      }
      return out;
    },
    status() {
      return [...hosts.values()].map((h) => ({ id: h.id, name: h.name, remote: !!h.env, up: h.up, error: h.error, lastOk: h.lastOk }));
    },
  };
}
