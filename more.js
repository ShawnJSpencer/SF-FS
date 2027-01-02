// SF-FS · Shelf check, Use these soon, Rotate (water, fuel, batteries, kits), Siri Shortcuts
// Uses helpers that app.js shares on window.SFFS.
const S = window.SFFS;
const { $, $$, esc, DB } = S;
const DAY = 864e5;
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };

/* ═════════════════ Shelf check ═════════════════
   Counts drift when things get grabbed without a scan. Walk the shelves and say "yes, that's right"
   or fix the number. Either everything, shelf by shelf, or a handful picked at random. The random
   pick leans toward items nobody has checked in a while, so each check sees mostly different things
   (an item checked last time can still come up, just much less often). */
const FRZ = S.FREEZERS.map(f => f.id);
function walkOrder(loc) {   // shelves A→F, bottom row up, then the floor, the freezers, and things with no spot
  if (!loc) return '9';
  if (loc === 'Floor') return '7';
  if (FRZ.includes(loc)) return '8' + FRZ.indexOf(loc);
  const m = /^([A-Za-z]+)(\d+)$/.exec(loc);
  return m ? '1' + m[1].toUpperCase() + String(m[2]).padStart(3, '0') : '6' + loc;
}
const byWalk = (a, b) => walkOrder(a.loc).localeCompare(walkOrder(b.loc)) || a.name.localeCompare(b.name);
const checkable = () => [...DB.items.values()].filter(i => S.qtyOf(i) > 0 || (i.par ?? 1) > 0);
function pickFew(n) {
  const now = Date.now();
  // weight: checked today ≈ 0.2, a month ago ≈ 1.2, never (or 6+ months) ≈ 6.2; items we're out of count half
  return checkable().map(i => {
    const days = i.checkedAt ? (now - i.checkedAt) / DAY : 180;
    let w = 0.2 + Math.min(days, 180) / 30; if (!S.qtyOf(i)) w *= .5;
    return [Math.pow(Math.random(), 1 / w), i];
  }).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]).sort(byWalk);
}
function openCheck() {
  const all = checkable(), n90 = all.filter(i => i.checkedAt > Date.now() - 90 * DAY).length;
  let few = S.dev.get('checkN', 10);
  const last = DB.meta.lastCheck;
  const body = S.openSheet(`<h2>Shelf check</h2>
    <p class="sub">Walk the shelves and make sure the app's counts match what's really there.</p>
    <button class="chkopt" id="ckAll"><b>Check everything</b><small>All ${all.length} items, shelf by shelf, in walking order. You can stop any time and what you've checked is kept.</small></button>
    <div class="chkopt">
      <b>Check a few</b><small>Different ones each time. Things nobody has checked in a while come up more often.</small>
      <div class="chkfew"><span class="step"><button id="ckM" aria-label="Fewer">−</button><b id="ckN">${few}</b><button id="ckP" aria-label="More">+</button></span><span>items</span>
        <button class="bigbtn solid" id="ckFew" style="margin-left:auto;padding:12px 22px">Start</button></div>
    </div>
    <p class="note">${last ? `Last check: ${new Date(last.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${last.n} item${last.n === 1 ? '' : 's'}${last.fixed ? `, ${last.fixed} count${last.fixed === 1 ? '' : 's'} fixed` : ''}. ` : ''}${n90} of ${all.length} items checked in the last 3 months.</p>`, null, 'big');
  const setN = v => { few = Math.max(1, Math.min(all.length || 1, v)); $('#ckN', body).textContent = few; S.dev.set('checkN', few); };
  $('#ckM', body).onclick = () => setN(few - (few > 10 ? 5 : 1));
  $('#ckP', body).onclick = () => setN(few + (few >= 10 ? 5 : 1));
  $('#ckAll', body).onclick = () => runCheck([...all].sort(byWalk), true);
  $('#ckFew', body).onclick = () => runCheck(pickFew(few), false);
}
function runCheck(list, full) {
  let i = 0; const fixed = [], done = [];
  const step = () => {
    if (i >= list.length) return finish();
    const it = DB.items.get(list[i].id); if (!it) { i++; return step(); }
    const lots = S.sortLots(it.lots).map(l => ({ ...l })), start = lots.map(l => l.qty);
    let found = 0;   // for an item the app thinks we're out of
    const ks = S.kindsOf(it);
    const body = S.openSheet(`<div class="sheetbar"><button class="link mute" id="ckStop">stop here</button><span class="note">${i + 1} of ${list.length}</span></div>
      <div class="ckprog"><i style="width:${(i / list.length) * 100}%"></i></div>
      <div class="ckwhere">${esc(it.loc ? cap(S.where(it.loc)) : 'No spot set')}</div>
      <div class="hero">${S.pic(it, 'pic')}<div style="min-width:0"><h2>${esc(it.name)}</h2>${it.brand ? `<p class="sub">${esc(it.brand)}</p>` : ''}</div></div>
      <p class="askq" style="text-align:left;margin:12px 0 6px">How many are really there?</p>
      <div id="ckLots"></div>
      <div class="choice" style="gap:10px;margin-top:16px"><button class="bigbtn solid" id="ckOk">That's right ✓</button>
        <button class="link mute" id="ckSkip" style="text-align:center">skip this one</button></div>`, null, 'big');
    const changed = () => lots.some((l, j) => l.qty !== start[j]) || found > 0;
    const draw = () => {
      $('#ckLots', body).innerHTML = (lots.length ? lots.map((l, j) => {
        const kn = ks.length > 1 ? S.kindName(it, S.effCode(it, l)) : '';
        return `<div class="lot"><span class="when">${kn ? `<span class="lotline lkind">${esc(kn)}</span>` : ''}<span class="lotline lexp ${kn ? '' : 'first'}">${S.expLine(l.exp)}</span></span>
          <span class="step"><button data-cm="${j}" aria-label="One less">−</button><b>${l.qty}</b><button data-cp="${j}" aria-label="One more">+</button></span></div>`; }).join('')
        : `<div class="lot"><span class="when"><span class="lotline lexp first">The app says we're out</span><small>found some? count them here</small></span>
          <span class="step"><button data-fm aria-label="One less">−</button><b>${found}</b><button data-fp aria-label="One more">+</button></span></div>`);
      $('#ckOk', body).textContent = changed() ? 'Save the new count' : "That's right ✓";
    };
    draw();
    $('#ckLots', body).onclick = e => {
      const m = e.target.dataset.cm, p = e.target.dataset.cp;
      if (m != null) lots[m].qty = Math.max(0, lots[m].qty - 1);
      if (p != null) lots[p].qty++;
      if ('fm' in e.target.dataset) found = Math.max(0, found - 1);
      if ('fp' in e.target.dataset) found++;
      draw();
    };
    $('#ckStop', body).onclick = finish;
    $('#ckSkip', body).onclick = () => { i++; step(); };
    $('#ckOk', body).onclick = async () => {
      $('#ckOk', body).disabled = true;
      const before = S.qtyOf(it);
      const out = await DB.mutate(it.id, x => {
        for (const l of lots) { const xl = (x.lots || []).find(y => y.id === l.id); if (xl) xl.qty = l.qty; }
        if (found) x.lots = [...(x.lots || []), { id: S.uid('l'), exp: '', qty: found }];
        x.lots = (x.lots || []).filter(l => l.qty > 0);
        x.checkedAt = Date.now();
      });
      const delta = S.qtyOf(out) - before;
      if (delta) { S.logEvent({ type: 'adjust', id: it.id, name: it.name, cat: it.cat, qty: delta, why: 'shelf check' }); fixed.push({ name: it.name, from: before, to: S.qtyOf(out) }); }
      done.push(it.id); i++; step();
    };
  };
  const finish = async () => {
    if (done.length) await DB.saveMeta({ lastCheck: { t: Date.now(), n: done.length, fixed: fixed.length, full: !!full && done.length === list.length } });
    const body = S.openSheet(`<h2>${done.length ? 'All done ✿' : 'Nothing checked'}</h2>
      <p class="sub">${done.length ? `Checked ${done.length} item${done.length === 1 ? '' : 's'}. ${fixed.length ? `Fixed ${fixed.length} count${fixed.length === 1 ? '' : 's'}:` : 'Every count was right.'}` : 'Come back any time.'}</p>
      ${fixed.length ? `<div class="sugg">${fixed.map(f => `<div class="ckfix"><b>${esc(f.name)}</b><span>${f.from} → ${f.to}</span></div>`).join('')}</div>` : ''}
      <div class="acts" style="justify-content:center"><button class="link big flourish" id="ckDone">Done</button></div>`);
    $('#ckDone', body).onclick = S.closeSheet;
  };
  step();
}

/* ═════════════════ Use these soon ═════════════════
   Everything expiring in the next three months, soonest first, so meals can be planned around it. */
async function openUseSoon() {
  const rows = [];
  for (const it of DB.items.values()) for (const l of S.sortLots(it.lots)) { const n = S.daysLeft(l.exp); if (n <= 92) rows.push({ it, l, n }); }
  rows.sort((a, b) => a.n - b.n);
  const group = (title, list, cls) => list.length ? `<div class="sec-title" style="color:var(--${cls === 'xlate' ? 'warn' : 'ink'});margin-top:16px">${title}</div>
    <div class="usl">${list.map(({ it, l, n }) => { const kn = S.kindsOf(it).length > 1 ? S.kindName(it, S.effCode(it, l)) : '';
      return `<button class="usrow" data-take="${esc(it.id)}" data-code="${esc(S.effCode(it, l) || '')}">${S.pic(it)}
        <span class="ust"><b>${esc(it.name)}</b><small>${kn ? esc(kn) + ' · ' : ''}${l.qty} there${it.loc ? ' · ' + esc(S.where(it.loc)) : ''}</small></span>
        <span class="usw ${cls}">${n < 0 ? 'expired<br>' + esc(S.fmtExp(l.exp)) : n <= 31 ? (n === 0 ? 'today' : n + ' day' + (n === 1 ? '' : 's')) : esc(S.fmtExp(l.exp))}</span></button>`; }).join('')}</div>` : '';
  const body = S.openSheet(`<h2>Use these soon</h2><p class="sub">Everything that expires in the next 3 months, soonest first. Plan a few meals around these. Tap one when you use it.</p>
    ${rows.length ? group('Already expired', rows.filter(r => r.n < 0), 'xlate') + group('This month', rows.filter(r => r.n >= 0 && r.n <= 31), 'xsoon')
      + group('The next two months', rows.filter(r => r.n > 31), '') : '<p class="empty-note">Nothing expires in the next 3 months ✿</p>'}
    <p class="note" id="usWaste" style="margin-top:18px"></p>`, null, 'big');
  body.addEventListener('click', e => { const b = e.target.closest('[data-take]'); if (b) S.openTakeOut(b.dataset.take, b.dataset.code); });
  try {
    const log = await S.readLog(400), now = Date.now();
    const yr = log.filter(e => e.type === 'toss' && e.t > now - 365 * DAY).length, mo = log.filter(e => e.type === 'toss' && e.t > now - 30 * DAY).length;
    if ($('#usWaste', body)) $('#usWaste', body).innerHTML = `Tossed <b>${mo}</b> thing${mo === 1 ? '' : 's'} in the last 30 days, <b>${yr}</b> in the last year.`;
  } catch {}
}
document.addEventListener('click', e => { if (e.target.closest('[data-usesoon]')) openUseSoon(); });

/* ═════════════════ Rotate ═════════════════
   Water, fuel, batteries and kits don't expire like food, but they need refreshing every so often.
   Each one has a "refresh every N months" and the date it was last done. */
const RK = {
  water: { label: 'Water', svg: '<path d="M12 3c3 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 3-6.8 6-11Z"/>' },
  fuel: { label: 'Fuel', svg: '<path d="M5 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14M4 20h12M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/><path d="M7.5 8h5"/>' },
  battery: { label: 'Batteries', svg: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3M7 12h4M9 10v4"/>' },
  kit: { label: 'Kits', svg: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V5h6v2M12 10.5v6M9 13.5h6"/>' },
  other: { label: 'Other', svg: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>' }
};
const ricon = k => `<svg viewBox="0 0 24 24" class="rico" aria-hidden="true">${(RK[k] || RK.other).svg}</svg>`;
const PRESETS = [
  { name: 'Water barrel', kind: 'water', qty: 55, unit: 'gallons', every: 12, notes: 'Empty, rinse and refill (or re-treat) once a year' },
  { name: 'Water bottles / cases', kind: 'water', qty: 4, unit: 'cases', every: 12 },
  { name: 'Water jugs', kind: 'water', qty: 6, unit: 'gallons', every: 6 },
  { name: 'Gas cans', kind: 'fuel', qty: 10, unit: 'gallons', every: 12, notes: 'With fuel stabilizer; without it, use within 3–6 months' },
  { name: 'Propane tanks', kind: 'fuel', qty: 2, unit: 'tanks', every: 12, notes: 'Check for rust and leaks' },
  { name: 'Batteries', kind: 'battery', qty: 4, unit: 'packs', every: 12, notes: 'Check dates, swap out old ones' },
  { name: 'Smoke alarm batteries', kind: 'battery', qty: 1, unit: 'each', every: 12 },
  { name: '72-hour kits', kind: 'kit', qty: 4, unit: 'kits', every: 6, notes: 'Swap food, water, clothes that don\'t fit, and medicine' },
  { name: 'First aid kit', kind: 'kit', qty: 1, unit: 'kits', every: 12 }
];
const RUNITS = ['gallons', 'cases', 'bottles', 'jugs', 'barrels', 'tanks', 'cans', 'packs', 'kits', 'each'];
const rotList = () => (DB.meta.rotate || []).map(r => ({ ...r }));
function dueOf(r) {
  if (!r.last) return null;
  const [y, m, d] = r.last.split('-').map(Number);
  return new Date(y, m - 1 + (+r.every || 12), d);
}
function rstate(r) {
  const due = dueOf(r); if (!due) return { days: -1, cls: 'xlate', label: 'not set yet' };
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const days = Math.round((due - t0) / DAY), mon = due.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  if (days < 0) return { days, cls: 'xlate', label: days > -31 ? `${-days} day${days === -1 ? '' : 's'} late` : `due ${mon}` };
  if (days <= 30) return { days, cls: 'xsoon', label: days === 0 ? 'due today' : `due in ${days} day${days === 1 ? '' : 's'}` };
  return { days, cls: '', label: `by ${mon}` };
}
// change one entry on the latest copy of the list, so two people editing at once don't undo each other
const editRot = fn => DB.editMeta('rotate', fn);
const putRot = r => editRot(a => a.some(x => x.id === r.id) ? a.map(x => x.id === r.id ? r : x) : [...a, r]);
function openRotate() {
  const list = rotList().map(r => ({ r, s: rstate(r) })).sort((a, b) => a.s.days - b.s.days);
  const fam = +DB.meta.familySize || 4, goal = fam * 14;
  const gal = list.filter(x => x.r.kind === 'water' && x.r.unit === 'gallons').reduce((a, x) => a + (+x.r.qty || 0), 0);
  const sect = (title, rows) => rows.length ? `<div class="sec-title" style="color:var(--ink);margin-top:16px">${title}</div>${rows.map(({ r, s }) => `<div class="rot">
      <button class="rotmain" data-redit="${esc(r.id)}">${ricon(r.kind)}<span class="ust"><b>${esc(r.name)}</b><em class="rdue ${s.cls}">${esc(s.label)}</em>
        <small>${r.qty ? esc(r.qty + ' ' + r.unit) + ' · ' : ''}every ${+r.every % 12 ? r.every + ' month' + (+r.every === 1 ? '' : 's') : (+r.every === 12 ? 'year' : r.every / 12 + ' years')}${r.loc ? ' · ' + esc(r.loc) : ''}</small></span></button>
      <button class="rotdone" data-rdone="${esc(r.id)}">${s.cls ? 'Refreshed ✓' : 'done early'}</button></div>`).join('')}` : '';
  const body = S.openSheet(`<h2>Rotate</h2><p class="sub">Water, fuel, batteries and kits: things that don't expire like food but need refreshing. You'll get a reminder when each is due.</p>
    ${gal ? `<div class="rgoal">${ricon('water')}<span><b>${gal} gallons of water</b><small>Two weeks for ${fam} people is about ${goal} gallons (1 gallon each a day) ${gal >= goal ? '✓' : `· ${goal - gal} to go`}</small></span></div>` : ''}
    ${list.length ? sect('Time to refresh', list.filter(x => x.s.cls === 'xlate')) + sect('Coming up', list.filter(x => x.s.cls === 'xsoon')) + sect('All set', list.filter(x => !x.s.cls))
      : '<p class="empty-note">Nothing here yet. Add your water, fuel, batteries and kits.</p>'}
    <div class="acts" style="justify-content:center"><button class="link big flourish" id="rAdd">add something</button></div>`, null, 'big');
  $('#rAdd', body).onclick = () => openRotEdit(null);
  body.addEventListener('click', async e => {
    const ed = e.target.closest('[data-redit]'); if (ed) return openRotEdit(ed.dataset.redit);
    const dn = e.target.closest('[data-rdone]'); if (!dn) return;
    const all = rotList(), r = all.find(x => x.id === dn.dataset.rdone); if (!r) return;
    const prev = r.last || ''; r.last = today();
    await editRot(a => a.map(x => x.id === r.id ? { ...x, last: r.last } : x));
    const unlog = S.logEvent({ type: 'refresh', id: 'r:' + r.id, name: r.name, qty: 1 });
    openRotate();
    const next = dueOf(r).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    S.toastUndo(`${r.name} refreshed ✿ next by ${next}`, async () => {
      await editRot(a => a.map(x => { if (x.id !== r.id) return x; const y = { ...x }; if (prev) y.last = prev; else delete y.last; return y; }));
      await unlog(); openRotate();
    });
  });
}
function openRotEdit(id) {
  const all = rotList(), isNew = !id;
  const r = isNew ? { id: S.uid('r'), name: '', kind: 'water', qty: '', unit: 'gallons', every: 12, last: today(), loc: '', notes: '' } : all.find(x => x.id === id);
  if (!r) return;
  const body = S.openSheet(`<div class="sheetbar"><button class="link mute" id="reBack">‹ rotate</button><button class="link big flourish" id="reSave">${isNew ? 'Add it' : 'Save'}</button></div>
    ${isNew ? `<div class="sec-title" style="color:var(--ink)">Start from one of these</div><div class="catpick" id="rePre" style="flex-wrap:wrap">${PRESETS.map((p, i) => `<button data-pre="${i}">${esc(p.name)}</button>`).join('')}</div>` : ''}
    <label class="field"><span>What is it</span><input id="reName" value="${esc(r.name)}" placeholder="Water barrel"></label>
    <div class="cols">
      <label class="field"><span>Kind</span><select id="reKind">${Object.entries(RK).map(([k, v]) => `<option value="${k}" ${k === r.kind ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="field"><span>Refresh every</span><select id="reEvery">${[1, 2, 3, 4, 6, 9, 12, 18, 24, 36, 60].map(m => `<option value="${m}" ${m === +r.every ? 'selected' : ''}>${m < 12 || m % 12 ? m + ' month' + (m === 1 ? '' : 's') : (m / 12) + ' year' + (m === 12 ? '' : 's')}</option>`).join('')}</select></label>
    </div>
    <div class="cols">
      <label class="field"><span>How much</span><input id="reQty" type="number" inputmode="decimal" min="0" value="${esc(r.qty ?? '')}"></label>
      <label class="field"><span>Of</span><select id="reUnit">${RUNITS.map(u => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>Last refreshed</span><input id="reLast" type="date" value="${esc(r.last || '')}"></label>
    <label class="field"><span>Where it is</span><input id="reLoc" value="${esc(r.loc || '')}" placeholder="garage, under the stairs…"></label>
    <label class="field"><span>Notes</span><input id="reNotes" value="${esc(r.notes || '')}"></label>
    ${isNew ? '' : '<div class="acts"><button class="link warn" id="reDel">remove</button></div>'}`, null, 'big');
  const f = k => $('#re' + k, body);
  if (isNew) $('#rePre', body).onclick = e => { const b = e.target.closest('[data-pre]'); if (!b) return; const p = PRESETS[b.dataset.pre];
    f('Name').value = p.name; f('Kind').value = p.kind; f('Every').value = p.every; f('Qty').value = p.qty; f('Unit').value = p.unit; f('Notes').value = p.notes || '';
    $$('[data-pre]', body).forEach(x => x.classList.toggle('on', x === b)); };
  f('Back').onclick = openRotate;
  f('Save').onclick = async () => {
    const name = f('Name').value.trim(); if (!name) { f('Name').focus(); return S.toast('Give it a name first'); }
    Object.assign(r, { name, kind: f('Kind').value, every: +f('Every').value, qty: f('Qty').value === '' ? '' : +f('Qty').value, unit: f('Unit').value,
      last: f('Last').value || '', loc: f('Loc').value.trim(), notes: f('Notes').value.trim() });
    if (!r.last) delete r.last;
    await putRot(r);
    S.toast(isNew ? 'Added ✿' : 'Saved ✿'); openRotate();
  };
  if (!isNew) f('Del').onclick = async () => { if (!confirm(`Remove ${r.name}?`)) return; await editRot(a => a.filter(x => x.id !== r.id)); S.toast('Removed'); openRotate(); };
}

/* ═════════════════ Siri Shortcuts ═════════════════
   A shortcut opens a link like …/SF-FS/?do=use&q=black%20beans and the app does the rest.
   do = use | add | find | scan | list | check | rotate | soon */
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2 };
const FILLER = new Set(('i we just used took out put away add added do have how many much any is are there left our the some of please ' +
  'a an one two three four five six seven eight nine ten couple more from food storage').split(' '));
function parseSpoken(text) {
  const w = S.fold(text).split(' ').filter(Boolean);
  let qty = 1;
  const unitWords = new Set(S.UNITS.flatMap(u => u).flatMap(u => S.fold(u).split(' ')));
  for (const x of w) { if (/^\d+$/.test(x)) { qty = +x; break; } if (NUMW[x] && x !== 'a' && x !== 'an') { qty = NUMW[x]; break; } }
  const rest = w.filter(x => !FILLER.has(x) && !/^\d+$/.test(x) && !unitWords.has(x));
  return { qty: Math.max(1, Math.min(99, qty)), q: rest.join(' ') };
}
function findSpoken(q) {
  if (!q) return [];
  const all = [...DB.items.values()];
  let hits = all.filter(i => S.matches(i, q));
  if (!hits.length) hits = S.guessItems({ name: q }, 6).map(g => g.it);
  return hits;
}
function pickSheet(title, hits, go) {
  const body = S.openSheet(`<h2>${esc(title)}</h2><p class="sub">Which one?</p>
    <div class="ptiles">${hits.slice(0, 12).map(i => `<button class="ptile" data-pick="${esc(i.id)}">${S.pic(i)}<span>${esc(i.name)}</span><small>${S.qtyOf(i)} on hand</small></button>`).join('')}</div>`);
  body.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) go(b.dataset.pick); };
}
function runLink(p) {
  const act = p.get('do'); if (!act) return;
  const { qty, q } = parseSpoken(p.get('q') || '');
  history.replaceState(null, '', location.pathname);   // so a reload doesn't do it again
  if (act === 'scan') return S.openScanner();
  if (act === 'list') return S.openShop();
  if (act === 'check') return openCheck();
  if (act === 'rotate') return openRotate();
  if (act === 'soon') return openUseSoon();
  const hits = findSpoken(q);
  if (act === 'use') {
    const have = hits.filter(i => S.qtyOf(i) > 0);
    if (have.length === 1) return S.openTakeOut(have[0].id);
    if (have.length > 1) return pickSheet(`Using ${q}`, have, id => S.openTakeOut(id));
    S.openUsePicker(); const inp = $('#upQ'); if (inp) { inp.value = q; inp.dispatchEvent(new Event('input')); }
    return S.toast(q ? `Couldn't find "${q}". Pick it from the list` : 'What did you use?');
  }
  if (act === 'add') {
    if (hits.length === 1) return S.openPutAway(hits[0].id, qty);
    if (hits.length > 1) return pickSheet(`Putting away ${q}`, hits, id => S.openPutAway(id, qty));
    S.toast(q ? `Couldn't find "${q}". Scan it instead` : 'Scan what you\'re putting away'); return S.openScanner();
  }
  if (act === 'find') {
    if (hits.length === 1) return S.openItem(hits[0].id);
    S.setQuery(q); return S.toast(hits.length ? `${hits.length} matches for "${q}"` : `Nothing called "${q}"`);
  }
}
// wait until the items have loaded (and the opening animation is done), then act on the link
(function waitForData() {
  const p = new URLSearchParams(location.search); if (!p.get('do')) return;
  const t0 = Date.now();
  const tick = () => {
    const splashUp = !!document.getElementById('splash');   // the opening removes itself when it's done
    if ((DB.items.size && !splashUp) || Date.now() - t0 > 12000) return runLink(p);
    setTimeout(tick, 250);
  };
  setTimeout(tick, 400);
})();

const SIRI = [
  { name: 'Used food', say: 'Hey Siri, used food', then: 'Siri asks what you used; say "black beans" and it opens Taking one out for it.', act: 'use', talk: true },
  { name: 'Put food away', say: 'Hey Siri, put food away', then: 'Say what it is ("two cans of peaches") and it opens Putting it away with the count filled in.', act: 'add', talk: true },
  { name: 'Do we have', say: 'Hey Siri, do we have', then: 'Say "cream of chicken" and it opens that item so you can see how many.', act: 'find', talk: true },
  { name: 'Scan food', say: 'Hey Siri, scan food', then: 'Opens straight to the barcode scanner.', act: 'scan' },
  { name: 'Food shopping list', say: 'Hey Siri, food shopping list', then: 'Opens the shopping list.', act: 'list' }
];
function openSiri() {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  const link = s => `${base}?do=${s.act}${s.talk ? '&q=' : ''}`;
  const body = S.openSheet(`<h2>Siri Shortcuts</h2>
    <p class="sub">Talk to the app with Siri. Each one is a little shortcut you make once in Apple's Shortcuts app; its name is what you say.</p>
    <p class="note"><b>One-time setup:</b> shortcuts open the app in Safari (not the home-screen icon), so open ${esc(base)} in Safari once and sign in from Settings → Sync. It stays signed in after that.</p>
    ${SIRI.map((s, i) => `<div class="siri">
      <div class="siri-h"><b>"${esc(s.say)}"</b><small>${esc(s.then)}</small></div>
      <ol>${s.talk ? `<li>Open <b>Shortcuts</b>, tap <b>+</b>.</li>
        <li>Add the action <b>Dictate Text</b>.</li>
        <li>Add <b>URL Encode</b> (it uses the Dictated Text on its own).</li>
        <li>Add <b>Text</b>. Tap <b>Copy link</b> below, paste it in, then at the very end tap the variable bar and pick <b>URL Encoded Text</b>.</li>
        <li>Add <b>Open URLs</b>.</li>
        <li>Rename the shortcut <b>${esc(s.name)}</b>.</li>`
      : `<li>Open <b>Shortcuts</b>, tap <b>+</b>.</li><li>Add <b>Open URLs</b>, tap <b>Copy link</b> below and paste it in as the URL.</li><li>Rename the shortcut <b>${esc(s.name)}</b>.</li>`}</ol>
      <div class="siri-l"><code>${esc(link(s))}</code><button class="link" data-copy="${i}">Copy link</button></div></div>`).join('')}
    <p class="note" style="margin-top:14px">Tip: "Scan food" also works great on the iPhone Action button, or on Back Tap (Settings → Accessibility → Touch → Back Tap → pick the shortcut).</p>`, null, 'big');
  body.addEventListener('click', async e => { const b = e.target.closest('[data-copy]'); if (!b) return;
    const t = link(SIRI[b.dataset.copy]);
    try { await navigator.clipboard.writeText(t); S.toast('Link copied ✿'); }
    catch { const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); getSelection().removeAllRanges(); getSelection().addRange(r); S.toast('Press Copy on the highlighted link'); } });
}

Object.assign(S, { openCheck, openUseSoon, openRotate, openSiri, rstate });
export { openCheck, openUseSoon, openRotate, openSiri };
