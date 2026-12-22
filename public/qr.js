// QR 코드 (바이트 모드, 오류 정정 M, 버전 1~10 = 최대 213바이트). 접속 주소를 태블릿 카메라로 읽게 하는 용도라 이만큼이면 된다.
// QR.encode(문자열) → { n: 한 변 칸 수, get(x, y): 검은 칸인가, mask, version } / QR.path(문자열) → SVG path
(() => {
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];   // 블록당 오류 정정 코드 수 (M)
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const rawBits = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
  const dataLen = (v) => (rawBits(v) >> 3) - ECC[v] * BLOCKS[v];
  const mul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z; };
  function rs(data, deg) {
    const g = Array(deg).fill(0); g[deg - 1] = 1;
    let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { g[j] = mul(g[j], root); if (j + 1 < deg) g[j] ^= g[j + 1]; } root = mul(root, 2); }
    const r = Array(deg).fill(0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

  function encode(text, forceMask = -1) {
    const bytes = [...new TextEncoder().encode(text)];
    let v = 1;
    while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataLen(v) * 8) v++;
    if (v > 10) throw new Error('QR: text too long');
    // 데이터 → 비트 → 코드워드
    const bits = [], put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    const cap = dataLen(v) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const cw = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
    // 블록으로 나눠 오류 정정을 붙이고 섞는다
    const nb = BLOCKS[v], ec = ECC[v], raw = rawBits(v) >> 3, short = nb - (raw % nb), sl = Math.floor(raw / nb) - ec;
    const blocks = []; let k = 0;
    for (let i = 0; i < nb; i++) { const d = cw.slice(k, k += sl + (i < short ? 0 : 1)); blocks.push({ d, e: rs(d, ec) }); }
    const all = [];
    for (let i = 0; i <= sl; i++) for (const b of blocks) if (i < b.d.length) all.push(b.d[i]);
    for (let i = 0; i < ec; i++) for (const b of blocks) all.push(b.e[i]);

    const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fn = Array.from({ length: n }, () => Array(n).fill(false));
    const set = (x, y, d) => { m[y][x] = !!d; fn[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
    }
    const al = ALIGN[v], last = al.length - 1;
    al.forEach((cx, i) => al.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = (mask) => {
      let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);   // M 은 등급 비트가 00
      const b = ((mask << 10) | r) ^ 0x5412, bit = (i) => (b >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, 1);
    };
    format(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), c = Math.floor(i / 3), d = (b >>> i) & 1; set(a, c, d); set(c, a, d); }
    }
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fn[y][x] && i < all.length * 8) { m[y][x] = !!((all[i >>> 3] >>> (7 - (i & 7))) & 1); i++; }
      }
    }
    const flip = (k2) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fn[y][x] && MASK[k2](x, y) === 0) m[y][x] = !m[y][x]; };
    // 가장 읽기 좋은 무늬 고르기 (같은 색 줄, 2x2 덩어리, 모서리 무늬와 닮은 줄, 검은 칸 비율)
    const score = () => {
      let s = 0, dark = 0;
      for (const at of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < n; a++) {
        let run = 0, prev = null, line = '';
        for (let b = 0; b < n; b++) { const c = at(a, b); line += c ? 1 : 0; if (c === prev) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { prev = c; run = 1; } }
        for (const p of ['10111010000', '00001011101']) for (let q = line.indexOf(p); q >= 0; q = line.indexOf(p, q + 1)) s += 40;
      }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (m[y][x]) dark++;
        if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3;
      }
      return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    };
    let mask = forceMask;
    if (mask < 0) { let best = Infinity; for (let q = 0; q < 8; q++) { flip(q); format(q); const s = score(); if (s < best) { best = s; mask = q; } flip(q); } }
    flip(mask); format(mask);
    return { n, version: v, mask, get: (x, y) => m[y][x] };
  }
  const path = (text) => {
    const q = encode(text); let d = '';
    for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
    return { n: q.n, d };
  };
  globalThis.QR = { encode, path };
})();
