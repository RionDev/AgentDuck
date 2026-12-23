// 라이브 데모 사이트. build: site-dist/ 에 만들기 / serve: 만들고 이 PC 에서만 열기 (기본 7979, 실제 보드 7878 과 별개)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'site-dist');

export function build() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT);
  for (const f of ['icon.svg', 'icon.png', 'lang.js', 'qr.js', 'themes.js', 'usage.js', 'alerts.js', 'away.js', 'perf.js', 'about.js']) cpSync(join(ROOT, 'public', f), join(OUT, f));
  for (const f of ['index.html', 'demo.js', 'og.png']) cpSync(join(ROOT, 'site', f), join(OUT, f));
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  writeFileSync(join(OUT, 'demo.js'), readFileSync(join(OUT, 'demo.js'), 'utf8').replaceAll('__VERSION__', version));
  // 보드는 그대로 쓰고, 하위 경로(GitHub Pages)에서 열리게 주소만 상대 경로로 바꾸고 가짜 서버를 끼운다
  const src = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');
  const tag = '<script src="/lang.js"></script>';
  if (!src.includes(tag)) throw new Error('public/index.html: lang.js script tag not found');
  writeFileSync(join(OUT, 'board.html'), src
    .replace(tag, '<script src="lang.js"></script>\n<script src="demo.js"></script>')
    .replace(/<link rel="manifest"[^>]*>\n/, '')
    .replaceAll('"/icon.svg"', '"icon.svg"').replace('"/icon.png"', '"icon.png"').replace('src="/themes.js"', 'src="themes.js"').replace('src="/qr.js"', 'src="qr.js"').replace('src="/usage.js"', 'src="usage.js"').replace('src="/alerts.js"', 'src="alerts.js"').replace('src="/away.js"', 'src="away.js"').replace('src="/perf.js"', 'src="perf.js"').replace('src="/about.js"', 'src="about.js"'));
}

build();
if (process.argv[2] === 'serve') {
  const port = Number(process.env.PORT || 7979);
  const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', png: 'image/png' };
  http.createServer((req, res) => {
    const name = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
    if (!/^[\w-]+\.(html|js|svg|png)$/.test(name)) { res.writeHead(404); return res.end(); }
    try { build(); const b = readFileSync(join(OUT, name)); res.writeHead(200, { 'content-type': TYPE[name.split('.').pop()], 'cache-control': 'no-store' }); res.end(b); }
    catch (e) { res.writeHead(404); res.end(String(e.message)); }
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
