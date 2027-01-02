// SF-FS · Spencer Family Food Storage
const CFG = window.SFFS_CONFIG || {};
const SEED = window.SFFS_SEED;
const VERSION = '2.9.2';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = 'i') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));

/* ───────────── Device-only preferences (never synced) ───────────── */
const dev = {
  get(k, d) { try { const v = localStorage.getItem('sffs-dev-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sffs-dev-' + k, JSON.stringify(v)); } catch {} }
};
/* ───────────── Look: a style (fonts, textures, art) + one of its color choices, per device ───────────── */
const STY = window.SFFS_STYLES;
let booted = false;
function look() {
  const st = STY.byId(dev.get('style', 'floral'));
  return { st: STY.artFor(st), color: STY.resolveColor(st.id, dev.get('theme', st.colors[0][0])) };
}
let flowerPH = STY.ART.flower;   // the picture for items without a photo; each style has its own
function applyLook() {
  const { st, color } = look(), root = document.documentElement;
  root.dataset.style = st.id; root.dataset.theme = color[0];
  const v = n => getComputedStyle(root).getPropertyValue(n).trim();
  $('meta[name=theme-color]').content = v(root.classList.contains('splashing') ? '--splash' : '--bg');
  $('meta[name=apple-mobile-web-app-status-bar-style]').content = st.dark ? 'black-translucent' : 'default';
  $('#logo').innerHTML = st.logo;
  const mb = $('#goMenu'); if (mb) mb.querySelector('svg').outerHTML = st.menu;
  flowerPH = st.ph;
  if (booted) render();
}
function setStyle(id, colorId) {
  const st = STY.byId(id);
  dev.set('style', st.id);
  dev.set('theme', colorId && st.colors.some(c => c[0] === colorId) ? colorId : st.colors[0][0]);
  applyLook();
}
applyLook();

/* ───────────── Opening animation ─────────────
   Tap to skip. Hold ONE finger until it finishes for the Armory reveal, TWO fingers for Equestrian,
   THREE for Gymnastics (on a computer: hold the mouse button; Shift + hold = two, Option/Alt + hold = three). */
// While the opening animation shows, the status bar uses its color; afterwards, the page color.
function endSplashColors() {
  document.documentElement.classList.remove('splashing');
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
function particleSplash(sp, st) {
  const cv = $('#petals'), ctx = cv.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
  const spr = document.createElement('canvas'); spr.width = spr.height = 64;
  const s = spr.getContext('2d'); s.translate(32, 32); (st.sprite || STY.list[0].sprite)(s);
  if (st.art) { const a = $('.art', sp); a.innerHTML = st.art; a.hidden = false; $('.tulips', sp).style.display = 'none'; }
  const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2 + 24;
  const N = Math.round(Math.min(950, Math.max(380, W * H / 430)));
  const c = R / Math.sqrt(N), G = Math.PI * (3 - Math.sqrt(5));
  const fl = Array.from({ length: N }, (_, i) => {
    const r = c * Math.sqrt(i + .5), th = i * G + r * 0.0035;
    return { x: cx + r * Math.cos(th), y: cy + r * Math.sin(th), t0: 0.04 + (i / N) * 0.92, sz: 7 + Math.random() * 7, rot: Math.random() * 6 };
  });
  const easeBack = t => { const k = 1.6; return 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2); };
  const start = performance.now();
  (function frame(now) {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, W, H);
    for (const f of fl) {
      const p = Math.min(1, Math.max(0, (t - f.t0) / 0.38));
      if (!p) continue;
      const e = easeBack(p), x = cx + (f.x - cx) * Math.min(1, e), y = cy + (f.y - cy) * Math.min(1, e), z = f.sz * e;
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot + (1 - p) * 2.2); ctx.globalAlpha = Math.min(1, p * 1.6);
      ctx.drawImage(spr, -z / 2, -z / 2, z, z); ctx.restore();
    }
    if (t < 1.5) requestAnimationFrame(frame);
  })(start);
  return new Promise(res => setTimeout(res, 3300));
}
function runSplash() {
  const sp = $('#splash');
  if (!dev.get('splash', true)) { sp.remove(); endSplashColors(); return; }
  const { st } = look();
  let fingers = 0, mouse = 0, downAt = 0, revealing = false, done = false, skipMain = null;
  const close = () => { if (done) return; done = true; sp.classList.add('bye'); endSplashColors(); setTimeout(() => sp.remove(), 500); };
  const skip = () => { if (revealing) sp.__skip = true; else { skipMain?.(); close(); } };
  sp.addEventListener('touchstart', e => { fingers = e.touches.length; downAt = Date.now(); e.preventDefault(); }, { passive: false });
  sp.addEventListener('touchend', e => { fingers = e.touches.length; if (!fingers && Date.now() - downAt < 350) skip(); });
  sp.addEventListener('touchcancel', e => { fingers = e.touches.length; });
  sp.addEventListener('mousedown', e => { mouse = e.altKey ? 3 : e.shiftKey ? 2 : 1; downAt = Date.now(); });
  sp.addEventListener('mouseup', () => { const quick = Date.now() - downAt < 350; mouse = 0; if (quick) skip(); });
  sp.addEventListener('contextmenu', e => e.preventDefault());

  const reveal = async (kind, launch) => {
    revealing = true;
    try { await window.SFFS_REVEAL.play(kind, sp, { launch }); } catch (e) { console.warn(e); }
    revealing = false;
  };
  (async () => {
    // the opening for this device's style
    if (st.reveal && window.SFFS_REVEAL) await reveal(st.reveal, true);
    else await new Promise(res => { skipMain = res; particleSplash(sp, st).then(res); });
    if (done) return;
    // still holding? one finger → Armory, two → Equestrian, three → Gymnastics
    const held = Math.max(fingers, mouse);
    if (held >= 1 && held <= 3 && window.SFFS_REVEAL) {
      const kind = ['armory', 'equestrian', 'gymnastics'][held - 1];
      await reveal(kind, false);
      const unlocked = dev.get('unlocked', []);
      const first = !unlocked.includes(kind);
      if (first) dev.set('unlocked', [...unlocked, kind]);
      if (dev.get('style', 'floral') !== kind) dev.set('prevStyle', [dev.get('style', 'floral'), dev.get('theme', '')]);
      setStyle(kind, dev.get('style') === kind ? dev.get('theme') : null);
      close();
      setTimeout(() => toast(first ? 'Secret style unlocked ✦ It’s in Settings now' : 'Welcome back ✦'), 600);
    } else close();
  })();
}
runSplash();

/* ───────────── Dates ───────────── */
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
function expDate(e) {
  if (!e) return null;
  if (/^\d{4}$/.test(e)) return new Date(+e, 11, 31);
  const [y, m] = e.split('-').map(Number); return new Date(y, m, 0);
}
const daysLeft = e => { const d = expDate(e); return d ? Math.round((d - today0()) / 864e5) : Infinity; };
function fmtExp(e) {
  if (!e) return '';
  if (/^\d{4}$/.test(e)) return e;
  const [y, m] = e.split('-'); return `${+m}/${y.slice(2)}`;
}
function fmtLeft(e) {
  const n = daysLeft(e);
  if (n === Infinity) return '';
  if (n < 0) return 'expired';
  if (n === 0) return 'today';
  if (n <= 31) return `${n} day${n === 1 ? '' : 's'} left`;
  return '';
}
const SOON = 31;
// The one line that says when a batch expires: "expires Jun 2027" (plus "· 12 days left" when it's close)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function expLine(e) {
  if (!e) return 'no date yet · tap to set';
  const m = /^(\d{4})-(\d{2})$/.exec(e), left = fmtLeft(e);
  return `expires ${m ? MON[+m[2] - 1] + ' ' + m[1] : e}${left ? ` · <b>${left}</b>` : ''}`;
}

/* ───────────── Item helpers ───────────── */
const qtyOf = it => (it.lots || []).reduce((a, l) => a + (+l.qty || 0), 0);
const sortLots = lots => [...(lots || [])].filter(l => l.qty > 0).sort((a, b) => (expDate(a.exp) || 9e15) - (expDate(b.exp) || 9e15));
const soonest = it => sortLots(it.lots).find(l => l.exp);
const STORES = {
  costco: { name: 'Costco', sub: 'Spanish Fork', home: 'https://www.costco.com/', q: n => `https://www.costco.com/CatalogSearch?keyword=${encodeURIComponent(n)}` },
  maceys: { name: "Macey's", sub: 'Spanish Fork', home: 'https://www.maceys.com/', q: n => `https://www.google.com/search?q=${encodeURIComponent(n + ' site:maceys.com')}` },
  sams: { name: "Sam's Club", sub: 'Provo', home: 'https://www.samsclub.com/', q: n => `https://www.samsclub.com/s/${encodeURIComponent(n)}` },
  walmart: { name: 'Walmart', sub: 'Spanish Fork', home: 'https://www.walmart.com/store/4068-spanish-fork-ut', q: n => `https://www.walmart.com/search?q=${encodeURIComponent(n)}` }
};
// An item can have many barcodes ("kinds"): regular + blueberry Belvita both count as Belvita.
const kindsOf = it => (it.codes || []).map(c => ({ code: c, ...((it.kinds || {})[c] || {}) }));
function addKind(x, code, p) {
  x.codes = [...new Set([...(x.codes || []), code])];
  x.kinds = { ...(x.kinds || {}) };
  if (p && !x.kinds[code]) x.kinds[code] = { name: p.name || '', img: p.img || '' };
}
function dropKind(x, code) { x.codes = (x.codes || []).filter(c => c !== code); if (x.kinds) { x.kinds = { ...x.kinds }; delete x.kinds[code]; } }
const ownerOf = code => [...DB.items.values()].find(i => (i.codes || []).some(c => normCode(c) === code));
const normCode = c => { c = String(c).trim(); return /^\d{12}$/.test(c) ? '0' + c : c; };
// Which picture to show: the package of the batch that expires first (its kind's photo),
// otherwise the item's main photo.
// "ReadyWise 124 serv" → 124
// What one "count" means for an item (box, can, bag…). Shown on the item card only.
const UNITS = [
  ['bag', 'bags'], ['bar', 'bars'], ['bottle', 'bottles'], ['box', 'boxes'], ['bucket', 'buckets'], ['bundle', 'bundles'],
  ['can', 'cans'], ['#10 can', '#10 cans'], ['canister', 'canisters'], ['carton', 'cartons'], ['case', 'cases'],
  ['case pack', 'case packs'], ['container', 'containers'], ['cup', 'cups'], ['gallon', 'gallons'], ['jar', 'jars'],
  ['jug', 'jugs'], ['loaf', 'loaves'], ['pack', 'packs'], ['package', 'packages'], ['packet', 'packets'], ['piece', 'pieces'],
  ['pouch', 'pouches'], ['roll', 'rolls'], ['sack', 'sacks'], ['sleeve', 'sleeves'], ['spray can', 'spray cans'],
  ['stick', 'sticks'], ['tube', 'tubes'], ['tub', 'tubs'], ['tray', 'trays'], ['barrel', 'barrels'], ['pound', 'pounds'], ['each', 'each']
];
const unitWord = (u, n) => { const e = UNITS.find(x => x[0] === u); return e ? (n === 1 ? e[0] : e[1]) : ''; };
const servingsGuess = it => { const m = /(\d+)\s*serv/i.exec(it.name || ''); return m ? +m[1] : null; };
const kindName = (it, code) => code ? ((it.kinds || {})[code]?.name || '') : '';
// Search: every word typed must show up somewhere — the item's name, its brand, any of its kinds
// (e.g. "Belvita Blueberry"), its spot or its notes. Case, accents and punctuation don't matter.
const fold = t => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const searchText = it => fold([it.name, it.brand, it.loc, it.notes, ...kindsOf(it).flatMap(k => [k.name, k.brand])].filter(Boolean).join(' '));
const matches = (it, q) => { const w = fold(q).split(' ').filter(Boolean); if (!w.length) return true; const h = searchText(it); return w.every(x => h.includes(x)); };
// when a search hits a kind or the brand rather than the name, say which
const matchHint = (it, q) => { const w = fold(q).split(' ').filter(Boolean); if (!w.length || w.every(x => fold(it.name).includes(x))) return '';
  const k = kindsOf(it).find(k => k.name && w.some(x => fold(k.name + ' ' + (k.brand || '')).includes(x))); return k ? k.name : ''; };
// Which kind a batch is. A batch nobody tagged counts as the item's only kind, when it has just one.
function effCode(it, lot) {
  if (lot?.code) return lot.code;
  const codes = it.codes || [];
  return codes.length === 1 ? codes[0] : '';
}
// The kind whose picture represents the item right now: the batch that expires first.
function showCode(it) {
  const first = sortLots(it.lots)[0];
  return first ? effCode(it, first) : effCode(it, null);
}
function showImg(it) {
  const k = (it.kinds || {})[showCode(it)];
  return (k && k.img) || it.img || kindsOf(it).find(k => k.img)?.img || '';
}
const pic = (it, cls = 'thumb') => showImg(it) ? `<img class="${cls}" src="${esc(showImg(it))}" alt="" decoding="async">` : `<div class="${cls} ph">${flowerPH}</div>`;

