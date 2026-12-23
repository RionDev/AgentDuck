// 사용량 한도: 아래 줄 표시, 상세 창, 설정 탭. index.html 이 window.Usage(...) 로 만든다.
// 서비스는 이름으로만 적는다. 로고는 회사마다 사용 허락이 필요해 쓰지 않는다.
(() => {
  const APPS = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', copilot: 'Copilot', cursor: 'Cursor', grok: 'Grok', antigravity: 'Antigravity',
    opencode: 'OpenCode', kimi: 'Kimi', minimax: 'MiniMax', zcode: 'ZCode', muse: 'Muse', deepseek: 'DeepSeek', mistral: 'Mistral' };

  const OPTS = { win: ['all', 'h5', 'wk'], shape: ['ring', 'bar', 'num'], val: ['used', 'left'], time: ['0', '1'] }; // 첫 값이 기본
  const WARN = 80;   // 이만큼 쓰면 주황, 100 이면 빨강

  window.Usage = ({ T, ls, ic }) => {
    const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const O = Object.fromEntries(Object.entries(OPTS).map(([k, vs]) => [k, vs.includes(ls.get('use_' + k)) ? ls.get('use_' + k) : vs[0]]));
    const bar = document.querySelector('.bar'), wrap = $('useWrap'), btn = $('useBtn'), prev = $('usePrevPage'), next = $('useNextPage');
    let list = [], page = 0, pages = 1, html = '';

    const level = (p) => (p >= 100 ? 'full' : p >= WARN ? 'warn' : '');
    const amount = (p) => (O.val === 'left' ? 100 - p : p);
    /** 남은 시간: 47m, 1h 35m, 5d 18h (언어와 상관없이) */
    const left = (at) => {
      const m = Math.max(0, Math.floor((at - Date.now()) / 60000));
      return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
    };
    const clock = (at) => {
      const d = new Date(at), l = document.documentElement.lang, t = d.toLocaleTimeString(l, { hour: 'numeric', minute: '2-digit' });
      return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString(l, { weekday: 'long' })} ${t}`;
    };
    // 고른 한도가 없는 서비스(5h 가 없는 Codex 등)는 있는 것 중 가장 많이 쓴 한도를 보여 준다. 모델별 한도는 상세 창에만
    const chosen = (limits) => {
      const base = limits.filter((l) => !l.model);
      const r = O.win === 'h5' ? base.filter((l) => l.min < 1440) : O.win === 'wk' ? base.filter((l) => l.min >= 1440) : base;
      return r.length ? r : [(base.length ? base : limits).reduce((a, b) => (b.used > a.used ? b : a))];
    };
    const limHtml = (l) => {
      const a = amount(l.used), n = `<b>${a}%</b>`, tm = O.time === '1' && l.resetsAt ? `<span class="tm">${left(l.resetsAt)}</span>` : '';
      const body = O.shape === 'bar' ? `<span class="ub"><i style="width:${a}%"></i><span>${esc(l.win)}</span>${n}</span>${tm}`
        : `${O.shape === 'ring' ? `<span class="ring"><svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12"/><circle cx="14" cy="14" r="12" pathLength="100" stroke-dasharray="${a} 100"/></svg><span>${esc(l.win)}</span></span>` : `<span class="k">${esc(l.win)}</span>`}<span class="tx">${n}${tm}</span>`;
      return `<span class="lim ${level(l.used)}">${body}</span>`;
    };
    // 바뀐 것만 다시 그린다 (누르는 중에 갈아 끼우지 않게)
    const put = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };

    function paint(usage) {
      if (usage) list = usage.filter((p) => APPS[p.id]);
      const top = list.filter((p) => p.limits.length).map((p) => [p.id, chosen(p.limits)]);
      html = top.map(([id, ls2]) => `<span class="pv" style="--n:${ls2.length}"><span class="nm">${APPS[id]}</span><span class="lims">${ls2.map(limHtml).join('')}</span></span>`).join('');
      wrap.hidden = !top.length;
      btn.className = `use s-${O.shape}`; put(btn, html);
      btn.setAttribute('aria-label', `${T('uTitle')}: ${top.map(([id, l]) => `${APPS[id]} ${l.map((x) => `${x.win} ${T(O.val === 'left' ? 'uLeftN' : 'uUsedN', { n: amount(x.used) })}`).join(', ')}`).join(' / ')}`);
      if ($('useDlg').open) paintDialog();
      if ($('settings').open) paintSettings();
      fit();
    }

    function paintDialog() {
      const ago = Math.max(0, Math.floor((Date.now() - Math.min(...list.map((p) => p.at))) / 60000));
      put($('useBody'), list.map((p) => `<section class="use-p"><h3>${APPS[p.id]}</h3>${p.limits.map((l) => `<div class="use-r ${level(l.used)}"><span>${esc(l.win)}${l.model ? ' ' + esc(l.model) : ''}</span><b>${T(O.val === 'left' ? 'uLeftN' : 'uUsedN', { n: amount(l.used) })}</b><div class="meter"><i style="width:${amount(l.used)}%"></i></div>${l.resetsAt ? `<small title="${T('uResets')}">${ic('reset')}${left(l.resetsAt)}<span>${clock(l.resetsAt)}</span></small>` : ''}</div>`).join('') || `<p class="use-msg">${T('uFail', { name: APPS[p.id] })}</p>`}</section>`).join('')
        + `<p class="use-foot">${ago ? T('uChecked', { n: ago }) : T('uCheckedNow')}</p>`);
    }

    // 하단 바 자리 맞추기. 값은 숨기지 않는다: 폭을 채운 한 줄(row1) → 아주 좁으면 간격을 줄이고(tight) → 사용량을 윗줄로 → PC 표시도 윗줄로
    function fit() {
      const pv = [...btn.children], hid = wrap.hidden || wrap.classList.contains('out'), has = (c) => bar.classList.contains(c);
      // 윗줄로 올린 것을 뺀 나머지가 한 줄에 들어가는지 (줄바꿈과 상관없이 폭을 더해서 본다)
      const row = () => {
        const st = getComputedStyle(bar), gap = parseFloat(st.columnGap), els = [...bar.children].filter((e) => e.getClientRects().length && !(e === wrap && has('strip')) && !(e.id === 'hosts' && has('hosts-up')));
        return els.reduce((n, e) => n + (e.className === 'sp' ? 0 : e.getBoundingClientRect().width) + gap, -gap) <= bar.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + .5;
      };
      const right = () => Math.max(...[...bar.children].map((e) => e.getBoundingClientRect().right)) <= bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight) + .5;
      const ok = () => (has('row1') ? right() : has('strip') ? [btn, ...pv].every((e) => e.scrollWidth <= e.clientWidth) : row());
      const show = (n) => {
        pages = Math.ceil(pv.length / n); page = Math.min(page, pages - 1);
        const at = (i) => Math.floor(i / n);
        pv.forEach((e, i) => e.classList.toggle('away', at(i) !== page));
        prev.hidden = next.hidden = pages < 2; prev.disabled = page === 0; next.disabled = page === pages - 1;
        // 가려진 쪽에 급한 것이 있으면 그쪽 화살표에 색을 준다
        const tint = (g) => ['full', 'warn'].find((c) => g.some((e) => e.querySelector('.' + c))) || '';
        prev.className = `un ${tint(pv.filter((_, i) => at(i) < page))}`; next.className = `un ${tint(pv.filter((_, i) => at(i) > page))}`;
      };
      // 어느 쪽을 보든 나누는 수가 같도록 모든 쪽이 들어가는지 본다
      const all = (n) => { const keep = page, cnt = Math.ceil(pv.length / n); let y = true; for (page = 0; page < cnt && y;) { const p = page; show(n); y = ok(); page = p + 1; } page = keep; return y; };
      const n = Math.min(2, pv.length), set = (...c) => { bar.classList.remove('row1', 'h2', 'h3', 'hosts-up', 'fit-pc', 'strip', 'tight'); bar.classList.add(...c); };
      const up = hid ? [] : ['strip'];
      // 휴대폰은 늘 사용량을 윗줄에 둔다
      // 한 줄: 사용량이 남는 폭을 모두 채운다. 모자라면 서비스를 하나씩
      const wide = !matchMedia('(max-width: 480px)').matches;
      if (wide) {
        set('row1');
        // 원격 호스트는 늘 세로로 쌓아(둘이면 2줄, 셋부터 3줄) 사용량에 폭을 내준다. 사용량이 없으면 한 줄로 펼친다
        const cnt = document.getElementById('hosts').children.length, st = Math.min(2, Math.max(0, cnt - 1));
        for (const [k, h2] of hid ? [[0, 0], [0, st]] : [[n, st], [1, st]]) {
          bar.classList.toggle('h2', h2 === 1); bar.classList.toggle('h3', h2 === 2);
          if (k ? all(k) : right()) { if (k) show(k); return; }
        }
      }
      // 아주 좁은 창: 예전처럼 간격을 줄이고, 안 되면 윗줄로
      set();
      if (!hid && !matchMedia('(max-width: 480px)').matches) for (const [k, ...c] of [[n], [n, 'tight'], [1, 'tight']]) { set(...c); if (all(k)) return show(k); }
      for (const c of [[], ['hosts-up'], ['hosts-up', 'fit-pc']]) { set(...up, ...c); if (row()) break; }
      if (!hid) show(all(n) ? n : 1);
    }
    const turn = (d) => { page = Math.max(0, Math.min(page + d, pages - 1)); fit(); };
    prev.onclick = () => turn(-1); next.onclick = () => turn(1);
    // 옆으로 밀어도 넘어간다. 민 뒤의 누르기는 상세 창을 열지 않는다
    let sx = null, slid = false;
    wrap.addEventListener('pointerdown', (e) => { sx = e.clientX; slid = false; });
    addEventListener('pointerup', (e) => { if (sx !== null && pages > 1 && Math.abs(e.clientX - sx) > 30) { slid = true; turn(e.clientX < sx ? 1 : -1); } sx = null; });
    addEventListener('pointercancel', () => { sx = null; });
    wrap.addEventListener('click', (e) => { if (slid) { e.stopPropagation(); e.preventDefault(); slid = false; } }, true);
    btn.onclick = () => { paintDialog(); $('useDlg').showModal(); };

    // ---- 설정 탭 ----
    const pane = $('pane-usage');
    function paintSettings() {
      $('usePrev').className = btn.className; $('usePrev').hidden = !btn.children.length; $('usePrevNone').hidden = !!btn.children.length;
      put($('usePrev'), html);
      pane.querySelectorAll('.seg button').forEach((b) => { const on = O[b.parentNode.dataset.k] === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
      pane.querySelectorAll('input').forEach((i) => { i.checked = O[i.dataset.k] === '1'; });
    }
    const change = (k, v) => { O[k] = v; ls.set('use_' + k, v); paint(); };
    pane.addEventListener('click', (e) => { const b = e.target.closest('.seg button'); if (b) change(b.parentNode.dataset.k, b.dataset.v); });
    pane.addEventListener('change', (e) => change(e.target.dataset.k, e.target.checked ? '1' : '0'));

    return { paint, fit, paintSettings };
  };
})();
