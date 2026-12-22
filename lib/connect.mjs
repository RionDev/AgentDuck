// 다른 기기에서 여는 주소 찾기: Tailscale https(tailscale serve) · Tailscale 내부 주소 · 같은 네트워크 주소
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

const isTailnet = (ip) => { const [a, b] = ip.split('.').map(Number); return a === 100 && b >= 64 && b < 128; }; // 100.64.0.0/10
// 공유기 주소를 먼저. 172.16~31 은 WSL·도커 같은 가상 어댑터가 많아 맨 뒤
const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 3 : 2);

function ips() {
  const all = Object.values(networkInterfaces()).flatMap((l) => l || []).filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')).map((n) => n.address);
  return { tail: all.filter(isTailnet), lan: all.filter((x) => !isTailnet(x)).sort((a, b) => rank(a) - rank(b)) };
}

function tailscaleBin() {
  if (process.env.TAILSCALE_BIN) return process.env.TAILSCALE_BIN;
  return ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', `${process.env.ProgramFiles || 'C:\\Program Files'}\\Tailscale\\tailscale.exe`].find((p) => existsSync(p)) || 'tailscale';
}
/** tailscale serve 설정 (읽기만 함). Tailscale 이 없거나 답이 없으면 null */
function serveStatus() {
  const bin = tailscaleBin(), js = /\.c?js$/.test(bin);   // 테스트용 가짜는 node 로 실행
  return new Promise((ok) => {
    execFile(js ? process.execPath : bin, [...(js ? [bin] : []), 'serve', 'status', '--json'], { timeout: 4000, windowsHide: true, env: { ...process.env, TAILSCALE_BE_CLI: '1' } }, (err, out) => {
      if (err) return ok(null);
      try { ok(JSON.parse(out || '{}') || {}); } catch { ok({}); }
    });
  });
}

/** serve 설정에서 이 포트로 이어지는 https 주소와, 다른 프로그램이 443 을 쓰고 있는지 */
export function parseServe(status, port) {
  const https = []; let taken = false;
  for (const [host, w] of Object.entries(status?.Web || {})) {
    const target = w?.Handlers?.['/']?.Proxy || '';
    const ours = new RegExp(`^(https?://)?(127\\.0\\.0\\.1|localhost|\\[::1\\]):${port}/?$`).test(target);
    if (ours) https.push(`https://${host.replace(/:443$/, '')}`);
    else if (host.endsWith(':443')) taken = true;
  }
  return { https, taken };
}

/** { https: [주소], tailnet: [주소], lan: [주소], tailscale: 쓸 수 있는가, serve: https 를 켜는 명령 } */
export async function connectUrls({ port, token }) {
  const { tail, lan } = ips(), st = await serveStatus();
  const { https, taken } = parseServe(st, port);
  const k = `/?k=${encodeURIComponent(token)}`, http = (ip) => `http://${ip}:${port}${k}`;
  return {
    https: https.map((u) => u + k), tailnet: tail.map(http), lan: lan.map(http),
    tailscale: !!st || tail.length > 0,
    serve: `tailscale serve --bg ${taken ? '--https=8443 ' : ''}${port}`,   // 443 을 이미 다른 프로그램이 쓰면 덮어쓰지 않게 다른 포트로
  };
}