/* ───────────── Data store (local or Firebase) ───────────── */
const DEFAULT_META = () => ({
  cats: SEED.cats,
  shelves: 'ABCDEF'.split('').map(id => ({ id, rows: 5 })),
  emails: ['shawn@spencerfam.com', 'kinzspencer@gmail.com'],
  reportDay: 6, reportHour: 8, reportRequested: false, familySize: 4
});
const DB = {
  mode: 'local', user: null, items: new Map(), meta: DEFAULT_META(), fb: null, ready: false,
  loadLocal() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('sffs-local')); } catch {}
    if (saved?.items) { saved.items.forEach(i => this.items.set(i.id, i)); this.meta = { ...DEFAULT_META(), ...saved.meta }; }
    else SEED.items.forEach(i => this.items.set(i.id, clone(i)));
    this.persistLocal();
  },
  // Quick-start copy for this device. The small copy (localStorage) skips photos once synced;
  // the full copy, photos included, goes to IndexedDB so pictures show instantly at launch.
  persistLocal() {
    clearTimeout(this._idbT);
    this._idbT = setTimeout(() => idb.set('snapshot', { meta: this.meta, items: [...this.items.values()], t: Date.now() }).catch(() => {}), 400);
    const items = [...this.items.values()];
    const slim = this.mode !== 'cloud' ? items : items.map(i => {
      let o = i;
      if (i.img?.startsWith('data:')) o = { ...o, img: '', imgCloud: true };
      if (Object.values(i.kinds || {}).some(k => k.img?.startsWith('data:'))) {
        const kinds = {}; for (const [c, k] of Object.entries(i.kinds)) { const { img, ...rest } = k; kinds[c] = img?.startsWith('data:') ? rest : k; }
        o = { ...o, kinds, imgCloud: true };
      }
      return o;
    });
    try { localStorage.setItem('sffs-local', JSON.stringify({ meta: this.meta, items: slim, mode: this.mode })); }
    catch { if (this.mode !== 'cloud') toast("This phone's storage is full — turn on Sync so photos can live in the cloud"); }
  },
  async saveItem(it) {
    sweepSoon();
    it.updatedAt = Date.now(); it.updatedBy = this.user?.email || 'this device';
    this.items.set(it.id, it); this.persistLocal(); render();
    if (this.mode === 'cloud') {
      const { doc, setDoc } = this.fb, ref = doc(this.fb.db, this.path('items'), it.id);
      // never blank out a synced photo just because this device's quick-start copy didn't hold it
      if (it.imgCloud) { const { imgCloud, ...rest } = it; if (!rest.img) delete rest.img; await setDoc(ref, rest, { merge: true }).catch(syncErr); }
      else { delete it.imgCloud; await setDoc(ref, it).catch(syncErr); }
    }
  },
  async deleteItem(id) {
    this.items.delete(id); this.persistLocal(); render();
    if (this.mode === 'cloud') { const { doc, deleteDoc } = this.fb; await deleteDoc(doc(this.fb.db, this.path('items'), id)).catch(syncErr); }
  },
  async saveMeta(patch) {
    Object.assign(this.meta, patch); this.persistLocal(); render();
    if (this.mode === 'cloud') { const { doc, setDoc } = this.fb; await setDoc(doc(this.fb.db, this.path()), patch, { merge: true }).catch(syncErr); }
  },
  // Safe read-modify-write for quantity changes so two phones don't clobber each other
  async mutate(id, fn) {
    if (this.mode === 'cloud' && navigator.onLine) {
      const { doc, runTransaction } = this.fb; const ref = doc(this.fb.db, this.path('items'), id);
      try {
        let out;
        await runTransaction(this.fb.db, async tx => {
          const snap = await tx.get(ref); const it = snap.exists() ? snap.data() : clone(this.items.get(id));
          fn(it); it.updatedAt = Date.now(); it.updatedBy = this.user?.email || ''; tx.set(ref, it); out = it;
        });
        this.items.set(id, out); this.persistLocal(); render(); return out;
      } catch (e) { console.warn(e); }
    }
    const it = clone(this.items.get(id)); fn(it); await this.saveItem(it); return it;
  },
  // Safe read-modify-write for one shared list (categories, shelves, rotate…): fn gets the latest copy
  // and returns the new one, so two people adding or renaming at once both land
  async editMeta(key, fn) {
    if (this.mode === 'cloud' && navigator.onLine) {
      const { doc, runTransaction } = this.fb; const ref = doc(this.fb.db, this.path());
      try {
        let out;
        await runTransaction(this.fb.db, async tx => {
          const snap = await tx.get(ref); const cur = snap.exists() ? snap.data()[key] : undefined;
          out = fn(clone(cur ?? this.meta[key] ?? []));
          tx.set(ref, { [key]: out }, { merge: true });
        });
        this.meta[key] = out; this.persistLocal(); render(); return out;
      } catch (e) { console.warn(e); }
    }
    const out = fn(clone(this.meta[key] ?? [])); await this.saveMeta({ [key]: out }); return out;
  },
  path(sub) { return `households/${CFG.household || 'spencer'}` + (sub ? '/' + sub : ''); }
};
// What someone changed on an item card (compared with how it looked when they opened it), applied on top
// of the latest copy. So if someone else took one out while the card was open, both changes count.
const sameJ = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const SKIP_F = new Set(['id', 'lots', 'codes', 'kinds', 'updatedAt', 'updatedBy', 'imgCloud', 'checkedAt']);
function applyEdits(x, o, d) {
  for (const f of new Set([...Object.keys(o), ...Object.keys(d)])) {
    if (SKIP_F.has(f) || sameJ(o[f], d[f])) continue;
    if (d[f] === undefined) delete x[f]; else x[f] = clone(d[f]);
  }
  // barcodes and kinds: add the new ones, drop the removed ones, update the renamed or re-pictured ones
  const oc = o.codes || [], dc = d.codes || [];
  x.codes = [...new Set([...(x.codes || []).filter(c => !(oc.includes(c) && !dc.includes(c))), ...dc])];
  x.kinds = { ...(x.kinds || {}) };
  for (const c of oc) if (!dc.includes(c)) delete x.kinds[c];
  for (const c of dc) if (!sameJ((o.kinds || {})[c], (d.kinds || {})[c])) x.kinds[c] = { ...(x.kinds[c] || {}), ...clone((d.kinds || {})[c] || {}) };
  if (!Object.keys(x.kinds).length) delete x.kinds;
  // batches: change each by what this person changed it by
  const ol = new Map((o.lots || []).map(l => [l.id, l])), dl = new Map((d.lots || []).map(l => [l.id, l]));
  let lots = (x.lots || []).map(l => ({ ...l }));
  for (const [lid, l] of dl) {
    const was = ol.get(lid), xl = lots.find(y => y.id === lid);
    if (!was) { lots.push(clone(l)); continue; }
    const delta = l.qty - was.qty;
    if (xl) {
      xl.qty += delta;
      for (const k of ['exp', 'code', 'store']) if (!sameJ(was[k], l[k])) { if (l[k]) xl[k] = l[k]; else delete xl[k]; }
    } else if (delta > 0) lots.push({ ...clone(l), qty: delta });   // someone used that batch up meanwhile; keep what was added
  }
  for (const [lid, was] of ol) if (!dl.has(lid)) { const xl = lots.find(y => y.id === lid); if (xl) xl.qty -= was.qty; }
  x.lots = mergeLots(lots.filter(l => l.qty > 0));
}
/* ───────────── On-device storage for the full copy (IndexedDB: much roomier than localStorage) ───────────── */
const idb = (() => {
  let p;
  const open = () => p ||= new Promise((res, rej) => {
    const r = indexedDB.open('sffs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => res(req?.result); tx.onerror = () => rej(tx.error);
  }));
  return { get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)) };
})();

/* ───────────── Picture copies ─────────────
   Pictures from the product lookup or a pasted link live on other websites. Make a small copy
   (≈ 360px JPEG) once and keep it with the item, so it loads instantly, syncs, and works offline.
   Sites that don't allow copying keep their link (the phone still caches it). */
async function toThumb(url, max = 360) {
  const r = await fetch(url, { mode: 'cors', cache: 'force-cache' });
  if (!r.ok) throw new Error(r.status);
  const bmp = await createImageBitmap(await r.blob());
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .78);
}
let sweeping = false;
async function sweepPictures() {
  if (sweeping || !navigator.onLine) return; sweeping = true;
  // sites that refused a copy are left alone for a week, then tried again
  const failed = dev.get('thumbFail2', {}), WEEK = 7 * 864e5;
  const isRemote = u => /^https?:\/\//.test(u || '') && !(failed[u] > Date.now() - WEEK);
  try {
    for (const it of [...DB.items.values()]) {
      const urls = [it.img, ...Object.values(it.kinds || {}).map(k => k.img)].filter(isRemote);
      if (!urls.length) continue;
      const map = {};
      for (const u of new Set(urls)) { try { map[u] = await toThumb(u); } catch { if (navigator.onLine) failed[u] = Date.now(); } }
      if (!Object.keys(map).length) continue;
      await DB.mutate(it.id, x => {
        if (map[x.img]) x.img = map[x.img];
        if (x.kinds) { x.kinds = { ...x.kinds }; for (const c in x.kinds) if (map[x.kinds[c].img]) x.kinds[c] = { ...x.kinds[c], img: map[x.kinds[c].img] }; }
      });
    }
  } finally { dev.set('thumbFail2', Object.fromEntries(Object.entries(failed).slice(-500))); sweeping = false; }
}
let sweepT;
const sweepSoon = (ms = 2500) => { clearTimeout(sweepT); sweepT = setTimeout(sweepPictures, ms); };

/* ───────────── Activity log (feeds Insights & History) ─────────────
   Every put-away, take-out, toss and count change is saved with when and who.
   Synced: households/<h>/log.  This device only: localStorage 'sffs-log'. */
const whoAmI = () => DB.user?.email || 'this device';
function logEvent(e) {
  const ev = { t: Date.now(), who: whoAmI(), ...e };
  dispatchEvent(new Event('sffs:logged'));
  // returns a function that takes this entry back out of the history (for Undo)
  if (DB.mode === 'cloud') {
    const { collection, addDoc, deleteDoc } = DB.fb;
    const ref = addDoc(collection(DB.fb.db, DB.path('log')), ev).catch(err => { console.warn('log', err); return null; });
    return async () => { const r = await ref; if (r) await deleteDoc(r).catch(() => {}); dispatchEvent(new Event('sffs:logged')); };
  }
  try { const a = JSON.parse(localStorage.getItem('sffs-log') || '[]'); a.push(ev); localStorage.setItem('sffs-log', JSON.stringify(a.slice(-3000))); } catch {}
  return async () => { try { const a = JSON.parse(localStorage.getItem('sffs-log') || '[]').filter(x => !(x.t === ev.t && x.id === ev.id && x.type === ev.type)); localStorage.setItem('sffs-log', JSON.stringify(a)); } catch {} dispatchEvent(new Event('sffs:logged')); };
}
async function readLog(days = 400) {
  const since = Date.now() - days * 864e5;
  if (DB.mode === 'cloud') {
    const { collection, query, where, getDocs, limit } = DB.fb;
    const snap = await getDocs(query(collection(DB.fb.db, DB.path('log')), where('t', '>=', since), limit(8000)));
    return snap.docs.map(d => d.data()).sort((a, b) => a.t - b.t);
  }
  try { return JSON.parse(localStorage.getItem('sffs-log') || '[]').filter(e => e.t >= since); } catch { return []; }
}
function syncErr(e) { console.error(e); toast('Saved here — will sync when back online'); }

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
async function initCloud() {
  if (!CFG.firebase) return setSync('this device');
  try {
    const [{ initializeApp }, auth, fs] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    const app = initializeApp(CFG.firebase);
    const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    // Remember the sign-in on this device in two places (IndexedDB, then plain storage as a backup),
    // so app updates never sign you out.
    let fbAuth;
    try { fbAuth = auth.initializeAuth(app, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] }); }
    catch { fbAuth = auth.getAuth(app); }
    DB.fb = { ...auth, ...fs, app, db, auth: fbAuth };
    auth.onAuthStateChanged(fbAuth, user => {
      DB.user = user;
      if (user) { dev.set('lastEmail', user.email); return goCloud(); }
      DB.mode = 'local'; unsubs.forEach(u => u()); unsubs = [];
      setSync(dev.get('lastEmail', '') ? 'tap to sign in' : 'signed out'); render();
    });
  } catch (e) { console.error(e); setSync('offline'); }
}
let unsubs = [];
async function goCloud() {
  const { collection, doc, onSnapshot, getDocs, getDoc, writeBatch } = DB.fb, db = DB.fb.db;
  setSync('connecting…');
  try {
    const existing = await getDocs(collection(db, DB.path('items')));
    if (existing.empty) {   // first sign-in ever: upload what's on this device (her tracker)
      const items = [...DB.items.values()];
      for (let i = 0; i < items.length; i += 400) {
        const b = writeBatch(db);
        items.slice(i, i + 400).forEach(it => b.set(doc(db, DB.path('items'), it.id), it));
        if (i === 0) b.set(doc(db, DB.path()), DB.meta, { merge: true });
        await b.commit();
      }
      toast('Our storage is now synced ✿');
    } else {
      // Anything changed on this device before signing in (photos, barcodes, counts) gets sent up,
      // unless the shared copy was changed more recently.
      const cloud = new Map(existing.docs.map(d => [d.id, d.data()]));
      const newer = [...DB.items.values()].filter(it => it.updatedAt && !it.imgCloud && (!cloud.has(it.id) || (cloud.get(it.id).updatedAt || 0) < it.updatedAt));
      for (let i = 0; i < newer.length; i += 400) {
        const b = writeBatch(db); newer.slice(i, i + 400).forEach(it => b.set(doc(db, DB.path('items'), it.id), it)); await b.commit();
      }
      if (newer.length) toast(`Sent ${newer.length} change${newer.length === 1 ? '' : 's'} from this device ✿`);
      if (!(await getDoc(doc(db, DB.path()))).exists()) await DB.fb.setDoc(doc(db, DB.path()), DB.meta, { merge: true });
    }
  } catch (e) { console.error(e); setSync('no access'); toast("This account isn't allowed in — check SETUP.md step 3"); return; }
  DB.mode = 'cloud';
  unsubs.forEach(u => u()); unsubs = [];
  // includeMetadataChanges: also tell us when the cloud *confirms* (even if nothing changed),
  // otherwise the corner can sit on "saved, syncing" forever.
  const live = { includeMetadataChanges: true };
  let lastItems = null;
  unsubs.push(onSnapshot(collection(db, DB.path('items')), live, snap => {
    if (snap.docChanges().length || lastItems === null) {   // don't redraw for a status-only update
      DB.items = new Map(snap.docs.map(d => [d.id, d.data()])); DB.persistLocal(); render(); lastItems = snap.size;
    }
    const m = snap.metadata;
    setSync(m.hasPendingWrites ? 'saving…' : m.fromCache ? 'connecting…' : 'synced', !m.fromCache && !m.hasPendingWrites);
  }));
  unsubs.push(onSnapshot(doc(db, DB.path()), live, snap => {
    if (!snap.exists()) return;
    DB.meta = { ...DEFAULT_META(), ...snap.data() }; DB.persistLocal(); render();
    if (!snap.metadata.fromCache) {   // only once we've heard from the cloud
      switchToCostco(); sweepSoon(4000);
      const em = DB.meta.emails || [];
      if (!em[1]) DB.saveMeta({ emails: [em[0] || 'shawn@spencerfam.com', 'kinzspencer@gmail.com'] });
    }
  }));
}
function setSync(txt, on = false) {
  const el = $('#syncState'); el.innerHTML = `<span class="dot ${on ? 'on' : ''}"></span><span>${esc(txt)}</span>`;
  el.classList.toggle('needs', /sign in/.test(txt));
}
// Tapping "tap to sign in" goes straight to the sign-in fields, email already filled in
$('#syncState').addEventListener('click', () => {
  if (DB.mode === 'cloud' || !CFG.firebase) return;
  openSettings();
  setTimeout(() => { const p = $('#stPass'); if (p) { p.scrollIntoView({ block: 'center' }); p.focus(); } }, 350);
});

/* ───────────── Home ───────────── */
// Food & freezers A–Z, then Household, then Medicine, then Longterm (new categories slot in alphabetically).
const LAST = ['household', 'medicine', 'longterm'];
function catGroups() {
  const all = DB.meta.cats;
  const food = all.filter(c => !LAST.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  return [food, ...LAST.map(id => all.filter(c => c.id === id))].filter(g => g.length);
}
const orderedCats = () => catGroups().flat();
let query = '', activeCat = null;
function render() {
  const items = [...DB.items.values()];
  const q = query.trim().toLowerCase();
  const cats = orderedCats();
  // use-soon ribbon
  const soon = [];
  items.forEach(it => sortLots(it.lots).forEach(l => { const n = daysLeft(l.exp); if (n <= SOON) soon.push({ it, l, n }); }));
  soon.sort((a, b) => a.n - b.n);
  const soonEl = $('#soon');
  soonEl.classList.toggle('hidden', !soon.length || !!q);
  const nSoon = new Set(soon.map(s => s.it.id)).size;
  soonEl.innerHTML = BIG()   // Big & simple: one plain button instead of a sideways-scrolling strip
    ? `<button class="bigsoon" data-usesoon><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4.5l3 2M9 2.5h6"/></svg>${nSoon} thing${nSoon === 1 ? '' : 's'} to use soon<i>›</i></button>`
    : `<h3><button class="soonall" data-usesoon>Use soon <span>see all ›</span></button></h3><div class="row">${soon.map(({ it, l, n }) =>
    `<button class="chip" data-open="${it.id}">${pic(it, '')}<span><b>${esc(it.name)}</b><small>${n < 0 ? 'expired ' + fmtExp(l.exp) : fmtLeft(l.exp)}</small></span></button>`).join('')}</div>`;
  // nav
  $('#cats').innerHTML = catGroups().map(g => g.map(c => `<button data-cat="${c.id}" class="${c.id === activeCat ? 'on' : ''}">${esc(c.name)}</button>`).join('')).join('<span class="sep" aria-hidden="true">•</span>');
  // sections
  const byCat = new Map(cats.map(c => [c.id, []]));
  items.forEach(it => { if (!q || matches(it, q)) (byCat.get(it.cat) || byCat.set(it.cat, []).get(it.cat)).push(it); });
  const html = cats.map(c => {
    const list = (byCat.get(c.id) || []).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));   // A–Z
    if (!list.length) return q ? '' : `<section class="cat" id="cat-${c.id}"><h2>${esc(c.name)}</h2><p class="note">Nothing here yet.</p></section>`;
    const units = list.reduce((a, i) => a + qtyOf(i), 0);
    return `<section class="cat" id="cat-${c.id}"><h2>${esc(c.name)} <small>${units} on hand</small></h2><div class="items">${list.map(row).join('')}</div></section>`;
  }).join('');
  const sc = $('#scroller'), keep = sc.scrollTop;
  $('#list').innerHTML = html || `<p class="empty-note">Nothing matches “${esc(query)}”.<br><button class="link" id="addFromSearch">Add it ✿</button></p>`;
  layoutCards();
  sc.scrollTop = homeScroll ?? keep;   // redrawing the list never jumps you to the top
  // shopping badge + app icon badge
  const need = items.filter(i => qtyOf(i) < (i.par ?? 1)).length;
  $('#shopBadge').textContent = need; $('#shopBadge').classList.toggle('hidden', !need);
  if ('setAppBadge' in navigator) { soon.length ? navigator.setAppBadge(soon.length).catch(() => {}) : navigator.clearAppBadge?.().catch(() => {}); }
}
// Big & simple: one plain line under the name ("4 bottles", "2 boxes · need 1 more", "None left · need 2")
function bigCount(it, q) {
  const par = it.par ?? 1, have = q ? `${q} ${it.unit ? esc(unitWord(it.unit, q)) : 'on hand'}` : 'None left';
  return q < par ? `${have} · need ${par - q} more` : have;
}
function row(it) {
  const q = qtyOf(it), s = soonest(it), n = s ? daysLeft(s.exp) : Infinity;
  const cls = q === 0 ? 'out' : q < (it.par ?? 1) ? 'low' : '';
  return `<button class="item ${cls}" data-open="${it.id}">${pic(it)}
    <span><div class="nm">${esc(it.name)}</div><div class="bq">${bigCount(it, q)}</div><div class="meta">${query.trim() && matchHint(it, query) ? `<span class="hit">${esc(matchHint(it, query))}</span>` : ''}${it.loc ? `<span class="loc">${esc(it.loc)}</span>` : ''}${(it.codes || []).length > 1 ? `<span>${it.codes.length} kinds</span>` : ''}${it.brand ? `<span>${esc(it.brand)}</span>` : ''}</div></span>
    <span class="q"><div class="n">${q}<span class="par"> / ${it.par ?? 1}</span></div><div class="e ${n <= SOON ? 'soon' : ''}">${s ? (n < 0 ? 'expired' : 'exp ' + fmtExp(s.exp)) : ''}</div></span></button>`;
}
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]'); if (o && !o.closest('.sheet')) return openItem(o.dataset.open);
  const c = e.target.closest('[data-cat]');
  if (c) jumpToCat(c.dataset.cat);
  if (e.target.id === 'addFromSearch') openItem(null, { name: query });
});
$('#q').addEventListener('input', e => { query = e.target.value; render(); });
// the ✕ only shows while you're in the search bar
$('#q').addEventListener('focus', () => { $('#qx').hidden = false; });
$('#q').addEventListener('blur', () => { $('#qx').hidden = true; });
$('#qx').addEventListener('pointerdown', e => e.preventDefault());   // keep the search bar focused so the tap lands
$('#qx').addEventListener('click', e => {
  e.preventDefault(); const q = $('#q'); q.value = ''; query = ''; q.blur(); render();
});

