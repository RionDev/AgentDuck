// 설정 → 알림: 이 기기로 알림(웹 푸시) 켜고 끄기, 조용한 시간. 설정은 기기별 localStorage `alerts`, 보내는 일은 서버(lib/push.mjs).
// 알림은 지금 고른 PC 만 보낸다: PC 여럿이 서로의 세션을 함께 보여 주므로 모두 보내면 같은 알림이 겹친다.
window.createAlerts = ({ $, T, ls, esc, segSet, post, get, toast, pc }) => {
  const A = { on: false, what: ['need', 'err'], again: 30, name: true, quiet: false, from: '23:00', to: '08:00' };
  try { Object.assign(A, JSON.parse(ls.get('alerts') || '{}')); } catch {}
  if (!Array.isArray(A.what)) A.what = ['need', 'err'];
  const save = () => ls.set('alerts', JSON.stringify(A));
  const id = A.id ||= [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('');
  let busy = false;

  /** 켤 수 없는 까닭 (없으면 빈 값) */
  function why() {
    if (window.AGENTDUCK_DEMO) return 'demo';
    if (!window.isSecureContext) return 'https';
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) return 'home';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'none';
    return Notification.permission === 'denied' ? 'denied' : '';
  }
  function paint() {
    const w = why(), on = A.on && !w;
    $('pOn').disabled = !!w || busy; $('pOn').checked = on; $('hPush').textContent = T(w ? `pNo_${w}` : 'pOnSub');
    $('pSteps').hidden = w !== 'home';
    $('pSteps').innerHTML = ['pHome1', 'pHome2', 'pHome3'].map((k) => `<li>${esc(T(k))}</li>`).join('');
    $('pDep').classList.toggle('off', !on);
    $('pWhat').querySelectorAll('button').forEach((b) => { const v = A.what.includes(b.dataset.v); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
    segSet('pAgain', String(A.again)); $('pName').checked = A.name;
    $('qOn').checked = A.quiet; $('qRow').classList.toggle('off', !A.quiet); $('qFrom').value = A.from; $('qTo').value = A.to;
  }

  const opts = () => ({ what: A.what, again: A.again, name: A.name, quiet: A.quiet, from: A.from, to: A.to, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: I18N.lang });
  const ok = async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status); return r.json(); };
  const key64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  /** 이 기기를 지금 고른 PC 에 등록한다. PC 를 바꿔 서명 키가 달라졌으면 새로 받는다 */
  async function register() {
    const { key } = await ok(await get('/api/push'));
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const old = sub?.options?.applicationServerKey; // 값을 안 주는 브라우저도 있다
    if (sub && (A.pc !== pc || (old && key64(old) !== key))) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
    await ok(await post('/api/push', { id, sub: sub.toJSON(), opts: opts() }));
    A.pc = pc; save();
  }
  let chain = Promise.resolve();
  /** 설정을 서버에도 (누른 순서대로 하나씩) */
  const sync = () => { save(); paint(); if (A.on && !why()) chain = chain.then(register).catch(() => toast(T('pFail'))); };

  $('pAgain').querySelectorAll('button').forEach((b) => { if (+b.dataset.v) b.textContent = +b.dataset.v === 60 ? T('pHour') : T('pMin', { n: b.dataset.v }); });
  $('pOn').onchange = async (e) => {
    const on = e.target.checked;
    busy = true; $('pOn').disabled = true;
    try {
      if (on) {
        // 누른 바로 그때 물어야 한다 (iOS)
        const p = await Notification.requestPermission();
        if (p === 'granted') { await register(); A.on = true; see(); } else if (p !== 'denied') toast(T('pAsk'));
      } else {
        A.on = false;
        await post('/api/push/off', { id }).catch(() => {});
        await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();
      }
    } catch { toast(T('pFail')); }
    busy = false; save(); paint(); $('pOn').focus();
  };
  $('pWhat').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (!v) return; A.what = A.what.includes(v) ? A.what.filter((x) => x !== v) : [...A.what, v]; sync(); };
  $('pAgain').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) { A.again = +v; sync(); } };
  $('pName').onchange = (e) => { A.name = e.target.checked; sync(); };
  $('qOn').onchange = (e) => { A.quiet = e.target.checked; sync(); };
  for (const [el, k] of [['qFrom', 'from'], ['qTo', 'to']]) $(el).onchange = (e) => { A[k] = e.target.value || A[k]; sync(); };
  $('pTest').onclick = async () => {
    $('pTest').disabled = true;
    try { await chain; await ok(await post('/api/push/test', { id })); toast(T('pSent')); } catch { toast(T('pTestFail')); }
    $('pTest').disabled = false;
  };

  // 보드를 보는 동안에는 알림이 필요 없다고 서버에 알린다. 서버가 이 기기를 잊었으면 다시 등록
  function see() {
    if (!A.on || why()) return;
    const visible = document.visibilityState === 'visible';
    post('/api/push/seen', { id, visible }, { keepalive: true }).then(ok).then((r) => { if (!r.known && visible) return register(); }).catch(() => {});
  }
  document.addEventListener('visibilitychange', see);
  addEventListener('pagehide', () => { if (A.on && !why()) post('/api/push/seen', { id, visible: false }, { keepalive: true }).catch(() => {}); });
  setInterval(() => { if (document.visibilityState === 'visible') see(); }, 20000);
  // 구독은 브라우저가 끊거나 PC 를 바꾸면 달라지므로 열 때마다 맞춘다
  if (A.on && !why()) { if (Notification.permission === 'granted') chain = register().then(see, () => {}); else { A.on = false; save(); } }

  return {
    paint,
    quiet() {
      if (!A.quiet || A.from === A.to) return false;
      const d = new Date(), n = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      return A.from < A.to ? n >= A.from && n < A.to : n >= A.from || n < A.to;
    },
  };
};
