// 비운 사이 요약: 보드를 정한 시간 넘게 안 만졌으면, 그동안 끝난 것과 지금 기다리는 것을 하단 바 위에 한 줄로 띄운다.
// 줄은 타일 영역 위에 겹쳐서 타일이 움직이지 않는다. 재료(끝난 때·막힌 때)는 서버(lib/away.mjs)가 준다. 설정은 기기별 localStorage `awayMin`.
window.createAway = ({ $, T, ls, ic, led, esc, COLOR, LABEL, segSet, focus, ago, clock, hidden }) => {
  const MINS = [0, 10, 30, 60];
  let min = MINS.includes(+(ls.get('awayMin') ?? 10)) ? +(ls.get('awayMin') ?? 10) : 10;
  // last: 마지막으로 만진 때, from~to: 비운 동안 (to 가 0 이면 아직 비어 있음). 보드를 다시 읽어도 이어지게 저장한다
  let A = { last: Date.now(), from: 0, to: 0 }, data = null, skew = 0, rows = [], saved = 0, down = false;
  try { const v = JSON.parse(ls.get('away') || '{}'); for (const k of Object.keys(A)) if (Number.isFinite(v[k]) && v[k] >= 0 && v[k] <= Date.now()) A[k] = v[k]; } catch {}
  const save = () => { saved = Date.now(); ls.set('away', JSON.stringify(A)); };
  const dlg = $('awDlg'), key = (x) => `${x.kind}|${x.key}`;

  /** 비운 동안의 일. 막힌 것은 지금도 막혀 있는 것만, 끝난 것은 그 뒤 막혔으면 뺀다 */
  function items() {
    if (!data || !A.from) return [];
    const tiles = new Map(data.tiles.map((t) => [t.key, t])), from = A.from + skew, to = (A.to || Date.now()) + skew;
    const stuck = (t) => t && !t.offline && (t.state === 'needs_input' || t.state === 'error');
    const all = (data.away || []).filter((e) => e.at >= from && e.at <= to && !hidden(e.hostId)).map((e) => ({ ...e, tile: tiles.get(e.key) }));
    const stop = all.filter((e) => e.kind === 'stop' && stuck(e.tile)).sort((a, b) => a.at - b.at);
    return [...stop, ...all.filter((e) => e.kind === 'done' && !stuck(e.tile)).sort((a, b) => b.at - a.at)];
  }
  const title = () => T('awTitle', { t: ago(A.from, A.to || Date.now()) });

  function paint(d) {
    if (d) { data = d; skew = d.now - Date.now(); }
    const now = Date.now();
    if (!min) A.from = A.to = 0;
    else if ((!A.from || A.to) && now - A.last >= min * 60000) { A.from ||= A.last; A.to = 0; save(); }
    if (down) return; // 누르는 중에 다시 그리면 그 누르기가 사라진다
    const list = items();
    if (data && A.to && !list.length && !dlg.open) { A.from = A.to = 0; save(); }
    const n = { needs_input: 0, error: 0, done: 0 };
    for (const e of list) n[e.kind === 'done' ? 'done' : e.tile.state]++;
    const html = list.length ? `<b>${esc(title())}</b>${Object.entries(n).filter(([, c]) => c).map(([s, c]) => `<span class="n">${led(s)}<span class="w">${LABEL[s]}</span><b>${c}</b></span>`).join('')}${ic('right')}` : '';
    $('aw').hidden = !html;
    if ($('awGo').dataset.html !== html) { $('awGo').innerHTML = html; $('awGo').dataset.html = html; }
    if (dlg.open) paintRows();
  }

  // 목록은 연 때의 것으로 고정한다 (누르는 중에 줄이 움직이지 않게). 상태 글자만 새로 고친다
  function paintRows() {
    const tiles = new Map((data?.tiles || []).map((t) => [t.key, t])), multi = data.hosts.length > 1;
    const row = (e) => {
      const t = tiles.get(e.key), st = t?.state, done = e.kind === 'done', still = !done && (st === 'needs_input' || st === 'error');
      const sub = [t?.tab ?? e.tab, multi ? data.hosts.find((h) => h.id === e.hostId)?.name || e.hostName : ''].filter(Boolean).join(' · ');
      const cur = !t ? T('awGone') : t.offline ? T('offline') : done && st === 'working' && t.work !== 'bg' ? T('awAgain') : '';
      const right = done ? `<span>${esc(clock(e.at - skew))}</span>` : still ? `<b>${LABEL[st]}</b><small>${T('awFor', { t: ago(e.at - skew) })}</small>` : cur ? '' : `<span>${LABEL[st]}</span>`;
      return `<button type="button" class="ar ${e.cls || ''}" data-i="${key(e)}" style="--c:${COLOR[done ? 'done' : still ? st : 'idle']}" ${t ? '' : 'disabled'}>${led(done ? 'done' : still ? st : 'idle')}
        <span class="tx"><b>${esc(t?.name ?? e.name)}</b><small>${esc(sub)}</small></span><span class="rt">${right}${cur ? `<small>${cur}</small>` : ''}</span></button>`;
    };
    const sec = (kind, head) => { const l = rows.filter((e) => e.kind === kind); return l.length ? `<h3>${T(head, { n: l.length })}</h3>${l.map(row).join('')}` : ''; };
    $('awTitle').textContent = title();
    $('awSub').textContent = T('awSpan', { a: clock(A.from), b: clock(A.to || Date.now()) });
    const html = sec('stop', 'awStop') + sec('done', 'awDone'), box = $('awList');
    if (box.dataset.html === html) return;
    const on = document.activeElement?.closest?.('.ar')?.dataset.i;
    box.innerHTML = html; box.dataset.html = html;
    if (on) [...box.querySelectorAll('.ar')].find((b) => b.dataset.i === on)?.focus();
  }

  /** 만짐: 비어 있었으면 여기까지가 비운 동안이다 */
  function touch() {
    const now = Date.now();
    paint(); // 다시 연 직후 등, 아직 비운 것으로 치기 전에 만졌을 때
    const back = A.from && !A.to;
    if (back) A.to = now;
    A.last = now;
    if (back || now - saved > 5000) save();
  }
  for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(ev, (e) => {
    if (!e.isTrusted) return;
    if (ev === 'pointerdown' && e.target.closest?.('#aw, #awDlg')) down = true; // touch 가 다시 그리기 전에
    touch();
  }, { capture: true, passive: true });

  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (down) setTimeout(() => { down = false; paint(); }, 50); }, true);

  const clear = () => { down = false; A.from = A.to = 0; save(); paint(); };
  $('awX').onclick = clear;
  $('awGo').onclick = () => { rows = items(); paintRows(); dlg.showModal(); $('awList').parentNode.scrollTop = 0; };
  dlg.addEventListener('close', () => { rows = []; clear(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('awList').onclick = async (e) => {
    const b = e.target.closest('.ar'), r = b && rows.find((x) => key(x) === b.dataset.i);
    if (!r) return;
    down = false; r.cls = 'seen'; paintRows();
    if (!(await focus(r.key))) { r.cls = 'bad'; if (dlg.open) paintRows(); }
  };
  $('sAway').querySelectorAll('button').forEach((b) => { b.textContent = b.dataset.v === '60' ? T('awHour') : +b.dataset.v ? T('awMin', { n: b.dataset.v }) : T('awOff'); });
  $('sAway').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (!v) return; min = +v; ls.set('awayMin', v); segSet('sAway', v); paint(); };

  return { paint, paintSettings: () => segSet('sAway', String(min)) };
};
