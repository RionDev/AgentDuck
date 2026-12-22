// 가짜 tailscale: 443 은 다른 프로그램, 8443 은 Agent.D 로 이어진 상태
const port = process.env.AGENTDUCK_PORT;
if (process.argv.slice(2).join(' ') !== 'serve status --json') process.exit(1);
const web = (p) => ({ Handlers: { '/': { Proxy: `http://127.0.0.1:${p}` } } });
console.log(JSON.stringify({ Web: { 'desk.example.ts.net:443': web(4600), 'desk.example.ts.net:8443': web(port) } }));
