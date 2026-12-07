// Dec 3: + Add Task (IM Task: Aruba / Juniper · PET Audit · Admin Task), Juniper route and SLA, tasks in productivity and
// the scorecard, OT calendar on the shift schedule and the OT Excel report.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.removeItem('iml_tasks'); localStorage.removeItem('iml_ot'); localStorage.removeItem('iml_vendors');
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -60, 420), ag('Haina Azuela', -30, 450), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; CASES.length = 0; TASKS = []; OTS = []; render(); });
  // ---------- chooser ----------
  await p.evaluate(() => openAdd()); await p.waitForTimeout(300);
  let r = await p.evaluate(() => { const m = document.getElementById('task-pick'); return { vis: m && !m.classList.contains('hidden'), t: m ? m.innerText : '' }; });
  ok(r.vis && /IM Task/.test(r.t) && /PET Audit/.test(r.t) && /Admin Task/.test(r.t), '+ Add Task opens a chooser: IM Task, PET Audit, Admin Task');
  ok(await p.evaluate(() => /Add Task/.test(document.getElementById('add-btn').innerText)), 'the header button reads + Add Task');
  await p.screenshot({ path: SH + '/t1_chooser.png' });
  // ---------- IM Task: Juniper ----------
  await p.evaluate(() => { taskPickGo('im'); addType('juniper'); }); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const t = document.getElementById('add-card').innerText; return { aru: /Aruba/.test(t) && /SFDC Case ID/.test(t), jun: /Juniper Case #/.test(t) && /Task #/.test(t) && /Priority \/ Severity/.test(t) && /PSE\/JTAC/.test(t) }; });
  ok(r.aru && r.jun, 'IM Task shows the case types Aruba and Juniper; Juniper asks for Juniper Case #, Task # and Priority / Severity');
  await p.screenshot({ path: SH + '/t2_juniper_form.png' });
  r = await p.evaluate(() => { document.getElementById('add-id').value = 'JN-7781'; addCase(); const a = getCase('JN-7781'); document.getElementById('add-task').value = 'T-55'; document.getElementById('add-sev').value = 'Sev 2'; addCase(); const c = getCase('JN-7781'); return { blocked: !a, ct: c && c.caseType, st: c && stnOf(c), nx: c && stnNextFor(c, 'PSE'), name: c && stnName('PSE', c), sla: c && stnSla('PSE', c), task: c && c.taskNo, sev: c && c.sev, log: c && c.log.find(l => l.action === 'Case created').details }; });
  ok(r.blocked, 'a Juniper case needs the Task #');
  ok(r.ct === 'juniper' && r.st === 'PSE' && r.name === 'PSE/JTAC' && r.nx === 'FULFILLMENT' && r.task === 'T-55' && r.sev === 'Sev 2', 'Juniper case starts in PSE/JTAC, next station FULFILLMENT ' + JSON.stringify(r));
  ok(r.sla === 60 && /Juniper case entered/.test(r.log), 'Juniper SLA applies (PSE/JTAC 60 min standard) and the history says Juniper');
  await p.evaluate(() => openCaseModal('JN-7781')); await p.waitForTimeout(300);
  r = await p.evaluate(() => { const t = document.getElementById('case-body').innerText; return { info: /Juniper Case #/i.test(t) && /JN-7781/.test(t) && /Priority \/ Severity/i.test(t) && !!document.getElementById('cd-task'), stn: /PSE\/JTAC/.test(t), close: stnCloseWhy(getCase('JN-7781')), owners: ['WFM', 'CARE', 'ARCH', 'PET', 'SUPPLY CHAIN'].every(s => document.getElementById('sto-' + STATIONS.indexOf(s)).disabled) && !document.getElementById('sto-' + STATIONS.indexOf('FULFILLMENT')).disabled, tso: !/Troubleshooting only/.test(t.split('Station & SLA')[1] || '') }; });
  ok(r.info && r.stn, 'the case window shows Juniper Case # and Task #, and the station as PSE/JTAC');
  ok(/FULFILLMENT first/.test(r.close) && r.owners, 'a Juniper case is closed at FULFILLMENT; station owners it never visits are greyed out');
  await p.screenshot({ path: SH + '/t3_juniper_case.png' });
  r = await p.evaluate(() => { getCase('JN-7781').cstatus = 'Ongoing'; stnMove('JN-7781'); const c = getCase('JN-7781'); return { st: stnOf(c), why: stnCloseWhy(c), miss: missingFields(c), sla: stnSla('FULFILLMENT', c) }; });
  ok(r.st === 'FULFILLMENT' && r.why === '' && r.miss.length === 0 && r.sla === 120, 'transfer goes straight to FULFILLMENT, where it can be closed ' + JSON.stringify(r));
  ok(await p.evaluate(() => { const c = getCase('JN-7781'); c.taskNo = ''; const m = missingFields(c); c.taskNo = 'T-55'; return m.includes('Juniper Task #') && !m.includes('SFDC Case ID'); }), 'closing a Juniper case needs its Task # (no SFDC Case ID)');
  await p.evaluate(() => closeCase());
  // Juniper SLA settings
  r = await p.evaluate(() => { openSettings(); setTabTo('stn'); slaJSet('ctr4', 'PSE', 150); const t = document.getElementById('settings').innerText; let sv = null; try { sv = JSON.parse(localStorage.getItem('iml_stn')); } catch (e) {} const c = getCase('JN-7781'); c.slaP = 'ctr4'; const v = stnSla('PSE', c); c.slaP = 'std'; return { tbl: /Juniper SLA · minutes allowed in each station/.test(t) && /PSE\/JTAC/.test(t), sv: sv && sv.pj && sv.pj.ctr4.PSE, v }; });
  ok(r.tbl && r.sv === 150 && r.v === 150, 'Settings › Stations & SLA has a Juniper SLA table; minutes are saved and used ' + JSON.stringify(r));
  await p.evaluate(() => { const el = [...document.querySelectorAll('#settings div')].find(d => /Juniper SLA · minutes/.test(d.textContent) && d.className.includes('border rounded-xl')); if (el) el.scrollIntoView(); });
  await p.screenshot({ path: SH + '/t4_juniper_sla.png' });
  // vendors
  r = await p.evaluate(() => { setTabTo('tz'); vendSet(['Acme Lift Co', 'Northwind Parts'], 'vendors.xlsx'); const t = document.getElementById('settings').innerText; closeSettings(); return /Vendor names/.test(t) && /2 vendors/.test(t) && /Tasks in productivity/.test(t); });
  ok(r, 'Settings › Timezone & Data has a vendor list (upload like the account list) and the task points');
  // ---------- PET Audit ----------
  await p.evaluate(() => { openAdd(); taskPickGo('audit'); }); await p.waitForTimeout(300);
  r = await p.evaluate(() => { const t = document.getElementById('task-card').innerText; const want = ['Reference / PET case #', 'Store Hours', 'Part ETA (Promised Time)', 'Actual Delivery Date', 'Field Engineer ETA', 'Scissor Lift (Confirmed)', 'Scissor Lift', 'Spotter', 'Maintenance Window from T2 (Confirmed)', 'Maintenance Window from Store (Confirmed)', 'At Risk', 'Next Action Plan', 'Observation', 'Revisit', 'Miss', 'store local time']; const miss = want.filter(x => !t.includes(x)); const old = ['Dispatch Template', 'Work Order Hold', 'Hold reason details'].filter(x => t.includes(x)); const yn3 = ['liftC', 'spot', 'mwT2', 'mwSt'].every(k => ['Y', 'N', 'NA'].every(v => document.querySelector(`#task-card button[data-k="${k}"][data-v="${v}"]`))); const missB = ['FE', 'Vendor', 'PET', 'T2', 'OM', 'SC', 'Other'].every(v => document.querySelector(`#task-card button[data-k="miss"][data-v="${v}"]`)); const risk2 = document.querySelectorAll('#task-card button[data-k="risk"]').length === 2; return { miss, old, yn3, missB, risk2 }; });
  ok(!r.miss.length && !r.old.length && r.yn3 && r.missB && r.risk2, 'Dec 4: the PET Audit window has the new "what to look for" fields (store local time; Yes / No / N/A toggles; At risk Yes / No; Miss FE / Vendor / PET / T2 / OM / SC / Other) and the reference ' + JSON.stringify(r));
  r = await p.evaluate(() => { taskCreate(); const none = TASKS.length; document.getElementById('tk-ref').value = 'PET-4410'; tset('ref', 'PET-4410'); const L = x => toLI(Date.now() + x * 36e5); tset('storeHrs', 'Mon-Sat: 6:00am - 10:00pm'); tset('pEta', L(5)); tset('delAt', L(6)); tset('feEta', L(8)); tset('liftC', 'Y'); tset('lift', L(7)); tset('spot', 'NA'); tset('mwT2', 'Y'); tset('mwSt', 'N'); tset('risk', 'Y'); tset('nap', 'Call the FE dispatcher at 9'); tset('obs', 'Store manager not reachable'); tset('rev', 'Y'); const noReason = (taskCreate(), TASKS.length); tset('revR', 'Lift not on site'); tset('miss', 'Other'); const noSpec = (taskCreate(), TASKS.length); tset('missNote', 'Courier'); window._aud0 = [noReason, noSpec]; taskDraw(); });
  await p.screenshot({ path: SH + '/t5_audit.png' });
  r = await p.evaluate(() => { const none = 0; taskCreate(); const t = TASKS[0]; return { none, pre: window._aud0, id: t && t.id, ref: t.ref, f: [t.liftC, t.spot, t.mwT2, t.mwSt, t.risk, t.rev, t.revR, t.miss, t.missNote, !!t.storeHrs, !!t.pEta, !!t.delAt, !!t.feEta, !!t.lift, t.nap, t.obs], owner: t.owner, closed: document.getElementById('task-modal').classList.contains('hidden'), tab: CTAB }; });
  ok(r.none === 0 && JSON.stringify(r.pre) === '[0,0]' && /^AUD-/.test(r.id) && r.ref === 'PET-4410' && JSON.stringify(r.f) === JSON.stringify(['Y', 'NA', 'Y', 'N', 'Y', 'Y', 'Lift not on site', 'Other', 'Courier', true, true, true, true, true, 'Call the FE dispatcher at 9', 'Store manager not reachable']), 'a PET Audit needs its reference (and a revisit reason / what "Other" was), then saves every field ' + JSON.stringify(r));
  ok(r.closed && r.tab === 'audit', 'Dec 3 (b): once the audit is added its window closes by itself (and the PET Audits tab is shown)');
  r = await p.evaluate(() => { taskOpen(TASKS[0].id); tset('owner', 'Karen Sabile'); taskDone(true); const t = TASKS[0]; return { st: t.st, pts: taskPts(t), log: t.log[0].a }; });
  ok(r.st === 'done' && r.pts === 1 && r.log === 'PET Audit completed', 'completing the audit gives the owner 1 productivity point');
  await p.evaluate(() => taskClose());
  // ---------- Admin Task ----------
  r = await p.evaluate(() => { taskNew('admin'); tset('name', 'Update the escalation matrix'); tset('dur', 90); taskCreate(); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('Collect contacts'); add('Review with manager'); add('Publish'); const t = TASKS[0], ids = t.subs.map(x => x.id); subTick(ids[0], true); const p1 = taskProg(TASKS[0]); return { name: t.name, n: t.subs.length, p1, ast: TASKS[0].astat }; });
  ok(r.name === 'Update the escalation matrix' && r.n === 3 && r.p1.pct === 33 && r.ast === 'In progress', 'Admin Task: subtasks to add and tick, progress bar from the ticks (1 of 3 = 33%), status moves to In progress ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/t6_admin.png' });
  r = await p.evaluate(() => { const t = TASKS[0]; tset('owner', 'Haina Azuela'); t.subs.slice(1).forEach(x => subTick(x.id, true)); const u = TASKS[0]; return { st: u.st, ast: u.astat, pts: taskPts(u), pct: taskProg(u).pct }; });
  ok(r.st === 'done' && r.ast === 'Completed' && r.pct === 100 && r.pts === 1.5, 'all subtasks done: task completed, 1.5 points (1 per hour of its 90 min) ' + JSON.stringify(r));
  await p.evaluate(() => { taskClose(); render(); }); await p.waitForTimeout(300);
  r = await p.evaluate(() => { const vis = id => { const e = document.getElementById(id); return !!e && e.offsetParent !== null; }; const tabs = [...document.querySelectorAll('#case-tabs .ctab')].map(b => b.innerText.replace(/\s+/g, ' ').trim());
    caseTab('cases'); const c0 = { rows: vis('cases-scroll'), pane: vis('task-pane'), h: document.querySelector('#cases-scroll').closest('section').querySelector('h2').textContent };
    caseTab('audit'); TVIEW.f = 'all'; taskStrip(); const t1 = document.getElementById('task-pane').innerText, a0 = { rows: vis('cases-scroll'), pane: vis('task-pane'), h: document.querySelector('#cases-scroll').closest('section').querySelector('h2').textContent };
    caseTab('admin'); const t2 = document.getElementById('task-pane').innerText;
    return { tabs, c0, a0, card: !!document.getElementById('task-strip'), a: /PET-4410/.test(t1) && /At risk/.test(t1), b: /Update the escalation matrix/.test(t2) && /100%/.test(t2), btn: /\+ PET Audit|\+ Admin Task/.test(document.getElementById('task-pane').innerText) }; });
  ok(r.tabs.length === 3 && /Incident Cases/.test(r.tabs[0]) && /PET Audits/.test(r.tabs[1]) && /Admin Tasks/.test(r.tabs[2]), 'Dec 3 (b): the case table has three tabs: Incident Cases, PET Audits, Admin Tasks ' + JSON.stringify(r.tabs));
  ok(r.c0.rows && !r.c0.pane && r.c0.h === 'Incident Cases' && !r.a0.rows && r.a0.pane && r.a0.h === 'PET Audits', 'clicking a tab shows only its items (cases table or the task list) ' + JSON.stringify([r.c0, r.a0]));
  ok(r.a && r.b, 'PET Audits and Admin Tasks are listed in their tabs (open / completed / all)');
  ok(!r.card && !r.btn, 'no separate Tasks card and no separate + PET Audit / + Admin Task button (added with + Add Task)');
  await p.evaluate(() => { caseTab('audit'); const s = document.getElementById('case-tabs'); if (s) s.scrollIntoView({ block: 'start' }); });
  await p.screenshot({ path: SH + '/t7_tasks_card.png' });
  // ---------- productivity / scorecard ----------
  r = await p.evaluate(() => { rptMonth(0); const D = perfData(), k = D.rows.find(x => x.n === 'Karen Sabile'), h = D.rows.find(x => x.n === 'Haina Azuela'); return { k: k && [k.tk, k.tkA, prodOf(k)], h: h && [h.tk, h.tkM, prodOf(h)], w: SCW.map(m => m.k + ':' + m.w).join(','), sum: SCW.reduce((a, m) => a + m.w, 0) }; });
  ok(JSON.stringify(r.k) === '[1,1,1]' && JSON.stringify(r.h) === '[1.5,1,1.5]', 'completed tasks count to the owner\'s productivity ' + JSON.stringify(r));
  ok(r.sum === 100 && /sla:10/.test(r.w), 'scorecard KPIs re-weighted with Station SLA met (total 100%) ' + r.w);
  // ---------- OT calendar ----------
  await p.evaluate(() => { openSettings(); setTabTo('shift'); }); await p.waitForTimeout(300);
  const tk = await p.evaluate(() => dkey(wall(simNow())));
  // Dec 6 (d): the Shift Schedule tiles open nothing; the day (48 tiles of 30 min) opens from the Calendar's ✎ Edit shift
  r = await p.evaluate(k => { const n = document.querySelectorAll('#settings .sch-c').length, pops = document.querySelectorAll('#settings [onclick^="otOpen"]').length; closeSettings(); calOpen(k, STAFF[0].name); calSec('cal'); calView('day'); const e = document.querySelector('#cal-modal .cv-she'); if (e) e.click(); const m = document.getElementById('ot-modal'); return { n, pops, open: !!m && !m.classList.contains('hidden'), tiles: document.querySelectorAll('#ot-card .ot-t').length, sh: document.querySelectorAll('#ot-card .ot-sh').length }; }, tk);
  ok(r.n > 0 && r.pops === 0 && r.open && r.tiles === 48 && r.sh >= 16, 'the day opens in 48 tiles of 30 min (shift tiles marked) from the Calendar, not from the Shift Schedule ' + JSON.stringify(r));
  // Dec 3 (g): OT is plotted from the calendar (the day pop-up only shows it)
  r = await p.evaluate(k => { const free = [...document.querySelectorAll('#ot-card .ot-free')].map(b => b.getAttribute('title') || '').filter(Boolean), click = document.querySelectorAll('#ot-card button[onclick^="otTog"]').length; const t0 = free[free.length - 2].slice(0, 5), [h, m] = t0.split(':').map(Number), m0 = h * 60 + m, T = x => String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); const n = STAFF[0].name; otClose(); calOpen(k, n); calOtNew(n, k); document.getElementById('cio-t1').value = T(m0); document.getElementById('cio-t2').value = T(m0 + 60); calOtKeep(); calOtSave(); const saved0 = OTS.length; document.getElementById('cio-reason').value = 'Backlog · two escalations'; calOtSave(); calClose(); openSettings(); setTabTo('shift'); otOpen(0, k); return { click, saved0, saved: OTS.length, o: OTS[0] }; }, tk);
  ok(r.click === 0 && r.saved0 === 0 && r.saved === 1 && r.o.mins === 60 && /Backlog/.test(r.o.reason), 'Dec 3 (g): the day pop-up is view only; a 1-hour OT plotted in the calendar is saved only with a reason ' + JSON.stringify(r.o));
  await p.screenshot({ path: SH + '/t8_ot_day.png' });
  r = await p.evaluate(k => { otClose(); const det = !!document.querySelector('#settings .ot-mk,#settings [data-ot],#settings .ot-chip'); closeSettings(); calOpen(k, STAFF[0].name); calSec('cal'); calView('day'); const t = document.querySelector('#cal-modal .mc-main').innerText; calClose(); openSettings(); setTabTo('shift'); return { det, cal: /Backlog/.test(t) }; }, tk);
  ok(r && !r.det && r.cal, 'Dec 6 (d): the Shift Schedule shows no OT details; the OT is in the Calendar ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/t9_schedule_ot.png' });
  // OT report and Excel
  r = await p.evaluate(async () => { rptWeek(0); RPT.view = 'ot'; setTabTo('reports'); const t = document.getElementById('settings').innerText; const book = []; const imgs = []; window.ExcelJS = { Workbook: function () { this.addImage = o => { imgs.push(o); return imgs.length - 1; }; this.addWorksheet = (name) => { const cells = {}, ws = { name, cells, getColumn: () => ({}), mergeCells: () => {}, getCell: (r, c) => cells[r + ',' + c] || (cells[r + ',' + c] = {}), getRow: r => ({ set height(v) {}, getCell: c => ws.getCell(r, c) }), addImage: () => {} }; book.push(ws); return ws; }; this.xlsx = { writeBuffer: async () => new ArrayBuffer(4) }; } }; let saved = ''; const sb = saveBlob; saveBlob = (bl, n) => { saved = n; }; await exportOt(); saveBlob = sb; const d = book[1]; const row = r => { const o = []; for (let c = 1; c <= 10; c++)o.push((d.cells[r + ',' + c] || {}).value); return o; }; return { tab: /OT by person/.test(t) && /Karen Sabile/.test(t) && /Backlog/.test(t), saved, names: book.map(x => x.name), hdr: row(4), r5: row(5), img: imgs.length, fmt: (d.cells['5,7'] || {}).numFmt }; });
  ok(r.tab, 'Reports › OT report lists OT by person and every block');
  ok(/^IM_OT_Report_/.test(r.saved) && r.names.join() === 'OT Summary,OT Details' && r.img === 1 && r.fmt === '[h]:mm', 'formatted OT Excel: OT Summary (with a chart) and OT Details, hours as Excel time ' + JSON.stringify([r.saved, r.names, r.img]));
  ok(r.hdr.join('|') === 'Date|Day|Person|OT Type|Start|End|Hours|Reason|Plotted By|Plotted At' && r.r5[2] === 'Karen Sabile' && /^(Pre-shift|Post-shift|Far from shift)$/.test(r.r5[3]), 'OT Details columns (with the OT type) ' + JSON.stringify(r.r5));
  await p.screenshot({ path: SH + '/t10_ot_report.png' });
  r = await p.evaluate(() => { RPT.view = 'score'; setTabTo('reports'); const t = document.getElementById('settings').innerText; return /Station SLA met/.test(t) && /OT:/.test(t) && /from 1 PET Audit/.test(t); });
  ok(r, 'the scorecard shows Station SLA met, task points and OT hours');
  await p.screenshot({ path: SH + '/t11_scorecard.png' });
  // attendance: the log-in travels with the sign-in
  r = await p.evaluate(() => { const k = pers('Karen Sabile'), d = attSignDoc(k, srvNow()); return { n: d.n, att: d.att && d.att.id, in: d.att && d.att.doc.in === d.inAt }; });
  ok(r.n === 'Karen Sabile' && /^Karen_Sabile_/.test(r.att) && r.in, 'the sign-in write carries the log-in of the shift ' + JSON.stringify(r));
  ok(!errs.length, 'no browser errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