// The list scrolls inside #scroller. Never use scrollIntoView here: on iPhone it can
// move the whole page and fight the finger (the old rubber-band bug).
const scroller = $('#scroller');
let jumping = 0;
function markCat(id) {
  activeCat = id;
  const nav = $('#cats');
  $$('.cats button').forEach(b => {
    b.classList.toggle('on', b.dataset.cat === id);
    if (b.dataset.cat === id) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
  });
}
const wide = () => innerWidth >= 700;   // category cards in columns
const BIG = () => document.documentElement.classList.contains('big');   // Big & simple is on for this device
function jumpToCat(id) {
  const sec = $('#cat-' + id); if (!sec) return;
  if (wide()) { sec.classList.remove('glow'); void sec.offsetWidth; sec.classList.add('glow'); }
  markCat(id);
  const top = sec.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 52;
  jumping = Date.now();
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}
// keep the category word under-lined as you scroll
// a floating "Top" button once you're a ways down (tapping the iPhone clock doesn't scroll a web app's list)
const toTop = $('#toTop');
const placeTop = () => { toTop.style.bottom = ($('.dock').offsetHeight + 14) + 'px'; };
placeTop(); addEventListener('resize', placeTop);
toTop.onclick = () => { scroller.scrollTo({ top: 0, behavior: 'smooth' }); toTop.classList.remove('show'); };
scroller.addEventListener('scroll', () => { toTop.classList.toggle('show', scroller.scrollTop > Math.max(500, scroller.clientHeight * .8)); }, { passive: true });
scroller.addEventListener('scroll', () => {
  if (Date.now() - jumping < 900) return;   // let a tapped jump finish first
  if (wide()) return;                         // cards sit side by side, so there's no single "current" one
  const lim = scroller.getBoundingClientRect().top + 120;
  let cur = null; for (const s of $$('section.cat')) { if (s.getBoundingClientRect().top < lim) cur = s.id.slice(4); }
  if (cur && cur !== activeCat) markCat(cur);
}, { passive: true });

// iPhone sometimes leaves the page shifted after the keyboard closes. Snap it back.
const settle = () => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) window.scrollTo(0, 0); };
document.addEventListener('focusout', () => setTimeout(settle, 60));
window.visualViewport?.addEventListener('resize', () => setTimeout(settle, 60));

// On iPad/computer, deal the category cards into columns left-to-right, each into
// whichever column is shortest, so A–Z reads across like her graph-paper page.
function layoutCards() {
  const list = $('#list'), secs = $$('section.cat', list);
  if (!wide() || !secs.length) { list.classList.remove('cols'); return; }
  const n = Math.max(1, Math.floor((list.clientWidth + 20) / ((BIG() ? 460 : 280) + 20)));
  list.classList.add('cols');
  const cols = Array.from({ length: n }, () => { const c = document.createElement('div'); c.className = 'col'; return c; });
  list.replaceChildren(...cols);
  for (const s of secs) cols.reduce((a, b) => (b.offsetHeight < a.offsetHeight ? b : a)).append(s);
}
let lastW = innerWidth;
addEventListener('resize', () => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; render(); } });

/* ───────────── Sheets ───────────── */
let onSheetClose = null;
let sheetGuard = null;   // a window with unsaved changes says so here, so a stray swipe or tap outside can't lose them
let homeScroll = null;   // where the home list was when the first window opened
function openSheet(html, onClose, size) {
  closeScanner(); sheetGuard = null;
  if (!$('#sheet').classList.contains('show') && homeScroll == null) homeScroll = $('#scroller').scrollTop;
  $('#sheet').classList.toggle('big', size === 'big');
  // a brand-new container each time, so tap handlers from the last window can't linger
  const old = $('#sheetBody'), fresh = old.cloneNode(false); old.replaceWith(fresh);
  fresh.innerHTML = html; onSheetClose = onClose || null;
  const v = $('#veil'); v.classList.remove('hidden'); requestAnimationFrame(() => { v.classList.add('show'); $('#sheet').classList.add('show'); });
  $('#sheet').scrollTop = 0;
  return $('#sheetBody');
}
function closeSheet() {
  document.activeElement?.blur?.();
  closeScanner(); onSheetClose?.(); onSheetClose = null;
  $('#veil').classList.remove('show'); $('#sheet').classList.remove('show');
  const y = homeScroll, back = () => { if (y != null) $('#scroller').scrollTop = y; };
  requestAnimationFrame(back);
  setTimeout(() => {
    if (!$('#sheet').classList.contains('show')) { $('#veil').classList.add('hidden'); back(); homeScroll = null; }
  }, 340);
}
// closing by swipe or by tapping outside: if the window has unsaved changes, ask first
function dismissSheet() {
  if (sheetGuard?.() && !confirm("Close without saving?\n\nYour changes to this item will be lost. Tap Cancel to keep editing.")) return;
  closeSheet();
}
$('#veil').onclick = dismissSheet;
// swipe down to close. Only when the window was already sitting at the top before the finger went down
// (not when a fast scroll upward happens to reach the top), and never while typing: then it just
// puts the keyboard away.
(() => { let y0 = null, atTopSince = 0; const sh = $('#sheet');
  sh.addEventListener('scroll', () => { if (sh.scrollTop > 0) atTopSince = 0; else if (!atTopSince) atTopSince = Date.now(); }, { passive: true });
  sh.addEventListener('touchstart', e => {
    const settled = sh.scrollTop <= 0 && (!atTopSince || Date.now() - atTopSince > 400);
    y0 = (e.target.closest('.grabbar') || settled) ? e.touches[0].clientY : null;
  }, { passive: true });
  sh.addEventListener('touchend', e => {
    if (y0 != null && e.changedTouches[0].clientY - y0 > 110 && sh.scrollTop <= 0) {
      const typing = document.activeElement?.matches?.('input, textarea, select');
      if (typing) document.activeElement.blur(); else dismissSheet();
    }
    y0 = null;
  }, { passive: true }); })();
