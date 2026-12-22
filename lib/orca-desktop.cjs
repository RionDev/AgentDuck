// 별도 프로세스로 계속 실행되는 작업자: 이 PC 의 Orca 앱 런타임에 연결을 열어 두고 RPC 를 대신 보낸다.
// orca CLI 를 매번 실행하면 한 번에 0.5~0.7초 걸리지만, 연결을 열어 두면 수 ms 에 끝난다.
// Orca 앱 번들에 들어 있는 CLI 모듈(RuntimeClient)을 불러 쓰므로 Orca 버전에 따라 깨질 수 있다.
// 깨지면 서버가 orca CLI 실행으로 돌아간다.
//
// 원격(짝 맺은) 세션을 이 PC 앱에 띄우는 `terminal.reveal` 도 이 연결로 보낸다.
// (`orca terminal switch --environment` 는 원격 서버 창이 확인하면 이 PC 창을 바꾸지 않는다.
//  Orca CLI 도 같은 경우에 이 RPC 로 이 PC 앱을 바꾼다: paired-terminal-desktop-reveal)
//
// 사용: node orca-desktop.cjs <client.js 경로>
// 입력(stdin, 한 줄에 하나): {"id":1,"method":"worktree.ps","params":{}}  (env 를 주면 짝 맺은 그 원격 Orca 로)
// 출력(stdout, 한 줄에 하나): {"id":1,"ok":true,"result":{...}} 또는 {"id":1,"ok":false,"error":"...","code":"..."}
const readline = require('readline');
const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');

const clients = new Map();
let clientFor;
try {
  const { RuntimeClient } = require(process.argv[2]);
  clientFor = (env) => {
    if (!clients.has(env)) clients.set(env, new RuntimeClient(undefined, 10000, null, env));
    return clients.get(env);
  };
  clientFor(null);
} catch (e) {
  send({ id: 0, ok: false, error: String(e?.message || e).slice(0, 300) });
  process.exit(1);
}
send({ id: 0, ok: true, ready: true });

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  Promise.resolve().then(() => clientFor(msg.env || null).call(msg.method, msg.params || {})).then(
    (r) => send(r && r.ok === false
      ? { id: msg.id, ok: false, error: String(r.error?.message || 'orca error'), code: r.error?.code }
      : { id: msg.id, ok: true, result: r?.result ?? r }),
    (e) => send({ id: msg.id, ok: false, error: String(e?.message || e).slice(0, 300), code: e?.code }));
});
process.stdin.on('end', () => process.exit(0));
