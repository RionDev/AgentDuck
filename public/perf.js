// PC 성능 칸: PC 마다 한 줄(위·아래) 또는 한 묶음(왼쪽·오른쪽)으로 CPU·메모리·디스크. 누르면 그 PC 의 프로세스 목록(top).
// 이 기기에 추가한 PC 는 그 PC 의 Agent.D 에 직접 묻고, Orca 로만 이어진 원격은 고른 PC 가 메모리만 알려 준다.
// 설정은 기기별 localStorage `perfPos` (off·top·bottom·left·right, 기본 off).
window.createPerf = ({ $, T, ls, esc, segSet, pcs, onLayout }) => {
  const POS = ['off', 'top', 'bottom', 'left', 'right'], KINDS = ['cpu', 'mem', 'disk'], N = 40, TICK = 2000, ROWS = 25;
  let pos = POS.includes(ls.get('perfPos')) ? ls.get('perfPos') : 'off', sort = 'cpu', open = null, sig = '', timer = 0, shape = '';
  const st = new Map(pcs.map((p) => [p, { data: null, miss: 0, busy: false, hist: { cpu: [], mem: [] } }]));
  const box = $('perf'), dlg = $('perfDlg');
  const gb = (b) => { const g = b / 2 ** 30; return g >= 100 ? `${Math.round(g)}GB` : g >= 1 ? `${g.toFixed(1)}GB` : `${Math.round(b / 2 ** 20)}MB`; };
  const rate = (m) => (m?.total ? Math.round(m.used / m.total * 100) : null);
  const val = (d, k) => (k === 'cpu' ? d.cpu ?? null : rate(d[k]));
  const level = (k, v) => (k === 'cpu' ? (v >= 90 ? 'warn' : '') : v >= 95 ? 'full' : v >= 85 ? 'warn' : '');
  const note = (d, k) => (k === 'cpu' ? T('pfCores', { n: d.cores }) : T(k === 'mem' ? 'pfUsed' : 'pfFree', k === 'mem' ? { a: gb(d.mem.used), b: gb(d.mem.total) } : { a: gb(d.disk.total - d.disk.used) }));
  const NAME = { cpu: 'CPU', mem: T('pfMem'), disk: T('pfDisk') };

  /** 보여 줄 줄: 답이 온 PC 들, 그다음 Orca 로만 이어진 원격(메모리만) */
  function rows() {
    const live = pcs.map((p) => ({ id: p.url, name: p.label(), s: st.get(p), p })).filter((r) => r.s.data);
    const ids = new Set(live.map((r) => r.s.data.id).filter(Boolean));
    const rest = (live.find((r) => r.p === pcs[0])?.s.data.others || []).filter((o) => !ids.has(o.id));
    return [...live.map((r) => ({ ...r, d: r.s.data, hist: r.s.hist })), ...rest.map((o) => ({ id: `o:${o.id || o.name}`, name: o.name, d: o, hist: {} }))];
  }
  const cells = () => KINDS.map((k) => `<span class="pfc" data-k="${k}"><span class="pft">${NAME[k]}</span><b><span class="pfv"></span><small>%</small></b><span class="pfg">${k === 'disk' ? '<i></i>' : '<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polygon/><polyline/></svg><i></i>'}</span><small class="pfn"></small></span>`).join('');
  /** 뼈대는 두고 값만 바꾼다 (누르는 중에 갈아 끼우면 누른 것이 사라진다) */
  function fill(el, d, hist) {
    for (const c of el.querySelectorAll('.pfc')) {
      const k = c.dataset.k, v = val(d, k), h = hist[k] || [], line = h.length > 1;
      c.classList.toggle('none', v === null);
      if (v === null) continue;
      c.classList.toggle('warn', level(k, v) === 'warn'); c.classList.toggle('full', level(k, v) === 'full'); c.classList.toggle('line', line);
      c.querySelector('.pfv').textContent = v; c.querySelector('.pfn').textContent = note(d, k); c.querySelector('i').style.width = `${v}%`;
      if (line) {
        const pts = h.map((y, i) => `${(100 - (h.length - 1 - i) / (N - 1) * 100).toFixed(1)},${(29 - y * .28).toFixed(1)}`);
        c.querySelector('polyline').setAttribute('points', pts.join(' ')); c.querySelector('polygon').setAttribute('points', `${pts[0].split(',')[0]},30 ${pts.join(' ')} 100,30`);
      }
    }
  }
  function place() {
    const list = pos === 'off' ? [] : rows(), at = !list.length ? '' : innerWidth <= 600 && /left|right/.test(pos) ? 'top' : pos;
    for (const p of POS) document.body.classList.toggle(`pf-${p}`, p === at);
    document.body.classList.toggle('pf-side', /left|right/.test(at));
    box.hidden = !at;
    const now = `${at}|${list.map((r) => r.id + r.name).join('|')}`;
    if (now !== sig) {
      sig = now;
      box.innerHTML = list.map((r) => { const tag = r.p ? 'button type="button"' : 'div'; return `<${tag} class="pfr" data-id="${esc(r.id)}"><span class="pfh">${esc(r.name)}</span>${cells()}</${r.p ? 'button' : 'div'}>`; }).join('');
    }
    [...box.children].forEach((el, i) => fill(el, list[i].d, list[i].hist));
    // 칸이 생기거나 높이가 바뀌면 타일 자리도 다시 잡는다
    const s = at && `${at}|${box.offsetWidth}|${box.offsetHeight}`;
    if (s !== shape) { shape = s; onLayout(); }
  }

  async function ask(p) {
    const s = st.get(p);
    if (s.busy) return;
    s.busy = true;
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000), top = open === p && dlg.open;
    try {
      const r = await fetch(`${p.base}/api/perf${top ? '?top=1' : ''}`, { headers: { 'x-agentd-key': p.key }, cache: 'no-store', signal: c.signal });
      const d = r.ok ? await r.json() : null;
      if (!d?.mem) throw 0;
      s.miss = 0; s.data = { ...d, top: d.top || (dlg.open && open === p ? s.data?.top : null) };
      for (const k of ['cpu', 'mem']) { s.hist[k].push(val(d, k)); if (s.hist[k].length > N) s.hist[k].shift(); }
    } catch { if (++s.miss >= 3) { s.data = null; s.hist = { cpu: [], mem: [] }; } } // 잠깐 끊긴 것으로 줄이 들락거리지 않게
    clearTimeout(t); s.busy = false;
    place();
    if (open === p && dlg.open) paintTop();
  }
  function tick() {
    clearTimeout(timer);
    if (pos === 'off') return;
    if (document.visibilityState === 'visible') for (const p of pcs) void ask(p);
    timer = setTimeout(tick, TICK);
  }

  // ---- 프로세스 목록 ----
  function paintTop() {
    const s = st.get(open), d = s.data;
    if (!d) { $('pfList').textContent = T('offline'); return; }
    fill($('pfNow'), d, s.hist);
    const list = d.top && [...d.top].sort((a, b) => b[sort] - a[sort] || b.mem - a.mem).slice(0, ROWS);
    $('pfList').innerHTML = !list ? `<p class="hint">${T('pfWait')}</p>` : !list.length ? `<p class="hint">${T('pfNone')}</p>`
      : `<table><thead><tr><th>${T('pfProc')}</th><th>CPU</th><th>${NAME.mem}</th></tr></thead><tbody>${list.map((x) => `<tr><td title="PID ${+x.pid}">${esc(x.name)}</td><td>${x.cpu.toFixed(1)}%</td><td>${gb(x.mem)}</td></tr>`).join('')}</tbody></table>`;
  }
  $('pfNow').innerHTML = cells();
  box.onclick = (e) => {
    const p = pcs.find((x) => x.url === e.target.closest('button.pfr')?.dataset.id);
    if (!p) return;
    open = p; st.get(p).data.top = null; $('pfTitle').textContent = p.label(); segSet('pfSort', sort);
    dlg.showModal(); paintTop(); $('pfList').parentNode.scrollTop = 0; void ask(p);
  };
  $('pfSort').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) { sort = v; segSet('pfSort', v); paintTop(); } };
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('sPerf').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (!v) return; pos = v; ls.set('perfPos', v); segSet('sPerf', v); place(); tick(); };
  addEventListener('resize', place);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  tick();
  return { paintSettings: () => segSet('sPerf', pos) };
};
