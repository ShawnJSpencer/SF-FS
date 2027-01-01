// Runs every hour on GitHub Actions (free). It:
//  • sends the weekly shopping list on the chosen day/hour (Settings in the app)
//  • sends it right away when someone taps "Email it to us now"
//  • once a day, alerts (phone + email) for anything within a month of expiring
import admin from 'firebase-admin';
import nodemailer from 'nodemailer';
// how to say where something lives: "shelf A3", "floor", "chest freezer"
const where = loc => !loc ? '' : loc === 'Floor' ? 'floor' : /freezer$/i.test(loc) ? loc.toLowerCase() : 'shelf ' + loc;
import webpush from 'web-push';

const H = process.env.HOUSEHOLD || 'spencer';
const APP_URL = process.env.APP_URL || 'https://shawnjspencer.github.io/SF-FS/';
const TZ = 'America/Denver';
const FORCE = process.env.FORCE_REPORT === 'true';

// Not set up yet? Finish quietly instead of failing (a failed run makes GitHub email you every hour).
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.log('Skipping: add the FIREBASE_SERVICE_ACCOUNT secret (SETUP.md step 4) to turn on emails and alerts.');
  process.exit(0);
}
if (!process.env.SMTP_PASS) console.log('Note: SMTP_USER / SMTP_PASS secrets are missing, so emails will be skipped (phone alerts still work).');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = admin.firestore();
const hRef = db.doc(`households/${H}`);

const STORES = {
  costco: ['Costco', n => `https://www.costco.com/CatalogSearch?keyword=${encodeURIComponent(n)}`],
  maceys: ["Macey's", n => `https://www.google.com/search?q=${encodeURIComponent(n + ' site:maceys.com')}`],
  sams: ["Sam's Club", n => `https://www.samsclub.com/s/${encodeURIComponent(n)}`],
  walmart: ['Walmart', n => `https://www.walmart.com/search?q=${encodeURIComponent(n)}`]
};

// "now" in Utah
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' })
  .formatToParts(new Date()).map(p => [p.type, p.value]));
const todayStr = `${parts.year}-${parts.month}-${parts.day}`;
const hour = +parts.hour % 24;
const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
const today = new Date(`${todayStr}T00:00:00`);

const expDate = e => !e ? null : /^\d{4}$/.test(e) ? new Date(+e, 11, 31) : new Date(+e.slice(0, 4), +e.slice(5, 7), 0);
const daysLeft = e => { const d = expDate(e); return d ? Math.round((d - today) / 864e5) : Infinity; };
const fmtExp = e => /^\d{4}$/.test(e) ? e : `${+e.slice(5, 7)}/${e.slice(2, 4)}`;
const showImg = i => { const f = (i.lots || []).filter(l => l.qty > 0).sort((a, b) => (expDate(a.exp) || 9e15) - (expDate(b.exp) || 9e15))[0]; return (f?.code && (i.kinds || {})[f.code]?.img) || i.img || ''; };
const qtyOf = i => (i.lots || []).reduce((a, l) => a + (+l.qty || 0), 0);
// the unit each count is in (set on the item card): "2 boxes", "1 bottle"
const UNITS = { bag: 'bags', bar: 'bars', bottle: 'bottles', box: 'boxes', bucket: 'buckets', bundle: 'bundles', can: 'cans', '#10 can': '#10 cans',
  canister: 'canisters', carton: 'cartons', case: 'cases', 'case pack': 'case packs', container: 'containers', cup: 'cups', gallon: 'gallons', jar: 'jars',
  jug: 'jugs', loaf: 'loaves', pack: 'packs', package: 'packages', packet: 'packets', piece: 'pieces', pouch: 'pouches', roll: 'rolls', sack: 'sacks',
  sleeve: 'sleeves', 'spray can': 'spray cans', stick: 'sticks', tube: 'tubes', tub: 'tubs', tray: 'trays', barrel: 'barrels', pound: 'pounds', each: 'each' };
