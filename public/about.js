// 설정 → 정보 탭: 고른 PC 의 Agent.D·Orca 버전과 링크. 새 버전은 버튼을 누를 때만 그 PC 가 npm 에 묻는다.
window.createAbout = ({ $, T, esc, base, headers, pcName, pcAddr }) => {
  let busy = false;
  const note = (html, bad) => { const el = $('abNew'); el.hidden = !html; el.innerHTML = html; el.classList.toggle('bad', !!bad); };
  async function load() {
    let d = null;
    try { const r = await fetch(`${base}/api/about`, { headers, cache: 'no-store' }); d = r.ok ? await r.json() : { old: r.status === 404 }; } catch {}
    const known = !!d?.version;
    // 다른 PC 의 Agent.D 가 이 탭이 없던 버전이면 버전 대신 업데이트 방법을 보여 준다
    $('abVer').textContent = known ? T('abVer', { v: d.version }) : d?.old ? T('abOld') : T('offline');
    $('abOrca').textContent = d?.orca || '-'; $('abPc').textContent = pcName() || d?.pc || pcAddr();
    $('abChk').disabled = !known;
    note(d?.old ? how(T('abOldHow')) : '');
  }
  const how = (title) => `<b>${esc(title)}</b><span>${esc(T('abHow'))}</span><code>npm i -g agentduck@latest\nagentduck restart</code>`;
  $('abChk').onclick = async () => {
    if (busy) return;
    busy = true; $('abChk').disabled = true; note(`<span>${esc(T('abChecking'))}</span>`);
    let d = null, why = '';
    try { const r = await fetch(`${base}/api/update`, { method: 'POST', headers, body: '{}' }), j = await r.json(); if (r.ok) d = j; else why = j.error || `HTTP ${r.status}`; } catch {}
    busy = false; $('abChk').disabled = false;
    if (!d) note(`<span>${esc(why ? T('abFail', { why }) : T('abGone'))}</span>`, true); // 이유가 없으면 그 PC 에 닿지 못한 것
    else note(d.newer ? how(T('abNewer', { v: d.latest })) : `<span>${esc(T('abLatest'))}</span>`);
  };
  return { load };
};