let toastT;
function toast(msg) { const t = $('#toast'); t.classList.remove('undo'); t.onclick = null; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
// A message with an Undo button that stays up for 10 seconds (wrong item tapped? one tap puts it back)
function toastUndo(msg, undo) {
  const t = $('#toast'); t.classList.add('undo');
  t.innerHTML = `<span>${esc(msg)}</span><button class="undob">Undo</button>`;
  t.classList.add('show'); clearTimeout(toastT);
  toastT = setTimeout(() => { t.classList.remove('show'); t.onclick = null; }, 10000);
  t.onclick = async e => { if (!e.target.closest('.undob')) return; t.onclick = null;
    try { await undo(); toast('Undone ✿'); } catch (err) { console.warn(err); toast("Couldn't undo that one"); } };
}

/* location picker: little bookcases, row 1 at the bottom */
function shelvesHTML(sel) {
  // Every shelf is the same height in real life, so draw them that way: a shelf with fewer rows spreads them out.
  const tall = Math.max(...DB.meta.shelves.map(s => s.rows));
  return `<div class="shelves" style="--tall:${tall}">${DB.meta.shelves.map(s => `<div class="shelf"><span class="lbl">${esc(s.id)}</span><div class="srows">${Array.from({ length: s.rows }, (_, i) =>
    `<button type="button" data-loc="${esc(s.id)}${i + 1}" class="${sel === s.id + (i + 1) ? 'on' : ''}">${i + 1}</button>`).join('')}</div></div>`).join('')}
    <div class="shelf floor"><span class="lbl">Floor</span><button type="button" data-loc="Floor" class="${sel === 'Floor' ? 'on' : ''}" aria-label="Floor">▁▁</button></div>
    <div class="garage"><span class="glbl">Garage</span><div class="gbox">${FREEZERS.map(f =>
      `<div class="shelf frz ${f.cls}"><span class="lbl">${f.two}</span><button type="button" data-loc="${f.id}" class="${sel === f.id ? 'on' : ''}" aria-label="${f.id}"><i></i><em>❄</em></button></div>`).join('')}</div></div></div>`;
}
// spots out in the garage (their own locations, not shelf rows)
const FREEZERS = [{ id: 'Chest freezer', cls: 'chest', two: 'Chest<br>freezer' }, { id: 'Upright freezer', cls: 'upright', two: 'Upright<br>freezer' }];
// how to say where something lives: "shelf A3", "the floor", "chest freezer"
function where(loc) { return !loc ? '' : loc === 'Floor' ? 'floor' : FREEZERS.some(f => f.id === loc) ? loc.toLowerCase() : 'shelf ' + loc; }
function wireShelves(root, get, set) {
  root.addEventListener('click', e => { const b = e.target.closest('[data-loc]'); if (!b) return;
    const v = get() === b.dataset.loc ? '' : b.dataset.loc; set(v);
    $$('[data-loc]', root).forEach(x => x.classList.toggle('on', x.dataset.loc === v)); });
}

/* ───────────── Item sheet (view / edit / add by hand) ───────────── */
function openItem(id, preset = {}, opts = {}) {
  const isNew = !id;
  const qtyBefore = isNew ? 0 : qtyOf(DB.items.get(id) || {});
  const d = isNew ? { id: uid(), name: '', cat: activeCat || DB.meta.cats[0].id, lots: [], par: 1, loc: '', img: '', codes: [], store: 'costco', notes: '', order: 999, ...preset }
                  : clone(DB.items.get(id));
  if (!d) return;
  const orig = isNew ? null : clone(d);   // how it looked when opened, so Save sends only what changed
  if (isNew && !d.lots.length) d.lots.push({ id: uid('l'), exp: '', qty: 1 });
  d.lots.sort((x, y) => (expDate(x.exp) || 9e15) - (expDate(y.exp) || 9e15));   // soonest first, like the picture
  const body = openSheet(`
    <div class="sheetbar"><button class="link mute" id="fCancel">cancel</button><button class="link big flourish" id="fSave">${isNew ? 'Add it' : 'Save'}</button></div>
    <div class="hero">
      <div class="picwrap" id="pickPic"></div>
      <div style="flex:1;min-width:0">
        <label class="field" style="margin:0"><span>${isNew ? 'New item' : esc(DB.meta.cats.find(c => c.id === d.cat)?.name || '')}</span>
        <input id="fName" value="${esc(d.name)}" placeholder="What is it?" style="font:var(--fi) 600 24px var(--fd)"></label>
        <div class="note" id="fSum"></div>
      </div>
    </div>
    <div class="sec-title" style="color:var(--ink);margin-top:14px">On the shelf</div>
    <div class="lots" id="fLots"></div>
    <button class="link flourish" id="fAddLot">add another batch</button>
    <div class="sec-title" style="color:var(--ink);margin-top:20px">Where it lives</div>
    <div id="fShelves">${shelvesHTML(d.loc)}</div>
    <div class="cols">
      <label class="field"><span>Category</span><select id="fCat">${orderedCats().map(c => `<option value="${c.id}" ${c.id === d.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Keep on hand</span><input id="fPar" type="number" inputmode="numeric" min="0" value="${d.par ?? 1}"></label>
    </div>
    <div class="cols">
      <label class="field"><span>Usually buy at</span><select id="fStore">${Object.entries(STORES).map(([k, s]) => `<option value="${k}" ${k === d.store ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
      <label class="field"><span>Brand / size</span><input id="fBrand" value="${esc(d.brand || '')}"></label>
    </div>
    <div class="sec-title" style="color:var(--ink);margin-top:20px">Kinds we buy</div>
    <p class="note" style="margin:0 0 4px">Every barcode here counts as this item, so different flavors or brands all land in one place. Tap a picture to change it. The list shows the picture of whichever kind expires first.</p>
    <div id="fKinds"></div>
    <div class="acts" style="justify-content:flex-start;gap:24px;margin-top:8px">
      <button class="link flourish" id="fScanKind">scan another kind</button><button class="link mute" id="fTypeKind">type a barcode</button></div>
    <div class="cols hidden" id="fTypeRow" style="align-items:end"><label class="field"><span>Barcode number</span><input id="fTyped" inputmode="numeric"></label>
      <button class="link" id="fTypedGo" style="margin-bottom:18px">add</button></div>
    <label class="field ${d.cat === 'longterm' ? '' : 'hidden'}" id="fServRow"><span>Servings per package</span><input id="fServ" type="number" inputmode="numeric" min="0" value="${esc(d.servings ?? servingsGuess(d) ?? '')}" placeholder="e.g. 124"></label>
    <label class="field"><span>Notes</span><input id="fNotes" value="${esc(d.notes || '')}"></label>
    ${isNew ? '' : '<div class="acts"><button class="link warn" id="fDel">remove item</button></div>'}`);
  const drawLots = () => {
    const lots = d.lots;
    // Each batch reads top to bottom: which kind (brand / flavor) in the biggest letters, when it expires
    // (said once), then where it came from. Each line is ordinary wrapping text with its real picker laid
    // invisibly on top, so a long name never hides its ▾ and tapping anywhere on the line opens the picker.
    const ks = kindsOf(d);
    $('#fLots', body).innerHTML = lots.length ? lots.map((l, i) => { const n = daysLeft(l.exp), code = l.code || effCode(d, l), yr = /^\d{4}$/.test(l.exp);
      const kj = ks.findIndex(k => k.code === code), kname = kj < 0 ? '' : (ks[kj].name || 'Kind ' + (kj + 1));
      return `<div class="lot"><span class="when ${n <= SOON ? 'soon' : ''}">
        ${ks.length ? `<span class="lotline lkind ${kname ? '' : 'unset'}"><span>${esc(kname || 'Which kind is this?')}</span> <i>▾</i>
          <select data-lkind="${i}" aria-label="Which kind"><option value="">Which kind is this?</option>${ks.map((k, j) => `<option value="${esc(k.code)}" ${k.code === code ? 'selected' : ''}>${esc(k.name || 'Kind ' + (j + 1))}</option>`).join('')}</select></span>` : ''}
        <span class="lotline lexp ${ks.length ? '' : 'first'}"><span data-expt="${i}">${expLine(l.exp)}</span> <i>▾</i>
          ${yr ? `<button class="cover" data-yr="${i}" aria-label="Change the date"></button>`
               : `<input type="month" value="${/^\d{4}-\d{2}$/.test(l.exp) ? l.exp : ''}" data-exp="${i}" aria-label="Expiration month">`}</span>
        <span class="lotline lstore ${l.store ? '' : 'unset'}"><span>${l.store ? 'from ' + esc(STORES[l.store]?.name || l.store) : 'which store?'}</span> <i>▾</i>
          <select data-lstore="${i}" aria-label="Which store"><option value="">which store?</option>${Object.entries(STORES).map(([k, st]) => `<option value="${k}" ${k === l.store ? 'selected' : ''}>from ${esc(st.name)}</option>`).join('')}</select></span></span>
        <span class="lotq"><span class="step"><button data-m="${i}">−</button><b>${l.qty}</b><button data-p="${i}">+</button></span>
          <select class="unitsel ${d.unit ? 'set' : ''}" data-unit aria-label="Unit"><option value="">unit? ▾</option>${UNITS.map(([u]) => `<option value="${esc(u)}" ${u === d.unit ? 'selected' : ''}>${esc(unitWord(u, l.qty))} ▾</option>`).join('')}</select></span></div>`; }).join('')
      : `<p class="note">None on the shelf right now.</p>`;
    const q = lots.reduce((a, l) => a + (+l.qty || 0), 0);
    $('#fSum', body).textContent = `${q} ${d.unit ? unitWord(d.unit, q) + ' ' : ''}on hand · keep ${d.par ?? 1}` + (d.loc ? ` · ${where(d.loc)}` : '');
    drawHero();
  };
  drawLots();
  body.addEventListener('click', e => {
    const t = e.target, m = t.dataset.m, p = t.dataset.p, yr = t.dataset.yr;
    if (m != null) { d.lots[m].qty = Math.max(0, d.lots[m].qty - 1); if (!d.lots[m].qty && d.lots.length > 1) d.lots.splice(m, 1); drawLots(); }
    if (p != null) { d.lots[p].qty++; drawLots(); }
    if (yr != null) { d.lots[yr].exp = ''; drawLots(); }
  });
  body.addEventListener('change', e => {
    // Update just the little "expires …" line. Redrawing the row would close the iPhone date wheel mid-spin.
    const i = e.target.dataset.exp;
    if (i != null) {
      const l = d.lots[i]; l.exp = e.target.value;
      const when = e.target.closest('.when'), n = daysLeft(l.exp);
      when.classList.toggle('soon', n <= SOON);
      when.querySelector(`[data-expt="${i}"]`).innerHTML = expLine(l.exp);
    }
    const j = e.target.dataset.lkind; if (j != null) { if (e.target.value) d.lots[j].code = e.target.value; else delete d.lots[j].code; drawLots(); }
    if (e.target.hasAttribute('data-unit')) { if (e.target.value) d.unit = e.target.value; else delete d.unit; drawLots(); }
    const q = e.target.dataset.lstore; if (q != null) { if (e.target.value) d.lots[q].store = e.target.value; else delete d.lots[q].store; drawLots(); }
  });
  wireShelves($('#fShelves', body), () => d.loc, v => { d.loc = v; drawLots(); });
  $('#fCat', body).addEventListener('change', e => $('#fServRow', body).classList.toggle('hidden', e.target.value !== 'longterm'));
  $('#fAddLot', body).onclick = () => { d.lots.push({ id: uid('l'), exp: '', qty: 1 }); drawLots(); };
  $('#fPar', body).oninput = e => { d.par = Math.max(0, +e.target.value || 0); drawLots(); };
  // The big picture is the same one the list shows. Changing it changes that kind's photo
  // (or the item's own photo when no kind applies).
  function drawHero() {
    const src = showImg(d);
    // tap the picture to change it; the little magnifying glass opens it big
    $('#pickPic', body).innerHTML = src
      ? `<button class="picchg" aria-label="Change the photo"><img class="pic" src="${esc(src)}" alt=""></button>
         <button class="picmag" aria-label="See a bigger picture">${MAG_SVG}</button>`
      : `<button class="picchg" aria-label="Add a photo"><div class="pic ph">${flowerPH}</div></button><small>add photo</small>`;
  }
  const setHero = url => {
    const c = showCode(d);
    if (c && (d.kinds || {})[c]) { collect(); d.kinds = { ...d.kinds }; d.kinds[c] = { ...d.kinds[c], img: url }; drawKinds(); }
    else d.img = url;
    drawHero();
  };
  drawHero();
  $('#pickPic', body).onclick = e => {
    if (e.target.closest('.picmag')) return zoomPhoto(showImg(d), d.name + (kindName(d, showCode(d)) ? ' · ' + kindName(d, showCode(d)) : ''));
    choosePhoto(d.name, setHero, null, showImg(d) ? () => setHero('') : null);
  };
  $('#fCancel', body).onclick = closeSheet;
  if (!isNew) $('#fDel', body).onclick = async () => { if (confirm(`Remove ${d.name} from the app entirely?`)) { await DB.deleteItem(d.id); closeSheet(); toast('Removed'); } };
  const collect = () => {
    d.name = $('#fName', body).value.trim(); if (!d.name) { $('#fName', body).focus(); toast('Give it a name first'); return false; }
    d.cat = $('#fCat', body).value; d.store = $('#fStore', body).value; d.brand = $('#fBrand', body).value.trim();
    d.notes = $('#fNotes', body).value.trim();
    const sv = $('#fServ', body).value; if (sv !== '') d.servings = Math.max(0, +sv); else delete d.servings;
    $$('[data-kname]', body).forEach(inp => { const c = inp.dataset.kname; d.kinds = { ...(d.kinds || {}) }; d.kinds[c] = { ...(d.kinds[c] || {}), name: inp.value.trim() }; });
    d.lots = mergeLots(d.lots);
    return true;
  };
  const drawKinds = () => {
    const ks = kindsOf(d);
    $('#fKinds', body).innerHTML = ks.length ? `<div class="lots">${ks.map(k => `<div class="lot">
      <button data-kpic="${esc(k.code)}" aria-label="Change this kind's picture" style="flex:none">${k.img ? `<img class="thumb" src="${esc(k.img)}" alt="" style="width:40px;height:40px;pointer-events:none">` : `<div class="thumb ph" style="width:40px;height:40px;pointer-events:none">${flowerPH}</div>`}</button>
      <span class="when" style="min-width:0"><input data-kname="${esc(k.code)}" value="${esc(k.name || '')}" placeholder="name this kind, like Blueberry"
        style="border:0;background:none;font-weight:600;font-size:15px;padding:0;width:100%;outline:none"><small>${esc(k.code)}</small></span>
      <button class="link mute" data-rmkind="${esc(k.code)}" aria-label="Remove this barcode" style="font-size:22px;padding:0 4px">×</button></div>`).join('')}</div>`
      : `<p class="note">No barcodes yet. Scan one and it'll show up here.</p>`;
    if (kindsOf(d).length) $('#fKindTip', body)?.classList.remove('hidden');
    drawHero();
  };
  drawKinds();
  // A new item (everything from the scan would be lost) or any edit counts as unsaved until Save.
  let dirty = false;
  body.addEventListener('input', () => { dirty = true; });
  body.addEventListener('change', () => { dirty = true; });
  body.addEventListener('click', e => { if (e.target.closest('[data-m],[data-p],[data-rmkind],[data-kpic],#pickPic,#fAddLot')) dirty = true; });
  sheetGuard = () => isNew || dirty;
  // Naming a kind down here renames it in the "which kind" pickers on the batches up top, as you type
  body.addEventListener('input', e => {
    const c = e.target.dataset?.kname; if (c == null) return;
    d.kinds = { ...(d.kinds || {}) }; d.kinds[c] = { ...(d.kinds[c] || {}), name: e.target.value.trim() };
    const ks = kindsOf(d), j = ks.findIndex(k => k.code === c), label = e.target.value.trim() || 'Kind ' + (j + 1);
    $$('select[data-lkind]', body).forEach(sel => {
      const o = [...sel.options].find(o => o.value === c); if (o) o.textContent = label;
      if (sel.value === c) { const t = sel.closest('.lotline')?.querySelector(':scope > span'); if (t) t.textContent = label; }
    });
  });
  body.addEventListener('click', e => { const c = e.target.dataset?.kpic; if (c == null) return;
    const k = (d.kinds || {})[c] || {};
    choosePhoto(`${d.name} ${k.name || ''}`.trim(), url => { collect(); d.kinds = { ...(d.kinds || {}) }; d.kinds[c] = { ...(d.kinds[c] || {}), img: url }; drawKinds(); drawLots(); }, e.target.closest('.lot'));
  });
  body.addEventListener('click', e => { const c = e.target.dataset?.rmkind; if (c == null) return;
    collect();
    if (d.img && d.img === (d.kinds || {})[c]?.img) d.img = '';   // that photo came from this kind
    dropKind(d, c); drawKinds(); drawHero(); toast('Barcode removed (tap Save to keep it that way)'); });
  // scanning or typing a kind saves what's on screen first, then comes back here
  // an item someone else may have open too: apply just these edits to the latest copy
  const saveEdits = async () => { if (orig && DB.items.has(d.id)) return DB.mutate(d.id, x => applyEdits(x, orig, d)); return DB.saveItem(d); };
  const attach = async code => { if (!collect()) return; await saveEdits(); attachKind(d.id, code); };
  $('#fScanKind', body).onclick = async () => { if (!collect()) return; await saveEdits(); openScanner({ attach: d.id }); };
  $('#fTypeKind', body).onclick = () => { $('#fTypeRow', body).classList.toggle('hidden'); $('#fTyped', body).focus(); };
  $('#fTypedGo', body).onclick = () => { const v = $('#fTyped', body).value.replace(/\s/g, ''); if (v) attach(normCode(v)); };
  $('#fSave', body).onclick = async () => {
    if (!collect()) return;
    // a brand-new item that looks like one we already have? ask before making a copy
    if (isNew && !opts.sawList) {
      const r = await catchCopy(d);
      if (r === 'edit') return;
      if (r?.merged) { const q = qtyOf(d); if (q) logEvent({ type: 'adjust', id: r.merged.id, name: r.merged.name, cat: r.merged.cat, qty: q });
        closeSheet(); return toast(`Added to ${r.merged.name} ✿`); }
    }
    await saveEdits();
    const delta = qtyOf(d) - (orig ? qtyOf(orig) : qtyBefore);
    if (delta) logEvent({ type: 'adjust', id: d.id, name: d.name, cat: d.cat, qty: delta });
    closeSheet(); toast(isNew ? 'Added ✿' : 'Saved ✿');
  };
  if (isNew && !d.name) setTimeout(() => $('#fName', body)?.focus(), 350);
}
function mergeLots(lots) {
  const m = new Map();
  for (const l of lots) {
    if (!(l.qty > 0)) continue; const k = (l.exp || '') + '|' + (l.code || '') + '|' + (l.store || '');
    if (m.has(k)) m.get(k).qty += l.qty;
    else m.set(k, { id: l.id || uid('l'), exp: l.exp || '', qty: l.qty, ...(l.code ? { code: l.code } : {}), ...(l.store ? { store: l.store } : {}) });
  }
  return [...m.values()];
}

/* photo: camera / library / paste a web link / search the web */
let filePickCb = null;
const onPicked = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !filePickCb) return;
  filePickCb(await shrink(f));
};
$('#filePick').addEventListener('change', onPicked);
$('#camPick').addEventListener('change', onPicked);
function shrink(file, max = 420) {
  return new Promise(res => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); res(c.toDataURL('image/jpeg', .72)); };
    img.src = URL.createObjectURL(file); });
}
// Photo options open in their own little window on top (with an ✕), so they can't be missed.
const MAG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
// the picture, as big as the screen allows (pinch to zoom further); tap anywhere to close
function zoomPhoto(src, caption) {
  if (!src) return;
  $('#zoomer')?.remove();
  const z = document.createElement('div'); z.id = 'zoomer'; z.className = 'zoomer';
  z.innerHTML = `<button class="zx" aria-label="Close">✕</button><img src="${esc(src)}" alt=""><p>${esc(caption || '')}</p>`;
  document.body.append(z); requestAnimationFrame(() => z.classList.add('on'));
  z.onclick = () => { z.classList.remove('on'); setTimeout(() => z.remove(), 200); };
}
function choosePhoto(name, cb, anchor, onRemove) {
  $('#photoPop')?.remove();
  const pp = document.createElement('div');
  pp.id = 'photoPop'; pp.className = 'pp';
  pp.innerHTML = `<div class="pp-veil"></div>
    <div class="pp-card" role="dialog" aria-modal="true" aria-label="Photo">
      <div class="pp-head"><h3>${onRemove ? 'Change the photo' : 'Add a photo'}</h3><button class="pp-x" data-a="x" aria-label="Close">✕</button></div>
      <div class="choice">
        <button class="link big" data-a="cam">Take a photo</button>
        <button class="link big" data-a="lib">Choose from my photos</button>
        <button class="link big" data-a="url">Paste a picture link<small>long-press a picture online → Copy Image Address</small></button>
        <div class="cols hidden" id="ppUrlRow" style="align-items:end;margin-top:-6px"><label class="field" style="margin:0"><span>Picture link</span><input id="ppUrl" type="url" placeholder="https://…" autocomplete="off"></label>
          <button class="link" data-a="urlgo" style="margin-bottom:8px">use it</button></div>
        <button class="link big" data-a="web">Find one online<small>opens a picture search for “${esc(name || 'this')}”</small></button>
        ${onRemove ? '<button class="link warn" data-a="rm">Remove this photo</button>' : ''}
      </div>
    </div>`;
  document.body.append(pp);
  requestAnimationFrame(() => pp.classList.add('on'));
  const close = () => { pp.classList.remove('on'); setTimeout(() => pp.remove(), 200); };
  const done = u => { cb(u); close(); };
  pp.onclick = e => {
    if (e.target.classList.contains('pp-veil')) return close();
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'x') return close();
    if (a === 'cam') { filePickCb = done; $('#camPick').click(); }
    if (a === 'lib') { filePickCb = done; $('#filePick').click(); }
    if (a === 'url') { $('#ppUrlRow', pp).classList.toggle('hidden'); $('#ppUrl', pp).focus(); }
    if (a === 'urlgo') { const u = $('#ppUrl', pp).value.trim(); if (/^https?:\/\//.test(u)) done(u); else toast('That link should start with https://'); }
    if (a === 'rm') { onRemove(); close(); }
    if (a === 'web') window.open(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent((name || '') + ' package')}`, '_blank');
  };
}

/* ───────────── Put away / take out ───────────── */
function heroHTML(it, line) {
  return `<div class="hero">${pic(it, 'pic')}<div><h2>${esc(it.name)}</h2><p class="sub">${line}</p></div></div>`;
}
function openPutAway(id, qtyDefault = 1, code = '') {
  const it = DB.items.get(id); let qty = qtyDefault, loc = it.loc || '';
  const ks = kindsOf(it);
  const kindPic = code && (it.kinds || {})[code]?.img;
  const body = openSheet(`<div class="hero">${kindPic ? `<img class="pic" src="${esc(kindPic)}" alt="">` : pic(it, 'pic')}<div><h2>${esc(it.name)}</h2>
      <p class="sub">${kindName(it, code) ? esc(kindName(it, code)) + ' · ' : ''}${qtyOf(it)} on hand${it.loc ? ' · ' + esc(where(it.loc)) : ''}</p></div></div>
    ${!code && ks.length > 1 ? `<label class="field"><span>Which kind</span><select id="paKind"><option value="">not sure</option>${ks.map((k, j) => `<option value="${esc(k.code)}">${esc(k.name || 'Kind ' + (j + 1))}</option>`).join('')}</select></label>` : ''}
    <div class="cols">
      <label class="field"><span>Expires</span><input type="month" id="paExp"></label>
      <div class="field"><span>How many</span><div class="step" style="padding-top:6px"><button id="paM">−</button><b id="paQ">${qty}</b><button id="paP">+</button></div></div>
    </div>
    <p class="note" id="paHint"></p>
    <div class="field"><span>Bought at</span><div class="storepick" id="paStore">${Object.entries(STORES).map(([k, st]) => `<button type="button" data-st="${k}">${esc(st.name)}</button>`).join('')}</div></div>
    ${it.loc ? '' : `<div class="sec-title" style="color:var(--ink)">Where does it go?</div><div id="paShelves">${shelvesHTML('')}</div>`}
    <div class="acts"><button class="link mute" id="paCancel">cancel</button><button class="link big flourish" id="paGo">Tuck it away</button></div>`);
  const lastStore = [...(it.lots || [])].reverse().find(l => l.store)?.store;
  let store = (code && (it.kinds || {})[code]?.store) || lastStore || it.store || 'costco';
  const markStore = () => $$('#paStore [data-st]', body).forEach(b => b.classList.toggle('on', b.dataset.st === store));
  markStore();
  $('#paStore', body).onclick = e => { const b = e.target.closest('[data-st]'); if (b) { store = b.dataset.st; markStore(); } };
  const last = sortLots(it.lots).filter(l => l.exp).pop();
  if (last) { $('#paHint', body).textContent = `Last batch was ${fmtExp(last.exp)}.`; if (/^\d{4}-\d{2}$/.test(last.exp)) $('#paExp', body).value = last.exp; }
  $('#paM', body).onclick = () => { qty = Math.max(1, qty - 1); $('#paQ', body).textContent = qty; };
  $('#paP', body).onclick = () => { qty++; $('#paQ', body).textContent = qty; };
  if (!it.loc) wireShelves($('#paShelves', body), () => loc, v => loc = v);
  $('#paCancel', body).onclick = closeSheet;
  $('#paGo', body).onclick = async () => {
    const exp = $('#paExp', body).value;
    const kc = code || $('#paKind', body)?.value || (ks.length === 1 ? ks[0].code : '');
    await DB.mutate(id, x => {
      x.lots = mergeLots([...(x.lots || []), { exp, qty, store, ...(kc ? { code: kc } : {}) }]); if (loc) x.loc = loc;
      if (kc && x.kinds?.[kc]) { x.kinds = { ...x.kinds }; x.kinds[kc] = { ...x.kinds[kc], store }; }   // remember: this kind comes from here
    });
    const unlog = logEvent({ type: 'in', id, name: it.name, cat: it.cat, qty, exp: exp || '', code: kc || '', store });
    closeSheet();
    const hadLoc = it.loc || '';
    toastUndo(`Tucked away ✿ ${loc ? 'on ' + loc : ''}`, async () => {
      await DB.mutate(id, x => {
        const l = (x.lots || []).find(l => (l.exp || '') === (exp || '') && (l.code || '') === (kc || '') && (l.store || '') === (store || ''));
        if (l) l.qty = Math.max(0, l.qty - qty);
        x.lots = (x.lots || []).filter(l => l.qty > 0); if (loc && !hadLoc) x.loc = '';
      });
      await unlog();
    });
  };
}
function openTakeOut(id, code = '') {
  const it = DB.items.get(id), lots = sortLots(it.lots);
  if (!lots.length) return toast(`No ${it.name} on the shelf`);
  const o = lots[0], n = daysLeft(o.exp);
  const body = openSheet(`${heroHTML(it, `${qtyOf(it)} on hand${it.loc ? ' · ' + esc(where(it.loc)) : ''}`)}
    <h2 style="font-size:22px">Did you grab the oldest one?</h2>
    <p class="sub">${kindName(it, effCode(it, o)) ? `It's the <b>${esc(kindName(it, effCode(it, o)))}</b>. ` : ''}${o.exp ? `The soonest one expires <b style="color:${n <= SOON ? 'var(--warn)' : 'var(--ink)'}">${fmtExp(o.exp)}</b>${fmtLeft(o.exp) ? ' — ' + fmtLeft(o.exp) : ''}${o.qty > 1 ? ` (${o.qty} of those)` : ''}.` : 'No date on this one.'}</p>
    <div class="choice">
      <button class="link big flourish" id="toYes">Yes, that one</button>
      ${lots.length > 1 ? `<button class="link big" id="toOther">I took a different one</button>` : ''}
      <button class="link" id="toToss" style="color:var(--warn)">Tossed it<small>it was expired or spoiled</small></button>
      <button class="link mute" id="toCancel">never mind</button>
    </div><div id="toLots"></div>`);
  const take = async (lotId, type = 'out') => {
    const lot = it.lots.find(l => l.id === lotId) || o;
    const out = await DB.mutate(id, x => { const l = x.lots.find(l => l.id === lotId) || sortLots(x.lots)[0]; if (l) l.qty--; x.lots = x.lots.filter(l => l.qty > 0); });
    const unlog = logEvent({ type, id, name: it.name, cat: it.cat, qty: 1, exp: lot.exp || '', code: effCode(it, lot), store: lot.store || '', oldest: lotId === o.id });
    closeSheet();
    const left = qtyOf(out);
    const back = async () => {   // Undo: the one that came off the shelf goes back, and the history forgets it
      await DB.mutate(id, x => { x.lots = mergeLots([...(x.lots || []), { id: lot.id, exp: lot.exp || '', qty: 1, ...(lot.code ? { code: lot.code } : {}), ...(lot.store ? { store: lot.store } : {}) }]); });
      await unlog();
    };
    if (type === 'toss') return toastUndo(`Tossed. ${left < (out.par ?? 1) ? out.name + ' is on the shopping list' : left + ' left'}`, back);
    toastUndo(left < (out.par ?? 1) ? `Enjoy! ${out.name} is on the shopping list` : `Enjoy! ${left} left`, back);
  };
  $('#toToss', body).onclick = () => take(o.id, 'toss');
  $('#toYes', body).onclick = () => take(o.id);
  $('#toCancel', body).onclick = closeSheet;
  if (lots.length > 1) $('#toOther', body).onclick = () => {
    const rest = lots.slice(1).sort((a, b) => (b.code === code) - (a.code === code));   // the kind you scanned first
    $('#toLots', body).innerHTML = `<div class="sugg">${rest.map(l => `<button data-lot="${l.id}">${kindName(it, effCode(it, l)) ? esc(kindName(it, effCode(it, l))) + ' · ' : ''}expires ${l.exp ? fmtExp(l.exp) : '— no date'} <small>· ${l.qty} there</small></button>`).join('')}</div>`;
  };
  $('#toLots', body).onclick = e => { const b = e.target.closest('[data-lot]'); if (b) take(b.dataset.lot); };
}
function openUsePicker() {
  const body = openSheet(`<h2>What are you using?</h2><p class="sub">Or scan it — the barcode works for this too.</p>
    <div class="upsearch"><label class="field" style="margin:0"><span>Find it</span><input id="upQ" type="search" placeholder="Cheerios, flour…" autocomplete="off"></label></div>
    <div class="upwrap"><div class="sugg" id="upList"></div><nav class="az" id="upAZ" aria-label="Jump to letter"></nav></div>`);
  const sheet = $('#sheet'), LET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];
  const letterOf = n => { const c = (n.trim()[0] || '#').toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
  const draw = () => {
    const q = $('#upQ', body).value.toLowerCase();
    const list = [...DB.items.values()].filter(i => qtyOf(i) > 0 && (!q || matches(i, q)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
    const groups = new Map();
    list.forEach(i => { const L = letterOf(i.name); (groups.get(L) || groups.set(L, []).get(L)).push(i); });
    const order = LET.filter(L => groups.has(L));
    $('#upList', body).innerHTML = order.map(L => `<div class="lh" id="up-${L === '#' ? 'num' : L}">${L}</div>` +
      groups.get(L).map(i => `<button data-take="${i.id}">${esc(i.name)} <small>· ${qtyOf(i)}${i.loc ? ' · ' + esc(i.loc) : ''} · ${esc(DB.meta.cats.find(c => c.id === i.cat)?.name || '')}</small></button>`).join('')).join('')
      || '<p class="note">Nothing on the shelf matches that.</p>';
    $('#upAZ', body).innerHTML = LET.map(L => `<button data-l="${L}" ${groups.has(L) ? '' : 'disabled'}>${L}</button>`).join('');
  };
  draw(); $('#upQ', body).oninput = draw;
  $('#upList', body).onclick = e => { const b = e.target.closest('[data-take]'); if (b) openTakeOut(b.dataset.take); };
  // A–Z bar: tap a letter, or slide a finger along it
  let lastL = '';
  const jump = L => {
    if (!L || L === lastL) return; lastL = L;
    const el = $('#up-' + (L === '#' ? 'num' : L), body); if (!el) return;
    const under = $('.upsearch', body).getBoundingClientRect().bottom;
    sheet.scrollTop += el.getBoundingClientRect().top - under - 4;
    navigator.vibrate?.(6);
  };
  const az = $('#upAZ', body);
  const fromPoint = e => { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('#upAZ [data-l]'); return t && !t.disabled ? t.dataset.l : null; };
  az.addEventListener('pointerdown', e => { e.preventDefault(); az.setPointerCapture?.(e.pointerId); lastL = ''; jump(fromPoint(e)); az.classList.add('on'); });
  az.addEventListener('pointermove', e => { if (az.classList.contains('on')) jump(fromPoint(e)); });
  const up = () => az.classList.remove('on');
  az.addEventListener('pointerup', up); az.addEventListener('pointercancel', up);
  if (wide()) setTimeout(() => $('#upQ', body)?.focus(), 350);   // on phones, don't pop the keyboard over the list
}

/* ───────────── Scanner ───────────── */
let scanner = null;
// Let go of the camera completely. While any app holds the camera, iPhone greys out its own flashlight,
// so every track has to be stopped, even when the window is closed while the camera is still starting up.
async function closeScanner() {
  if (!scanner) return;
  const s = scanner; scanner = null;
  try { await s.stop(); } catch { try { await s.ready; await s.stop(); } catch {} }
  try { s.clear(); } catch {}
  $$('video').forEach(v => { try { v.srcObject?.getTracks?.().forEach(t => t.stop()); v.srcObject = null; } catch {} });
}
// leaving the app (home screen, app switcher, lock) hangs up the camera too
document.addEventListener('visibilitychange', () => { if (document.hidden && scanner) { closeScanner(); if ($('#reader')) closeSheet(); } });
window.addEventListener('pagehide', () => { closeScanner(); });
let scanBusy = false;
// iPhone Pro cameras: the normal 1× lens can't focus up close, so by default we open the
// ultra-wide (the 0.5× / macro lens), which focuses a few cm away. Remembered per device.
const pickCam = (cams, mode) => {
  const back = cams.filter(c => /back|rear|environment/i.test(c.label));
  if (mode === 'close') return back.find(c => /ultra\s*wide/i.test(c.label)) || null;
  return back.find(c => /^back camera$/i.test(c.label)) || back.find(c => /triple|dual/i.test(c.label)) || back[0] || null;
};
let scanRun = 0, camList = null;

// Camera names (labels) only appear after permission, so ask once, then list the cameras.
async function listCameras() {
  let devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  if (!devs.some(d => d.label)) {
    const tmp = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    tmp.getTracks().forEach(t => t.stop());
    devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  }
  return devs.map(d => ({ id: d.deviceId, label: d.label }));
}

/* ── Stronger reader: ZXing compiled to WebAssembly (much better with curved cans, blur, small codes).
      Loaded from jsDelivr, cached for offline. If it can't load, the old reader takes over. */
const ZX_VER = '2.2.4';
let zxState = null;   // null = untested, true = ready, false = unavailable
const ZX_OPTS = { tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1,
  formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'Code128', 'Code39', 'QRCode'] };
async function zxReady() {
  if (zxState !== null) return zxState;
  const Z = window.ZXingWASM;
  if (!Z?.readBarcodes) return (zxState = false);
  try {
    Z.prepareZXingModule?.({ overrides: { locateFile: (path, prefix) => path.endsWith('.wasm')
      ? `https://cdn.jsdelivr.net/npm/zxing-wasm@${ZX_VER}/dist/reader/${path}` : prefix + path } });
    const probe = new ImageData(8, 8);
    const read = opts => Promise.race([Z.readBarcodes(probe, opts), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 9000))]);
    try { await read(ZX_OPTS); }
    catch (e) { if (/format/i.test(String(e))) { delete ZX_OPTS.formats; await read(ZX_OPTS); } else throw e; }  // older/newer format names: read everything
    return (zxState = true);
  } catch (e) { console.warn('ZXing WASM unavailable, using the old reader', e); return (zxState = false); }
}