const cnt = (i, n) => i.unit && UNITS[i.unit] ? `${n} ${n === 1 ? i.unit : UNITS[i.unit]}` : `${n}`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const meta = (await hRef.get()).data() || {};
const items = (await db.collection(`households/${H}/items`).get()).docs.map(d => d.data());
const emails = (meta.emails || []).filter(Boolean);

const mailer = process.env.SMTP_PASS ? nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com', port: 465, secure: true,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
}) : null;
if (process.env.VAPID_PRIVATE) webpush.setVapidDetails('mailto:' + (emails[0] || process.env.SMTP_USER), process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);

async function push(payload) {
  if (!process.env.VAPID_PRIVATE) return;
  const subs = await db.collection(`households/${H}/push`).get();
  for (const d of subs.docs) {
    try { await webpush.sendNotification(d.data().sub, JSON.stringify(payload)); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await d.ref.delete(); else console.warn('push failed', e.statusCode); }
  }
}
async function mail(subject, html) {
  if (!mailer || !emails.length) return console.log('(email skipped: no SMTP or no addresses)');
  await mailer.sendMail({ from: `"Food Storage ✿" <${process.env.SMTP_USER}>`, to: emails.join(','), subject, html });
}

const shell = (title, inner) => `<div style="background:#fdf6f3;padding:24px 12px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#5c4048">
  <div style="max-width:560px;margin:0 auto;background:#fffdfb;border-radius:22px;padding:26px 24px">
  <div style="font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#a08a90;font-weight:700">Spencer Family</div>
  <div style="font:italic 600 28px Georgia,serif;margin:2px 0 14px">${title}</div>${inner}
  <p style="margin-top:26px"><a href="${APP_URL}" style="color:#d4859b;font-weight:700;text-decoration:none">✿ Open Food Storage</a></p></div></div>`;
const rowHTML = (img, name, sub, link) => `<tr><td style="padding:8px 0;border-bottom:1px dashed #f0dde2;width:46px">${img ? `<img src="${esc(img.startsWith('data:') ? '' : img)}" width="38" height="38" style="border-radius:10px;object-fit:cover;display:${img.startsWith('data:') ? 'none' : 'block'}">` : ''}</td>
  <td style="padding:8px 6px;border-bottom:1px dashed #f0dde2"><b>${esc(name)}</b><br><span style="color:#a08a90;font-size:13px">${sub}</span></td>
  <td style="padding:8px 0;border-bottom:1px dashed #f0dde2;text-align:right">${link ? `<a href="${link}" style="color:#d4859b;font-size:13px;font-weight:700;text-decoration:none">find ↗</a>` : ''}</td></tr>`;

function soonList(maxDays = 31) {
  const out = [];
  for (const i of items) for (const l of i.lots || []) if (l.qty > 0) { const n = daysLeft(l.exp); if (n <= maxDays) out.push({ i, l, n }); }
  return out.sort((a, b) => a.n - b.n);
}

/* How much each item really gets used, from the history log: "used one" events over the last six
   months, recent ones counting more (a use 45 days ago counts half). */
async function usageByItem() {
  const now = Date.now(), since = now - 183 * 864e5, m = new Map();
  try {
    const snap = await db.collection(`households/${H}/log`).where('t', '>=', since).get();
    for (const d of snap.docs) {
      const e = d.data(); if (e.type !== 'out' || !e.id) continue;
      const age = (now - e.t) / 864e5, q = Math.abs(+e.qty || 1), u = m.get(e.id) || { score: 0, recent: 0 };
      u.score += q * Math.pow(.5, age / 45); if (age <= 91) u.recent += q; m.set(e.id, u);
    }
  } catch (err) { console.warn('history unavailable:', err.message); }
  return m;
}

