'use strict';
/* =====================================================================================
   Customer app — for Fast Technology / High Technology customers.
   Tabs: Home · Orders · (Book) · Prices · Me.  English / Kiswahili.
   Sign in with Google → link to your customer record once (scan receipt QR, or ticket + phone)
   → track clothes, receipts, pay with mobile money, book pickup & delivery, prices & offers, points.
   ===================================================================================== */
(function () {
  const CFG = window.FT_CONFIG || {}, C = window.FT_C || {};
  const CO = (CFG.companies || []).find((c) => c.id === C.co) || (CFG.companies || [])[0] || { id: 'ft', short: 'FT', name: 'Fast Technology Dry Cleaner', brand: 'Fast Technology', theme: {} };
  const BASE = (C.base || '') + '/c';
  const TK = 'ft-c-session-' + CO.id, LK = 'ft-c-lang', CK = 'ft-c-cache-' + CO.id;
  let token = ''; try { token = localStorage.getItem(TK) || ''; } catch (e) {}
  let me = null, orders = [], tab = 'home', ordTab = 'active', priceCat = '', priceQ = '';
  let lang = ''; try { lang = localStorage.getItem(LK) || ''; } catch (e) {}
  if (!lang) lang = /^sw/i.test(navigator.language || '') ? 'sw' : 'en';
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'TSh ' + Math.round(+n || 0).toLocaleString('en-US');
  const loc = () => (lang === 'sw' ? 'sw-TZ' : 'en-GB');
  const fmtD = (d) => { if (!d) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return d; } };
  const fmtT = (ms) => { try { return new Date(ms).toLocaleString(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

  /* ---------- words (English / Kiswahili) ---------- */
  const W = {
    en: {
      hello: 'Hello', home: 'Home', orders: 'Orders', book: 'Book', prices: 'Prices', me: 'Me',
      signinTitle: 'Your laundry, in your pocket', signinSub: 'Track your clothes, see receipts, pay with mobile money and book a pickup — all in one place.',
      why1: 'Know when your clothes are ready', why2: 'Free pickup & delivery requests', why3: 'Pay with M-Pesa, Mixx, Airtel, HaloPesa', why4: 'Earn points every time',
      secure: 'Secure sign-in with Google',
      linkTitle: 'Link your orders', linkSub: "So we know it's really you, link this account once using a receipt from us.", scan: 'Scan the QR on my receipt', or: 'or', ticket: 'Ticket number', phoneGiven: 'Phone number you gave the shop', linkBtn: 'Link my orders', linkHint: 'Or open the link in your WhatsApp receipt — it links automatically.', linked: 'Your orders are now linked ✓',
      inShop: 'in the shop', toPay: 'to pay', nothingToPay: 'nothing to pay', points: 'points',
      bookPickup: 'Book pickup', payNow: 'Pay', priceList: 'Price list', chat: 'WhatsApp', call: 'Call',
      yourClothes: 'Your clothes', noClothes: 'No clothes with us right now', noClothesSub: "Book a pickup and we'll come to you.",
      seeAll: 'See all', offers: 'Offers for you', useCode: 'Show this code at the counter', copied: 'Code copied',
      loyalTitle: 'Loyalty card', worth: 'worth', moreToUse: (n) => `${n} more points and you can use them`, canUse: 'You can use your points on your next order 🎉', earn: (s) => `1 point for every ${money(s)} you pay`,
      requests: 'Pickups & deliveries', waiting: 'Waiting for the shop', confirmed: 'Confirmed', done: 'Done', cancel: 'Cancel', cancelQ: 'Cancel this request?', cancelled: 'Request cancelled',
      active: 'In the shop', history: 'History', noHistory: 'No past orders yet.',
      st_received: 'Received', st_cleaning: 'Cleaning', st_ready: 'Ready', st_collected: 'Collected', cancelledSt: 'Cancelled',
      readyBy: 'Ready by', readyPick: 'Ready — come pick up', items: (n) => `${n} item${n === 1 ? '' : 's'}`, express: 'Express',
      total: 'Total', paid: 'Paid', balance: 'Balance', onAccount: 'On account', paidOk: 'Paid ✓',
      receipt: 'Receipt', deliverMe: 'Deliver to me', rate: 'Rate us', rated: 'Thanks for rating', saveReceipt: 'Save receipt picture',
      pickupT: 'Pick up from me', deliveryT: 'Deliver to me', whichOrder: 'Which order?', day: 'Day', today: 'Today', tomorrow: 'Tomorrow', other: 'Other day', time: 'Time',
      morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', anyTime: 'Any time', address: 'Address or landmark', addressPh: 'e.g. Area D, near the mosque, blue gate', myLoc: '📍 Use my location', locOk: 'Location added ✓', noLoc: 'Could not get your location', notes: 'Notes for the rider (optional)', notesPh: 'e.g. 2 suits and 5 shirts, call when near',
      sendReq: 'Send request', reqSent: 'Request sent!', reqSentSub: "The shop will confirm and you'll get a message. Thank you!", okBtn: 'OK',
      searchPrices: 'Search: shirt, suit, duvet…', all: 'All', dry: 'Dry clean', wash: 'Wash', iron: 'Iron', fee: 'Fee', expressNote: (p, d) => `Normal: ready in ${d} day${d === 1 ? '' : 's'} · Express: +${p}%`, noPrices: 'Ask the shop for prices.',
      profile: 'My details', name: 'Name', bday: 'Birthday', save: 'Save', saved: 'Saved ✓', language: 'Language', notif: 'Notifications', notifSub: 'Get a message when your clothes are ready', notifOn: 'Notifications are on ✓', notifOff: 'Turn on', notifBlocked: 'Notifications are blocked in your phone settings',
      shop: 'Our shop', hours: 'Opening hours', branches: 'Branches', getApp: 'Get the Android app', signOut: 'Sign out', linkedTo: 'Linked to',
      payTitle: 'Pay', payFor: 'For ticket', payHow: 'You will get a prompt on your phone — enter your mobile money PIN to approve.', mmNumber: 'Mobile money number', testMode: 'Test mode — no real money moves.',
      checkPhone: 'Check your phone', enterPin: (a, t) => `Enter your PIN to pay <b>${a}</b> for ${t}.`, waitingConf: 'Waiting for confirmation…', stillWaiting: 'Still waiting… if you paid, it will show here soon.', paidTitle: (a) => `Paid ${a}`, thanksUpdated: (t) => `Thank you! Ticket ${t} is updated.`, notDone: 'Payment not completed', noMoney: 'No money was taken. You can try again.', tryAgain: 'Try again', close: 'Close', doneBtn: 'Done',
      payLater: 'Paying in the app is coming soon. For now you can pay:', payRef: (t) => `Use ticket <b>${t}</b> as the reference, or pay at the counter when you collect.`,
      rateTitle: 'How did we do?', rateSub: 'Your answer goes straight to the owner.', rateComment: 'Tell us more (optional)', send: 'Send', thanks: 'Thank you! 🙏',
      offline: 'No internet connection. Please try again.', wake: 'Waking up the shop server — up to a minute…', loading: 'Loading…',
      notifAsk: 'Get a message when your clothes are ready', notifAskBtn: 'Turn on',
      scanTitle: 'Scan your receipt', scanStart: 'Starting the camera…', scanPoint: 'Point the camera at the QR code on your receipt.', scanNo: "This phone can't scan here. Open your <b>camera app</b>, scan the QR on the receipt, and tap the link — it links automatically.", scanCam: 'Camera not available. Allow the camera, or use the ticket number instead.', notOurs: 'That QR code is not one of our receipts.', linking: 'Linking…'
    },
    sw: {
      hello: 'Habari', home: 'Nyumbani', orders: 'Oda', book: 'Agiza', prices: 'Bei', me: 'Mimi',
      signinTitle: 'Nguo zako, mfukoni mwako', signinSub: 'Fuatilia nguo zako, ona risiti, lipa kwa simu na agiza tuzichukue — mahali pamoja.',
      why1: 'Jua nguo zako zikiwa tayari', why2: 'Omba tuchukue na kuleta nguo', why3: 'Lipa kwa M-Pesa, Mixx, Airtel, HaloPesa', why4: 'Pata pointi kila unapolipa',
      secure: 'Kuingia salama kwa Google',
      linkTitle: 'Unganisha oda zako', linkSub: 'Ili tujue ni wewe, unganisha akaunti hii mara moja kwa kutumia risiti yetu.', scan: 'Skani QR kwenye risiti yangu', or: 'au', ticket: 'Namba ya tiketi', phoneGiven: 'Namba ya simu uliyowapa dukani', linkBtn: 'Unganisha oda zangu', linkHint: 'Au fungua kiungo kwenye risiti ya WhatsApp — inaunganisha yenyewe.', linked: 'Oda zako zimeunganishwa ✓',
      inShop: 'dukani', toPay: 'kulipa', nothingToPay: 'hakuna deni', points: 'pointi',
      bookPickup: 'Tuchukue nguo', payNow: 'Lipa', priceList: 'Orodha ya bei', chat: 'WhatsApp', call: 'Piga simu',
      yourClothes: 'Nguo zako', noClothes: 'Hakuna nguo zako dukani sasa', noClothesSub: 'Agiza tuje tuchukue nguo kwako.',
      seeAll: 'Ona zote', offers: 'Ofa zako', useCode: 'Onyesha namba hii dukani', copied: 'Namba imenakiliwa',
      loyalTitle: 'Kadi ya pointi', worth: 'thamani', moreToUse: (n) => `Pointi ${n} zaidi uweze kuzitumia`, canUse: 'Unaweza kutumia pointi zako kwenye oda ijayo 🎉', earn: (s) => `Pointi 1 kwa kila ${money(s)} unayolipa`,
      requests: 'Kuchukua na kuleta', waiting: 'Inasubiri duka', confirmed: 'Imethibitishwa', done: 'Imekamilika', cancel: 'Ghairi', cancelQ: 'Ghairi ombi hili?', cancelled: 'Ombi limeghairiwa',
      active: 'Dukani', history: 'Zilizopita', noHistory: 'Bado hakuna oda zilizopita.',
      st_received: 'Imepokelewa', st_cleaning: 'Inasafishwa', st_ready: 'Tayari', st_collected: 'Imechukuliwa', cancelledSt: 'Imeghairiwa',
      readyBy: 'Tayari', readyPick: 'Tayari — karibu uchukue', items: (n) => `vitu ${n}`, express: 'Haraka',
      total: 'Jumla', paid: 'Imelipwa', balance: 'Deni', onAccount: 'Kwenye akaunti', paidOk: 'Imelipwa ✓',
      receipt: 'Risiti', deliverMe: 'Niletee', rate: 'Tupe maoni', rated: 'Asante kwa maoni', saveReceipt: 'Hifadhi picha ya risiti',
      pickupT: 'Mje mchukue', deliveryT: 'Niletee', whichOrder: 'Oda ipi?', day: 'Siku', today: 'Leo', tomorrow: 'Kesho', other: 'Siku nyingine', time: 'Muda',
      morning: 'Asubuhi', afternoon: 'Mchana', evening: 'Jioni', anyTime: 'Wakati wowote', address: 'Anwani au alama', addressPh: 'mf. Area D, karibu na msikiti, geti la bluu', myLoc: '📍 Tumia mahali nilipo', locOk: 'Mahali pameongezwa ✓', noLoc: 'Imeshindikana kupata mahali ulipo', notes: 'Maelezo kwa dereva (si lazima)', notesPh: 'mf. suti 2 na mashati 5, nipigie ukikaribia',
      sendReq: 'Tuma ombi', reqSent: 'Ombi limetumwa!', reqSentSub: 'Duka litathibitisha na utapata ujumbe. Asante!', okBtn: 'Sawa',
      searchPrices: 'Tafuta: shati, suti, duvet…', all: 'Zote', dry: 'Dry clean', wash: 'Kufua', iron: 'Kupiga pasi', fee: 'Ada', expressNote: (p, d) => `Kawaida: tayari baada ya siku ${d} · Haraka: +${p}%`, noPrices: 'Uliza dukani kuhusu bei.',
      profile: 'Taarifa zangu', name: 'Jina', bday: 'Siku ya kuzaliwa', save: 'Hifadhi', saved: 'Imehifadhiwa ✓', language: 'Lugha', notif: 'Taarifa', notifSub: 'Pata ujumbe nguo zako zikiwa tayari', notifOn: 'Taarifa zimewashwa ✓', notifOff: 'Washa', notifBlocked: 'Taarifa zimezuiwa kwenye mipangilio ya simu yako',
      shop: 'Duka letu', hours: 'Muda wa kazi', branches: 'Matawi', getApp: 'Pakua app ya Android', signOut: 'Toka', linkedTo: 'Imeunganishwa na',
      payTitle: 'Lipa', payFor: 'Kwa tiketi', payHow: 'Utapata ujumbe kwenye simu — weka PIN yako ya pesa kuidhinisha.', mmNumber: 'Namba ya pesa ya simu', testMode: 'Majaribio — hakuna pesa halisi.',
      checkPhone: 'Angalia simu yako', enterPin: (a, t) => `Weka PIN kulipa <b>${a}</b> kwa ${t}.`, waitingConf: 'Inasubiri uthibitisho…', stillWaiting: 'Bado inasubiri… kama umelipa, itaonekana hapa hivi punde.', paidTitle: (a) => `Umelipa ${a}`, thanksUpdated: (t) => `Asante! Tiketi ${t} imesasishwa.`, notDone: 'Malipo hayajakamilika', noMoney: 'Hakuna pesa iliyokatwa. Unaweza kujaribu tena.', tryAgain: 'Jaribu tena', close: 'Funga', doneBtn: 'Sawa',
      payLater: 'Kulipa ndani ya app kunakuja hivi karibuni. Kwa sasa unaweza kulipa:', payRef: (t) => `Tumia tiketi <b>${t}</b> kama kumbukumbu, au lipa dukani unapochukua.`,
      rateTitle: 'Tumefanyaje?', rateSub: 'Jibu lako linaenda moja kwa moja kwa mmiliki.', rateComment: 'Tuambie zaidi (si lazima)', send: 'Tuma', thanks: 'Asante! 🙏',
      offline: 'Hakuna mtandao. Tafadhali jaribu tena.', wake: 'Tunaamsha seva ya duka — hadi dakika moja…', loading: 'Inapakia…',
      notifAsk: 'Pata ujumbe nguo zako zikiwa tayari', notifAskBtn: 'Washa',
      scanTitle: 'Skani risiti yako', scanStart: 'Inawasha kamera…', scanPoint: 'Elekeza kamera kwenye QR ya risiti yako.', scanNo: 'Simu hii haiwezi kuskani hapa. Fungua <b>app ya kamera</b>, skani QR ya risiti, kisha bofya kiungo — inaunganisha yenyewe.', scanCam: 'Kamera haipatikani. Ruhusu kamera, au tumia namba ya tiketi.', notOurs: 'QR hii si ya risiti zetu.', linking: 'Inaunganisha…'
    }
  };
  const t = (k, ...a) => { const v = (W[lang] && W[lang][k]) ?? W.en[k]; return typeof v === 'function' ? v(...a) : (v ?? k); };

  /* ---------- icons ---------- */
  const IC = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    orders: '<path d="M8 4h8l1 3H7z"/><rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 12h6M9 16h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    bike: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17h6l3-7h3M9 10h4M15 10l3 7"/>',
    card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    chat: '<path d="M4 18.5V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8z"/><path d="M8 9h8M8 12h5"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2-4-6-4-6-1.5S10 8 12 8c2 0 6 1 6-1.5S14 4 12 8"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    shirt: '<path d="M8 3 4 5.5 2.5 9.5l3 1.5V21h13V11l3-1.5L20 5.5 16 3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3Z"/>',
    bubble: '<circle cx="9" cy="14" r="5"/><circle cx="16.5" cy="7.5" r="3.5"/><circle cx="18" cy="16" r="2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    bag: '<path d="M6 8h12l-1 12H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    out: '<path d="M10 5H5v14h5M15 8l4 4-4 4M19 12H9"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>'
  };
  const ic = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IC[k] || ''}</svg>`;

  /* ---------- theme ---------- */
  (function theme() {
    const th = CO.theme || {}, r = document.documentElement.style;
    const v = { '--nav': th.nav || '#0e0e0e', '--nav2': th.nav2 || th.nav || '#1c1a14', '--accent': th.accent || '#c9a227', '--accent-lt': th.accentLt || '#e6c65c', '--accent-dk': th.accentDk || '#b8921f', '--gold': th.gold || '#d4af37', '--soft': th.soft || '#f8f0d8', '--link': th.link || '#8a6a12', '--ink-on': th.ink || '#111' };
    for (const [k, val] of Object.entries(v)) r.setProperty(k, val);
  })();
  const logoHtml = (big) => CO.logo ? `<img class="c-logo${big ? ' big' : ''}" src="${esc(big && CO.logoFull ? CO.logoFull : CO.logo)}" alt="${esc(CO.name)}">` : `<div class="c-mark${big ? ' big' : ''}">${esc(CO.short)}</div>`;
  const brandLine = () => { const b = CO.brand || CO.name; return `<b>${esc(b)}</b> <span>${esc(CO.name.slice(b.length))}</span>`; };

  function toast(msg) { const el = $('#ctoast'); el.textContent = msg; el.hidden = false; clearTimeout(el._h); el._h = setTimeout(() => (el.hidden = true), 3000); }
  function sheet(html) { $('#sheetBox').innerHTML = `<div class="c-grab"></div>${html}`; $('#sheet').hidden = false; document.body.classList.add('noscroll'); }
  function closeSheet() { const was = !$('#sheet').hidden; $('#sheet').hidden = true; document.body.classList.remove('noscroll'); stopScan(); clearInterval(payPoll); if (was && me && me.customer && app.querySelector('.c-nav')) render(); }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

  /* ---------- server ---------- */
  async function api(path, opts = {}) {
    let r;
    try { r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token } }); }
    catch (e) { throw { message: t('offline') }; }
    // while Render wakes the server up it answers with its own page, not ours: treat that as "still starting"
    if (!/json/.test(r.headers.get('content-type') || '') || r.headers.get('x-ft-app') !== '1') throw { message: t('wake'), status: 503 };
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { token = ''; try { localStorage.removeItem(TK); localStorage.removeItem(CK); } catch (e) {} showSignIn(); throw { message: 'signed out', quiet: true }; }
    if (!r.ok) throw { message: j.error || 'Something went wrong', status: r.status, code: j.error };
    return j;
  }
  const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

  /* ---------- sign in ---------- */
  function langSwitch() { return `<div class="c-lang"><button class="${lang === 'en' ? 'on' : ''}" data-lang="en">English</button><button class="${lang === 'sw' ? 'on' : ''}" data-lang="sw">Kiswahili</button></div>`; }
  function wireLang(after) { app.querySelectorAll('[data-lang]').forEach((b) => (b.onclick = () => setLang(b.dataset.lang, after))); }
  function setLang(l, after) {
    lang = l; try { localStorage.setItem(LK, l); } catch (e) {}
    document.documentElement.lang = l;
    if (me && me.customer) post('/api/c/profile', { lang: l }).catch(() => {});
    (after || render)();
  }
  function showSignIn(note) {
    app.innerHTML = `<div class="c-hero"><div class="c-bubbles">${'<i></i>'.repeat(8)}</div><div class="c-hero-in">${langSwitch()}${logoHtml(true)}${CO.logoFull ? '' : `<h1>${brandLine()}</h1>`}${CO.tagline ? `<p class="c-tag">${esc(CO.tagline)}</p>` : ''}</div></div>
      <main class="c-card c-signin"><h2>${t('signinTitle')}</h2><p class="c-muted">${t('signinSub')}</p>
      ${note ? `<p class="c-err">${esc(note)}</p>` : ''}<div id="gbtn" class="c-gbtn"></div>
      <div class="c-why">${[['bell', 'why1'], ['bike', 'why2'], ['card', 'why3'], ['star', 'why4']].map(([i, k]) => `<div><span>${ic(i)}</span>${t(k)}</div>`).join('')}</div></main>
      <p class="c-foot">🔒 ${t('secure')} · ${esc(CO.name)}</p>`;
    wireLang(() => showSignIn(note));
    renderGoogle();
  }
  let gTries = 0;
  function renderGoogle() {
    const el = $('#gbtn'); if (!el) return;
    const clientId = (CFG.googleClientIds || {})[CO.id] || CFG.googleClientId;
    if (!clientId) { el.innerHTML = '<p class="c-err">Sign-in is not set up yet.</p>'; return; }
    if (!(window.google && google.accounts && google.accounts.id)) { if (gTries++ < 100) setTimeout(renderGoogle, 150); else el.innerHTML = `<p class="c-err">${t('offline')}</p>`; return; }
    google.accounts.id.initialize({ client_id: clientId, callback: onCredential, auto_select: false, ux_mode: 'popup' });
    el.innerHTML = ''; google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', logo_alignment: 'center', locale: lang, width: Math.min(320, el.clientWidth || 300) });
  }
  async function onCredential(resp) {
    app.querySelector('.c-signin').insertAdjacentHTML('beforeend', '<div class="c-wait"><span class="c-spin"></span></div>');
    try {
      const r = await fetch('/api/c/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: resp.credential, co: CO.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return showSignIn(j.error || 'Sign-in failed. Please try again.');
      token = j.token; try { localStorage.setItem(TK, token); } catch (e) {}
      start();
    } catch (e) { showSignIn(t('offline')); }
  }

  /* ---------- start ---------- */
  const claimFromUrl = () => { const m = /claim=([A-Za-z0-9]{10,40})/.exec(location.hash + location.search); return m ? m[1] : ''; };
  const waitScreen = (msg) => (app.innerHTML = `<div class="c-splash">${logoHtml(true)}<span class="c-spin"></span><p>${esc(msg)}</p></div>`);
  async function loadMe() { me = await api('/api/c/me'); if (me.profile && me.profile.lang && me.profile.lang !== lang) { lang = me.profile.lang; try { localStorage.setItem(LK, lang); } catch (e) {} } document.documentElement.lang = lang; }
  const saveCache = () => { try { localStorage.setItem(CK, JSON.stringify({ me, orders, at: Date.now() })); } catch (e) {} };
  function syncing(on) {
    let el = $('#csync');
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'csync'; el.className = 'c-sync'; document.body.appendChild(el); }
    el.innerHTML = `<span class="c-spin"></span>${lang === 'sw' ? 'Inasasisha…' : 'Updating…'}`;
  }
  async function start() {
    if (!token) return showSignIn();
    registerSW();
    let cached = null; try { cached = JSON.parse(localStorage.getItem(CK) || 'null'); } catch (e) {}
    const claim = claimFromUrl();
    if (cached && cached.me && cached.me.customer && !claim) {
      // open straight away with what we showed last time, then update quietly
      me = cached.me; orders = cached.orders || []; lang = (me.profile && me.profile.lang) || lang;
      const h = (location.hash || '').replace('#', ''); if (['home', 'orders', 'prices', 'me'].includes(h)) tab = h;
      render(); syncing(true);
    } else waitScreen(t('loading'));
    for (let n = 0; ; n++) {
      try { await loadMe(); break; }
      catch (e) {
        if (e.quiet) return syncing(false);
        if (e.status === 503 || !e.status) { if (!cached || claim) waitScreen(n > 1 ? t('wake') : t('loading')); await new Promise((r) => setTimeout(r, Math.min(3000 + n * 500, 8000))); continue; }
        syncing(false); return showSignIn(e.message);
      }
    }
    if (claim) { try { await post('/api/c/link', { pub: claim }); await loadMe(); toast(t('linked')); } catch (e) { toast(e.message); } history.replaceState(null, '', location.pathname); }
    if (!me.customer) { syncing(false); return showLink(); }
    try { await loadOrders(); } catch (e) { /* keep cached */ }
    saveCache(); syncing(false);
    const h = (location.hash || '').replace('#', ''); if (['home', 'orders', 'prices', 'me'].includes(h)) tab = h;
    if ($('#sheet').hidden) render();
    setInterval(() => { if (document.visibilityState === 'visible' && me && me.customer && $('#sheet').hidden) refresh(); }, 45000);
    window.addEventListener('hashchange', () => { const x = location.hash.replace('#', ''); if (['home', 'orders', 'prices', 'me'].includes(x) && x !== tab) { tab = x; render(); } });
  }
  function registerSW() { try { if ('serviceWorker' in navigator) navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE }).catch(() => {}); } catch (e) {} }
  async function loadOrders() { const j = await api('/api/c/orders'); orders = j.orders || []; }
  async function refresh() { try { await Promise.all([loadMe(), loadOrders()]); saveCache(); if ($('#sheet').hidden) render(); } catch (e) { /* offline */ } }

  /* ---------- link your account ---------- */
  function showLink(note) {
    app.innerHTML = `${topBar()}<div class="c-linkhero">${ic('receipt', 'big')}</div><main class="c-card c-linkcard"><h2>${t('linkTitle')}</h2><p class="c-muted">${t('linkSub')}</p>
      ${note ? `<p class="c-err">${esc(note)}</p>` : ''}
      <button class="c-btn big" id="lnScan">📷 ${t('scan')}</button>
      <div class="c-or"><span>${t('or')}</span></div>
      <label class="c-f">${t('ticket')}<input id="lnTicket" placeholder="${esc(CO.short)}0427" autocomplete="off" autocapitalize="characters"></label>
      <label class="c-f">${t('phoneGiven')}<input id="lnPhone" type="tel" inputmode="tel" placeholder="07XX XXX XXX"></label>
      <button class="c-btn dark" id="lnGo">${t('linkBtn')}</button>
      <p class="c-small">${t('linkHint')}</p>${langSwitch()}</main>`;
    wireTop(); wireLang(() => showLink(note));
    $('#lnScan').onclick = () => scanSheet();
    $('#lnGo').onclick = async () => {
      const ticket = $('#lnTicket').value.trim(), phone = $('#lnPhone').value.trim();
      if (!ticket || !phone) return toast(t('ticket') + ' + ' + t('phoneGiven'));
      try { await post('/api/c/link', { ticket, phone }); await loadMe(); await loadOrders(); toast(t('linked')); render(); }
      catch (e) { if (!e.quiet) showLink(e.message); }
    };
  }
  let scanStream = null, scanTimer = null;
  function stopScan() { clearInterval(scanTimer); if (scanStream) { scanStream.getTracks().forEach((x) => x.stop()); scanStream = null; } }
  async function scanSheet() {
    sheet(`<h3>${t('scanTitle')}</h3><div class="c-scan"><video id="scVid" playsinline muted></video><div class="c-scan-frame"></div></div><p class="c-small" id="scMsg">${t('scanStart')}</p><button class="c-btn ghost" data-close>${t('close')}</button>`);
    const msg = (x) => { const e = $('#scMsg'); if (e) e.innerHTML = x; };
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) return msg(t('scanNo'));
    try {
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const v = $('#scVid'); v.srcObject = scanStream; await v.play(); msg(t('scanPoint'));
      scanTimer = setInterval(async () => {
        try {
          const r = await det.detect(v); const raw = r && r[0] && r[0].rawValue; if (!raw) return;
          const m = /\/o\/([A-Za-z0-9]{10,40})/.exec(raw); if (!m) { msg(t('notOurs')); return; }
          stopScan(); msg(t('linking'));
          await post('/api/c/link', { pub: m[1] }); await loadMe(); await loadOrders(); closeSheet(); toast(t('linked')); render();
        } catch (e) { if (e && e.message && !e.quiet) msg(esc(e.message)); }
      }, 400);
    } catch (e) { msg(t('scanCam')); }
  }

  /* ---------- order helpers ---------- */
  const isActive = (o) => o.status !== 'collected' && o.status !== 'cancelled';
  const nItems = (o) => o.items.filter((i) => i.service !== 'fee').reduce((s, i) => s + (+i.qty || 0), 0);
  function stepOf(o) {
    if (o.status === 'collected') return 3;
    if (o.status === 'ready') return 2;
    if (o.status === 'processing') return 1;
    if (!(me.shop || {}).stages && o.dueDate && o.dueDate <= today()) return 2; // shop doesn't mark "ready": go by the ready-by date
    return (me.shop || {}).stages ? 0 : 1;
  }
  function statusPill(o) {
    if (o.status === 'cancelled') return `<span class="c-pill off">${t('cancelledSt')}</span>`;
    const s = stepOf(o);
    if (s === 3) return `<span class="c-pill done">${t('st_collected')}</span>`;
    if (s === 2) return `<span class="c-pill ready">${t('readyPick')}</span>`;
    return `<span class="c-pill wait">${t('readyBy')} ${fmtD(o.dueDate)}</span>`;
  }
  function tracker(o, big) {
    if (o.status === 'cancelled') return '';
    const s = stepOf(o), at = o.statusAt || {};
    const steps = [['st_received', 'bag', at.received || o.createdAt], ['st_cleaning', 'bubble', at.processing], ['st_ready', 'shirt', at.ready || (s >= 2 && !at.ready ? null : null)], ['st_collected', 'check', at.collected]];
    return `<div class="c-track${big ? ' big' : ''}" style="--p:${(s / 3) * 100}%"><div class="c-track-line"><i></i></div>${steps.map(([k, i, when], n) => `<div class="c-step ${n < s ? 'done' : n === s ? 'now' : ''}"><span class="c-dot">${ic(n < s ? 'check' : i)}</span><b>${t(k)}</b>${big && when && n <= s ? `<small>${fmtT(when)}</small>` : big && n === 2 && s < 2 && o.dueDate ? `<small>${fmtD(o.dueDate)}</small>` : ''}</div>`).join('')}</div>`;
  }

  /* ---------- layout ---------- */
  function topBar() {
    const a = (me && me.account) || {};
    return `<header class="c-top"><div class="c-top-in">${logoHtml()}<div class="c-top-name">${brandLine()}</div><button class="c-av" id="avBtn" aria-label="${t('me')}">${a.picture ? `<img src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : esc((a.name || '?')[0])}</button></div></header>`;
  }
  function wireTop() { const b = $('#avBtn'); if (b) b.onclick = () => (me && me.customer ? go('me') : null); }
  function bottomNav() {
    const act = orders.filter(isActive).length;
    const item = (k, i) => `<button class="c-nav-i ${tab === k ? 'on' : ''}" data-tab="${k}">${ic(i)}<span>${t(k)}</span>${k === 'orders' && act ? `<em>${act}</em>` : ''}</button>`;
    return `<nav class="c-nav">${item('home', 'home')}${item('orders', 'orders')}<button class="c-nav-fab" id="fabBook" aria-label="${t('bookPickup')}">${ic('bike')}<span>${t('book')}</span></button>${item('prices', 'tag')}${item('me', 'user')}</nav>`;
  }
  function go(k) { tab = k; if (location.hash !== '#' + k) history.replaceState(null, '', '#' + k); render(); window.scrollTo(0, 0); }
  function render() {
    if (!me || !me.customer) return showLink();
    const body = { home: homeView, orders: ordersView, prices: pricesView, me: meView }[tab] || homeView;
    app.innerHTML = `${topBar()}<div class="c-page c-page-${tab}">${body()}</div>${bottomNav()}`;
    wireTop();
    app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => go(b.dataset.tab)));
    $('#fabBook').onclick = () => bookSheet();
    app.querySelectorAll('[data-o]').forEach((b) => (b.onclick = (e) => { if (e.target.closest('button,a')) return; orderSheet(b.dataset.o); }));
    app.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => orderSheet(b.dataset.open)));
    app.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => paySheet(b.dataset.pay)));
    app.querySelectorAll('[data-deliver]').forEach((b) => (b.onclick = () => bookSheet('delivery', b.dataset.deliver)));
    app.querySelectorAll('[data-rate]').forEach((b) => (b.onclick = () => rateSheet(b.dataset.rate)));
    app.querySelectorAll('[data-book]').forEach((b) => (b.onclick = () => bookSheet(b.dataset.book || 'pickup')));
    app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
    app.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => { try { navigator.clipboard.writeText(b.dataset.copy); } catch (e) {} toast(t('copied') + ': ' + b.dataset.copy); }));
    app.querySelectorAll('[data-cancelreq]').forEach((b) => (b.onclick = async () => { if (!confirm(t('cancelQ'))) return; try { await post('/api/c/pickup/cancel', { id: b.dataset.cancelreq }); toast(t('cancelled')); await refresh(); } catch (e) { toast(e.message); } }));
    app.querySelectorAll('[data-notif]').forEach((b) => (b.onclick = () => turnOnNotifications()));
    ({ prices: wirePrices, me: wireMe, orders: wireOrders }[tab] || (() => {}))();
  }

  /* ---------- HOME ---------- */
  function homeView() {
    const active = orders.filter(isActive);
    const owe = active.reduce((s, o) => s + o.bal, 0);
    const first = String(me.customer.name || me.account.name || '').split(' ')[0];
    const hour = +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
    const greet = lang === 'sw' ? 'Habari' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const shop = me.shop || {}; const ph = String(shop.phone || '').replace(/[^\d+]/g, ''); const wa = ph.replace(/^\+/, '').replace(/^0/, '255');
    const L = me.loyalty, pts = me.customer.points;
    const notifAsk = me.push && 'PushManager' in window && typeof Notification !== 'undefined' && Notification.permission === 'default' && active.length;
    return `
      <section class="c-hi"><div class="c-bubbles">${'<i></i>'.repeat(6)}</div>
        <p class="c-hi-greet">${greet},</p><h1>${esc(first)} 👋</h1>
        <div class="c-stats"><button data-go="orders"><b>${active.length}</b><span>${t('inShop')}</span></button><button ${owe ? `data-pay="${esc((active.find((o) => o.bal) || {}).id || '')}"` : ''}><b>${owe ? Math.round(owe).toLocaleString('en-US') : '✓'}</b><span>${owe ? 'TSh · ' + t('toPay') : t('nothingToPay')}</span></button>${pts !== null && pts !== undefined ? `<button data-go="me"><b>${pts}</b><span>${t('points')}</span></button>` : ''}</div>
      </section>
      <div class="c-main">
        <div class="c-quick">
          <button data-book="pickup"><span class="q1">${ic('bike')}</span>${t('bookPickup')}</button>
          <button ${owe ? `data-pay="${esc((active.find((o) => o.bal) || {}).id || '')}"` : 'data-go="orders"'}><span class="q2">${ic('card')}</span>${t('payNow')}</button>
          <button data-go="prices"><span class="q3">${ic('tag')}</span>${t('priceList')}</button>
          ${ph ? `<a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener"><span class="q4">${ic('chat')}</span>${t('chat')}</a>` : `<button data-go="me"><span class="q4">${ic('user')}</span>${t('me')}</button>`}
        </div>
        ${notifAsk ? `<div class="c-banner">${ic('bell')}<span>${t('notifAsk')}</span><button class="c-btn sm" data-notif>${t('notifAskBtn')}</button></div>` : ''}
        <div class="c-sec"><h2>${t('yourClothes')}</h2>${active.length ? `<button class="c-link" data-go="orders">${t('seeAll')}</button>` : ''}</div>
        ${active.length ? active.slice(0, 3).map((o) => orderCard(o)).join('') : `<div class="c-emptycard"><div class="c-empty-ill">${ic('shirt')}</div><b>${t('noClothes')}</b><p>${t('noClothesSub')}</p><button class="c-btn big" data-book="pickup">${ic('bike')} ${t('bookPickup')}</button></div>`}
        ${pickupsBlock()}
        ${offersBlock()}
        ${L && pts !== null && pts !== undefined ? loyaltyCard(L, pts) : ''}
        ${shopCard()}
      </div>`;
  }
  function pickupsBlock() {
    const l = me.pickups || []; if (!l.length) return '';
    return `<div class="c-sec"><h2>${t('requests')}</h2></div><div class="c-list">${l.map((d) => `<div class="c-req"><span class="c-req-ic ${d.type}">${ic(d.type === 'pickup' ? 'bike' : 'gift')}</span><div class="c-req-b"><b>${d.type === 'pickup' ? t('pickupT') : t('deliveryT')}${d.ticket ? ' · ' + esc(d.ticket) : ''}</b><small>${fmtD(d.date)}${d.time ? ' · ' + esc(d.time) : ''} · ${esc(String(d.address).replace(/ \(map: .*\)$/, ''))}</small>
      <span class="c-pill ${d.status === 'done' ? 'done' : d.confirmed ? 'ready' : 'wait'}">${d.status === 'done' ? t('done') : d.confirmed ? t('confirmed') : t('waiting')}</span></div>${d.status !== 'done' ? `<button class="c-x sm" data-cancelreq="${esc(d.id)}" aria-label="${t('cancel')}">${ic('x')}</button>` : ''}</div>`).join('')}</div>`;
  }
  function offersBlock() {
    const l = me.offers || []; if (!l.length) return '';
    return `<div class="c-sec"><h2>${t('offers')}</h2></div><div class="c-offers">${l.map((x, n) => `<div class="c-offer o${n % 3}"><div class="c-offer-big">${x.type === 'amt' ? money(x.value) : x.value + '%'}<small>${lang === 'sw' ? 'punguzo' : 'OFF'}</small></div><p>${esc(x.description || '')}${x.minSpend ? ` · min ${money(x.minSpend)}` : ''}</p><button class="c-code" data-copy="${esc(x.code)}">${esc(x.code)}</button><small>${t('useCode')}${x.expires ? ' · ' + fmtD(x.expires) : ''}</small></div>`).join('')}</div>`;
  }
  function loyaltyCard(L, pts) {
    const need = Math.max(0, L.minRedeem - pts), pct = Math.min(100, (pts / Math.max(1, L.minRedeem)) * 100);
    return `<div class="c-loyal"><div class="c-loyal-top"><span>${ic('star')} ${t('loyalTitle')}</span>${logoHtml()}</div>
      <div class="c-loyal-pts"><b>${pts}</b> ${t('points')}<small>${t('worth')} ${money(pts * L.pointValue)}</small></div>
      <div class="c-loyal-bar"><i style="width:${pct}%"></i></div>
      <p>${need ? t('moreToUse', need) : t('canUse')}</p><small>${t('earn', L.spendPerPoint)} · ${esc(me.customer.name)}</small></div>`;
  }
  function shopCard() {
    const s = me.shop || {}; const ph = String(s.phone || '').replace(/[^\d+]/g, ''); const wa = ph.replace(/^\+/, '').replace(/^0/, '255');
    return `<div class="c-shop">${logoHtml()}<div class="c-shop-b"><b>${esc(s.name || CO.name)}</b><small>${ic('pin')} ${esc(s.address || 'Dodoma, Tanzania')}</small>${s.hours ? `<small>${ic('clock')} ${esc(s.hours)}</small>` : ''}</div></div>
      ${ph ? `<div class="c-shop-act"><a class="c-btn ghost sm" href="tel:${esc(ph)}">${ic('phone')} ${t('call')}</a><a class="c-btn ghost sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${ic('chat')} ${t('chat')}</a></div>` : ''}`;
  }
  function orderCard(o) {
    return `<div class="c-ocard" data-o="${esc(o.id)}"><div class="c-ocard-top"><div><div class="c-ticket">${esc(o.ticket)}</div><div class="c-small">${t('items', nItems(o))}${o.express ? ' · ⚡ ' + t('express') : ''}${o.branch ? ' · ' + esc(o.branch) : ''}</div></div>${statusPill(o)}</div>
      ${tracker(o)}
      <div class="c-ocard-money"><span>${t('total')} <b>${money(o.total)}</b></span><span>${o.onAccount ? t('onAccount') : o.bal ? `<b class="c-due">${t('balance')} ${money(o.bal)}</b>` : `<b class="c-ok">${t('paidOk')}</b>`}</span></div>
      <div class="c-ocard-act"><button class="c-btn ghost sm" data-open="${esc(o.id)}">${ic('receipt')} ${t('receipt')}</button>${o.bal ? `<button class="c-btn sm accent" data-pay="${esc(o.id)}">${ic('card')} ${t('payNow')} ${money(o.bal)}</button>` : stepOf(o) === 2 ? `<button class="c-btn sm accent" data-deliver="${esc(o.id)}">${ic('gift')} ${t('deliverMe')}</button>` : ''}</div></div>`;
  }

  /* ---------- ORDERS ---------- */
  function ordersView() {
    const active = orders.filter(isActive), past = orders.filter((o) => !isActive(o));
    return `<div class="c-pagehead"><h1>${t('orders')}</h1><div class="c-seg"><button class="${ordTab === 'active' ? 'on' : ''}" data-ot="active">${t('active')} <em>${active.length}</em></button><button class="${ordTab === 'past' ? 'on' : ''}" data-ot="past">${t('history')} <em>${past.length}</em></button></div></div>
      <div class="c-main flat">${ordTab === 'active'
        ? (active.length ? active.map(orderCard).join('') : `<div class="c-emptycard"><div class="c-empty-ill">${ic('shirt')}</div><b>${t('noClothes')}</b><p>${t('noClothesSub')}</p><button class="c-btn big" data-book="pickup">${ic('bike')} ${t('bookPickup')}</button></div>`)
        : (past.length ? `<div class="c-list">${past.slice(0, 60).map((o) => `<div class="c-row" data-o="${esc(o.id)}"><span class="c-row-ic">${ic(o.status === 'cancelled' ? 'x' : 'check')}</span><span class="c-row-b"><b>${esc(o.ticket)}</b><small>${new Date(o.createdAt).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' })} · ${t('items', nItems(o))} · ${money(o.total)}</small></span>${o.status === 'collected' && !o.rating ? `<button class="c-btn sm ghost" data-rate="${esc(o.id)}">${ic('star')} ${t('rate')}</button>` : o.rating ? `<span class="c-stars">${'★'.repeat(o.rating.stars)}</span>` : statusPill(o)}</div>`).join('')}</div>` : `<div class="c-empty">${t('noHistory')}</div>`)}
      </div>`;
  }
  function wireOrders() { app.querySelectorAll('[data-ot]').forEach((b) => (b.onclick = () => { ordTab = b.dataset.ot; render(); })); }
  function orderSheet(id) {
    const o = orders.find((x) => x.id === id); if (!o) return;
    const SV = { dry: t('dry'), wash: t('wash'), iron: t('iron'), fee: t('fee') };
    sheet(`<div class="c-sheet-head"><div><div class="c-ticket">${esc(o.ticket)}</div>${statusPill(o)}</div><button class="c-x" data-close aria-label="${t('close')}">${ic('x')}</button></div>
      ${tracker(o, true)}
      ${o.pub ? `<img class="c-rcpt" src="/r/${esc(o.pub)}.jpg" alt="${t('receipt')} ${esc(o.ticket)}" onerror="this.remove()">` : ''}
      <div class="c-items">${o.items.map((i) => `<div><span>${i.service === 'fee' ? esc(i.garment) : `${esc(i.qty)} × ${esc(i.garment)} <small>${esc(SV[i.service] || i.service || '')}</small>`}</span><span>${money((+i.qty || 0) * (+i.price || 0))}</span></div>`).join('')}</div>
      <div class="c-items tot"><div><span>${t('total')}</span><span>${money(o.total)}</span></div><div><span>${t('paid')}</span><span>${money(o.paid)}</span></div><div class="big"><span>${t('balance')}</span><span>${o.onAccount ? t('onAccount') : money(o.bal)}</span></div></div>
      ${o.payments.length ? `<p class="c-small">${o.payments.map((p) => `✓ ${money(p.amount)} · ${esc(p.method || '')} · ${new Date(p.at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' })}`).join('<br>')}</p>` : ''}
      ${o.bal ? `<button class="c-btn big" id="shPay">${ic('card')} ${t('payNow')} ${money(o.bal)}</button>` : ''}
      ${isActive(o) ? `<button class="c-btn dark" id="shDel">${ic('gift')} ${t('deliverMe')}</button>` : ''}
      ${o.status === 'collected' && !o.rating ? `<button class="c-btn dark" id="shRate">${ic('star')} ${t('rate')}</button>` : ''}
      ${o.pub ? `<a class="c-btn ghost" href="/r/${esc(o.pub)}.jpg" download="Receipt ${esc(o.ticket)}.jpg">${ic('download')} ${t('saveReceipt')}</a>` : ''}`);
    const b = $('#shPay'); if (b) b.onclick = () => paySheet(o.id);
    const d = $('#shDel'); if (d) d.onclick = () => bookSheet('delivery', o.id);
    const r = $('#shRate'); if (r) r.onclick = () => rateSheet(o.id);
  }

  /* ---------- PRICES ---------- */
  function pricesView() {
    const list = me.prices || []; const cats = [...new Set(list.map((x) => x.cat))];
    const s = me.shop || {};
    return `<div class="c-pagehead"><h1>${t('prices')}</h1><p>${t('expressNote', s.expressPct ?? 50, s.turnaround || 3)}</p>
      <label class="c-search">${ic('search')}<input id="prQ" value="${esc(priceQ)}" placeholder="${t('searchPrices')}" autocomplete="off"></label>
      <div class="c-chips">${[['', t('all')], ...cats.map((c) => [c, c])].map(([k, l]) => `<button class="${priceCat === k ? 'on' : ''}" data-cat="${esc(k)}">${esc(l)}</button>`).join('')}</div></div>
      <div class="c-main flat"><div id="prList">${priceList()}</div>${offersBlock()}</div>`;
  }
  function priceList() {
    const q = priceQ.trim().toLowerCase();
    const l = (me.prices || []).filter((x) => (!priceCat || x.cat === priceCat) && (!q || x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q)));
    if (!(me.prices || []).length) return `<div class="c-empty">${t('noPrices')}</div>`;
    if (!l.length) return `<div class="c-empty">—</div>`;
    const svc = [['dry', 'bubble'], ['wash', 'shirt'], ['iron', 'check']];
    return `<div class="c-list">${l.map((x) => `<div class="c-price"><b>${esc(x.name)}</b><div class="c-price-svc">${svc.filter(([k]) => +x.prices[k] > 0).map(([k]) => `<span><small>${t(k)}</small>${money(x.prices[k])}</span>`).join('')}</div></div>`).join('')}</div>`;
  }
  function wirePrices() {
    const q = $('#prQ'); q.oninput = () => { priceQ = q.value; $('#prList').innerHTML = priceList(); };
    app.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { priceCat = b.dataset.cat; app.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b)); $('#prList').innerHTML = priceList(); }));
  }

  /* ---------- ME ---------- */
  function meView() {
    const a = me.account || {}, c = me.customer, pr = me.profile || {}, s = me.shop || {};
    const L = me.loyalty;
    const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
    const ph = String(s.phone || '').replace(/[^\d+]/g, ''); const wa = ph.replace(/^\+/, '').replace(/^0/, '255');
    const inApp = /wv\)|; wv|TWA/i.test(navigator.userAgent) || document.referrer.startsWith('android-app://');
    return `<section class="c-mehead"><div class="c-meav">${a.picture ? `<img src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : esc((c.name || '?')[0])}</div><h1>${esc(c.name)}</h1><p>${esc(a.email || '')}</p><p class="c-small">${t('linkedTo')} ${esc(c.phone)}</p></section>
      <div class="c-main">
        ${L && c.points !== null && c.points !== undefined ? loyaltyCard(L, c.points) : ''}
        <div class="c-box"><h3>${ic('user')} ${t('profile')}</h3>
          <label class="c-f">${t('name')}<input id="pfName" value="${esc(pr.name || c.name || '')}"></label>
          <label class="c-f">${t('address')}<input id="pfAddr" value="${esc(pr.address || '')}" placeholder="${t('addressPh')}"></label>
          <label class="c-f">${t('bday')}<input id="pfBday" type="date" value="${esc(/^\d{4}-/.test(pr.birthday || '') ? pr.birthday : '')}"></label>
          <button class="c-btn dark" id="pfSave">${t('save')}</button></div>
        <div class="c-box"><h3>${ic('globe')} ${t('language')}</h3>${langSwitch()}</div>
        ${me.push ? `<div class="c-box row"><div><h3>${ic('bell')} ${t('notif')}</h3><p class="c-small">${perm === 'granted' ? t('notifOn') : perm === 'denied' ? t('notifBlocked') : t('notifSub')}</p></div>${perm === 'default' ? `<button class="c-btn sm accent" data-notif>${t('notifOff')}</button>` : ''}</div>` : ''}
        <div class="c-box"><h3>${ic('pin')} ${t('shop')}</h3><p><b>${esc(s.name || CO.name)}</b><br><span class="c-small">${esc(s.address || 'Dodoma, Tanzania')}</span></p>
          ${s.hours ? `<p class="c-small">${ic('clock')} ${t('hours')}: ${esc(s.hours)}</p>` : ''}
          ${(s.branches || []).length > 1 ? `<p class="c-small"><b>${t('branches')}:</b> ${(s.branches || []).map((b) => esc(b.name + (b.city ? ' (' + b.city + ')' : ''))).join(' · ')}</p>` : ''}
          ${ph ? `<div class="c-shop-act"><a class="c-btn ghost sm" href="tel:${esc(ph)}">${ic('phone')} ${t('call')}</a><a class="c-btn ghost sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${ic('chat')} ${t('chat')}</a></div>` : ''}</div>
        ${!inApp && /Android/i.test(navigator.userAgent) && me.app ? `<a class="c-box row link" href="${esc(me.app.android)}">${ic('download')}<b>${t('getApp')}</b>${ic('chev')}</a>` : ''}
        <button class="c-btn ghost" id="soBtn">${ic('out')} ${t('signOut')}</button>
        <p class="c-foot">${esc(CO.name)}</p>
      </div>`;
  }
  function wireMe() {
    wireLang();
    $('#pfSave').onclick = async () => {
      const b = $('#pfSave'); b.disabled = true;
      const bd = $('#pfBday').value;
      try { await post('/api/c/profile', { name: $('#pfName').value, address: $('#pfAddr').value, birthday: bd }); await loadMe(); toast(t('saved')); render(); } catch (e) { toast(e.message); b.disabled = false; }
    };
    $('#soBtn').onclick = async () => { try { await post('/api/c/signout'); } catch (e) {} token = ''; try { localStorage.removeItem(TK); localStorage.removeItem(CK); } catch (e) {} showSignIn(); };
  }

  /* ---------- notifications ---------- */
  const b64u = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
  async function turnOnNotifications() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast(t('notifBlocked'));
      const perm = await Notification.requestPermission(); if (perm !== 'granted') { toast(t('notifBlocked')); return render(); }
      const reg = await navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE });
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(me.push) });
      await post('/api/c/push', { subscription: sub.toJSON() });
      toast(t('notifOn')); render();
    } catch (e) { toast(t('notifBlocked')); }
  }
  // keep the phone's subscription fresh with the server
  async function syncPush() {
    try {
      if (!me || !me.push || !('serviceWorker' in navigator) || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const reg = await navigator.serviceWorker.register(BASE + '/sw.js', { scope: BASE }); await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(me.push) });
      await post('/api/c/push', { subscription: sub.toJSON() });
    } catch (e) { /* not supported here */ }
  }

  /* ---------- book pickup / delivery ---------- */
  function bookSheet(type = 'pickup', orderId = '') {
    const act = orders.filter(isActive);
    const pr = me.profile || {}; let ty = type, day = today(), slot = '09:00', geo = null, oid = orderId || (act.length === 1 ? act[0].id : '');
    const slots = [['09:00', 'morning', '8–12'], ['14:00', 'afternoon', '12–4'], ['17:00', 'evening', '4–7'], ['', 'anyTime', '']];
    const draw = () => {
      sheet(`<div class="c-sheet-head"><h3>${ty === 'pickup' ? t('pickupT') : t('deliveryT')}</h3><button class="c-x" data-close>${ic('x')}</button></div>
        <div class="c-seg wide"><button class="${ty === 'pickup' ? 'on' : ''}" data-ty="pickup">${ic('bike')} ${t('pickupT')}</button><button class="${ty === 'delivery' ? 'on' : ''}" data-ty="delivery">${ic('gift')} ${t('deliveryT')}</button></div>
        ${ty === 'delivery' && act.length ? `<label class="c-f">${t('whichOrder')}<select id="bkOrder">${act.map((o) => `<option value="${esc(o.id)}" ${o.id === oid ? 'selected' : ''}>${esc(o.ticket)} · ${t('items', nItems(o))} · ${statusPill(o).replace(/<[^>]+>/g, '')}</option>`).join('')}</select></label>` : ''}
        <div class="c-f">${t('day')}<div class="c-chips tight">${[[today(), t('today')], [addDays(today(), 1), t('tomorrow')], [addDays(today(), 2), fmtD(addDays(today(), 2))]].map(([d, l]) => `<button class="${day === d ? 'on' : ''}" data-day="${d}">${esc(l)}</button>`).join('')}<input type="date" id="bkDate" min="${today()}" value="${esc(day)}"></div></div>
        <div class="c-f">${t('time')}<div class="c-slots">${slots.map(([v, k, h]) => `<button class="${slot === v ? 'on' : ''}" data-slot="${v}"><b>${t(k)}</b>${h ? `<small>${h}</small>` : ''}</button>`).join('')}</div></div>
        <label class="c-f">${t('address')}<textarea id="bkAddr" rows="2" placeholder="${t('addressPh')}">${esc(pr.address || '')}</textarea></label>
        <button class="c-btn ghost sm" id="bkLoc" style="width:100%;margin-top:8px">${geo ? t('locOk') : t('myLoc')}</button>
        <label class="c-f">${t('notes')}<input id="bkNotes" placeholder="${t('notesPh')}"></label>
        <button class="c-btn big" id="bkGo">${t('sendReq')}</button>`);
      const keep = () => ({ a: $('#bkAddr').value, n: $('#bkNotes').value });
      const restore = (k) => { $('#bkAddr').value = k.a; $('#bkNotes').value = k.n; };
      $('#sheetBox').querySelectorAll('[data-ty]').forEach((b) => (b.onclick = () => { const k = keep(); ty = b.dataset.ty; draw(); restore(k); }));
      $('#sheetBox').querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => { const k = keep(); day = b.dataset.day; draw(); restore(k); }));
      $('#bkDate').onchange = (e) => { const k = keep(); if (e.target.value) day = e.target.value; draw(); restore(k); };
      $('#sheetBox').querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => { slot = b.dataset.slot; $('#sheetBox').querySelectorAll('[data-slot]').forEach((x) => x.classList.toggle('on', x === b)); }));
      const so = $('#bkOrder'); if (so) so.onchange = () => (oid = so.value);
      $('#bkLoc').onclick = () => {
        if (!navigator.geolocation) return toast(t('noLoc'));
        $('#bkLoc').textContent = '…';
        navigator.geolocation.getCurrentPosition((p) => { geo = { lat: p.coords.latitude, lng: p.coords.longitude }; $('#bkLoc').textContent = t('locOk'); $('#bkLoc').classList.add('ok'); }, () => { $('#bkLoc').textContent = t('myLoc'); toast(t('noLoc')); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      $('#bkGo').onclick = async () => {
        const b = $('#bkGo'); b.disabled = true;
        try {
          await post('/api/c/pickup', { type: ty, date: day, time: slot, address: $('#bkAddr').value, notes: $('#bkNotes').value, orderId: ty === 'delivery' ? (so ? so.value : oid) : '', lat: geo && geo.lat, lng: geo && geo.lng });
          sheet(`<div class="c-paywait"><div class="c-done">${ic('check')}</div><h3>${t('reqSent')}</h3><p class="c-muted">${fmtD(day)}${slot ? ' · ' + slot : ''}<br>${t('reqSentSub')}</p><button class="c-btn big" data-close>${t('okBtn')}</button></div>`);
          refresh();
          if (me.push && typeof Notification !== 'undefined' && Notification.permission === 'default') setTimeout(() => toast(t('notifAsk')), 1500);
        } catch (e) { b.disabled = false; toast(e.message); }
      };
    };
    draw();
  }

  /* ---------- rate ---------- */
  function rateSheet(id) {
    const o = orders.find((x) => x.id === id); if (!o) return; let stars = 0;
    sheet(`<div class="c-sheet-head"><div><h3>${t('rateTitle')}</h3><p class="c-small">${esc(o.ticket)} · ${t('rateSub')}</p></div><button class="c-x" data-close>${ic('x')}</button></div>
      <div class="c-rate">${[1, 2, 3, 4, 5].map((n) => `<button data-star="${n}" aria-label="${n}">★</button>`).join('')}</div>
      <label class="c-f">${t('rateComment')}<textarea id="rtC" rows="3"></textarea></label><button class="c-btn big" id="rtGo" disabled>${t('send')}</button>`);
    const btns = [...$('#sheetBox').querySelectorAll('[data-star]')];
    btns.forEach((b) => (b.onclick = () => { stars = +b.dataset.star; btns.forEach((x) => x.classList.toggle('on', +x.dataset.star <= stars)); $('#rtGo').disabled = false; }));
    $('#rtGo').onclick = async () => {
      $('#rtGo').disabled = true;
      try { await post('/api/c/rate', { orderId: id, stars, comment: $('#rtC').value }); sheet(`<div class="c-paywait"><div class="c-done">${ic('star')}</div><h3>${t('thanks')}</h3><button class="c-btn big" data-close>${t('okBtn')}</button></div>`); await loadOrders(); render(); }
      catch (e) { toast(e.message); $('#rtGo').disabled = false; }
    };
  }

  /* ---------- pay with mobile money ---------- */
  let payPoll = null;
  function paySheet(id) {
    const o = orders.find((x) => x.id === id); if (!o || !o.bal) return;
    const pay = me.pay || {};
    if (!pay.enabled) {
      const s = me.shop || {};
      return sheet(`<div class="c-sheet-head"><h3>${t('payTitle')} ${money(o.bal)}</h3><button class="c-x" data-close>${ic('x')}</button></div>
        <p class="c-muted">${t('payLater')}</p>
        ${s.lipa ? `<div class="c-lipa">${esc(s.lipa).replace(/\n/g, '<br>')}</div>` : ''}
        <p class="c-small">${t('payRef', esc(o.ticket))} (${esc((s.methods || []).join(', ') || 'Cash, M-Pesa…')})</p>
        <button class="c-btn ghost" data-close>${t('close')}</button>`);
    }
    const phone = (me.customer && me.customer.rawPhone) || '';
    sheet(`<div class="c-sheet-head"><h3>${t('payTitle')} ${money(o.bal)}</h3><button class="c-x" data-close>${ic('x')}</button></div>
      <p class="c-muted">${t('payFor')} <b>${esc(o.ticket)}</b>. ${t('payHow')}</p>
      ${pay.test ? `<p class="c-err">${t('testMode')}</p>` : ''}
      <label class="c-f">${t('mmNumber')}<input id="payPhone" type="tel" inputmode="tel" value="${esc(phone)}" placeholder="07XX XXX XXX"></label>
      <div class="c-nets">${['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'HaloPesa'].map((n) => `<span>${n}</span>`).join('')}</div>
      <button class="c-btn big" id="payGo">${t('payNow')} ${money(o.bal)}</button><p class="c-small" id="payMsg"></p>`);
    $('#payGo').onclick = async () => {
      const btn = $('#payGo'); btn.disabled = true; const msg = (x) => ($('#payMsg').innerHTML = x);
      try {
        const r = await post('/api/c/pay', { orderId: o.id, phone: $('#payPhone').value });
        sheet(`<div class="c-paywait"><span class="c-spin big"></span><h3>${t('checkPhone')}</h3><p class="c-muted">${t('enterPin', money(r.amount), esc(o.ticket))}</p><p class="c-small" id="pwMsg">${t('waitingConf')}</p><button class="c-btn ghost" data-close>${t('close')}</button></div>`);
        let n = 0; clearInterval(payPoll);
        payPoll = setInterval(async () => {
          n++; let st; try { st = await api('/api/c/pay/' + r.ref); } catch (e) { return; }
          if (st.status === 'paid') { clearInterval(payPoll); await refresh(); sheet(`<div class="c-paywait"><div class="c-done">${ic('check')}</div><h3>${t('paidTitle', money(st.amount))}</h3><p class="c-muted">${t('thanksUpdated', esc(st.ticket))}</p><button class="c-btn big" data-close>${t('doneBtn')}</button></div>`); }
          else if (st.status === 'failed' || st.status === 'short') { clearInterval(payPoll); sheet(`<div class="c-paywait"><div class="c-done bad">${ic('x')}</div><h3>${t('notDone')}</h3><p class="c-muted">${t('noMoney')}</p><button class="c-btn big" id="again">${t('tryAgain')}</button><button class="c-btn ghost" data-close>${t('close')}</button></div>`); $('#again').onclick = () => paySheet(o.id); }
          else if (n > 60) { clearInterval(payPoll); const m = $('#pwMsg'); if (m) m.textContent = t('stillWaiting'); }
        }, 3000);
      } catch (e) { btn.disabled = false; msg(`<span class="c-err">${esc(e.message)}</span>`); }
    };
  }

  start().then(syncPush);
})();