// Our own camera loop for the stronger reader: full-HD picture, read a band across the middle
// (the flattest part of a can) most of the time, and the whole picture every few tries.
function startZX(el, cam, onText) {
  let stream = null, stopped = false, busy = false, n = 0, timer = 0;
  const video = document.createElement('video');
  video.setAttribute('playsinline', ''); video.muted = true; video.autoplay = true;
  el.innerHTML = ''; el.append(video);
  const frame = document.createElement('div'); frame.className = 'scanframe'; el.append(frame);
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (stopped) return;
    if (!busy && video.readyState >= 2 && video.videoWidth) {
      busy = true;
      try {
        const vw = video.videoWidth, vh = video.videoHeight, full = (++n % 4) === 0;
        const sh = full ? vh : Math.round(vh * .5), sy = full ? 0 : Math.round((vh - sh) / 2);
        const k = Math.min(1, 1600 / vw);
        cv.width = Math.round(vw * k); cv.height = Math.round(sh * k);
        ctx.drawImage(video, 0, sy, vw, sh, 0, 0, cv.width, cv.height);
        const res = await window.ZXingWASM.readBarcodes(ctx.getImageData(0, 0, cv.width, cv.height), ZX_OPTS);
        const hit = res.find(r => r.text && r.isValid !== false);
        if (hit && !stopped) { frame.classList.add('hit'); onText(hit.text); }
      } catch (e) { console.warn(e); }
      busy = false;
    }
    timer = setTimeout(tick, 90);
  };
  const ready = navigator.mediaDevices.getUserMedia({ audio: false, video: {
      ...(cam ? { deviceId: { exact: cam.id } } : { facingMode: 'environment' }),
      width: { ideal: 1920 }, height: { ideal: 1080 } } })     // sharper picture than the 640×480 default
    .then(s => { stream = s; if (stopped) return s.getTracks().forEach(t => t.stop()); video.srcObject = s; return video.play(); })
    .then(() => tick());
  return {
    ready,
    async stop() { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); try { video.pause(); video.srcObject = null; } catch {} },
    clear() { el.innerHTML = ''; },
    // the phone's own light, through the camera (the iPhone flashlight is off-limits while the camera runs)
    async torch(on) { const t = stream?.getVideoTracks()[0]; if (!t) throw new Error('no camera'); await t.applyConstraints({ advanced: [{ torch: on }] }); }
  };
}

function startHtml5(cam, onText) {   // the old reader, kept as a backup
  const F = window.Html5QrcodeSupportedFormats;
  const s = new Html5Qrcode('reader', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.QR_CODE], verbose: false,
    experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
  s.ready = s.start(cam ? cam.id : { facingMode: 'environment' },
    { fps: 12, qrbox: (w, h) => ({ width: Math.floor(w * .86), height: Math.floor(Math.min(h, w) * .45) }), aspectRatio: 1.333,
      videoConstraints: { ...(cam ? { deviceId: { exact: cam.id } } : { facingMode: 'environment' }), width: { ideal: 1920 }, height: { ideal: 1080 } } },
    onText, () => {});
  s.torch = on => s.applyVideoConstraints({ advanced: [{ torch: on }] });
  return s;
}

