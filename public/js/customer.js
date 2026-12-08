'use strict';
/* =====================================================================================
   Customer app — "My orders" for Fast Technology / High Technology customers.
   Sign in with Google → link to your customer record (scan receipt QR, or ticket + phone)
   → see orders, receipts, points → pay your balance with mobile money.
   ===================================================================================== */
(function () {
  const CFG = window.FT_CONFIG || {}, C = window.FT_C || {};
  const CO = (CFG.companies || []).find((c) => c.id === C.co) || (CFG.companies || [])[0] || { id: 'ft', short: 'FT', name: 'Fast Technology Dry Cleaner', brand: 'Fast Technology', theme: {} };
  const TK = 'ft-c-session-' + CO.id;
  let token = ''; try { token = localStorage.getItem(TK) || ''; } catch (e) {}
  let me = null, orders = [], view = 'home';
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'TSh ' + Math.round(+n || 0).toLocaleString('en-US');
  const fmtD = (d) => { if (!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return d; } };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
  const SVC = { dry: 'Dry clean', wash: 'Wash', iron: 'Iron', fee: 'Fee' };

  /* ---------- theme ---------- */
  (function theme() {
    const t = CO.theme || {}, r = document.documentElement.style;
    const v = { '--nav': t.nav || '#0e0e0e', '--nav2': t.nav2 || t.nav || '#1c1a14', '--accent': t.accent || '#c9a227', '--accent-lt': t.accentLt || '#e6c65c', '--accent-dk': t.accentDk || '#b8921f', '--gold': t.gold || '#d4af37', '--soft': t.soft || '#f8f0d8', '--link': t.link || '#8a6a12', '--ink-on': t.ink || '#111' };
    for (const [k, val] of Object.entries(v)) r.setProperty(k, val);
  })();
  const logoHtml = (big) => CO.logo ? `<img class="c-logo${big ? ' big' : ''}" src="${esc(big && CO.logoFull ? CO.logoFull : CO.logo)}" alt="${esc(CO.name)}">` : `<div class="c-mark${big ? ' big' : ''}">${esc(CO.short)}</div>`;
  const brandLine = () => { const b = CO.brand || CO.name; return `<b>${esc(b)}</b> ${esc(CO.name.slice(b.length))}`; };

  function toast(msg) { const t = $('#ctoast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 3200); }
  function sheet(html) { $('#sheetBox').innerHTML = html; $('#sheet').hidden = false; document.body.classList.add('noscroll'); }
  function closeSheet() { $('#sheet').hidden = true; document.body.classList.remove('noscroll'); stopScan(); clearInterval(payPoll); }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

  /* ---------- server ---------- */
  async function api(path, opts = {}) {
    let r;
    try { r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token } }); }
    catch (e) { throw { message: 'No internet connection. Please try again.' }; }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { token = ''; try { localStorage.removeItem(TK); } catch (e) {} showSignIn(); throw { message: 'signed out', quiet: true }; }
    if (!r.ok) throw { message: j.error || 'Something went wrong', status: r.status, code: j.error };
    return j;
  }

  /* ---------- sign in ---------- */
  function showSignIn(note) {
    app.innerHTML = `<div class="c-hero"><div class="c-hero-in">${logoHtml(true)}${CO.logoFull ? '' : `<h1>${brandLine()}</h1>`}${CO.tagline ? `<p class="c-tag">${esc(CO.tagline)}</p>` : ''}</div></div>
      <main class="c-card c-signin"><h2>My orders</h2><p class="c-muted">Sign in to see your clothes, receipts and balance — and pay from your phone.</p>
      ${note ? `<p class="c-err">${esc(note)}</p>` : ''}<div id="gbtn" class="c-gbtn"></div>
      <ul class="c-why"><li><span>🧺</span>See when your clothes are ready</li><li><span>🧾</span>All your receipts in one place</li><li><span>📱</span>Pay with M-Pesa, Mixx, Airtel or HaloPesa</li></ul></main>
      <p class="c-foot">🔒 Secure sign-in with Google · ${esc(CO.name)}</p>`;
    renderGoogle();
  }
  let gTries = 0;
  function renderGoogle() {
    const el = $('#gbtn'); if (!el) return;
    const clientId = (CFG.googleClientIds || {})[CO.id] || CFG.googleClientId;
    if (!clientId) { el.innerHTML = '<p class="c-err">Sign-in is not set up yet.</p>'; return; }
    if (!(window.google && google.accounts && google.accounts.id)) { if (gTries++ < 100) setTimeout(renderGoogle, 150); else el.innerHTML = '<p class="c-err">Could not load Google sign-in. Check your internet.</p>'; return; }
    google.accounts.id.initialize({ client_id: clientId, callback: onCredential, auto_select: false, ux_mode: 'popup' });
    el.innerHTML = ''; google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'center', width: Math.min(320, el.clientWidth || 300) });
  }
  async function onCredential(resp) {
    app.querySelector('.c-signin').insertAdjacentHTML('beforeend', '<div class="c-wait"><span class="c-spin"></span></div>');
    try {
      const r = await fetch('/api/c/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: resp.credential, co: CO.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return showSignIn(j.error || 'Sign-in failed. Please try again.');
      token = j.token; try { localStorage.setItem(TK, token); } catch (e) {}
      start();
    } catch (e) { showSignIn('No internet connection. Please try again.'); }
  }

  /* ---------- start ---------- */
  const claimFromUrl = () => { const m = /claim=([A-Za-z0-9]{10,40})/.exec(location.hash + location.search); return m ? m[1] : ''; };
  async function start() {
    if (!token) return showSignIn();
    app.innerHTML = '<div class="c-wait"><span class="c-spin"></span><p>Loading…</p></div>';
    for (let n = 0; n < 30; n++) {
      try { me = await api('/api/c/me'); break; }
      catch (e) { if (e.quiet) return; if (e.status === 503 || !e.status) { app.innerHTML = `<div class="c-wait"><span class="c-spin"></span><p>${n > 1 ? 'Waking up the shop server — up to a minute…' : 'Loading…'}</p></div>`; await new Promise((r) => setTimeout(r, 3000)); continue; } return showSignIn(e.message); }
    }
    if (!me) return;
    const claim = claimFromUrl();
    if (claim) { try { await api('/api/c/link', { method: 'POST', body: JSON.stringify({ pub: claim }) }); history.replaceState(null, '', location.pathname); me = await api('/api/c/me'); toast('Your orders are now linked ✓'); } catch (e) { toast(e.message); } }
    if (!me.customer) return showLink();
    await loadOrders(); render();
    setInterval(() => { if (document.visibilityState === 'visible' && me && me.customer) loadOrders().then(render).catch(() => {}); }, 60000);
  }
  async function loadOrders() { const j = await api('/api/c/orders'); orders = j.orders || []; }

  /* ---------- link your account ---------- */
  function showLink(note) {
    app.innerHTML = `${topBar()}<main class="c-card"><h2>Link your orders</h2><p class="c-muted">So we know it's really you, link this account once using a receipt from us.</p>
      ${note ? `<p class="c-err">${esc(note)}</p>` : ''}
      <button class="c-btn big" id="lnScan">📷 Scan the QR code on my receipt</button>
      <div class="c-or"><span>or</span></div>
      <label class="c-f">Ticket number<input id="lnTicket" placeholder="${esc(CO.short)}0427" autocomplete="off" autocapitalize="characters"></label>
      <label class="c-f">Phone number you gave the shop<input id="lnPhone" type="tel" inputmode="tel" placeholder="07XX XXX XXX"></label>
      <button class="c-btn ghost" id="lnGo">Link my orders</button>
      <p class="c-small">You can also open the link in your WhatsApp receipt — it links automatically.</p></main>`;
    wireTop();
    $('#lnScan').onclick = () => scanSheet();
    $('#lnGo').onclick = async () => {
      const ticket = $('#lnTicket').value.trim(), phone = $('#lnPhone').value.trim();
      if (!ticket || !phone) return toast('Enter the ticket number and your phone number');
      try { await api('/api/c/link', { method: 'POST', body: JSON.stringify({ ticket, phone }) }); me = await api('/api/c/me'); await loadOrders(); toast('Linked ✓'); render(); }
      catch (e) { if (!e.quiet) showLink(e.message); }
    };
  }
  let scanStream = null, scanTimer = null;
  function stopScan() { clearInterval(scanTimer); if (scanStream) { scanStream.getTracks().forEach((t) => t.stop()); scanStream = null; } }
  async function scanSheet() {
    sheet(`<h3>Scan your receipt</h3><div class="c-scan"><video id="scVid" playsinline muted></video><div class="c-scan-frame"></div></div><p class="c-small" id="scMsg">Starting the camera…</p><button class="c-btn ghost" data-close>Cancel</button>`);
    const msg = (t) => { const e = $('#scMsg'); if (e) e.innerHTML = t; };
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return msg("This phone can't scan here. Open your <b>camera app</b>, scan the QR on the receipt, and tap the link — it links automatically.");
    try {
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const v = $('#scVid'); v.srcObject = scanStream; await v.play(); msg('Point the camera at the QR code on your receipt.');
      scanTimer = setInterval(async () => {
        try {
          const r = await det.detect(v); const raw = r && r[0] && r[0].rawValue; if (!raw) return;
          const m = /\/o\/([A-Za-z0-9]{10,40})/.exec(raw); if (!m) { msg('That QR code is not one of our receipts.'); return; }
          stopScan(); msg('Linking…');
          await api('/api/c/link', { method: 'POST', body: JSON.stringify({ pub: m[1] }) }); me = await api('/api/c/me'); await loadOrders(); closeSheet(); toast('Linked ✓'); render();
        } catch (e) { if (e && e.message && !e.quiet) { msg(esc(e.message)); } }
      }, 400);
    } catch (e) { msg('Camera not available. Allow the camera, or use the ticket number instead.'); }
  }

  /* ---------- home ---------- */
  function topBar() {
    const a = me && me.account || {};
    return `<header class="c-top"><div class="c-top-in">${logoHtml()}<div class="c-top-name">${brandLine()}</div><button class="c-av" id="avBtn" aria-label="Account">${a.picture ? `<img src="${esc(a.picture)}" alt="">` : esc((a.name || '?')[0])}</button></div></header>`;
  }
  function wireTop() {
    const b = $('#avBtn'); if (!b) return;
    b.onclick = () => {
      sheet(`<h3>${esc(me.account.name || '')}</h3><p class="c-small">${esc(me.account.email || '')}</p>${me.customer ? `<p class="c-small">Linked to <b>${esc(me.customer.name)}</b> · ${esc(me.customer.phone)}</p>` : ''}
        <button class="c-btn ghost" id="soBtn">Sign out</button><button class="c-btn ghost" data-close>Close</button>`);
      $('#soBtn').onclick = async () => { try { await api('/api/c/signout', { method: 'POST' }); } catch (e) {} token = ''; try { localStorage.removeItem(TK); } catch (e) {} closeSheet(); showSignIn(); };
    };
  }
  function status(o) {
    if (o.status === 'collected') return ['Collected', 'done'];
    if (o.status === 'cancelled') return ['Cancelled', 'off'];
    if (o.status === 'ready') return ['Ready for pickup', 'ready'];
    if (o.dueDate && o.dueDate <= today()) return ['Ready — come pick up', 'ready'];
    return [`Ready by ${fmtD(o.dueDate)}`, 'wait'];
  }
  function render() {
    if (!me || !me.customer) return showLink();
    const active = orders.filter((o) => o.status !== 'collected' && o.status !== 'cancelled'), past = orders.filter((o) => !active.includes(o));
    const owe = active.reduce((t, o) => t + o.bal, 0);
    const first = String(me.customer.name || me.account.name || '').split(' ')[0];
    app.innerHTML = `${topBar()}
      <section class="c-hi"><h1>Hello ${esc(first)} 👋</h1>
        <div class="c-stats"><div><b>${active.length}</b><span>in the shop</span></div><div><b>${owe ? money(owe) : '✓'}</b><span>${owe ? 'to pay' : 'nothing to pay'}</span></div>${me.customer.points !== null && me.customer.points !== undefined ? `<div><b>${me.customer.points}</b><span>points</span></div>` : ''}</div></section>
      <main class="c-main">
        <h2 class="c-h2">In the shop</h2>
        ${active.length ? active.map(card).join('') : '<div class="c-empty">No clothes with us right now.</div>'}
        ${past.length ? `<h2 class="c-h2">Past orders</h2><div class="c-list">${past.slice(0, 30).map((o) => `<button class="c-row" data-o="${esc(o.id)}"><span><b>${esc(o.ticket)}</b><small>${new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${o.items.filter((i) => i.service !== 'fee').reduce((t, i) => t + (+i.qty || 0), 0)} items</small></span><span class="c-pill ${status(o)[1]}">${status(o)[0]}</span></button>`).join('')}</div>` : ''}
        ${shopCard()}
      </main>`;
    wireTop();
    app.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => orderSheet(b.dataset.o)));
    app.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); paySheet(b.dataset.pay); }));
  }
  function card(o) {
    const [st, tone] = status(o); const n = o.items.filter((i) => i.service !== 'fee').reduce((t, i) => t + (+i.qty || 0), 0);
    return `<div class="c-ocard" data-o="${esc(o.id)}"><div class="c-ocard-top"><div><div class="c-ticket">${esc(o.ticket)}</div><div class="c-small">${n} item${n === 1 ? '' : 's'}${o.express ? ' · Express' : ''}${o.branch ? ' · ' + esc(o.branch) : ''}</div></div><span class="c-pill ${tone}">${esc(st)}</span></div>
      <div class="c-ocard-money"><span>Total ${money(o.total)}</span><span>${o.onAccount ? 'On account' : o.bal ? `<b>Balance ${money(o.bal)}</b>` : '<b class="c-ok">Paid ✓</b>'}</span></div>
      <div class="c-ocard-act"><button class="c-btn ghost sm">🧾 Receipt</button>${o.bal ? `<button class="c-btn sm" data-pay="${esc(o.id)}">Pay ${money(o.bal)}</button>` : ''}</div></div>`;
  }
  function shopCard() {
    const s = me.shop || {}; const ph = String(s.phone || '').replace(/[^\d+]/g, ''); const wa = ph.replace(/^\+/, '').replace(/^0/, '255');
    return `<div class="c-shop"><b>${esc(s.name || CO.name)}</b>${s.address ? `<div class="c-small">${esc(s.address)}</div>` : '<div class="c-small">Dodoma, Tanzania</div>'}
      ${ph ? `<div class="c-shop-act"><a class="c-btn ghost sm" href="tel:${esc(ph)}">📞 Call</a><a class="c-btn ghost sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">💬 WhatsApp</a></div>` : ''}</div>`;
  }
  function orderSheet(id) {
    const o = orders.find((x) => x.id === id); if (!o) return;
    const [st, tone] = status(o);
    sheet(`<div class="c-sheet-head"><div><div class="c-ticket">${esc(o.ticket)}</div><span class="c-pill ${tone}">${esc(st)}</span></div><button class="c-x" data-close aria-label="Close">×</button></div>
      ${o.pub ? `<img class="c-rcpt" src="/r/${esc(o.pub)}.jpg" alt="Receipt ${esc(o.ticket)}" onerror="this.remove()">` : ''}
      <div class="c-items">${o.items.map((i) => `<div><span>${i.service === 'fee' ? esc(i.garment) : `${esc(i.qty)} × ${esc(i.garment)} <small>${esc(SVC[i.service] || i.service || '')}</small>`}</span><span>${money((+i.qty || 0) * (+i.price || 0))}</span></div>`).join('')}</div>
      <div class="c-items tot"><div><span>Total</span><span>${money(o.total)}</span></div><div><span>Paid</span><span>${money(o.paid)}</span></div><div class="big"><span>Balance</span><span>${o.onAccount ? 'On account' : money(o.bal)}</span></div></div>
      ${o.payments.length ? `<p class="c-small">${o.payments.map((p) => `${money(p.amount)} · ${esc(p.method || '')} · ${new Date(p.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`).join('<br>')}</p>` : ''}
      ${o.bal ? `<button class="c-btn big" id="shPay">Pay ${money(o.bal)}</button>` : ''}
      ${o.pub ? `<a class="c-btn ghost" href="/r/${esc(o.pub)}.jpg" download="Receipt ${esc(o.ticket)}.jpg">Save receipt picture</a>` : ''}`);
    const b = $('#shPay'); if (b) b.onclick = () => paySheet(o.id);
  }

  /* ---------- pay with mobile money ---------- */
  let payPoll = null;
  const guess = (p) => { const d = String(p || '').replace(/\D/g, '').replace(/^255/, '0'); const pre = d.slice(0, 3); return ['074', '075', '076'].includes(pre) ? 'Mpesa' : ['065', '067', '071', '077'].includes(pre) ? 'Tigo' : ['068', '069', '078'].includes(pre) ? 'Airtel' : ['061', '062'].includes(pre) ? 'Halopesa' : ''; };
  function paySheet(id) {
    const o = orders.find((x) => x.id === id); if (!o || !o.bal) return;
    const pay = me.pay || {};
    if (!pay.enabled) {
      const s = me.shop || {};
      return sheet(`<div class="c-sheet-head"><h3>Pay ${money(o.bal)}</h3><button class="c-x" data-close>×</button></div>
        <p class="c-muted">Paying in the app is coming soon. For now you can pay:</p>
        ${s.lipa ? `<div class="c-lipa">${esc(s.lipa).replace(/\n/g, '<br>')}</div>` : ''}
        <p class="c-small">Use ticket <b>${esc(o.ticket)}</b> as the reference, or pay at the counter when you collect (${esc((s.methods || []).join(', ') || 'Cash, M-Pesa…')}).</p>
        <button class="c-btn ghost" data-close>Close</button>`);
    }
    const phone = (me.customer && me.customer.rawPhone) || '';
    sheet(`<div class="c-sheet-head"><h3>Pay ${money(o.bal)}</h3><button class="c-x" data-close>×</button></div>
      <p class="c-muted">For ticket <b>${esc(o.ticket)}</b>. You will get a prompt on your phone — enter your mobile money PIN to approve.</p>
      ${pay.test ? '<p class="c-err">Test mode — no real money moves.</p>' : ''}
      <label class="c-f">Mobile money number<input id="payPhone" type="tel" inputmode="tel" value="${esc(phone)}" placeholder="07XX XXX XXX"></label>
      <label class="c-f">Network<select id="payNet">${(pay.providers || []).map((p) => `<option value="${esc(p.id)}" ${guess(phone) === p.id ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
      <button class="c-btn big" id="payGo">Pay ${money(o.bal)}</button><p class="c-small" id="payMsg"></p>`);
    $('#payPhone').oninput = (e) => { const g = guess(e.target.value); if (g) $('#payNet').value = g; };
    $('#payGo').onclick = async () => {
      const btn = $('#payGo'); btn.disabled = true; const msg = (t) => ($('#payMsg').innerHTML = t);
      try {
        const r = await api('/api/c/pay', { method: 'POST', body: JSON.stringify({ orderId: o.id, phone: $('#payPhone').value, provider: $('#payNet').value }) });
        sheet(`<div class="c-paywait"><span class="c-spin big"></span><h3>Check your phone</h3><p class="c-muted">Enter your PIN to pay <b>${money(r.amount)}</b> for ${esc(o.ticket)}.</p><p class="c-small" id="pwMsg">Waiting for confirmation…</p><button class="c-btn ghost" data-close>Close</button></div>`);
        let n = 0; clearInterval(payPoll);
        payPoll = setInterval(async () => {
          n++; let st; try { st = await api('/api/c/pay/' + r.ref); } catch (e) { return; }
          if (st.status === 'paid') { clearInterval(payPoll); await loadOrders(); render(); sheet(`<div class="c-paywait"><div class="c-done">✓</div><h3>Paid ${money(st.amount)}</h3><p class="c-muted">Thank you! Ticket ${esc(st.ticket)} is updated.</p><button class="c-btn" data-close>Done</button></div>`); }
          else if (st.status === 'failed' || st.status === 'short') { clearInterval(payPoll); sheet(`<div class="c-paywait"><div class="c-done bad">✗</div><h3>Payment not completed</h3><p class="c-muted">No money was taken. You can try again.</p><button class="c-btn" id="again">Try again</button><button class="c-btn ghost" data-close>Close</button></div>`); $('#again').onclick = () => paySheet(o.id); }
          else if (n > 60) { clearInterval(payPoll); const m = $('#pwMsg'); if (m) m.textContent = 'Still waiting… if you paid, it will show here soon.'; }
        }, 3000);
      } catch (e) { btn.disabled = false; msg(`<span class="c-err">${esc(e.message)}</span>`); }
    };
  }

  start();
})();
