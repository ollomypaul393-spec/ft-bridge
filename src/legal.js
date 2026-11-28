/** Privacy policy, terms of service and data-deletion instructions (public pages Meta asks for). */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PAGES = {
  privacy: {
    title: 'Privacy Policy',
    body: (n, c) => `
<p>This policy explains what information <b>${n}</b> (“we”, “us”) collects when you use our dry cleaning and laundry services and our shop app, how we use it, and the choices you have.</p>
<h2>1. Information we collect</h2>
<ul>
<li><b>Customers:</b> your name, phone number, the items you leave with us, order and pickup details, amounts paid and owed, and (if you join) loyalty points. If you use pickup or delivery, the address you give us.</li>
<li><b>Messages:</b> when we send you receipts or reminders on WhatsApp, the message content and delivery status pass through WhatsApp (Meta). We do not read your other WhatsApp chats.</li>
<li><b>Staff:</b> name, role, phone, the Google email used to sign in, a scrambled (hashed) PIN, attendance and the work recorded in the app.</li>
<li><b>Technical:</b> basic records needed to keep the app working and secure (for example sign-in sessions and error logs).</li>
</ul>
<h2>2. How we use it</h2>
<ul>
<li>To take, process and return your clothes, and to keep correct records of your orders and payments.</li>
<li>To send you your receipt, a link to see your order, “ready for pickup” notices and pickup reminders on WhatsApp.</li>
<li>To run the shop: daily reports, stock, staff records and accounting.</li>
</ul>
<p>We do <b>not</b> sell your information, and we do not use it for advertising by other companies.</p>
<h2>3. Who we share it with</h2>
<p>Only with services that help us run the shop, and only as needed: WhatsApp / Meta (to deliver messages), Google (staff sign-in), our hosting and database providers (Render, Neon) and our email provider (Brevo, for internal daily reports). We may also share information if the law requires it.</p>
<h2>4. How long we keep it</h2>
<p>We keep order and payment records for as long as needed for the business and for tax and legal duties (usually up to 5 years). Receipt pictures are deleted after about 4 months. You can ask us to delete your information at any time — see <a href="data-deletion">Data deletion</a>.</p>
<h2>5. Security</h2>
<p>The app is protected by sign-in, every staff member uses a PIN, and connections are encrypted (HTTPS). Each order link uses a long random code so other people cannot guess it.</p>
<h2>6. Your choices</h2>
<ul>
<li>You can ask to see, correct or delete your information.</li>
<li>You can tell us to stop sending you WhatsApp messages — just reply “STOP” or tell us at the counter.</li>
</ul>
<h2>7. Contact</h2>
<p>${c}</p>`
  },
  terms: {
    title: 'Terms of Service',
    body: (n, c) => `
<p>These terms apply when you use the services of <b>${n}</b> and the messages and order pages we send you.</p>
<h2>1. Our service</h2>
<p>We dry clean, wash and iron clothes and household items. When you leave items with us you receive a ticket number (and a WhatsApp receipt if you gave us your number). Keep your ticket or receipt — we may ask for it when you collect.</p>
<h2>2. Prices and payment</h2>
<p>Prices are shown at the counter and on your receipt. Any balance must be paid when you collect your items. Express service costs extra.</p>
<h2>3. Ready dates and collection</h2>
<p>We give a “ready by” date and do our best to meet it. Items not collected within 60 days of the ready date may be donated or disposed of after we have tried to remind you.</p>
<h2>4. Care of your items</h2>
<p>Please tell us about stains, damage or special care when you drop items off. We take reasonable care, but we are not responsible for damage caused by faulty fabrics, dyes, labels, or items left in pockets. Any complaint must be made when you collect the items.</p>
<h2>5. Messages and order pages</h2>
<p>By giving us your phone number you agree to receive service messages about your order on WhatsApp (receipt, ready notice, reminders). The order link in your receipt shows only your order; do not share it with people you do not want to see it.</p>
<h2>6. Changes</h2>
<p>We may update these terms. The latest version is always on this page.</p>
<h2>7. Contact</h2>
<p>${c}</p>`
  },
  'data-deletion': {
    title: 'Data Deletion Instructions',
    body: (n, c) => `
<p>You can ask <b>${n}</b> to delete the information we hold about you at any time.</p>
<h2>How to ask</h2>
<ol>
<li>Contact us (details below) or tell us at the shop counter.</li>
<li>Give your name and the phone number you used with us, and say “Please delete my information”.</li>
<li>We will confirm and delete your customer record, order history linked to you, receipt pictures and WhatsApp contact details within <b>30 days</b>, and tell you when it is done.</li>
</ol>
<p>Some payment records may have to be kept for tax and legal reasons; if so they are kept without being used for anything else, and deleted when the legal period ends.</p>
<p>Staff who want their sign-in removed can ask the shop owner; removing the Google email from the staff profile ends access immediately.</p>
<h2>Contact</h2>
<p>${c}</p>`
  }
};

export const LEGAL_KINDS = Object.keys(PAGES);

export function legalPage(kind, { name, phone = '', email = '', address = '', logo = '', short = 'FT' }) {
  const P = PAGES[kind]; if (!P) return null;
  const contact = [email ? `Email: <a href="mailto:${esc(email)}">${esc(email)}</a>` : '', phone ? `Phone / WhatsApp: ${esc(phone)}` : '', esc(address || 'Dodoma, Tanzania')].filter(Boolean).join('<br>');
  const n = esc(name);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${P.title} · ${n}</title><link rel="icon" href="/icon.svg"><meta name="theme-color" content="#0e0e0e">
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f4ee;color:#1d1d1f;line-height:1.6}
header{background:#0e0e0e;color:#fff;padding:26px 20px 54px;text-align:center}.logo{width:56px;height:56px;border-radius:14px;margin:0 auto 10px;background:linear-gradient(135deg,#e6c65c,#b8921f);color:#111;font-weight:800;font-size:22px;display:grid;place-items:center}
header h1{margin:4px 0 0;font-size:26px}header p{margin:4px 0 0;color:#d4af37}
main{max-width:760px;margin:-32px auto 30px;background:#fff;border-radius:18px;padding:28px 26px;box-shadow:0 8px 30px rgba(0,0,0,.06);border-top:4px solid #c9a227}
h2{font-size:18px;margin:24px 0 6px}a{color:#8a6a12}nav{text-align:center;font-size:14px;margin:0 0 30px}nav a{margin:0 8px}
.upd{color:#888;font-size:13px}</style></head><body>
<header><div class="logo">${esc(short)}</div><h1>${P.title}</h1><p>${n}</p></header>
<main><p class="upd">Last updated: November 2026</p>${P.body(n, contact)}</main>
<nav><a href="privacy">Privacy Policy</a>·<a href="terms">Terms of Service</a>·<a href="data-deletion">Data Deletion</a></nav>
</body></html>`;
}
