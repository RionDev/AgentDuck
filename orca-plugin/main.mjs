// Agent.D 플러그인: 에이전트 상태가 바뀌면 보드 서버에 즉시 다시 읽기를 요청하고,
// Orca 상태 표시줄에 기다리는 세션 수를 보여준다.
// 서버가 없어도 Orca 동작에는 영향이 없다 (보드는 2초 폴링으로도 갱신됨).
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DATA_DIR = process.env.AGENTDUCK_HOME || (process.platform === 'win32'
  ? join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'agentduck')
  : join(homedir(), '.agentduck'));

// 플러그인은 이 폴더만 설치되므로 lib/lang.mjs 를 못 쓴다
const KO = /^ko/i.test(process.env.AGENTDUCK_LANG || process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || '');
const L = (en, ko) => (KO ? ko : en);

async function base() {
  try { return `http://127.0.0.1:${JSON.parse(await readFile(join(DATA_DIR, 'config.json'), 'utf8')).port || 7878}`; }
  catch { return 'http://127.0.0.1:7878'; }
}

export default async function activate(orca) {
  const canItem = orca.host?.has?.('statusBar.update') === true;
  let shown = '';
  let timer = null;

  async function refresh() {
    const url = await base();
    try {
      // ping 은 서버가 이 PC 를 다시 읽은 뒤 개수를 돌려준다
      const r = await fetch(url + '/api/ping', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const c = await r.json();
      const n = (c.needs_input || 0) + (c.error || 0);
      setItem(n > 0
        ? { text: L(`${n} waiting`, `${n} 대기`), tone: 'warning', icon: 'bell', tooltip: L(`Agent.D: ${n} ${n === 1 ? 'session is' : 'sessions are'} waiting for you`, `Agent.D: ${n}개 세션이 기다리는 중`) }
        : { text: 'Agent.D', tone: 'neutral', icon: 'link', tooltip: 'Agent.D' });
      return c;
    } catch {
      setItem({ text: L('Agent.D off', 'Agent.D 꺼짐'), tone: 'warning', icon: 'link', tooltip: L('The board is not running. Click for how to start it', '보드가 꺼져 있음. 누르면 켜는 방법을 보여 줌') });
      return null;
    }
  }
  function setItem(item) {
    if (!canItem) return;
    const sig = JSON.stringify(item);
    if (sig === shown) return;
    shown = sig;
    orca.host.call('statusBar.update', { id: 'agentduck', ...item }).catch(() => { shown = ''; });
  }

  // 같은 전이가 2~3번 연달아 오므로 짧게 묶어서 한 번만 보낸다
  orca.events.on('agent.status.changed', () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  });

  orca.commands.register('agentduck.status', async () => {
    const c = await refresh();
    if (!c) return L('The Agent.D board is not running. Run agentduck in a terminal. Not installed yet? See https://github.com/RionDev/AgentDuck', 'Agent.D 보드가 꺼져 있습니다. 터미널에서 agentduck 을 실행하세요. 아직 설치 전이면 https://github.com/RionDev/AgentDuck 의 안내를 보세요.');
    return L(`Waiting ${c.needs_input || 0} · Error ${c.error || 0} · Working ${c.working || 0} · Done ${c.done || 0}`,
      `대기 ${c.needs_input || 0} · 오류 ${c.error || 0} · 작업 ${c.working || 0} · 완료 ${c.done || 0}`);
  });

  void refresh();
}