function openScanner(opts = {}) {
  scanBusy = false;
  const target = opts.attach && DB.items.get(opts.attach);
  const body = openSheet(`<div class="sheetbar">${target ? `<button class="link" id="scBack">‹ back to ${esc(target.name)}</button><span></span>` : `<span></span><button class="link mute" id="scClose">close</button>`}</div>
    <h2>${target ? 'Scan the other kind' : 'Scan a barcode'}</h2><p class="sub">${target ? `It'll count as <b>${esc(target.name)}</b>.` : 'Line the barcode up across the middle.'}</p>
    <div id="reader"></div>
    <div class="lens hidden" id="lens"><button data-lens="close">Close-up <small>0.5×</small></button><span>·</span><button data-lens="normal">Normal <small>1×</small></button></div>
    <div class="acts" style="justify-content:center;margin-top:6px"><button class="link" id="scLight" aria-pressed="false">turn on the light</button></div>
    <div class="cols" style="align-items:end"><label class="field"><span>Or type the number</span><input id="typed" inputmode="numeric" placeholder="0 12345 67890 5"></label>
    <button class="link" id="typedGo" style="margin-bottom:18px">look it up</button></div>`,
    // closing the scanner that was opened from an item card goes back to that card
    target ? () => setTimeout(() => openItem(target.id), 340) : null);
  if (target) $('#scBack', body).onclick = () => openItem(target.id);
  else $('#scClose', body).onclick = closeSheet;
  $('#typedGo', body).onclick = () => { const v = $('#typed', body).value.replace(/\s/g, ''); if (v) onCode(v, opts); };
  const showLens = mode => { $$('#lens [data-lens]', body).forEach(b => b.classList.toggle('on', b.dataset.lens === mode)); };
  const onText = text => { if (scanBusy) return; scanBusy = true; navigator.vibrate?.(30); onCode(text, opts); };
  const noCam = () => { if ($('#reader', body)) $('#reader', body).innerHTML = `<p class="note" style="color:#fff;padding:20px">Camera isn't available here. Allow camera access, or type the number below.</p>`; };
  const start = async () => {
    const run = ++scanRun;
    let mode = dev.get('lens', null), cam = null;
    try {
      if (!camList) camList = await listCameras();
      if (run !== scanRun || !$('#reader', body)) return;          // window closed meanwhile
      const hasClose = !!pickCam(camList, 'close');
      $('#lens', body).classList.toggle('hidden', !hasClose);
      // Pro iPhones (three back cameras) have a macro ultra-wide; on others it can't focus close, so start on normal
      if (!mode) mode = hasClose && camList.some(c => /triple/i.test(c.label)) ? 'close' : 'normal';
      if (!hasClose) mode = 'normal';
      cam = pickCam(camList, mode);
      showLens(mode);
    } catch (e) { console.warn(e); }
    const useZX = await zxReady();
    if (run !== scanRun || !$('#reader', body)) return;
    if (useZX) {
      scanner = startZX($('#reader', body), cam, onText);
      scanner.ready.catch(async e => { console.warn(e); if (run === scanRun) { await closeScanner(); noCam(); } });
    } else {
      if (!window.Html5Qrcode) return setTimeout(start, 200);
      scanner = startHtml5(cam, onText);
      scanner.ready.catch(noCam);
    }
  };
  $('#lens', body).onclick = async e => {
    const b = e.target.closest('[data-lens]'); if (!b || b.classList.contains('on')) return;
    dev.set('lens', b.dataset.lens); showLens(b.dataset.lens);
    await closeScanner(); $('#reader', body).innerHTML = ''; setLight(false); start();
  };
  // a dim basement: the camera's own light (iPhone won't let the regular flashlight on while the camera is in use)
  let lightOn = false;
  const setLight = on => { lightOn = on; const b = $('#scLight', body); if (b) { b.textContent = on ? 'turn off the light' : 'turn on the light'; b.setAttribute('aria-pressed', on); } };
  $('#scLight', body).onclick = async () => {
    try { await scanner?.torch?.(!lightOn); if (!scanner?.torch) throw 0; setLight(!lightOn); }
    catch { toast(dev.get('lens', '') === 'close' ? 'The close-up lens has no light. Try Normal 1×' : "This camera can't turn its light on"); }
  };
  start();
}
async function onCode(raw, opts = {}) {
  await closeScanner();
  if (/^i\s*love\s*you$/i.test(raw.trim())) return loveNote();
  const code = normCode(raw);
  if (opts.attach) return attachKind(opts.attach, code);
  const found = ownerOf(code);
  if (found) return openFound(found.id, code);
  openSheet(`<h2>Looking it up…</h2><p class="sub">${esc(code)}</p>`);
  const p = await lookup(code);
  openNew(code, p);
}
// add a barcode to an item from its own page ("scan another kind")
async function attachKind(id, code) {
  const it = DB.items.get(id);
  const prev = ownerOf(code);
  if (prev?.id === id) { toast('That one is already here'); return openItem(id); }
  openSheet(`<h2>Looking it up…</h2><p class="sub">${esc(code)}</p>`);
  const p = await lookup(code);
  if (prev) await DB.mutate(prev.id, x => dropKind(x, code));
  await DB.mutate(id, x => { addKind(x, code, p || { name: '' }); if (!x.img && p?.img) x.img = p.img; });
  toast(prev ? `Moved from ${prev.name} ✿` : `Added ${p?.name ? p.name : 'that kind'} to ${it.name} ✿`);
  openItem(id);
}
function openFound(id, code) {
  const it = DB.items.get(id), kind = code && (it.kinds || {})[code];
  const body = openSheet(`${heroHTML(it, `${kind?.name ? esc(kind.name) + ' · ' : ''}${qtyOf(it)} on hand${it.loc ? ' · ' + esc(where(it.loc)) : ''}`)}
    <div class="choice">
      <button class="link big flourish" id="fdIn">Putting it away<small>add to the shelf</small></button>
      <button class="link big flourish" id="fdOut">Taking one out<small>using it now</small></button>
      <button class="link mute" id="fdView">just looking</button>
    </div>`);
  $('#fdIn', body).onclick = () => openPutAway(id, 1, code || '');
  $('#fdOut', body).onclick = () => openTakeOut(id, code || '');
  $('#fdView', body).onclick = () => openItem(id);
}
/* ───────────── Keeping copies out ─────────────
   How alike two things are, by their words: the name, the brand and every kind's name. Plurals, sizes
   and filler words ("the", "oz", "original") don't count. */
const STOPW = new Set(('the and with for from of in a an oz fl lb lbs ct count pack pk size original classic flavor flavored style ' +
  'brand family value great natural organic new each box bag can jar bottle made real premium select').split(' '));
const stemW = w => w.length > 4 ? w.replace(/ies$|ie$/, 'y').replace(/(?<=[^s])e?s$/, '') : w;
const wordsOf = t => [...new Set(fold(t).split(' ').filter(w => w.length > 1 && !STOPW.has(w) && !/^\d/.test(w)).map(stemW))];
const itemWords = it => wordsOf([it.name, it.brand, ...kindsOf(it).map(k => k.name)].filter(Boolean).join(' '));
const coreWords = it => wordsOf([it.name, it.brand].filter(Boolean).join(' '));       // name + brand only
// how many items use each word: "belvita" (one item) says a lot, "crackers" (five items) says little
function wordCounts() { const m = new Map(); for (const i of DB.items.values()) for (const w of coreWords(i)) m.set(w, (m.get(w) || 0) + 1); return m; }
function likeness(a, b, df = wordCounts()) {
  const aw = a.words || itemWords(a), bw = b.words || itemWords(b);
  if (!aw.length || !bw.length) return { score: 0, same: false };
  const wt = w => 1 / Math.max(1, df.get(w) || 1);
  const shared = aw.filter(w => bw.includes(w));
  const brandW = t => wordsOf(t || '')[0];
  const ab = brandW(a.brand), bb = brandW(b.brand);
  const brand = !!(ab && (ab === bb || bw.includes(ab))) || !!(bb && aw.includes(bb));
  const cat = a.cat && a.cat === b.cat;
  const codes = (a.codes || []).some(c => (b.codes || []).includes(c));
  const score = shared.reduce((s, w) => s + 1 + 3 * wt(w), 0) + (brand ? 3 : 0) + (cat && shared.length ? 1 : 0) + (codes ? 50 : 0);
  // "probably the same thing" (strict, so Yellow and Chocolate Cake Mix stay apart):
  // a shared barcode; the same name; or the same category and either nearly all the (weighted) words
  // match, or both share an uncommon brand-like word such as "belvita"
  const ac = a.core || coreWords(a), bc = b.core || coreWords(b);
  const sc = ac.filter(w => bc.includes(w)), uni = [...new Set([...ac, ...bc])];
  const jac = uni.length ? sc.reduce((s, w) => s + wt(w), 0) / uni.reduce((s, w) => s + wt(w), 0) : 0;
  const sameName = ac.length && ac.length === bc.length && sc.length === ac.length;
  const rare = sc.some(w => w.length >= 4 && (w === ab || w === bb) && (df.get(w) || 1) <= 4);
  // (something brand new may not have its category picked yet, so for it the category doesn't have to match)
  // (Peaches in the freezer and Peaches in long-term storage are different things: same name, other category)
  const same = codes || ((cat || a.fresh) && (sameName || jac >= .75 || rare));
  return { score, same };
}
// best guesses for something new, most alike first
function guessItems(probe, n = 6, skipId) {
  const pw = { ...probe, fresh: true, words: itemWords(probe) }, df = wordCounts();
  return [...DB.items.values()].filter(i => i.id !== skipId).map(i => [likeness(pw, i, df), i])
    .filter(x => x[0].score > 0).sort((a, b) => b[0].score - a[0].score).slice(0, n).map(x => ({ it: x[1], same: x[0].same }));
}
const catName = id => DB.meta.cats.find(c => c.id === id)?.name || '';
const tileHTML = (i, cls = '') => `<button class="ptile ${cls}" data-pick="${esc(i.id)}">${pic(i)}<span>${esc(i.name)}</span><small>${qtyOf(i)} on hand</small></button>`;

// Fold one item (or an unsaved new one) into another: every barcode and kind, the batches with their
// dates and stores, the shelf spot and photo when the kept one has none, and (optionally) the history.
async function mergeInto(keepId, src, moveHistory) {
  const tagged = (it) => (it.lots || []).map(l => { const c = l.code || effCode(it, l); return c ? { ...l, code: c } : { ...l }; });
  const srcLots = tagged(src);
  const out = await DB.mutate(keepId, x => {
    x.lots = tagged(x);                           // say which kind each batch is, before the kinds multiply
    for (const c of src.codes || []) addKind(x, c, (src.kinds || {})[c] || { name: src.name, img: src.img || '' });
    x.lots = mergeLots([...x.lots, ...srcLots]);
    if (!x.img && src.img) x.img = src.img;
    if (!x.brand && src.brand) x.brand = src.brand;
    if (!x.loc && src.loc) x.loc = src.loc;
    if (!x.unit && src.unit) x.unit = src.unit;
    if (!x.servings && src.servings) x.servings = src.servings;
    x.par = Math.max(+x.par || 0, +src.par || 0);
    if (src.notes && !(x.notes || '').includes(src.notes)) x.notes = [x.notes, src.notes].filter(Boolean).join(' · ');
  });
  if (DB.items.has(src.id) && src.id !== keepId) await DB.deleteItem(src.id);
  if (moveHistory) await moveHistoryTo(src.id, keepId, out.name);
  return out;
}
async function moveHistoryTo(from, to, name) {
  try {
    if (DB.mode === 'cloud') {
      const { collection, query, where, getDocs, updateDoc } = DB.fb;
      const snap = await getDocs(query(collection(DB.fb.db, DB.path('log')), where('id', '==', from)));
      await Promise.all(snap.docs.map(d => updateDoc(d.ref, { id: to, name })));
    } else {
      const a = JSON.parse(localStorage.getItem('sffs-log') || '[]');
      a.forEach(e => { if (e.id === from) { e.id = to; e.name = name; } });
      localStorage.setItem('sffs-log', JSON.stringify(a));
    }
  } catch (e) { console.warn('history move', e); }
}
const pairKey = (a, b) => [a, b].sort().join('|');
// every pair of items that looks like the same thing, minus the ones we were told are different
function findCopies() {
  const not = new Set(DB.meta.notDupes || []);
  const all = [...DB.items.values()].map(i => ({ ...i, words: itemWords(i), core: coreWords(i) })), df = wordCounts();
  const out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (not.has(pairKey(a.id, b.id))) continue;
    const l = likeness(a, b, df); if (l.same) out.push({ a: DB.items.get(a.id), b: DB.items.get(b.id), score: l.score });
  }
  return out.sort((x, y) => y.score - x.score);
}

