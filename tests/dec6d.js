// Dec 6 (d/e): the login page (faces kept; shown once the current picture is known), the calendar header (no profile picture, glass name
// drop-down), the calendar showing the Shift Schedule for everyone (also OFF / PTO / Absent; a manager sets his own in Calendar ›
// Settings), the Vendor Manager role (no cases), the Shift Schedule without the day pop-up / OT details, Add New Case for everyone,
// and Inter with one text size (headers and sub-headers keep theirs).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  let r;
  // ---------- login page (Dec 6 e: the face picture stays; it shows once the current setting is known) ----------
  r = await p.evaluate(() => { const L = document.getElementById('landing');
    return { on: L.classList.contains('on'), ready: L.classList.contains('lp-ready'), faces: /^data:image\/webp/.test(document.getElementById('landing-img').src), seats: document.querySelectorAll('#l-hs .hs').length, pick: !!document.getElementById('l-pick') }; });
  ok(r.on && r.ready && r.faces && r.seats === 15 && !r.pick, 'the login page shows the IVM•LOGIC team picture with its 15 faces (local mode shows it at once) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6e_login.png' });
  await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '17:00', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' }); STAFF = [ag('Karen Sabile'), ag('Mark Reyes')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; ME = { role: 'agent', name: 'Mark Reyes' }; applyMe(); document.getElementById('landing').classList.remove('on'); try { hideWelcome() } catch (e) {} render(); });

  // ---------- Add New Case: everyone (live mode, not a manager, not IM POC) ----------
  r = await p.evaluate(() => { const d0 = DBON; DBON = true; ME = { role: 'agent', name: 'Mark Reyes' }; ME.coord = false; applyMe(); render(); const lead = isLead(), btn = document.getElementById('add-btn'), vis = !!btn && !btn.classList.contains('hidden') && btn.offsetParent !== null; btn.click(); const card = [...document.querySelectorAll('#task-pick .tpick')].find(x => /IM Task/.test(x.textContent)), dis = !card || card.disabled, hint = /added by a manager or the IM POC/.test(document.getElementById('task-pick').innerText); card.click(); const form = !document.getElementById('add-modal').classList.contains('hidden') && !!document.getElementById('add-id'); hide('add-modal'); DBON = d0; return { lead, vis, dis, hint, form }; });
  ok(!r.lead && r.vis && !r.dis && !r.hint && r.form, 'Add New Case: an agent who is not IM POC sees + Add Task, can pick IM Task and gets the Add Case form ' + JSON.stringify(r));

  // ---------- Vendor Manager (Shift Schedule role): no cases ----------
  r = await p.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; const ag = (n, rl) => ({ name: n, role: rl || 'Incident Manager', start: '00:00', end: '23:30', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Mark Reyes'), ag('Vince Lopez')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); render(); openSettings(); setTabTo('shift');
    const row = [...document.querySelectorAll('#settings tbody tr')].find(t => t.querySelector('input') && t.querySelector('input').value === 'Vince Lopez'), sel = row.querySelector('select'), opts = [...sel.options].map(o => o.text); sel.value = 'Vendor Manager'; sel.dispatchEvent(new Event('change'));
    const v = STAFF.find(x => x.name === 'Vince Lopez'), now = simNow(), row2 = [...document.querySelectorAll('#settings tbody tr')].find(t => t.querySelector('input') && t.querySelector('input').value === 'Vince Lopez');
    CASES.length = 0; seed(); const owners = [...new Set(CASES.map(c => c.owner))], cov = Array.from({ length: 12 }, () => coverFor(now, null, null, true));
    return { opts, role: v.role, sel: row2.querySelector('select').value, mgr: isMgr(v), pool: pool().some(x => x.name === 'Vince Lopez'), online: onlineAgents(now).some(x => x.name === 'Vince Lopez'), cov: cov.includes('Vince Lopez'), owners, team: teamOf('Vince Lopez'), cases: row2.children[row2.children.length - 2].textContent.trim() }; });
  ok(JSON.stringify(r.opts) === '["Incident Manager","IM Manager","Vendor Manager"]' && r.role === 'Vendor Manager' && r.sel === 'Vendor Manager', 'the Shift Schedule role list has Vendor Manager, and it is saved ' + JSON.stringify(r));
  ok(!r.pool && !r.online && !r.cov && !r.owners.includes('Vince Lopez') && r.owners.length >= 2 && r.cases === '—' && r.team === 'vm' && !r.mgr, 'a Vendor Manager gets no cases (not in the round robin or hand-overs; Cases shows —) and has no manager rights ' + JSON.stringify(r));

  // ---------- Shift Schedule: no day pop-up, no OT details ----------
  r = await p.evaluate(() => { const k = dkey(wall(simNow())), i = STAFF.findIndex(x => x.name === 'Karen Sabile'); OTS = [{ id: 'o1', n: 'Karen Sabile', s: calMs(k, '23:00'), e: calMs(k, '23:30'), mins: 30, reason: 'Backlog', by: 'Jeff Bote', at: Date.now() }]; setTabTo('shift');
    const inp = document.querySelector(`#settings input.sch-c[onchange="sSetD(${i},'${k}',this.value)"]`); inp.click(); const pop = !!document.getElementById('ot-modal') && !document.getElementById('ot-modal').classList.contains('hidden');
    inp.value = 'PTO'; inp.dispatchEvent(new Event('change')); const v = STAFF[i].msch && STAFF[i].msch[k];
    return { pop, v, details: document.querySelectorAll('#settings .ot-mk,#settings [data-ot],#settings [onclick^="otOpen"]').length, tip: !!document.getElementById('ot-tip'), help: /day schedule, OT and log-ins are in the 📅 Calendar/.test(document.getElementById('settings').innerText) }; });
  ok(!r.pop && r.v === 'PTO' && r.details === 0 && !r.tip && r.help, 'Shift Schedule: clicking a day opens no pop-up (a manager types the shift); no OT marker or OT details on hover ' + JSON.stringify(r));
  r = await p.evaluate(() => { ME = { role: 'agent', name: 'Mark Reyes' }; applyMe(); setTabTo('shift'); const out = { inputs: document.querySelectorAll('#settings input.sch-c').length, cells: document.querySelectorAll('#settings div.sch-c').length, click: document.querySelectorAll('#settings div.sch-c[onclick]').length }; ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); closeSettings(); return out; });
  ok(r.inputs === 0 && r.cells > 0 && r.click === 0, '…and for an agent the days are view only, with nothing to click ' + JSON.stringify(r));

  // ---------- Calendar: the Shift Schedule for everyone (shift, OFF, PTO, Absent) ----------
  const k = await p.evaluate(() => calTodayK());
  r = await p.evaluate(k => { const p0 = STAFF.find(x => x.name === 'Karen Sabile'), vals = ['06:00-14:00', '14:00-23:00', 'PTO', 'OFF', '20:00-05:00', 'Absent', '09:00-18:00']; p0.msch = {}; vals.forEach((v, i) => p0.msch[calAddK(k, i)] = v);
    CAL = []; CPREF.app = false; calOpen(k, 'Karen Sabile'); calSec('cal'); calView('week'); const a = calWkStart(calD(k)), want = {}; vals.forEach((v, i) => want[calAddK(k, i)] = v);
    const hd = [...document.querySelectorAll('#cal-modal .cv-gh .cv-sv')].map(x => [x.className.replace(/cv-sh|cv-sv|mc-shx/g, '').trim(), x.textContent]);
    const cols = [...document.querySelectorAll('#cal-modal .cv-col[data-k]')].map(c => [c.getAttribute('data-k'), c.classList.contains('rest')]);
    return { hd, cols, want, av: document.querySelectorAll('#cal-modal .mc-av').length }; }, k);
  const cls = { '06:00-14:00': ['am', '06:00–14:00'], '14:00-23:00': ['pm', '14:00–23:00'], 'PTO': ['pto', 'PTO'], 'OFF': ['off', 'OFF'], '20:00-05:00': ['nt', '20:00–05:00'], 'Absent': ['abs', 'Absent'], '09:00-18:00': ['am', '09:00–18:00'] };
  const wk = r.cols.map(([dk], i) => [dk, r.hd[i]]).filter(([dk]) => r.want[dk]);
  ok(wk.length >= 1 && wk.every(([dk, h]) => h && JSON.stringify(h) === JSON.stringify(cls[r.want[dk]])), 'Weekly: each day shows its Shift Schedule entry, coloured like the schedule (shift / OFF / PTO / Absent) ' + JSON.stringify(wk));
  ok(r.cols.filter(([dk]) => r.want[dk]).every(([dk, rest]) => rest === /^(OFF|PTO|Absent)$/.test(r.want[dk])), '…and days off (OFF / PTO / Absent) are shaded ' + JSON.stringify(r.cols));
  ok(r.av === 0, 'the profile picture beside Home is gone ' + r.av);
  await p.screenshot({ path: SH + '/d6d_week.png' });
  r = await p.evaluate(k => { calView('month'); const m = {}; document.querySelectorAll('#cal-modal .cv-d[data-k]').forEach(d => { const s = d.querySelector('.cv-sv'); m[d.getAttribute('data-k')] = [s && s.textContent, d.classList.contains('rest')] }); calView('agenda'); const ag = [...document.querySelectorAll('#cal-modal .cv-agh .cv-sv')].map(x => x.textContent); calView('day'); const dy = (document.querySelector('#cal-modal .cv-hd .cv-sv') || {}).textContent; return { m: [0, 2, 3, 5].map(i => m[calAddK(k, i)]), ag, dy }; }, k);
  ok(JSON.stringify(r.m) === JSON.stringify([['06:00–14:00', false], ['PTO', true], ['OFF', true], ['Absent', true]]) && JSON.stringify(r.ag) === JSON.stringify(['06:00–14:00', '14:00–23:00', 'PTO', 'OFF', '20:00–05:00', 'Absent', '09:00–18:00']) && r.dy === '06:00–14:00', 'Monthly, Agenda and Daily show the same entries ' + JSON.stringify(r));
  await p.evaluate(() => calView('month')); await p.screenshot({ path: SH + '/d6d_month.png' });
  r = await p.evaluate(k => { const p0 = STAFF.find(x => x.name === 'Mark Reyes'); p0.msch = Object.assign({}, p0.msch, { [k]: 'OFF' }); calWho('Mark Reyes'); calView('day'); return (document.querySelector('#cal-modal .cv-hd .cv-sv') || {}).textContent; }, k);
  ok(r === 'OFF', 'a manager looking at someone else\'s calendar sees that person\'s schedule (OFF too) ' + JSON.stringify(r));
  // a manager not on the Shift Schedule sets his own in Calendar › Settings, and his calendar follows it
  r = await p.evaluate(k => { calWho('Jeff Bote'); calSec('set'); const d = calD(k).getDay(), e = document.querySelector(`#cal-modal .ms-in[data-d="${d}"]`); if (!e) return null; e.value = 'PTO'; calMySchedSave(STAFF.findIndex(x => x.name === 'Jeff Bote')); calSec('cal'); calView('day'); return (document.querySelector('#cal-modal .cv-hd .cv-sv') || {}).textContent; }, k);
  ok(r === 'PTO', 'a manager sets his own schedule in Calendar › Settings and his calendar shows it ' + JSON.stringify(r));

  // ---------- glass name drop-down ----------
  r = await p.evaluate(() => { calView('week'); const sel = document.querySelector('#cal-modal select[title="Whose calendar"]'), btn = document.querySelector('#cal-modal .cv-whob'), cs = getComputedStyle(btn); return { sel: !!sel, btn: !!btn, glass: /blur/.test(cs.backdropFilter || cs.webkitBackdropFilter || ''), name: btn.innerText.trim() }; });
  ok(!r.sel && r.btn && r.glass && /Jeff Bote/.test(r.name), 'the name drop-down is a glass button (frosted, see-through) ' + JSON.stringify(r));
  await p.locator('#cal-modal .cv-whob').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const m = document.querySelector('#cal-modal .cv-whom'), cs = m && getComputedStyle(m); return { open: !!m, glass: !!cs && /blur/.test(cs.backdropFilter || cs.webkitBackdropFilter || ''), names: [...document.querySelectorAll('#cal-modal .cv-whoi')].map(x => x.getAttribute('data-n')) }; });
  ok(r.open && r.glass && r.names.includes('Karen Sabile') && r.names.includes('Vince Lopez'), 'clicking it opens a glass list of names ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6d_who.png' });
  await p.locator('#cal-modal .cv-whoi[data-n="Karen Sabile"]').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => ({ who: CV.who, open: !!document.querySelector('#cal-modal .cv-whom'), name: document.querySelector('#cal-modal .cv-whob').innerText.trim() }));
  ok(r.who === 'Karen Sabile' && !r.open && /Karen Sabile/.test(r.name), 'picking a name shows that calendar and closes the list ' + JSON.stringify(r));
  await p.locator('#cal-modal .cv-whob').click(); await p.waitForTimeout(100); await p.mouse.click(700, 600); await p.waitForTimeout(150);
  ok(await p.evaluate(() => !document.querySelector('#cal-modal .cv-whom')), 'a click outside closes the list');

  // ---------- Inter (default) and one text size; the font picker (more fonts); the calendar keeps Inter and its cursive lines ----------
  r = await p.evaluate(() => { const f = e => e ? getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim() : null, z = e => e ? getComputedStyle(e).fontSize : null;
    const els = { body: document.body, button: document.querySelector('#cal-modal .mc-nav button'), input: document.getElementById('mc-q'), chip: document.querySelector('#cal-modal .cv-sv') };
    const fam = Object.fromEntries(Object.entries(els).map(([k, e]) => [k, f(e)])), script = f(document.querySelector('#cal-modal .mc-script'));
    calClose(); render(); const small = ['#cases-scroll td', '#agent-list', '#settings-btn', '.text-xs', '[class*="text-\\[10px\\]"]', '[class*="text-\\[11px\\]"]', '.text-sm'].map(q => [...document.querySelectorAll(q)].find(e => e.offsetParent !== null && !e.closest('h1,h2,h3'))).filter(Boolean).map(z);
    const heads = [...document.querySelectorAll('h1,h2')].filter(e => e.offsetParent !== null).map(z);
    return { fam, script, small, heads, fs: getComputedStyle(document.documentElement).getPropertyValue('--fs').trim() }; });
  ok(Object.values(r.fam).every(x => x === 'Inter'), 'Inter by default (body, buttons, inputs, chips) ' + JSON.stringify(r.fam));
  ok(r.script === 'Segoe Script', 'the calendar\'s cursive line (bottom left) keeps its own cursive font ' + JSON.stringify(r.script));
  ok(r.fs === '12px' && r.small.length >= 3 && r.small.every(x => x === '12px') && r.heads.length && r.heads.every(x => x === '15px'), 'one text size for the text (12 px since Dec 7 c); every header the same, bigger size (15 px) ' + JSON.stringify(r));
  r = await p.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); openSettings(); setTabTo('theme'); const sel = document.getElementById('th-font'), groups = sel ? [...sel.querySelectorAll('optgroup')].map(g => g.label + ':' + g.children.length) : [], opts = sel ? [...sel.options].map(o => o.value) : [];
    thFont('pacifico'); const body = getComputedStyle(document.body).fontFamily, link = !!document.querySelector('link[href*="family=Pacifico"]');
    thSize(120); const fs = getComputedStyle(document.documentElement).getPropertyValue('--fs').trim(), sz = getComputedStyle(document.querySelector('.text-xs')).fontSize; thSave();
    calOpen(calTodayK(), 'Jeff Bote'); calSec('cal'); calView('week'); const cal = getComputedStyle(document.querySelector('#cal-modal .mc-nav button')).fontFamily, script = getComputedStyle(document.querySelector('#cal-modal .mc-script')).fontFamily; calSec('set'); const foot = getComputedStyle(document.querySelector('#cal-modal .mc-quote .sc')).fontFamily; calClose();
    const saved = (THEME_U || {}).font; openSettings(); setTabTo('theme'); const kept = document.getElementById('th-font').value; thFont('inter'); thSize(100); thSave(); closeSettings();
    return { groups, n: opts.length, cur: opts.includes('caveat') && opts.includes('dancing') && opts.includes('comic') && opts.includes('inter'), body, link, fs, sz, cal, script, foot, saved, kept }; });
  ok(JSON.stringify(r.groups.map(g => g.split(':')[0])) === '["Clean","Classic","Fun","Cursive & handwritten"]' && r.n >= 20 && r.cur, 'Theme: the font picker is back, with clean, classic, fun and cursive / handwritten fonts ' + JSON.stringify(r.groups));
  ok(/Pacifico/.test(r.body) && r.link && r.saved === 'pacifico' && r.kept === 'pacifico' && r.fs === '14.4px' && r.sz === '14.4px', 'picking a font applies it to the app (its Google font is loaded) and it is saved; the size slider still scales the text ' + JSON.stringify(r));
  ok(/^Inter/.test(r.cal) && /Segoe Script/.test(r.script) && /Segoe Script/.test(r.foot), 'the calendar keeps Inter, and its cursive lines (bottom left, footer) keep their cursive font ' + JSON.stringify({ cal: r.cal, script: r.script, foot: r.foot }));
  // ---------- welcome page wallpaper ----------
  r = await p.evaluate(async () => { openSettings(); setTabTo('theme'); const has = !!document.querySelector('#settings [onclick*="th-wimg"]'); const c = document.createElement('canvas'); c.width = 400; c.height = 250; const g = c.getContext('2d'); g.fillStyle = '#7c3aed'; g.fillRect(0, 0, 400, 250); const bl = await new Promise(r => c.toBlob(r, 'image/png')); thWelImg(new File([bl], 'w.png', { type: 'image/png' })); await new Promise(r => setTimeout(r, 600)); const prev = !!document.getElementById('th-wimg-p'); thSave(); const saved = !!(THEME_U || {}).wimg; closeSettings(); showWelcome(); const bg = document.getElementById('welcome').style.backgroundImage; hideWelcome(true);
    openSettings(); setTabTo('theme'); thWelRemove(); thSave(); closeSettings(); showWelcome(); const bg2 = document.getElementById('welcome').style.backgroundImage; hideWelcome(true); return { has, prev, saved, wall: /data:image\/jpeg/.test(bg), back: !/data:image\/jpeg/.test(bg2) }; });
  ok(r.has && r.prev && r.saved && r.wall && r.back, 'Theme › Welcome page wallpaper: upload, preview, save; the welcome page uses it; Remove goes back to the theme background ' + JSON.stringify(r));
  // ---------- Calendar › Settings: the same header (Home, name drop-down), no view switch ----------
  r = await p.evaluate(() => { calOpen(calTodayK(), 'Jeff Bote'); calSec('set'); const m = document.getElementById('cal-modal'), out = { home: !!m.querySelector('.cv-top .cv-home'), who: !!m.querySelector('.cv-top .cv-whob'), title: (m.querySelector('.cv-top h1') || {}).textContent, seg: !!m.querySelector('.mc-seg,.mc-date'), views: [...m.querySelectorAll('button')].filter(b => /^(Month|Week|Day|Agenda)$/.test(b.textContent.trim())).length, dup: m.querySelectorAll('.mc-main h2').length, foot: !!m.querySelector('.mc-quote .sc') }; return out; });
  ok(r.home && r.who && r.title === 'Settings' && !r.seg && r.views === 0 && r.dup === 0 && r.foot, 'Calendar › Settings has the same header as the other pages (Home, name drop-down), no Month / Week / Day / Agenda switch ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6e_cal_settings.png' });
  await p.evaluate(() => calClose());

  ok(!errs.filter(e => !/Failed to load resource|net::/.test(e)).length, 'no browser errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log('RESULT: ' + (fails ? 'FAIL (' + fails + ')' : 'PASS')); process.exit(fails ? 1 : 0);
})();
