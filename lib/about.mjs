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

async function ask() {
  const r = await fetch(NPM, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const v = (await r.json())?.version;
  if (!/^\d+\.\d+\.\d+$/.test(v || '')) throw new Error('unexpected answer');
  return v;
}

/** 잠깐 끊긴 것일 수 있어 한 번 더 묻는다. 그래도 안 되면 이유를 로그와 화면에 남긴다 */
export async function checkUpdate() {
  const latest = await ask().catch(() => new Promise((ok) => setTimeout(ok, 700)).then(ask)).catch((e) => {
    const why = String(e?.cause?.code || (e?.name === 'TimeoutError' ? 'timeout' : e?.name === 'SyntaxError' ? 'unexpected answer' : e?.message)).slice(0, 80);
    console.error(`update check failed: ${why}`);
    throw Object.assign(new Error(why), { status: 502 });
  });
  return { version: VERSION, latest, newer: newer(latest, VERSION) };
}