// Step 1 of something new: ask before anything else. Two equal answers, no guessing which is "right".
function openNew(code, p) {
  const preset = { name: p?.name || '', img: p?.img || '', brand: [p?.brand, p?.size].filter(Boolean).join(' · '), codes: [code], kinds: { [code]: { name: p?.name || '', img: p?.img || '' } } };
  const body = openSheet(`<h2>${p ? 'Found it online' : "Hmm, we don't know this barcode"}</h2>
    ${p ? `<div class="result">${p.img ? `<img src="${esc(p.img)}">` : ''}<div><b>${esc(p.name)}</b><div class="note">${esc([p.brand, p.size].filter(Boolean).join(' · '))}</div></div></div>`
        : `<p class="sub">No picture or name came up for ${esc(code)}.</p>`}
    <p class="askq">Is this something we already keep?</p>
    <div class="twobtn"><button class="bigbtn" id="nwYes">Yes<small>we have this or another flavor of it</small></button>
      <button class="bigbtn" id="nwNo">No<small>it's brand new to our storage</small></button></div>
    <div class="acts" style="justify-content:center"><button class="link mute" id="nwCancel">cancel</button></div>`);
  $('#nwYes', body).onclick = () => openPickOurs(code, p, preset);
  $('#nwNo', body).onclick = () => openItem(null, preset);
  $('#nwCancel', body).onclick = closeSheet;
}
// Step 2 (yes): pictures to pick from. Best guesses first, then everything in a category, or search.
function openPickOurs(code, p, preset) {
  const guesses = p ? guessItems({ name: p.name, brand: p.brand }, 6) : [];
  let cat = guesses[0]?.it.cat || activeCat || orderedCats()[0]?.id;
  const body = openSheet(`<div class="sheetbar"><button class="link" id="pkBack">‹ back</button><span></span></div>
    <h2>Which one is it?</h2><p class="sub">Tap the picture. This barcode will count as that item from now on.</p>
    <label class="field"><span>Search our items</span><input id="pkQ" type="search" autocomplete="off" placeholder="name, brand or flavor"></label>
    <div id="pkFound"></div>
    <div id="pkGuessWrap" class="${guesses.length ? '' : 'hidden'}"><div class="sec-title" style="color:var(--ink)">Best guesses</div>
      <div class="ptiles">${guesses.map((g, n) => tileHTML(g.it, n === 0 && g.same ? 'best' : '')).join('')}</div></div>
    <div class="sec-title" style="color:var(--ink)">Everything in…</div>
    <div class="catpick" id="pkCats"></div><div class="ptiles" id="pkAll"></div>
    <div class="acts" style="justify-content:center;margin-top:4px"><button class="link mute" id="pkNew">None of these? Add it as a new item</button></div>`, null, 'big');
  const drawCat = () => {
    $('#pkCats', body).innerHTML = orderedCats().map(c => `<button data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}">${esc(c.name)}</button>`).join('');
    const list = [...DB.items.values()].filter(i => i.cat === cat).sort((a, b) => a.name.localeCompare(b.name));
    $('#pkAll', body).innerHTML = list.length ? list.map(i => tileHTML(i)).join('') : '<p class="note">Nothing here yet.</p>';
  };
  drawCat();
  $('#pkQ', body).oninput = e => { const q = e.target.value.trim();
    const hits = q ? [...DB.items.values()].filter(i => matches(i, q)).slice(0, 18) : [];
    $('#pkFound', body).innerHTML = q ? (hits.length ? `<div class="ptiles">${hits.map(i => tileHTML(i)).join('')}</div>` : '<p class="note">Nothing by that name.</p>') : ''; };
  body.addEventListener('click', async e => {
    const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; return drawCat(); }
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const out = await DB.mutate(b.dataset.pick, x => { addKind(x, code, p || { name: '' }); if (!x.img && p?.img) x.img = p.img; if (!x.brand && p?.brand) x.brand = p.brand; });
    toast(`Now counts as ${out.name} ✿`); openFound(out.id, code);
  });
  $('#pkBack', body).onclick = () => openNew(code, p);
  $('#pkNew', body).onclick = () => openItem(null, preset, { sawList: true });
}
// The copy catcher: before a brand-new item is saved (whichever way it was added), look for one we
// already have. Resolves 'merge' (folded in), 'keep' (save it as its own), or 'edit' (go back).
function catchCopy(d) {
  const best = guessItems(d, 1, d.id)[0];
  if (!best?.same) return Promise.resolve('keep');
  const it = best.it;
  return new Promise(res => {
    $('#photoPop')?.remove();
    const pp = document.createElement('div'); pp.id = 'photoPop'; pp.className = 'pp';
    pp.innerHTML = `<div class="pp-veil"></div><div class="pp-card" role="dialog" aria-modal="true" aria-label="Already have it?">
      <div class="pp-head"><h3>Wait, is this one we already have?</h3></div>
      <div class="pair"><div class="ptile">${pic(d)}<span>${esc(d.name)}</span><small>new</small></div><span class="amp">=?</span>
        <div class="ptile">${pic(it)}<span>${esc(it.name)}</span><small>${qtyOf(it)} on hand · ${esc(catName(it.cat))}</small></div></div>
      <div class="choice" style="gap:10px">
        <button class="bigbtn solid" data-a="merge">Add it to ${esc(it.name)}<small>it becomes another kind of it</small></button>
        <button class="bigbtn" data-a="keep">No, keep it as its own item</button>
        <button class="link mute" data-a="edit" style="text-align:center">go back and edit</button></div></div>`;
    document.body.append(pp); requestAnimationFrame(() => pp.classList.add('on'));
    pp.onclick = async e => {
      const a = e.target.classList.contains('pp-veil') ? 'edit' : e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      pp.classList.remove('on'); setTimeout(() => pp.remove(), 200);
      if (a === 'merge') { const out = await mergeInto(it.id, d, false); res({ merged: out }); } else res(a);
    };
  });
}
// Settings → Tidy up copies
function openTidy() {
  const pairs = findCopies();
  const body = openSheet(`<div class="sheetbar"><button class="link" id="tdBack">‹ settings</button><span></span></div>
    <h2>Tidy up copies</h2><p class="sub">${pairs.length ? `These look like the same thing. Tap the one to keep (it turns green), then choose:` : 'No copies found. Everything looks tidy ✿'}</p>
    ${pairs.length ? `<p class="note"><b>Combine</b> moves everything from the other one into it: barcodes, kinds, counts, expiration dates, shelf spot and history.<br><b>Keep only this one</b> just removes the other one and leaves this one as it is.</p>` : ''}
    <div id="tdList">${pairs.map((q, n) => `<div class="dupcard" data-n="${n}">
      <div class="pair"><button class="ptile keep" data-keep="a">${pic(q.a)}<span>${esc(q.a.name)}</span><small>${qtyOf(q.a)} on hand · ${esc(catName(q.a.cat))}</small></button><span class="amp">+</span>
        <button class="ptile" data-keep="b">${pic(q.b)}<span>${esc(q.b.name)}</span><small>${qtyOf(q.b)} on hand · ${esc(catName(q.b.cat))}</small></button></div>
      <div class="acts"><button class="link mute" data-not="${n}">not the same</button><button class="link" data-only="${n}">keep only this one</button><button class="link big flourish" data-comb="${n}">Combine</button></div></div>`).join('')}</div>`, null, 'big');
  $('#tdBack', body).onclick = openSettings;
  body.addEventListener('click', async e => {
    const k = e.target.closest('[data-keep]');
    if (k) { $$('[data-keep]', k.closest('.dupcard')).forEach(x => x.classList.toggle('keep', x === k)); return; }
    const nb = e.target.closest('[data-not]');
    if (nb) { const q = pairs[nb.dataset.not];
      await DB.editMeta('notDupes', a => [...new Set([...a, pairKey(q.a.id, q.b.id)])]);
      nb.closest('.dupcard').remove(); toast("Got it, we won't ask about those again"); return; }
    const cb = e.target.closest('[data-comb]');
    if (cb) { const card = cb.closest('.dupcard'), q = pairs[cb.dataset.comb];
      const keepA = !!$('[data-keep="a"].keep', card), keep = keepA ? q.a : q.b, drop = keepA ? q.b : q.a;
      if (!DB.items.has(keep.id) || !DB.items.has(drop.id)) { card.remove(); return; }
      cb.disabled = true;
      const out = await mergeInto(keep.id, DB.items.get(drop.id), true);
      toast(`Combined into ${out.name} ✿`); openTidy(); }
    const ob = e.target.closest('[data-only]');
    if (ob) { const card = ob.closest('.dupcard'), q = pairs[ob.dataset.only];
      const keepA = !!$('[data-keep="a"].keep', card), keep = keepA ? q.a : q.b, drop = keepA ? q.b : q.a;
      const dropped = DB.items.get(drop.id); if (!dropped) { card.remove(); return; }
      const n = qtyOf(dropped);
      if (!confirm(`Keep ${keep.name} and remove ${dropped.name}${n ? ` (and its ${n} on hand)` : ''}?`)) return;
      await DB.deleteItem(drop.id);
      toastUndo(`Removed ${dropped.name}`, async () => { await DB.saveItem(dropped); openTidy(); });
      card.remove(); }
  });
}
async function lookup(code) {
  const tryJSON = async (url, t = 6000) => { const c = new AbortController(); const tm = setTimeout(() => c.abort(), t);
    try { const r = await fetch(url, { signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(tm); } };
  const fields = 'product_name,product_name_en,generic_name,brands,quantity,image_front_url,image_front_small_url,image_url';
  for (const host of ['world.openfoodfacts.org', 'world.openproductsfacts.org', 'world.openbeautyfacts.org']) {
    for (const c of [code, code.replace(/^0/, '')]) {
      const j = await tryJSON(`https://${host}/api/v2/product/${c}?fields=${fields}`);
      const pr = j?.product; const name = pr && (pr.product_name_en || pr.product_name || pr.generic_name);
      if (name) return { name: name.trim(), brand: (pr.brands || '').split(',')[0].trim(), size: pr.quantity || '', img: pr.image_front_url || pr.image_url || pr.image_front_small_url || '' };
    }
  }
  const u = await tryJSON(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code.replace(/^0(?=\d{12}$)/, '')}`);
  const it = u?.items?.[0];
  if (it) return { name: it.title, brand: it.brand || '', size: it.size || '', img: (it.images || [])[0] || '' };
  return null;
}
function loveNote() {
  const body = openSheet(`<div style="text-align:center;padding:20px 0 10px">
    <button id="loveHeart" aria-label="More hearts" style="display:inline-block">
      <svg viewBox="0 0 64 64" width="96" height="96"><path d="M32 56S6 40 6 22a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 18-26 34-26 34Z" style="fill:var(--tulip1)"/></svg></button>
    <h2 style="font-size:36px">I love you Hun!</h2><p class="sub">You found the secret in the barcode ✿</p></div>`);
  const heart = $('#loveHeart', body);
  heart.onclick = () => heartShower(heart);
  setTimeout(() => heartShower(heart), 380);   // after the window slides up
}

// Hearts burst up out of the window, then shower down over the whole screen.
// (No broken or mending hearts.)
const HEARTS = ['❤️', '🧡', '💛', '💚', '💙', '💜', '🩷', '🩵', '🤍', '💖', '💗', '💓', '💕', '💞', '💘', '💝', '❣️', '💟', '😍', '🥰'];
function heartShower(fromEl) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:80;pointer-events:none';
  document.body.append(cv);
  const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  // draw each emoji once, then stamp copies (keeps it smooth on phones)
  const sprites = HEARTS.map(h => { const c = document.createElement('canvas'); c.width = c.height = 72;
    const x = c.getContext('2d'); x.font = '56px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(h, 36, 40); return c; });
  const r = fromEl?.getBoundingClientRect(), ox = r ? r.left + r.width / 2 : W / 2, oy = r ? r.top + r.height / 2 : H * .6;
  const pick = () => sprites[Math.floor(Math.random() * sprites.length)];
  const parts = [];
  // 1) fountain out of the pop-up
  const burst = reduce ? 0 : Math.round(Math.min(110, 50 + W / 8));
  for (let i = 0; i < burst; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * 1.5, sp = (H * 1.05 + Math.random() * H * .7);
    parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp * .55, vy: Math.sin(a) * sp, t0: Math.random() * .45, s: 22 + Math.random() * 22,
      rot: (Math.random() - .5) * .6, vr: (Math.random() - .5) * 3, img: pick(), sway: Math.random() * 6 });
  }
  // 2) rain from the top across the whole screen
  const rain = reduce ? 40 : Math.round(Math.min(130, 60 + W / 6));
  for (let i = 0; i < rain; i++) {
    parts.push({ x: Math.random() * W, y: -40 - Math.random() * 60, vx: (Math.random() - .5) * 40, vy: 60 + Math.random() * 120,
      t0: (reduce ? 0 : .7) + Math.random() * 1.6, s: 18 + Math.random() * 24, rot: (Math.random() - .5) * .6, vr: (Math.random() - .5) * 2,
      img: pick(), sway: Math.random() * 6, rain: true });
  }
  const G = H * 1.1, start = performance.now(), END = 5.2;
  (function frame(now) {
    const t = (now - start) / 1000; ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of parts) {
      const dt = t - p.t0; if (dt < 0) { alive++; continue; }
      const drag = p.rain ? 1 : 1 / (1 + dt * .9);
      const x = p.x + p.vx * dt * drag + Math.sin(dt * 2.4 + p.sway) * (p.rain ? 18 : 10) * Math.min(1, dt);
      const vyTerm = p.rain ? p.vy * dt + .5 * G * .35 * dt * dt : p.vy * dt * drag + .5 * G * dt * dt;
      const y = p.y + vyTerm;
      if (y > H + 60) continue;
      alive++;
      const fade = Math.min(1, dt * 6) * Math.min(1, (END - t) / .6);
      if (fade <= 0) continue;
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(x, y); ctx.rotate(p.rot + p.vr * dt);
      ctx.drawImage(p.img, -p.s / 2, -p.s / 2, p.s, p.s); ctx.restore();
    }
    if (alive && t < END) requestAnimationFrame(frame); else cv.remove();
  })(start);
  navigator.vibrate?.([20, 40, 20]);
}

/* ───────────── Shopping list ───────────── */
function shoppingData() {
  const need = [...DB.items.values()].map(i => ({ i, have: qtyOf(i), want: i.par ?? 1 })).filter(x => x.have < x.want);
  const groups = Object.keys(STORES).map(k => ({ k, s: STORES[k], rows: need.filter(x => (x.i.store || 'costco') === k).sort((a, b) => a.i.name.localeCompare(b.i.name)) })).filter(g => g.rows.length);
  const soon = []; DB.items.forEach(i => sortLots(i.lots).forEach(l => { const n = daysLeft(l.exp); if (n <= SOON) soon.push({ i, l, n }); }));
  return { need, groups, soon: soon.sort((a, b) => a.n - b.n) };
}
function shoppingText() {
  const { groups, soon } = shoppingData();
  let t = 'Spencer Family · Shopping list\n';
  groups.forEach(g => { t += `\n${g.s.name}\n` + g.rows.map(x => `  ☐ ${x.i.name} (need ${x.want - x.have})`).join('\n') + '\n'; });
  if (soon.length) t += `\nUse soon\n` + soon.map(x => `  • ${x.i.name} — ${x.n < 0 ? 'expired' : 'exp'} ${fmtExp(x.l.exp)}`).join('\n') + '\n';
  return t;
}
function openShop() {
  const { need, groups, soon } = shoppingData();
  const body = openSheet(`<h2>Shopping list</h2><p class="sub">${need.length} thing${need.length === 1 ? '' : 's'} below what we like to keep on hand.</p>
    <div class="acts" style="margin-top:4px;justify-content:flex-start;gap:24px"><button class="link flourish" id="shShare">Share list</button><button class="link flourish" id="shMail">Email it to us now</button></div>
    ${groups.map(g => `<div class="store"><h3>${g.s.name} <a href="${g.s.home}" target="_blank" rel="noopener">${g.s.sub} ↗</a></h3>
      ${g.rows.map(x => `<div class="shop">${pic(x.i)}<span class="nm">${esc(x.i.name)}<small>have ${x.have} · keep ${x.want}${x.i.loc ? ' · ' + esc(x.i.loc) : ''}</small></span>
      <select data-store="${x.i.id}" style="border:0;background:none;color:var(--muted);font-size:12px;max-width:80px">${Object.entries(STORES).map(([k, s]) => `<option value="${k}" ${k === (x.i.store || 'costco') ? 'selected' : ''}>${s.name}</option>`).join('')}</select>
      <a href="${g.s.q(x.i.name)}" target="_blank" rel="noopener">find ↗</a></div>`).join('')}</div>`).join('') || '<p class="empty-note">Everything is stocked ✿</p>'}
    ${soon.length ? `<div class="store"><h3 style="color:var(--warn)">Use soon</h3>${soon.map(x => `<div class="shop">${pic(x.i)}<span class="nm">${esc(x.i.name)}<small>${x.n < 0 ? 'expired ' : 'exp '}${fmtExp(x.l.exp)} · ${x.l.qty} there${x.i.loc ? ' · ' + esc(x.i.loc) : ''}</small></span></div>`).join('')}</div>` : ''}`);
  $('#shShare', body).onclick = async () => { const t = shoppingText();
    if (navigator.share) navigator.share({ title: 'Shopping list', text: t }).catch(() => {}); else { await navigator.clipboard.writeText(t); toast('Copied ✿'); } };
  $('#shMail', body).onclick = async () => {
    if (DB.mode === 'cloud') { await DB.saveMeta({ reportRequested: true }); toast('On its way — usually within the hour'); }
    else location.href = `mailto:${DB.meta.emails.filter(Boolean).join(',')}?subject=${encodeURIComponent('Shopping list')}&body=${encodeURIComponent(shoppingText())}`;
  };
  body.addEventListener('change', async e => { const id = e.target.dataset.store; if (id) { await DB.mutate(id, x => x.store = e.target.value); openShop(); } });
}

/* ───────────── Settings ───────────── */
function openSettings() {
  const m = DB.meta;
  const unlocked = dev.get('unlocked', []);
  const styles = STY.list.filter(x => !x.secret || unlocked.includes(x.id));
  // a little color swatch, read from the real style + color tokens
  const sw = (t, styleId = dev.get('style', 'floral')) => { const holder = document.createElement('div'); holder.dataset.style = styleId; holder.dataset.theme = t === 'hol-auto' ? STY.resolveColor('holiday', 'hol-auto')[0] : t; document.body.append(holder);
    const cs = getComputedStyle(holder), g = n => cs.getPropertyValue(n).trim();
    const css = `background:conic-gradient(from 200deg,${g('--tulip1')} 0 30%,${g('--tulip2')} 0 55%,${g('--leaf')} 0 68%,${g('--bg')} 0 100%)`;
    holder.remove(); return css; };
  const signedIn = DB.mode === 'cloud' && DB.user;
  const body = openSheet(`<h2>Settings</h2>
    <div class="setsec">Style <span class="note">— just for this device</span></div>
    <div class="styles" id="stStyles"></div>
    <div class="setsec">Colors</div>
    <div class="themes" id="stColors"></div>
    <label class="toggle"><span>Opening animation</span><input type="checkbox" id="stSplash" ${dev.get('splash', true) ? 'checked' : ''}></label>
    <button class="link" id="stReplay" style="margin-top:8px">watch it again</button>

    <div class="setsec">Sync</div>
    ${!CFG.firebase ? `<p class="note">Right now everything lives on this device only. Follow SETUP.md (step 2–3) to sync between phones, iPad and computer.</p>`
      : signedIn ? `<p class="note">Signed in as <b>${esc(DB.user.email)}</b> — changes sync to every device.</p><button class="link mute" id="stOut">sign out</button>`
      : `<label class="field"><span>Email</span><input id="stEmail" type="email" autocomplete="username" value="${esc(dev.get('lastEmail', ''))}"></label>
         <label class="field"><span>Password</span><span class="pw"><input id="stPass" type="password" autocomplete="current-password">
           <button type="button" class="eye" id="stEye" aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg></button></span></label>
         <div class="acts" style="justify-content:flex-start;gap:24px"><button class="link big flourish" id="stIn">Sign in</button><button class="link" id="stNew">first time? create login</button></div>`}

    <div class="setsec">Alerts</div>
    <p class="note">A heads-up a month before anything expires, plus the weekly shopping list — on phones and by email.</p>
    <button class="link flourish" id="stPush">turn on alerts for this device</button>
    <p class="note" id="stPushNote"></p>
    <div class="cols">
      <label class="field"><span>Email 1</span><input id="stE1" type="email" value="${esc(m.emails?.[0] || '')}"></label>
      <label class="field"><span>Email 2</span><input id="stE2" type="email" value="${esc(m.emails?.[1] || '')}"></label>
    </div>
    <div class="cols">
      <label class="field"><span>Weekly list on</span><select id="stDay">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => `<option value="${i}" ${i === +m.reportDay ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="field"><span>Around</span><select id="stHour">${[6, 7, 8, 9, 10, 12, 15, 18, 20].map(h => `<option value="${h}" ${h === +m.reportHour ? 'selected' : ''}>${h % 12 || 12}${h < 12 ? ' am' : ' pm'}</option>`).join('')}</select></label>
    </div>

    <label class="field"><span>People in our family</span><input id="stFam" type="number" inputmode="numeric" min="1" max="20" value="${esc(m.familySize ?? 4)}"></label>
    <p class="note" style="margin-top:-6px">Used by Insights to work out how long our storage would last.</p>

    <div class="setsec">Shelves</div>
    <p class="note">Letter = shelf, number = row from the bottom.</p>
    <div id="stShelves"></div>
    <div class="acts" style="justify-content:flex-start;gap:24px;margin-top:8px"><button class="link flourish" id="shAdd">add a shelf</button><button class="link mute" id="shDel">remove last</button></div>

    <div class="setsec">Categories</div>
    <p class="note">Tap a name to rename it. Removing a category moves its items to another one first.</p>
    <div id="stCats"></div>
    <div class="cols" style="align-items:end"><label class="field"><span>New category</span><input id="stCat"></label><button class="link" id="stCatGo" style="margin-bottom:18px">add</button></div>

    <div class="setsec">Siri</div>
    <p class="note">"Hey Siri, used food", "put food away", "do we have", "scan food" and "food shopping list".</p>
    <button class="link flourish" id="stSiri">set up Siri Shortcuts</button>

    <div class="setsec">Tidy up copies</div>
    <p class="note" id="stDupNote">${(() => { const n = findCopies().length; return n ? `${n} pair${n === 1 ? '' : 's'} of items look like the same thing.` : 'No copies found right now.'; })()}</p>
    <button class="link flourish" id="stTidy">look for copies</button>

    <div class="setsec">Easier to see</div>
    <p class="note">${BIG() ? '<b>Big &amp; simple is on for this device.</b> ' : ''}Big &amp; simple makes the words much larger and puts one thing on each line, for anyone with trouble reading small print. It changes only this device.</p>
    <button class="link ${BIG() ? 'big flourish' : ''}" id="stBig">${BIG() ? 'turn off Big & simple' : 'turn on Big & simple…'}</button>

    <div class="setsec">Backup</div>
    <div class="acts" style="justify-content:flex-start;gap:24px;margin-top:4px"><button class="link" id="stExport">download a backup</button><button class="link" id="stImport">restore a backup</button></div>

    <div class="setsec">A little secret</div>
    <div class="bigcode"><svg viewBox="-12 0 169 1" preserveAspectRatio="none" shape-rendering="crispEdges"><use href="#ilyPath"/></svg></div>
    <p class="note" style="text-align:center">Scan me with the app ✿</p>
    <p class="note" style="text-align:center;margin-top:26px">SF-FS v${VERSION}</p>`);
  function drawLooks() {
    const cur = dev.get('style', 'floral'), curC = dev.get('theme', '');
    $('#stStyles', body).innerHTML = styles.map(x => { const c0 = x.colors.find(c => c[0] !== 'hol-auto')[0];
      return `<button class="stycard ${x.id === cur ? 'on' : ''}" data-style-pick="${x.id}" data-style="${x.id}" data-theme="${x.id === cur ? STY.resolveColor(x.id, curC)[0] : (x.id === 'holiday' ? STY.resolveColor('holiday', 'hol-auto')[0] : c0)}">
        <span class="sty-art">${STY.artFor(x).logo}</span><span class="sty-txt"><b>${esc(x.name)}</b><small>${x.secret ? 'secret ✦ ' : ''}${esc(x.blurb)}</small></span></button>`; }).join('');
    const st = STY.byId(cur);
    $('#stColors', body).innerHTML = st.colors.map(([k, n]) => `<button class="sw ${k === (curC || st.colors[0][0]) ? 'on' : ''}" data-theme-pick="${k}"><i style="${sw(k, cur)}"></i>${esc(n)}</button>`).join('');
  }
  drawLooks();
  const drawShelves = () => { $('#stShelves', body).innerHTML = DB.meta.shelves.map((s, i) => `<div class="toggle"><span class="serif" style="font-size:20px;font-style:italic">Shelf ${esc(s.id)}</span>
    <span class="step"><button data-sm="${i}">−</button><b>${s.rows}</b><button data-sp="${i}">+</button> <span class="note">rows</span></span></div>`).join(''); };
  drawShelves();
  body.addEventListener('click', async e => {
    const t = e.target.closest('[data-theme-pick]');
    if (t) { dev.set('theme', t.dataset.themePick); applyLook(); drawLooks(); }
    const sb = e.target.closest('[data-style-pick]');
    if (sb) { setStyle(sb.dataset.stylePick); drawLooks(); }
    const sm = e.target.dataset.sm, sp = e.target.dataset.sp;
    if (sm != null || sp != null) { const i = sm ?? sp, sid = DB.meta.shelves[i]?.id;
      await DB.editMeta('shelves', sh => { const s = sh.find(x => x.id === sid); if (s) s.rows = Math.max(1, Math.min(12, s.rows + (sp != null ? 1 : -1))); return sh; }); drawShelves(); }
  });
  $('#stSplash', body).onchange = e => dev.set('splash', e.target.checked);
  $('#stReplay', body).onclick = () => { closeSheet(); setTimeout(() => location.reload(), 300); };
  $('#shAdd', body).onclick = async () => { await DB.editMeta('shelves', sh => { const last = sh.at(-1)?.id || '@';
    sh.push({ id: String.fromCharCode(last.charCodeAt(0) + 1), rows: 5 }); return sh; }); drawShelves(); };
  $('#shDel', body).onclick = async () => { if (DB.meta.shelves.length > 1 && confirm('Remove the last shelf?')) { await DB.editMeta('shelves', sh => sh.length > 1 ? sh.slice(0, -1) : sh); drawShelves(); } };
  const saveEmails = () => DB.saveMeta({ emails: [$('#stE1', body).value.trim(), $('#stE2', body).value.trim()] });
  $('#stE1', body).onchange = saveEmails; $('#stE2', body).onchange = saveEmails;
  $('#stDay', body).onchange = e => DB.saveMeta({ reportDay: +e.target.value });
  $('#stFam', body).onchange = e => DB.saveMeta({ familySize: Math.max(1, +e.target.value || 4) });
  $('#stHour', body).onchange = e => DB.saveMeta({ reportHour: +e.target.value });
  $('#stCatGo', body).onclick = async () => { const n = $('#stCat', body).value.trim(); if (!n) return;
    if (DB.meta.cats.some(c => c.name.toLowerCase() === n.toLowerCase())) return toast('Already have that one');
    let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat'; while (DB.meta.cats.some(c => c.id === id)) id += '-2';
    await DB.editMeta('cats', cats => cats.some(c => c.id === id) ? cats : [...cats, { id, name: n }]); $('#stCat', body).value = ''; drawCats(); toast('Category added ✿'); };
  // rename in place (the category keeps its id, so its items stay with it); remove after moving its items
  const catCount = id => [...DB.items.values()].filter(i => i.cat === id).length;
  function drawCats(opening) {
    $('#stCats', body).innerHTML = orderedCats().map(c => { const n = catCount(c.id), others = orderedCats().filter(o => o.id !== c.id);
      return `<div class="catrow" data-cid="${c.id}">
        <input class="catname" value="${esc(c.name)}" aria-label="Category name" enterkeyhint="done" autocomplete="off">
        <small>${n} item${n === 1 ? '' : 's'}</small>
        <button class="catdel" data-catdel="${c.id}" aria-label="Remove ${esc(c.name)}"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg></button>
        ${opening === c.id ? `<div class="catmove">${n ? `Move its ${n} item${n === 1 ? '' : 's'} to <select data-catto>${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select>` : 'Remove this empty category?'}
          <span class="acts2"><button class="link mute" data-catno>keep it</button><button class="link warn" data-catyes="${c.id}">${n ? 'move & remove' : 'remove'}</button></span></div>` : ''}
      </div>`; }).join('');
  }
  drawCats();
  $('#stCats', body).addEventListener('change', async e => {
    const inp = e.target.closest('.catname'); if (!inp) return;
    const id = inp.closest('[data-cid]').dataset.cid, name = inp.value.trim(), cur = DB.meta.cats.find(c => c.id === id);
    if (!name) { inp.value = cur.name; return; }
    if (name === cur.name) return;
    if (DB.meta.cats.some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) { inp.value = cur.name; return toast('Already have one called that'); }
    await DB.editMeta('cats', cats => cats.map(c => c.id === id ? { ...c, name } : c)); drawCats(); toast('Renamed ✿');
  });
  $('#stCats', body).addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.catname')) e.target.blur(); });
  $('#stCats', body).addEventListener('click', async e => {
    const del = e.target.closest('[data-catdel]');
    if (del) { if (DB.meta.cats.length < 2) return toast('Keep at least one category'); return drawCats(del.dataset.catdel); }
    if (e.target.closest('[data-catno]')) return drawCats();
    const yes = e.target.closest('[data-catyes]'); if (!yes) return;
    const id = yes.dataset.catyes, to = $('[data-catto]', body)?.value, name = DB.meta.cats.find(c => c.id === id)?.name;
    const moving = [...DB.items.values()].filter(i => i.cat === id);
    if (moving.length && !to) return;
    for (const it of moving) await DB.mutate(it.id, x => { x.cat = to; });
    await DB.editMeta('cats', cats => cats.filter(c => c.id !== id));
    if (activeCat === id) activeCat = null;
    drawCats(); toast(moving.length ? `${name} removed · items moved to ${DB.meta.cats.find(c => c.id === to)?.name}` : `${name} removed`);
  });
  $('#stTidy', body).onclick = openTidy;
  $('#stSiri', body).onclick = () => window.SFFS.openSiri?.();
  $('#stBig', body).onclick = () => {
    const on = !BIG();
    if (on && !confirm('Turn on Big & simple on this device?\n\nEverything gets much bigger and simpler. You can turn it off again here in Settings → Easier to see.')) return;
    dev.set('big', on); document.documentElement.classList.toggle('big', on);
    render(); openSettings();
    setTimeout(() => $('#stBig')?.scrollIntoView({ block: 'center' }), 350);
    toast(on ? 'Big & simple is on ✿' : 'Back to regular size');
  };
  $('#stExport', body).onclick = () => { const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ meta: DB.meta, items: [...DB.items.values()] }, null, 1)], { type: 'application/json' }));
    a.download = `food-storage-${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
  $('#stImport', body).onclick = () => $('#jsonPick').click();
  if (CFG.firebase && !signedIn) {
    const go = async create => { const em = $('#stEmail', body).value.trim(), pw = $('#stPass', body).value;
      try { await (create ? DB.fb.createUserWithEmailAndPassword : DB.fb.signInWithEmailAndPassword)(DB.fb.auth, em, pw); closeSheet(); toast('Welcome ✿'); }
      catch (err) { toast(err.code?.replace('auth/', '').replace(/-/g, ' ') || 'Could not sign in'); } };
    $('#stIn', body).onclick = () => go(false); $('#stNew', body).onclick = () => go(true);
    $('#stEye', body).onclick = e => {
      const p = $('#stPass', body), show = p.type === 'password';
      p.type = show ? 'text' : 'password'; e.currentTarget.classList.toggle('on', show);
      e.currentTarget.setAttribute('aria-pressed', show); e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    };
  }
  if (signedIn) $('#stOut', body).onclick = async () => { unsubs.forEach(u => u()); await DB.fb.signOut(DB.fb.auth); closeSheet(); };
  $('#stPush', body).onclick = () => enablePush($('#stPushNote', body));
  pushStatus($('#stPushNote', body));
}
$('#jsonPick').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.items)) throw 0;
    if (!confirm(`Restore ${j.items.length} items from this backup? It replaces what's here.`)) return;
    for (const id of [...DB.items.keys()]) if (!j.items.some(i => i.id === id)) await DB.deleteItem(id);
    for (const it of j.items) await DB.saveItem(it);
    if (j.meta) await DB.saveMeta(j.meta);
    toast('Restored ✿'); closeSheet();
  } catch { toast("That file doesn't look like a backup"); }
});

