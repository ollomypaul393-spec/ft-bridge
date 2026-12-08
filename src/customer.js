/**
 * The customer app (/c): customers sign in with Google, link their account to their customer
 * record (by scanning the QR on a receipt, or ticket number + phone), see their orders and
 * receipts, and pay their balance with mobile money.
 *
 * Customers have their own pass (kind "customer"); it can never read shop data — only their own
 * orders, through the routes below.
 */
import { orderTotals } from './orderpage.js';
import { sameEmail } from './auth.js';
import { PROVIDERS, guessProvider, localPhone, azamConfig, startMobilePayment, newPayRef, readCallback } from './payments.js';

const normPhone = (p) => localPhone(p).slice(-9);
const mask = (p) => { const l = localPhone(p); return l.length >= 7 ? l.slice(0, 4) + '•••' + l.slice(-3) : ''; };

export function customerRoutes(d) {
  const { env, docs, scopes, COMPANIES, byId, domainCo, SINGLE, ENV, send, readJson, verifyGoogle, makeToken, readToken, openSession, checkSession, revokeSessions, logEvent, notifyAll, pubIdx, deviceName, clientIp, publicInfo } = d;
  const linkTries = new Map();

  function pickCo(req, url, b) {
    return byId(String((b && b.co) || url.searchParams.get('co') || req.headers['x-company'] || '')) || domainCo(req.headers.host) || (SINGLE ? COMPANIES[0] : null);
  }
  function custWho(req, url) {
    const h = req.headers.authorization || ''; const t = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('t');
    const p = readToken(env, t);
    if (!p || p.kind !== 'customer' || !p.sid || !checkSession(docs, p.sid)) return null;
    const co = byId(p.co); if (!co) return null;
    const D = scopes.get(co.id);
    const cust = D.list('customers').find((c) => c.gid === p.uid) || null;
    const u = docs.get('_users', p.uid) || {};
    return { uid: p.uid, sid: p.sid, co, D, cust, user: { name: u.name || '', email: u.email || p.email || '', picture: u.picture || '' } };
  }
  const settingsOf = (D) => D.get('settings', 'shop') || {};
  function points(D, cid) {
    const L = settingsOf(D).loyalty || {}; if (!L.enabled || !cid) return null;
    let paid = 0, used = 0;
    for (const o of D.list('orders')) { if (o.customerId !== cid || o.status === 'cancelled') continue; used += +o.pointsUsed || 0; if (!o.accountId) paid += orderTotals(o).paid; }
    return Math.max(0, Math.floor(paid / Math.max(1, +L.spendPerPoint || 1000)) - used);
  }
  function orderOut(o, s) {
    const t = orderTotals(o); const b = (s.branches || []).find((x) => x.id === o.branchId);
    return {
      id: o.id, ticket: o.ticket, status: o.status, statusAt: o.statusAt || {}, dueDate: o.dueDate || '', createdAt: o.createdAt || 0, pub: o.pub || '', express: !!o.express, branch: b ? b.name : '',
      items: (o.items || []).map((i) => ({ garment: i.garment, qty: i.qty, service: i.service, price: i.price })),
      total: t.total, paid: t.paid, bal: o.accountId ? 0 : Math.max(0, t.bal), onAccount: !!o.accountId,
      payments: (o.payments || []).map((p) => ({ amount: p.amount, method: p.method, at: p.at }))
    };
  }
  async function linkTo(w, o) {
    const D = w.D; let cust = o.customerId ? D.get('customers', o.customerId) : null; let cid = o.customerId;
    if (!cust) { // older orders without a customer record: find by phone or create one
      const match = D.list('customers').find((c) => c.phone && normPhone(c.phone) === normPhone(o.phone));
      if (match) { cid = match.id; cust = match; } else { cid = 'c' + Date.now().toString(36); cust = { name: o.customerName || 'Customer', phone: o.phone || '', createdAt: Date.now() }; }
    }
    if (cust.gid && cust.gid !== w.uid) return { error: 'This customer is already linked to another Google account. Please ask the shop.' };
    for (const other of D.list('customers')) if (other.gid === w.uid && other.id !== cid) { const { id, ...rest } = other; await D.put('customers', id, { ...rest, gid: '', gemail: '' }); }
    const { id: _i, ...rest } = cust;
    await D.put('customers', cid, { ...rest, gid: w.uid, gemail: w.user.email, linkedAt: Date.now() });
    await logEvent(D, { type: 'activity', who: (cust.name || 'Customer') + ' (customer app)', role: 'customer', action: 'linked', what: `customer app account ${w.user.email}`, coll: 'customers', docId: cid });
    return { ok: true };
  }

  return async function handle(req, res, url, p) {
    if (!(p.startsWith('/api/c/') || p.startsWith('/pay/'))) return false;

    // AzamPay tells us the result of a payment
    const cb = /^\/pay\/azampay\/([A-Za-z0-9_-]{16,})$/.exec(p);
    if (cb && req.method === 'POST') {
      if (!env.PAY_CALLBACK_KEY || cb[1] !== env.PAY_CALLBACK_KEY) { send(res, 404, 'Not found'); return true; }
      const body = await readJson(req);
      for (const co of COMPANIES) {
        const D = scopes.get(co.id); let r;
        try { r = readCallback(ENV.get(co.id), co, body); } catch (e) { continue; }
        const pr = r.ref && D.get('_payreq', r.ref); if (!pr) continue;
        if (pr.status === 'paid') { send(res, 200, { ok: true, already: true }); return true; }
        if (!r.ok) { await D.put('_payreq', r.ref, { ...pr, status: 'failed', doneAt: Date.now(), note: String(body.message || '') }); send(res, 200, { ok: true }); return true; }
        if (r.amount && r.amount < pr.amount) { await D.put('_payreq', r.ref, { ...pr, status: 'short', doneAt: Date.now(), got: r.amount }); send(res, 200, { ok: true }); return true; }
        const o = D.get('orders', pr.orderId);
        if (o) {
          const prov = PROVIDERS.find((x) => x.id === pr.provider) || {};
          const pay = { amount: pr.amount, method: prov.method || pr.provider, at: Date.now(), by: 'Customer app', ref: r.reference, phone: pr.phone, alert: { st: 'sent', at: Date.now() } };
          await D.put('orders', pr.orderId, { ...o, payments: [...(o.payments || []), pay] });
          await logEvent(D, { type: 'activity', who: (o.customerName || 'Customer') + ' (customer app)', role: 'customer', action: 'paid', what: `${pr.amount} on ${o.ticket} with ${pay.method} (ref ${r.reference || '—'})`, coll: 'orders', docId: pr.orderId });
          try { await notifyAll(ENV.get(co.id), { title: `💳 TSh ${pr.amount.toLocaleString('en-US')} · ${pay.method}`, body: `${o.ticket} · ${o.customerName || ''}\nPaid in the customer app`, tag: 'pay-' + r.ref }); } catch (e) { /* no devices */ }
        }
        await D.put('_payreq', r.ref, { ...pr, status: 'paid', doneAt: Date.now(), reference: r.reference });
        send(res, 200, { ok: true }); return true;
      }
      send(res, 200, { ok: false, error: 'unknown reference' }); return true;
    }

    if (p === '/api/c/auth/google' && req.method === 'POST') {
      const b = await readJson(req); const co = pickCo(req, url, b);
      if (!co) { send(res, 400, { error: 'Choose a shop' }); return true; }
      let g; try { g = await verifyGoogle(env, b.credential); } catch (e) { send(res, 401, { error: e.message }); return true; }
      const prev = docs.get('_users', g.id) || {};
      await docs.put('_users', g.id, { ...prev, email: g.email, name: g.name, picture: g.picture, lastSignIn: Date.now(), firstSeen: prev.firstSeen || Date.now() });
      const D = scopes.get(co.id);
      if (!D.list('customers').some((c) => c.gid === g.id)) { // staff may have saved the customer's Gmail on their record
        const m = D.list('customers').find((c) => c.email && sameEmail(c.email) === sameEmail(g.email) && !c.gid);
        if (m) { const { id, ...rest } = m; await D.put('customers', id, { ...rest, gid: g.id, gemail: g.email, linkedAt: Date.now() }); }
      }
      const sid = await openSession(docs, { kind: 'customer', uid: g.id, co: co.id, name: g.name, email: g.email, device: deviceName(req.headers['user-agent']), ip: clientIp(req) });
      send(res, 200, { token: makeToken(env, g, Date.now(), { kind: 'customer', co: co.id, sid }) }); return true;
    }

    const w = custWho(req, url);
    if (!w) { send(res, 401, { error: 'Please sign in again.' }); return true; }
    const s = settingsOf(w.D);

    if (p === '/api/c/me') {
      const pc = azamConfig(ENV.get(w.co.id), w.co);
      send(res, 200, {
        company: publicInfo(w.co), account: w.user,
        customer: w.cust ? { id: w.cust.id, name: w.cust.name, phone: mask(w.cust.phone), points: points(w.D, w.cust.id), rawPhone: localPhone(w.cust.phone) } : null,
        shop: { name: s.shopName || w.co.name, phone: s.phone || '', address: s.address || '', methods: s.methods || [], lipa: s.lipa || s.lipaNumbers || '' },
        pay: { enabled: pc.enabled, test: pc.enabled && !pc.live, providers: PROVIDERS.map((x) => ({ id: x.id, label: x.label })) }
      }); return true;
    }
    if (p === '/api/c/signout' && req.method === 'POST') { await revokeSessions(docs, (x) => x.id === w.sid, 'self'); send(res, 200, { ok: true }); return true; }

    if (p === '/api/c/link' && req.method === 'POST') {
      const b = await readJson(req);
      const k = w.sid; const tries = (linkTries.get(k) || []).filter((t) => Date.now() - t < 3600e3);
      if (tries.length >= 10) { send(res, 429, { error: 'Too many tries. Please wait an hour or ask the shop.' }); return true; }
      tries.push(Date.now()); linkTries.set(k, tries);
      let o = null;
      if (b.pub) { const f = pubIdx.get(w.co.id) && pubIdx.get(w.co.id).find(String(b.pub)); o = f || null; }
      else if (b.ticket && b.phone) {
        const tk = String(b.ticket).toUpperCase().replace(/\s/g, '');
        o = w.D.list('orders').find((x) => String(x.ticket).toUpperCase() === tk && x.phone && normPhone(x.phone) === normPhone(b.phone)) || null;
      }
      if (!o) { send(res, 404, { error: b.pub ? 'That receipt is not from this shop.' : 'No order found with that ticket and phone number.' }); return true; }
      const r = await linkTo(w, o);
      send(res, r.error ? 409 : 200, r); return true;
    }

    if (!w.cust) { send(res, 403, { error: 'not_linked' }); return true; }

    if (p === '/api/c/orders') {
      const list = w.D.list('orders').filter((o) => o.customerId === w.cust.id && o.status !== 'draft').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 100);
      send(res, 200, { orders: list.map((o) => orderOut(o, s)) }); return true;
    }

    if (p === '/api/c/pay' && req.method === 'POST') {
      const b = await readJson(req);
      const o = w.D.get('orders', String(b.orderId || ''));
      if (!o || o.customerId !== w.cust.id) { send(res, 404, { error: 'Order not found' }); return true; }
      const t = orderTotals(o); const bal = Math.max(0, t.bal);
      if (o.accountId || !bal) { send(res, 400, { error: 'Nothing to pay on this order.' }); return true; }
      const phone = localPhone(b.phone || w.cust.phone); if (!/^0[67]\d{8}$/.test(phone)) { send(res, 400, { error: 'Enter a valid mobile money number (07… or 06…)' }); return true; }
      const provider = String(b.provider || guessProvider(phone));
      const ref = newPayRef(w.co);
      await w.D.put('_payreq', ref, { orderId: String(b.orderId), ticket: o.ticket, amount: bal, phone, provider, status: 'pending', at: Date.now(), uid: w.uid });
      try {
        const r = await startMobilePayment(ENV.get(w.co.id), w.co, { phone, amount: bal, provider, externalId: ref });
        await w.D.put('_payreq', ref, { ...w.D.get('_payreq', ref), transactionId: r.transactionId });
        send(res, 200, { ok: true, ref, amount: bal, message: r.message });
      } catch (e) { await w.D.put('_payreq', ref, { ...w.D.get('_payreq', ref), status: 'failed', note: e.message }); send(res, 400, { error: e.message }); }
      return true;
    }
    const pm = /^\/api\/c\/pay\/([A-Za-z0-9]+)$/.exec(p);
    if (pm) { const pr = w.D.get('_payreq', pm[1]); if (!pr || pr.uid !== w.uid) { send(res, 404, { error: 'Not found' }); return true; } send(res, 200, { status: pr.status, amount: pr.amount, ticket: pr.ticket }); return true; }

    send(res, 404, { error: 'Not found' }); return true;
  };
}
