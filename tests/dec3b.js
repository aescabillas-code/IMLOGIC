// Dec 3 (b): case table tabs, IM Task pop-up, Admin Task durations / recurring, OT plotting with real clicks (Plot OT and
// Save OT visible), OT type (pre-shift / post-shift / far from shift), OT in the round robin, pre-shift OT log-in.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { ['iml_tasks', 'iml_ot', 'iml_ctab'].forEach(k => localStorage.removeItem(k));
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    // Karen on shift now; Haina's shift is far away (starts in 8 h)
    STAFF = [ag('Karen Sabile', -60, 420), ag('Haina Azuela', 480, 960), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; CASES.length = 0; TASKS = []; OTS = []; render(); });

  // ---------- IM Task: form closes, pop-up says who has it (Aruba and Juniper) ----------
  for (const [ty, id] of [['foundation', 'SF-90001'], ['juniper', 'JN-90002']]) {
    await p.evaluate(([ty, id]) => { openAdd(); taskPickGo('im'); addType(ty); document.getElementById('add-id').value = id; const t = document.getElementById('add-task'); if (t) t.value = 'T-1'; document.getElementById('add-recv').value = toLI(Date.now() - 60000); }, [ty, id]);
    await p.locator('#add-modal button:has-text("Add")').last().click().catch(() => p.evaluate(() => addCase()));
    await p.waitForTimeout(300);
    const r = await p.evaluate(id => ({ add: document.getElementById('add-modal').classList.contains('hidden'), caseOpen: !document.getElementById('case-modal').classList.contains('hidden'), pop: !!document.getElementById('asg-pop') && !document.getElementById('asg-pop').classList.contains('hidden'), who: (document.getElementById('asg-who') || {}).textContent, txt: (document.getElementById('asg-card') || {}).innerText || '', owner: (getCase(id) || {}).owner }), id);
    ok(r.add && !r.caseOpen && r.pop && r.who === r.owner && r.owner === 'Karen Sabile' && r.txt.includes(id), `${ty === 'juniper' ? 'Juniper' : 'Aruba'} IM Task: the form closes once added and a pop-up shows who it was assigned to ` + JSON.stringify(r));
    if (ty === 'juniper') await p.screenshot({ path: SH + '/u1_assigned_popup.png' });
    await p.evaluate(() => hide('asg-pop'));
  }

  // ---------- tabs ----------
  let r = await p.evaluate(() => { caseTab('cases'); const n0 = document.querySelectorAll('#rows tr').length; caseTab('admin'); const pane = document.getElementById('task-pane'); return { n0, pane: pane.offsetParent !== null, hidden: document.getElementById('cases-scroll').offsetParent === null, transfer: document.getElementById('sel-btn').offsetParent === null }; });
  ok(r.n0 >= 2 && r.pane && r.hidden && r.transfer, 'the Admin Tasks tab replaces the case rows (and the Transfer button) with the task list ' + JSON.stringify(r));

  // ---------- Admin Task durations ----------
  r = await p.evaluate(() => { const res = {};
    for (const [u, nn, rf] of [['h', 3], ['d', 2], ['w', 1], ['m', 1], ['r', 1.5, 'd']]) { taskNew('admin'); tset('name', 'Dur ' + u); tset('du', u); tset('dn', nn); if (rf) tset('rf', rf); res[u] = { label: admDur(tCur()), pts: taskPtsOnce(tCur()) }; taskClose(); }
    taskNew('admin'); const btns = [...document.querySelectorAll('#task-card .tk-du')].map(b => b.innerText.trim()); taskClose(); res.btns = btns; return res; });
  ok(r.btns.join('|') === 'Hours|Days|Weeks|Months|🔁 Recurring', 'Admin Task duration can be hours, days, weeks, months or recurring ' + JSON.stringify(r.btns));
  ok(r.h.label === '3 hours' && r.h.pts === 3 && r.d.label === '2 days' && r.d.pts === 8 && r.w.label === '1 week' && r.w.pts === 15 && r.m.label === '1 month' && r.m.pts === 50 && /Recurring · Daily · 1.5 hours each/.test(r.r.label) && r.r.pts === 1.5, 'each unit has its points (hour 1, day 4, week 15, month 50; recurring: per time) ' + JSON.stringify(r));
  // recurring: completes for the period, starts fresh next period, counts each time
  r = await p.evaluate(() => { taskNew('admin'); tset('name', 'Daily report'); tset('owner', 'Karen Sabile'); tset('du', 'r'); tset('dn', 1); tset('rf', 'd'); taskCreate(); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('Pull numbers'); add('Send'); const t = TASKS[0]; t.subs.forEach(x => subTick(x.id, true));
    const a = { occ: t.occ.length, st: t.st, pct: taskProg(t).pct, pts: taskPts(t) };
    const saved = SIM_OFFSET; SIM_OFFSET += 864e5; const b2 = { pct: taskProg(t).pct, ticked: t.subs.filter(x => subDone(t, x)).length };
    t.subs.forEach(x => subTick(x.id, true)); const c = { occ: t.occ.length, pts: taskPts(t) }; SIM_OFFSET = saved; const shot = taskDraw(); return { a, b: b2, c }; });
  ok(r.a.occ === 1 && r.a.st !== 'done' && r.a.pct === 100 && r.a.pts === 1 && r.b.pct === 0 && r.b.ticked === 0 && r.c.occ === 2 && r.c.pts === 2, 'recurring Admin Task: done for today when all subtasks are ticked, fresh the next day, counts each time ' + JSON.stringify(r));
  await p.evaluate(() => { taskClose(); taskNew('admin'); tset('name', 'Weekly backlog review'); tset('owner', 'Karen Sabile'); tset('du', 'r'); tset('dn', 2); tset('rf', 'w'); taskCreate(); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('Export the open cases'); add('Review aged cases with the team'); add('Send the summary'); subTick(TASKS[0].subs[0].id, true); taskDraw(); });
  await p.screenshot({ path: SH + '/u2_recurring.png' });
  await p.evaluate(() => { taskClose(); caseTab('admin'); TVIEW.f = 'all'; taskStrip(); window.scrollTo(0, 0); const s = document.getElementById('case-tabs'); if (s) s.scrollIntoView({ block: 'start' }); });
  await p.screenshot({ path: SH + '/u6_tabs_admin.png' });
  await p.evaluate(() => caseTab('cases'));

  // ---------- OT: real clicks; Plot OT and Save OT are visible ----------
  await p.evaluate(() => { openSettings(); setTabTo('shift'); }); await p.waitForTimeout(300);
  const k = await p.evaluate(() => dkey(wall(simNow())));
  // Dec 6 (d): a tile on the Shift Schedule opens no pop-up (a manager types the shift in it); the day schedule is in the Calendar (✎ Edit shift)
  r = await p.evaluate(k => { const t = document.querySelector(`#settings input.sch-c[onchange="sSetD(1,'${k}',this.value)"]`); if (t) t.click(); return { input: !!t, pop: !!document.getElementById('ot-modal') && !document.getElementById('ot-modal').classList.contains('hidden'), btn: document.querySelectorAll('#settings button.sch-tile,#settings [onclick^="otOpen"]').length }; }, k);
  ok(r.input && !r.pop && r.btn === 0, 'Dec 6 (d): clicking a day on the Shift Schedule opens no pop-up (the tile is a box to type the shift) ' + JSON.stringify(r));
  await p.evaluate(k => { closeSettings(); calOpen(k, STAFF[1].name); calSec('cal'); calView('day'); }, k); await p.waitForTimeout(200);
  await p.locator('#cal-modal .cv-she').click();
  await p.waitForTimeout(250);
  // Haina: shift starts in 8 h → a tile 30 min before her shift is pre-shift, right now is far from shift
  const plan = await p.evaluate(() => { const n = minOf(simNow()), st = ((n + 480) % 1440), pre = (st - 30 + 1440) % 1440, far = (Math.floor(n / 30) * 30 + 60) % 1440; return { pre: pre - pre % 30, far }; });
  // Dec 3 (g): the day pop-up only shows OT; it is plotted from the calendar (button in the pop-up), with real clicks
  r = await p.evaluate(() => ({ tog: document.querySelectorAll('#ot-card button[onclick^="otTog"]').length, b: [...document.querySelectorAll('#ot-card button')].map(x => x.textContent.trim()).filter(x => /Plot OT/.test(x)) }));
  ok(r.tog === 0 && r.b.length === 1 && /Calendar/.test(r.b[0]), 'the day schedule (from the Calendar) is view only for OT, with a visible "Plot OT in the Calendar" button ' + JSON.stringify(r));
  await p.locator('#ot-card button:has-text("Plot OT in the Calendar")').click(); await p.waitForTimeout(250);
  const T = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  r = await p.evaluate(() => ({ cal: !document.getElementById('cal-modal').classList.contains('hidden'), form: !!document.getElementById('cio-t1'), who: (document.getElementById('cio-n') || {}).value }));
  ok(r.cal && r.form && r.who === 'Haina Azuela', 'it opens the calendar on the OT form for that person ' + JSON.stringify(r));
  await p.fill('#cio-t1', T(plan.pre)); await p.fill('#cio-t2', T(plan.pre + 30)); await p.locator('#cio-t2').dispatchEvent('change'); await p.waitForTimeout(100);
  r = await p.evaluate(() => { const s = [...document.querySelectorAll('#cal-item button')].find(x => /Save OT/.test(x.textContent)), cs = s && getComputedStyle(s); return { bg: cs && cs.backgroundColor, col: cs && cs.color, kinds: [...document.querySelectorAll('#cal-item .ot-kind')].map(x => x.textContent) }; });
  ok(r.bg === 'rgb(109, 40, 217)' && r.col === 'rgb(255, 255, 255)', 'the Save OT button is visible (purple, white text) ' + JSON.stringify(r));
  ok(r.kinds.length === 1 && /Pre-shift/.test(r.kinds[0]), 'the OT form shows the OT type (30 min right before the shift is pre-shift) ' + JSON.stringify(r.kinds));
  await p.locator('#cal-item button.ef-q:has-text("Backlog")').click();
  await p.screenshot({ path: SH + '/u3_ot_reason.png' });
  await p.locator('#cal-item button:has-text("Save OT")').click(); await p.waitForTimeout(300);
  await p.evaluate(k => calOtNew('Haina Azuela', k), k); await p.waitForTimeout(100);
  await p.fill('#cio-t1', T(plan.far)); await p.fill('#cio-t2', T(plan.far + 30)); await p.locator('#cio-t2').dispatchEvent('change');
  await p.locator('#cio-reason').fill('Escalation coverage'); await p.locator('#cal-item button:has-text("Save OT")').click(); await p.waitForTimeout(300);
  await p.evaluate(k => { calClose(); otOpen(1, k); }, k); await p.waitForTimeout(150);
  r = await p.evaluate(() => ({ ots: OTS.map(o => [o.n, o.kind, o.mins, o.reason]), labels: [...document.querySelectorAll('#ot-card .ot-on b')].map(x => x.textContent) }));
  ok(r.ots.length === 2 && r.ots.some(o => o[1] === 'pre' && o[3] === 'Backlog') && r.ots.some(o => /^(pre|post)$/.test(o[1]) && o[3] === 'Escalation coverage'), 'plotting from the calendar with a reason saves the OT, each with its type ' + JSON.stringify(r.ots));
  ok(r.labels.length >= 2 && r.labels.every(x => /^(PRE|POST)$/.test(x)), 'the Shift Schedule day pop-up shows the plotted tiles labelled PRE / POST (no FAR) ' + JSON.stringify(r.labels));
  await p.screenshot({ path: SH + '/u4_ot_day.png' });
  await p.evaluate(() => otClose()); await p.waitForTimeout(150);
  // Dec 6 (d): the Shift Schedule shows no OT details (no marker, no hover box); the OT is in the Calendar
  r = await p.evaluate(k => { openSettings(); setTabTo('shift'); const own = !!document.querySelector('#settings .ot-mk,#settings [data-ot]'); closeSettings(); calOpen(k, 'Haina Azuela'); calSec('cal'); calView('day'); const t = document.querySelector('#cal-modal .mc-main').innerText; return { own, cal: /Backlog/.test(t) && /Escalation coverage/.test(t) }; }, k);
  ok(!r.own && r.cal, 'Dec 6 (d): no OT details on the Shift Schedule; the plotted OT (with its reason) is in the Calendar ' + JSON.stringify(r));
  await p.evaluate(() => { calClose(); openSettings(); setTabTo('shift'); }); await p.waitForTimeout(200);
  await p.screenshot({ path: SH + '/u5_schedule_types.png' });
  r = await p.evaluate(() => { const P = pers('Karen Sabile'), k = dkey(wall(simNow())), sl = slotOf(P, wall(simNow())); return { post: otKindCalc(P, k, sl.b, sl.b + 30), post2: otKindCalc(P, k, sl.b + 30, sl.b + 60), pre: otKindCalc(P, k, sl.a - 60, sl.a), far: otKindCalc(P, k, sl.b + 120, sl.b + 150) }; });
  ok(r.post === 'post' && r.post2 === 'post' && r.pre === 'pre' && r.far === 'post', 'types: after the shift = post-shift, before it = pre-shift (by the nearest shift; no far from shift) ' + JSON.stringify(r));

  // ---------- OT in the round robin ----------
  r = await p.evaluate(() => { closeSettings(); const H = pers('Haina Azuela'), now = simNow(), n = minOf(now), k = dkey(wall(now)), a = Math.floor(n / 30) * 30, s = unwall(new Date(...k.split('-').map((x, i) => i === 1 ? +x - 1 : +x), Math.floor(a / 60), a % 60));
    const before = onlineAgents(now).map(x => x.name);
    OTS.push({ id: 'live-ot', n: 'Haina Azuela', d: k, a, b: a + 60, s, e: s + 36e5, mins: 60, kind: 'far', reason: 'cover' });
    const st0 = H.status; eosAuxCheck(); const st1 = H.status; const after = onlineAgents(now).map(x => x.name);
    // a case held by Haina during her OT is not handed over
    const c = mkCase('OTC-1', 'Haina Azuela', { caseType: 'foundation', account: 'A', recv: Date.now() }); c.ts -= 60000; CASES.unshift(c); eosCheck0(); const kept = getCase('OTC-1').owner;
    OTS = OTS.map(o => o.id === 'live-ot' ? Object.assign({}, o, { e: Date.now() - 1000 }) : o); EOSB.m = 0;   /* the OT ends */ eosCheck0(); const moved = getCase('OTC-1').owner;
    return { before, after, kept, moved, st0, st1 }; });
  ok(!r.before.includes('Haina Azuela') && r.after.includes('Haina Azuela') && r.st1 === 'available', 'a person on OT now joins the round robin (can be dealt cases; an end-of-shift Unavailable is lifted during OT) ' + JSON.stringify([r.before, r.after, r.st0, r.st1]));
  ok(r.kept === 'Haina Azuela' && r.moved !== 'Haina Azuela', 'their cases stay with them during the OT and are handed over when it ends ' + JSON.stringify([r.kept, r.moved]));

  // ---------- log-in during pre-shift OT counts for the shift ----------
  r = await p.evaluate(() => { const H = pers('Haina Azuela'), now = Date.now(), sh = shiftAt(H, now + 8 * 36e5 + 6e4, 0), k = sh.k, stM = minOf(new Date(sh.st)), a = stM - 180;
    OTS.push({ id: 'pre3h', n: 'Haina Azuela', d: k, a, b: stM, s: sh.st - 3 * 36e5, e: sh.st, mins: 180, kind: 'pre', reason: 'prep' });
    const t = sh.st - 170 * 6e4, d = attSignDoc(H, t), lo = attWinLo(H, sh); OTS = OTS.filter(o => o.id !== 'pre3h'); return { att: d.att && d.att.doc.in === t && d.att.doc.late === 0 && d.att.doc.d === sh.k, lo: lo <= sh.st - 180 * 6e4 }; });
  ok(r.att && r.lo, 'signing in during pre-shift OT (3 h before the shift) is saved as the log-in of that shift, not late ' + JSON.stringify(r));

  ok(!errs.length, 'no browser errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
