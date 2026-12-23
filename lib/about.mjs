// 설정 → 정보: 이 서버의 버전, PC 이름, Orca 버전. 새 버전은 사용자가 버튼을 눌렀을 때만 npm 에 묻는다.
import { readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { desktopCall, orca } from './orca.mjs';

export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const NPM = process.env.AGENTDUCK_NPM_URL || 'https://registry.npmjs.org/agentduck/latest';

/** a 가 b 보다 새 버전인지 (1.2.3 꼴만) */
export function newer(a, b) {
  const n = (v) => /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '')?.slice(1).map(Number);
  const x = n(a), y = n(b);
  if (!x || !y) return false;
  const i = x.findIndex((v, k) => v !== y[k]);
  return i >= 0 && x[i] > y[i];
}

export async function about() {
  const s = await desktopCall('status.get', {}, 3000).catch(() => orca(['status']).catch(() => null));
  const v = s?.appVersion ?? s?.runtime?.appVersion;
  return { version: VERSION, pc: hostname().replace(/\.local$/, ''), orca: typeof v === 'string' ? v.slice(0, 40) : '' };
}

export async function checkUpdate() {
  const fail = () => Object.assign(new Error('could not reach npm'), { status: 502 });
  const r = await fetch(NPM, { signal: AbortSignal.timeout(8000) }).catch(() => { throw fail(); });
  const latest = r.ok ? (await r.json().catch(() => null))?.version : null;
  if (!/^\d+\.\d+\.\d+$/.test(latest || '')) throw fail();
  return { version: VERSION, latest, newer: newer(latest, VERSION) };
}