/* Water, fuel, batteries, kits: when each is due to be refreshed (same rule as the app) */
function rotDue(maxDays = 30) {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  return (meta.rotate || []).map(r => {
    if (!r.last) return { r, days: -1, label: 'not set up yet' };
    const [y, m, d] = r.last.split('-').map(Number), due = new Date(y, m - 1 + (+r.every || 12), d);
    const days = Math.round((due - t0) / 864e5);
    return { r, days, due, label: days < 0 ? `${-days} days late` : days === 0 ? 'due today' : `due in ${days} days` };
  }).filter(x => x.days <= maxDays).sort((a, b) => a.days - b.days);
}
const rotRows = list => list.map(({ r, label }) => rowHTML('', r.name, `${esc(label)}${r.qty ? ' · ' + esc(r.qty + ' ' + r.unit) : ''}${r.loc ? ' · ' + esc(r.loc) : ''}`)).join('');

/* ── Weekly shopping report ── */
const due = FORCE || meta.reportRequested || (dow === +(meta.reportDay ?? 6) && hour >= +(meta.reportHour ?? 8) && meta.lastReport !== todayStr);
if (due) {
  const need = items.filter(i => qtyOf(i) < (i.par ?? 1));
  let inner = need.length ? '' : '<p>Everything is stocked ✿</p>';
  // Top priority: the things you actually go through that are out or running low — out first, then most used
  const usage = await usageByItem(), use = i => usage.get(i.id) || { score: 0, recent: 0 };
  const pri = need.filter(i => use(i).score >= 1.5)
    .sort((a, b) => (qtyOf(a) > 0) - (qtyOf(b) > 0) || use(b).score - use(a).score).slice(0, 12);
  const priIds = new Set(pri.map(i => i.id));
  if (pri.length) {
    inner += `<div style="font:italic 600 22px Georgia,serif;margin:6px 0 2px;color:#c9566f">Top priority</div>
      <div style="font-size:13px;color:#a08890;margin-bottom:4px">What you use most that's out or running low</div><table width="100%" cellspacing="0">` +
      pri.map(i => { const [sname, q] = STORES[i.store || 'costco'] || STORES.costco, u = use(i), have = qtyOf(i);
        return rowHTML(showImg(i), i.name, `${have ? 'have ' + esc(cnt(i, have)) : '<b style="color:#c9566f">out</b>'} · need ${esc(cnt(i, (i.par ?? 1) - have))} · used ${esc(cnt(i, u.recent))} in 3 months · ${esc(sname)}`, q(i.name)); }).join('') + '</table>';
    if (need.length > pri.length) inner += `<div style="font:italic 600 18px Georgia,serif;margin:26px 0 0;color:#8a6f77">Everything else that's low</div>
      <div style="font-size:13px;color:#a08890">Not used much lately — fill when it's convenient</div>`;
  }
  for (const [k, [name, q]] of Object.entries(STORES)) {
    const rows = need.filter(i => (i.store || 'costco') === k && !priIds.has(i.id)).sort((a, b) => a.name.localeCompare(b.name));
    if (!rows.length) continue;
    inner += `<div style="font:italic 600 20px Georgia,serif;margin:18px 0 4px">${name}</div><table width="100%" cellspacing="0">` +
      rows.map(i => rowHTML(showImg(i), i.name, `have ${esc(cnt(i, qtyOf(i)))} · need ${esc(cnt(i, (i.par ?? 1) - qtyOf(i)))}${i.loc ? ' · ' + esc(where(i.loc)) : ''}`, q(i.name))).join('') + '</table>';
  }
  const soon = soonList();
  if (soon.length) inner += `<div style="font:italic 600 20px Georgia,serif;margin:22px 0 4px;color:#c9566f">Use soon</div><table width="100%" cellspacing="0">` +
    soon.map(({ i, l, n }) => rowHTML(showImg(i), i.name, `${n < 0 ? 'expired' : 'expires'} ${fmtExp(l.exp)} · ${esc(cnt(i, +l.qty))} there${i.loc ? ' · ' + esc(where(i.loc)) : ''}`)).join('') + '</table>';
  const rot = rotDue(30);
  if (rot.length) inner += `<div style="font:italic 600 20px Georgia,serif;margin:22px 0 4px;color:#5c8a5a">Time to rotate</div>
    <div style="font-size:13px;color:#a08890;margin-bottom:4px">Water, fuel, batteries and kits due to be refreshed</div><table width="100%" cellspacing="0">` + rotRows(rot) + '</table>';
  await mail(`Shopping list · ${pri.length ? pri.length + ' top priority · ' : ''}${need.length} item${need.length === 1 ? '' : 's'}`, shell('Shopping list', inner));
  await push({ title: 'Shopping list is ready ✿', body: pri.length ? `${pri.length} top priority, ${need.length} in all` : `${need.length} thing${need.length === 1 ? '' : 's'} to pick up`, url: './?view=shop', tag: 'report' });
  await hRef.set({ reportRequested: false, ...(meta.reportRequested || FORCE ? {} : { lastReport: todayStr }) }, { merge: true });
  console.log('report sent:', need.length, 'items,', pri.length, 'top priority');
}