/* ───────────── Notifications ───────────── */
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
async function pushStatus(el) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) { el.textContent = isIOS && !standalone ? 'On iPhone/iPad: add this to your Home Screen first, then open it from there to turn on alerts.' : "This browser can't do alerts — email still works."; return; }
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  el.textContent = sub ? 'Alerts are on for this device ✿' : '';
}
async function enablePush(el) {
  if (DB.mode !== 'cloud') return (el.textContent = 'Sign in first (Sync above) so alerts know where to find our storage.');
  if (!CFG.vapidPublicKey) return (el.textContent = 'Alerts need the key from SETUP.md step 5.');
  if (!('PushManager' in window)) return pushStatus(el);
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return (el.textContent = 'Notifications were not allowed — you can change that in Settings › Notifications.');
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(CFG.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(CFG.vapidPublicKey.length / 4) * 4, '=')), c => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON(); const id = btoa(json.endpoint).replace(/[^a-z0-9]/gi, '').slice(-40);
  const { doc, setDoc } = DB.fb;
  await setDoc(doc(DB.fb.db, DB.path('push'), id), { sub: json, who: DB.user.email, device: navigator.userAgent.slice(0, 120), created: Date.now() });
  reg.showNotification('Alerts are on ✿', { body: "We'll let you know a month before anything expires.", icon: 'icons/tulip-192.png' });
  el.textContent = 'Alerts are on for this device ✿';
}

/* ───────────── Wire up ───────────── */
$('#goScan').onclick = () => { $('#goScan').classList.add('pulse'); setTimeout(() => $('#goScan').classList.remove('pulse'), 1100); openScanner(); };
$('#goAdd').onclick = () => openItem(null);
$('#goUse').onclick = openUsePicker;
$('#goShop').onclick = openShop;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// One-time (Oct 2026): Costco became the main store. Every item that said Macey's switches to Costco, once per household.
let switching = false;
async function switchToCostco() {
  if (DB.meta.storesV2 || switching) return;
  switching = true; DB.meta.storesV2 = true;
  if (DB.mode === 'cloud') {
    const { collection, query, where, getDocs, writeBatch, doc, setDoc } = DB.fb, db = DB.fb.db;
    try {
      await setDoc(doc(db, DB.path()), { storesV2: true }, { merge: true });
      const snap = await getDocs(query(collection(db, DB.path('items')), where('store', '==', 'maceys')));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const b = writeBatch(db); snap.docs.slice(i, i + 400).forEach(d => b.update(d.ref, { store: 'costco' })); await b.commit();
      }
      if (snap.size) toast(`Switched ${snap.size} items to Costco ✿`);
    } catch (e) { console.warn(e); DB.meta.storesV2 = false; switching = false; toast("Couldn't switch stores yet — will try again next time"); }
  } else {
    let n = 0; DB.items.forEach(it => { if (it.store === 'maceys') { it.store = 'costco'; n++; } });
    DB.persistLocal(); render();
  }
}
DB.loadLocal(); booted = true; render(); initCloud();
idb.get('snapshot').then(snap => {
  if (!snap?.items || DB.mode === 'cloud') return;   // the cloud already answered: it's newer
  let changed = false;
  for (const full of snap.items) {
    const cur = DB.items.get(full.id);
    if (cur && (cur.updatedAt || 0) <= (full.updatedAt || 0)) { DB.items.set(full.id, full); changed = true; }
  }
  if (changed) render();
}).catch(() => {});
// shared with insights.js (menu, Insights, History)
window.SFFS = { $, $$, esc, where, FREEZERS, openNew, openTidy, findCopies, guessItems, DB, CFG, logEvent, toastUndo, openTakeOut, openPutAway,
  openUsePicker, openScanner, kindsOf, kindName, effCode, expLine, fmtLeft, mergeLots, matches, fold, uid, unitWord, UNITS, whoAmI, setQuery: q => { $('#q').value = q; query = q; render(); }, dev, openSheet, closeSheet, toast, qtyOf, sortLots, expDate, daysLeft, fmtExp, SOON,
  orderedCats, catGroups, pic, openItem, STORES, openSettings, openShop, readLog, wide, servingsGuess, render, flowerPH };
if (!CFG.firebase) { switchToCostco(); sweepSoon(4000); }
// deep links from notifications: ?view=shop
if (new URLSearchParams(location.search).get('view') === 'shop') setTimeout(openShop, dev.get('splash', true) ? 3400 : 200);