/* ── Expiration alerts (once a day) ── */
if (meta.lastExpiryCheck !== todayStr && hour >= Math.min(+(meta.reportHour ?? 8), 9)) {
  const alerted = meta.alerted || {};
  const fresh = soonList().filter(({ i, l }) => !alerted[`${i.id}|${l.exp}`]);
  if (fresh.length) {
    const inner = `<p>These are within a month of their date — time to use them up.</p><table width="100%" cellspacing="0">` +
      fresh.map(({ i, l, n }) => rowHTML(showImg(i), i.name, `${n < 0 ? 'expired' : n + ' days left ·'} ${fmtExp(l.exp)} · ${esc(cnt(i, +l.qty))} there${i.loc ? ' · ' + esc(where(i.loc)) : ''}`)).join('') + '</table>';
    await mail(`Use soon: ${fresh.slice(0, 3).map(x => x.i.name).join(', ')}${fresh.length > 3 ? '…' : ''}`, shell('Use these soon', inner));
    await push({ title: fresh.length === 1 ? `${fresh[0].i.name} expires soon` : `${fresh.length} things expire soon`,
      body: fresh.slice(0, 4).map(x => `${x.i.name} (${fmtExp(x.l.exp)})`).join(', '), badge: soonList().length, tag: 'expiry' });
    fresh.forEach(({ i, l }) => alerted[`${i.id}|${l.exp}`] = todayStr);
  }
  // forget alerts for lots that are gone
  const live = new Set(items.flatMap(i => (i.lots || []).filter(l => l.qty > 0).map(l => `${i.id}|${l.exp}`)));
  for (const k of Object.keys(alerted)) if (!live.has(k)) delete alerted[k];
  // rotation: one heads-up when each thing comes due (and again if it's refreshed and comes due again)
  const rAlerted = meta.rotAlerted || {};
  const rFresh = rotDue(0).filter(({ r }) => rAlerted[r.id] !== (r.last || 'unset'));
  if (rFresh.length) {
    await mail(`Time to rotate: ${rFresh.slice(0, 3).map(x => x.r.name).join(', ')}${rFresh.length > 3 ? '…' : ''}`,
      shell('Time to rotate', `<p>These are due to be refreshed. Mark them done in the app (menu → Rotate).</p><table width="100%" cellspacing="0">${rotRows(rFresh)}</table>`));
    await push({ title: rFresh.length === 1 ? `Time to refresh ${rFresh[0].r.name}` : `${rFresh.length} things to rotate`,
      body: rFresh.slice(0, 4).map(x => x.r.name).join(', '), url: './?do=rotate', tag: 'rotate' });
    rFresh.forEach(({ r }) => rAlerted[r.id] = r.last || 'unset');
  }
  for (const k of Object.keys(rAlerted)) if (!(meta.rotate || []).some(r => r.id === k)) delete rAlerted[k];
  await hRef.update({ alerted, rotAlerted: rAlerted, lastExpiryCheck: todayStr });
  console.log('expiry check:', fresh.length, 'new;', rFresh.length, 'to rotate');
}
process.exit(0);
