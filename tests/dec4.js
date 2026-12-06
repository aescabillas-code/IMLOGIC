// Dec 4: case / task tabs never disappear and their table scrolls to the last row; Developer-only "add a log-in record";
// calendar planner + project tracker (project manager, milestones, tasks and subtasks with assignees, "add everyone"),
// the line timeline on top of the month view, and typed text kept across live redraws.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { ['iml_tasks', 'iml_ot', 'iml_ctab', 'iml_cal', 'iml_calack'].forEach(k => localStorage.removeItem(k));
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -60, 420), ag('Haina Azuela', -30, 450), ag('Mark Reyes', -120, 360)]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; try { hideWelcome() } catch (e) {}
    CASES.length = 0; TASKS = []; OTS = []; CAL = []; CPREF.app = false;
    for (let i = 0; i < 45; i++) TASKS.push({ id: 'AUD-' + i, kind: 'audit', ref: 'PET-' + (1000 + i), owner: '', st: 'open', risk: i === 3 ? 'Y' : '', ts: Date.now() - i * 1000 });
    for (let i = 0; i < 35; i++) TASKS.push({ id: 'ADM-' + i, kind: 'admin', name: 'Admin task ' + i, owner: '', st: 'open', subs: [], ts: Date.now() - i * 1000 });
    render(); });
  let r;
  // ---------- tabs stay; the table scrolls to its last row ----------
  for (const [tab, sub] of [['audit', 'All'], ['admin', 'Completed'], ['admin', 'All'], ['cases', null]]) {
    await p.evaluate(t => caseTab(t), tab); await p.waitForTimeout(120);
    if (sub) { await p.locator(`#task-pane button:has-text("${sub}")`).first().click(); await p.waitForTimeout(120); await p.evaluate(() => { TVIEW.all = true; taskStrip(); }); }
    r = await p.evaluate(() => { const tb = document.getElementById('case-tabs'), h = tb.getBoundingClientRect().height, btns = [...tb.querySelectorAll('button')].map(b => b.getBoundingClientRect().height); const pane = document.getElementById('task-pane'); let bottom = null; if (pane && !pane.classList.contains('tab-off')) { pane.scrollTop = pane.scrollHeight; const last = [...pane.querySelectorAll('tbody tr')].pop(), pr = pane.getBoundingClientRect(), lr = last && last.getBoundingClientRect(); bottom = !last || lr.bottom <= pr.bottom + 2; } return { h: Math.round(h), btn: Math.min(...btns), bottom }; });
    ok(r.h >= 40 && r.btn >= 30 && (r.bottom === null || r.bottom), `Dec 4: the Incident Cases / PET Audits / Admin Tasks tabs stay visible (${tab}${sub ? ' › ' + sub : ''}) and the table scrolls to its last row ` + JSON.stringify(r));
  }
  await p.evaluate(() => { caseTab('audit'); TVIEW.f = 'all'; TVIEW.all = true; taskStrip(); });
  r = await p.evaluate(() => { const tr = [...document.querySelectorAll('#task-pane tbody tr')].find(x => /PET-1003/.test(x.innerText)); return { red: tr && tr.classList.contains('aud-risk'), bg: tr && getComputedStyle(tr).backgroundColor }; });
  ok(r.red && r.bg === 'rgb(254, 242, 242)', 'a PET Audit marked At risk is flagged red in the list ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d4_audits_tab.png' });
  await p.evaluate(() => { taskNew('audit'); }); await p.waitForTimeout(150);
  r = await p.evaluate(() => { const sw = [...document.querySelectorAll('#task-card .tsw')]; return { n: sw.length, n3: sw.filter(x => x.classList.contains('n3')).map(x => [...x.querySelectorAll('.tsw-o')].map(b => b.dataset.v).join('|')), n2: sw.filter(x => x.classList.contains('n2')).map(x => [...x.querySelectorAll('.tsw-o')].map(b => b.dataset.v).join('|')), knob: sw.every(x => x.querySelector('.tsw-k')) }; });
  ok(r.n === 6 && r.n3.length === 4 && r.n3.every(x => x === 'N|NA|Y') && r.n2.length === 2 && r.knob, 'Dec 4 (b): every Yes / No / N/A in the PET Audit is a three-position light switch (At risk / Revisit: two positions) ' + JSON.stringify(r));
  await p.click('#task-card .tsw-o[data-k="liftC"][data-v="Y"]');
  r = await p.evaluate(() => { const w = document.querySelector('#task-card .tsw-o[data-k="liftC"]').parentElement, k = w.querySelector('.tsw-k'); return { moving: w.classList.contains('v-Y'), i: w.style.getPropertyValue('--i') }; });
  await p.waitForTimeout(260);
  const sw1 = await p.evaluate(() => { const w = document.querySelector('#task-card .tsw-o[data-k="liftC"]').parentElement, k = w.querySelector('.tsw-k'); return { v: TDRAFT.liftC, on: w.querySelector('.tsw-o.on').dataset.v, x: Math.round(k.getBoundingClientRect().left - w.getBoundingClientRect().left), w: Math.round(w.getBoundingClientRect().width), bg: getComputedStyle(k).backgroundImage.slice(0, 40) }; });
  await p.click('#task-card .tsw-o[data-k="liftC"][data-v="N"]'); await p.waitForTimeout(260);
  const sw2 = await p.evaluate(() => ({ v: TDRAFT.liftC, x: Math.round(document.querySelector('#task-card .tsw-o[data-k="liftC"]').parentElement.querySelector('.tsw-k').getBoundingClientRect().left - document.querySelector('#task-card .tsw-o[data-k="liftC"]').parentElement.getBoundingClientRect().left) }));
  await p.click('#task-card .tsw-o[data-k="liftC"][data-v="N"]'); await p.waitForTimeout(260);
  const sw3 = await p.evaluate(() => ({ v: TDRAFT.liftC, none: document.querySelector('#task-card .tsw-o[data-k="liftC"]').parentElement.classList.contains('none') }));
  ok(r.moving && r.i === '2' && sw1.v === 'Y' && sw1.on === 'Y' && sw1.x > sw1.w / 2 && /gradient/.test(sw1.bg) && sw2.v === 'N' && sw2.x < 10 && sw3.v === '' && sw3.none, 'the switch slides to Yes (right, green) / No (left, red) and a second click clears it; the value is saved ' + JSON.stringify({ r, sw1, sw2, sw3 }));
  r = await p.evaluate(() => { const sc = document.querySelector('#task-card .overflow-y-auto'); sc.scrollTop = 260; return sc.scrollTop; });
  await p.click('#task-card .tsw-o[data-k="mwSt"][data-v="Y"]'); await p.waitForTimeout(300);
  const sc2 = await p.evaluate(() => ({ top: document.querySelector('#task-card .overflow-y-auto').scrollTop, v: TDRAFT.mwSt, zoom: getComputedStyle(document.getElementById('task-card')).zoom, calZ: (() => { calAt(calTodayK(), 600); const z = getComputedStyle(document.getElementById('cal-item-card')).zoom; calItemClose(); return z; })() }));
  ok(r > 100 && Math.abs(sc2.top - r) < 3 && sc2.v === 'Y', 'Dec 4 (d): clicking a PET Audit switch keeps the window where it was (no jump to the top) ' + JSON.stringify({ before: r, sc2 }));
  ok(sc2.zoom === '0.86' && sc2.calZ === '0.86', 'every pop-up window is a size smaller ' + JSON.stringify(sc2));
  await p.evaluate(() => { tset('ref', 'PET-SW'); tset('spot', 'NA'); tset('mwT2', 'Y'); tset('mwSt', 'N'); tset('risk', 'Y'); }); await p.waitForTimeout(80); await p.screenshot({ path: SH + '/d4_audit_switches.png' }); await p.evaluate(() => taskClose());
  await p.evaluate(() => caseTab('cases'));
  // ---------- Developer only: add a log-in record ----------
  r = await p.evaluate(() => { const k = dkey(wall(simNow())); const res = {}; ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; res.mgrCan = attDevCan(); attAddOpen(); res.mgrOpen = !!document.getElementById('att-fix') && !document.getElementById('att-fix').classList.contains('hidden'); attFixClose(); ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); res.agentCan = attDevCan();
    ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); SIM_USER = 'Arianne Escabillas'; res.devCan = attDevCan(); openSettings(); RPT.view = 'perf'; setTabTo('reports'); res.btn = !!document.getElementById('att-add-b'); RPT.view = 'weekly'; closeSettings();
    attAddOpen(); const sel = document.getElementById('attf-n'); res.names = [...sel.options].map(o => o.value).filter(Boolean); sel.value = 'Mark Reyes'; attAddHint(); document.getElementById('attf-d').value = k; attAddHint(); const st = slotOf(otPers('Mark Reyes'), calD(k)).a, T = x => String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); document.getElementById('attf-t').value = T(st + 4); attAddSave(); const a = ATT[attId('Mark Reyes', k)]; res.saved = !!a && !!a.in && a.late === 4 && /glitch/i.test(a.fix && a.fix.why || '') && a.fix.by === 'Arianne Escabillas'; res.closed = document.getElementById('att-fix').classList.contains('hidden');
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; return res; });
  ok(!r.mgrCan && !r.mgrOpen && !r.agentCan && r.devCan && r.btn, 'Dec 4: only the Developer can add a missing log-in record (button in Reports › Attendance) ' + JSON.stringify(r));
  ok(r.names.includes('Mark Reyes') && !r.names.includes('Jeff Bote') && r.saved && r.closed, '…she picks the name, date and time; it is saved as that day\'s log-in with the reason ' + JSON.stringify(r));
  // ---------- planner + project tracker (Dec 6: made with the Create Project wizard) ----------
  const k = await p.evaluate(() => calTodayK()), add = d => p.evaluate(d => calAddK(calTodayK(), d), d);
  await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('proj'); pjNew(); }, k); await p.waitForTimeout(120);
  await p.click('#pj-wiz button:has-text("Next: Plan")'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ step: PW.step, errs: document.querySelectorAll('#pj-wiz .err').length, steps: [...document.querySelectorAll('#pj-wiz .pw-stp b')].map(x => x.textContent) }));
  ok(r.step === 1 && r.errs >= 4 && r.steps.join('|') === 'Project Details|Plan & Schedule|Team & Review', 'Dec 6: Create Project is a 3-step wizard; the required fields are checked before step 2 ' + JSON.stringify(r));
  await p.fill('#pw-title', 'Store network rollout'); await p.selectOption('#pw-ptype', 'System Implementation'); await p.fill('#pw-note', 'Roll out the new store network.');
  await p.fill('#pw-dk', k); await p.fill('#pw-dk2', await add(20)); await p.selectOption('#pw-pm', 'Karen Sabile');
  await p.fill('#pw-scp', 'All pilot stores'); await p.fill('#pj-wiz .pw-del input.pw-in', 'Switches installed');
  await p.click('#pj-wiz .pk-msb'); await p.waitForTimeout(60);
  for (const n of ['Mark Reyes', 'Haina Azuela']) await p.check(`#pk-pop label[data-n="${n.toLowerCase()}"] input`);
  await p.mouse.click(5, 5); await p.screenshot({ path: SH + '/d6_wizard1.png' });
  await p.click('#pj-wiz button:has-text("Next: Plan")'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ step: PW.step, team: PW.d.team.slice().sort(), empty: /Start building your project plan/.test(document.getElementById('pj-wiz').innerText) }));
  ok(r.step === 2 && r.empty && JSON.stringify(r.team) === '["Haina Azuela","Mark Reyes"]', '…step 2 (Plan & Schedule) starts empty; the team picked in step 1 is kept ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6_wizard2.png' });
  await p.click('#pj-wiz .pw-awb'); await p.click('#pw-awm button:has-text("Milestone")'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ open: !!document.querySelector('#pj-wi .wi-card'), n: WI.ms.length, t: /Add Work Item/.test(document.getElementById('pj-wi').innerText) }));
  ok(r.open && r.n === 1 && r.t, 'Add Work Item opens with Milestone 1 ' + JSON.stringify(r));
  await p.click('#pj-wi button:has-text("Add Work Items")'); await p.waitForTimeout(60);
  r = await p.evaluate(() => ({ still: !!WI, errs: document.querySelectorAll('#pj-wi .err').length }));
  ok(r.still && r.errs >= 3, '…a work item needs a name, owner, start and target date ' + JSON.stringify(r));
  const m1 = await p.evaluate(() => WI.ms[0].id);
  await p.fill(`#wi-${m1} .wi-n input`, 'Kick-off'); await p.click(`#wi-${m1} .pk-msb`); await p.check('#pk-pop label[data-n="mark reyes"] input'); await p.mouse.click(5, 5);
  await p.fill(`#wi-${m1} input[type=date] >> nth=1`, await add(1));
  await p.click(`#pj-wi .wi-ms:has(#wi-${m1}) button:has-text("＋ Add Task")`); await p.waitForTimeout(60);
  const t1 = await p.evaluate(() => WI.subs[0].id);
  await p.fill(`#wi-${t1} .wi-n input`, 'Order the switches'); await p.fill(`#wi-${t1} input[type=date] >> nth=0`, await add(2)); await p.fill(`#wi-${t1} input[type=date] >> nth=1`, await add(5));
  await p.click(`#wi-${t1} .pk-msb`); await p.check('#pk-pop label[data-n="haina azuela"] input'); await p.mouse.click(5, 5);
  await p.evaluate(([t1, d1, d2, d3, d4]) => { wiAddKid(t1); wiAddKid(t1); const K = WI.subs[0].kids; K[0].t = 'Get the quote'; K[0].who = ['Haina Azuela']; K[0].d = d1; K[0].d2 = d1; K[1].t = 'Raise the PO'; K[1].who = ['Mark Reyes']; K[1].d = d2; K[1].d2 = d2; wiAddMs(); wiAddMs(); const [, a, b] = WI.ms; Object.assign(a, { t: 'Pilot stores live', who: ['Karen Sabile'], d0: d2, d: d3, mt: 'del' }); Object.assign(b, { t: 'Go-live', who: ['Jeff Bote'], d0: d3, d: d4, mt: 'rev' }); wiDraw(); }, [t1, await add(2), await add(3), await add(9), await add(18)]);
  r = await p.evaluate(() => ({ dep: WI.ms[1].dep, kdep: WI.subs[0].kids[1].dep, opts: [...document.querySelectorAll('#pj-wi .wi-dp select')].length }));
  ok(r.dep && r.dep.on && r.dep.ty === 'FS' && r.kdep.on && r.opts >= 6, '…each new item depends on the one before it (Finish-to-Start) and can be changed ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6_add_work_item.png' });
  await p.click('#pj-wi button:has-text("Add Work Items")'); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ closed: !WI, ms: PW.d.ms.length, subs: PW.d.subs.length, rows: document.querySelectorAll('#pj-wiz .pk-r:not(.pk-h)').length }));
  ok(r.closed && r.ms === 3 && r.subs === 1 && r.rows >= 6, '…Add Work Items puts them in the plan (Gantt view) ' + JSON.stringify(r));
  await p.click('#pj-wiz .pw-vt button:has-text("List")'); await p.waitForTimeout(60);
  r = await p.evaluate(() => ({ t: document.querySelector('#pj-wiz .pw-lt').innerText, dep: [...document.querySelectorAll('#pj-wiz .pw-dep')].map(x => x.textContent) }));
  ok(/Milestone 1/.test(r.t) && /Task 1\.1/.test(r.t) && /Subtask 1\.1\.2/.test(r.t) && r.dep.includes('1.1.1 (FS)'), '…the List view shows milestones, tasks and subtasks with their numbers and dependencies ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6_wizard2_list.png' });
  await p.click('#pj-wiz button:has-text("Next: Team")'); await p.waitForTimeout(80);
  r = await p.evaluate(() => document.querySelector('#pj-wiz .pw-sum').innerText);
  ok(/Store network rollout/.test(r) && /System Implementation/.test(r) && /2 Members/.test(r) && /Switches installed/.test(r) && /3 milestones · 1 tasks · 2 subtasks/.test(r), '…step 3 shows the Project Summary ' + JSON.stringify(r.slice(0, 200)));
  await p.fill('#pw-role', 'Karen leads, Mark and Haina deliver'); await p.selectOption('#pw-appr', 'Jeff Bote');
  await p.screenshot({ path: SH + '/d6_wizard3.png' });
  await p.click('#pj-wiz button:has-text("Create Project")'); await p.waitForTimeout(120);
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Store network rollout'); return { pop: /Project Created Successfully!/.test(document.getElementById('pj-wiz').innerText), it: it ? { proj: it.proj, draft: it.draft, pm: it.pm, team: it.team, code: it.code, inCal: it.inCal, appr: it.appr, role: it.role, ms: it.ms.map(m => [m.t, m.who, m.mt]), sub: it.subs.map(x => [x.t, x.who, x.m === it.ms[0].id, x.kids.map(c => [c.t, c.who])]), act: (it.act || []).map(a => a.t) } : null }; });
  ok(r.pop && r.it && r.it.proj && !r.it.draft && r.it.pm === 'Karen Sabile' && /^PRJ-\d{4}$/.test(r.it.code) && r.it.inCal && r.it.appr === 'Jeff Bote' && r.it.ms.length === 3 && JSON.stringify(r.it.ms[0]) === '["Kick-off",["Mark Reyes"],"key"]' && JSON.stringify(r.it.sub[0]) === JSON.stringify(['Order the switches', ['Haina Azuela'], true, [['Get the quote', ['Haina Azuela']], ['Raise the PO', ['Mark Reyes']]]]) && r.it.act.includes('Project created'), 'Create Project saves the project (owner, team, approver, milestones, tasks and subtasks with owners) and shows the success card ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6_created.png' });
  await p.click('#pj-wiz button:has-text("Go to Projects")'); await p.waitForTimeout(100);
  // Dec 4 (d): no Gantt chart in the Calendar tab (it is on the Projects page)
  r = await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('cal'); calView('month'); return { gantt: !!document.querySelector('#cal-modal .gt-card,#cal-modal .tl-card,#cal-modal .pk'), grid: !!document.querySelector('#cal-modal .cv-mg') }; }, k);
  ok(!r.gantt && r.grid, 'Dec 4 (d): the Calendar tab has no Gantt chart (the month grid only) ' + JSON.stringify(r));
  // milestones on the calendar days; assignees see the project; they can tick their own items
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Store network rollout'), d1 = calAddK(k, 1); const chip = calItems('Jeff Bote', d1).some(x => x.kind === 'ms' && x.title === 'Kick-off'); const seen = ['Mark Reyes', 'Haina Azuela', 'Karen Sabile'].map(n => calVisible(it, n)); ME = { role: 'agent', name: 'Mark Reyes' }; applyMe(); SIM_USER = 'Mark Reyes'; const canEdit = calCanEdit(it); calMsTick(it.id, it.ms[0].id, true); const msDone = CAL.find(x => x.id === it.id).ms[0].done; calKidTick(it.id, it.subs[0].id, it.subs[0].kids[1].id, true); const kidDone = CAL.find(x => x.id === it.id).subs[0].kids[1].done; ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; const pmEdit = calCanEdit(it); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; const x = CAL.find(y => y.id === it.id); return { chip, seen, canEdit, msDone, kidDone, pmEdit, pct: pjPct(x), at: !!x.ms[0].at, log: (x.act || [])[0].t }; }, k);
  ok(r.chip && r.seen.every(Boolean), 'milestones show on their calendar day; the owner and everyone assigned see the project ' + JSON.stringify(r));
  ok(r.msDone && r.kidDone && r.pmEdit && r.pct === 50 && r.at && /Subtask completed: Raise the PO/.test(r.log), 'an assignee ticks their milestone / subtask (with the time, in Recent Activity); the owner can edit; progress follows the tasks ' + JSON.stringify(r));
  // typed text stays when the form is redrawn by a live update
  r = await p.evaluate(k => { calSec('cal'); calAt(k, 600); const t = document.getElementById('ci-note'); t.value = 'half-typed note'; const s = document.getElementById('ci-tag'); s.value = 'typed tag'; calItemDraw.call(null); CI.title = CI.title; calRD(); return new Promise(res => setTimeout(() => { const v = [document.getElementById('ci-note').value, document.getElementById('ci-tag').value]; ntTag(s.value); const after = document.getElementById('ci-tag').value, tags = CI.tags.slice(); calItemClose(); res({ v, after, tags }); }, 30)); }, k);
  ok(r.v[0] === 'half-typed note' && r.v[1] === 'typed tag' && r.after === '' && r.tags.includes('typed tag'), 'text typed but not saved yet stays through a redraw (and an added tag clears its field) ' + JSON.stringify(r));
  r = await p.evaluate(() => ({ track: !!document.getElementById('ci-proj') }));
  ok(!r.track, 'the event form no longer has the old "Track as a project" box (projects are made with Create Project) ' + JSON.stringify(r));
  // events linked to the project; project tasks show in the main calendar and open the task
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Store network rollout'); calSec('cal'); calAt(calAddK(k, 3), 15 * 60); const cat = document.getElementById('ci-cat'); cat.value = 'proj'; cat.dispatchEvent(new Event('change')); const has = !!document.getElementById('ci-pjid') && /Add Project Task/.test(document.querySelector('#cal-item .nt-hd h3').textContent); document.getElementById('ci-title').value = 'Vendor sync for rollout'; document.getElementById('ci-pjid').value = it.id; document.getElementById('ci-pjid').dispatchEvent(new Event('change')); calItemSave(); const ev = CAL.find(x => x.title === 'Vendor sync for rollout'); const o = calItems('Jeff Bote', calAddK(k, 3)).find(x => x.id === ev.id);
    const st = it.subs[0].d; const chip = calItems('Jeff Bote', st).find(x => x.title === 'Order the switches' && x.kind === 'task'); const cont = calItems('Jeff Bote', calAddK(st, 1)).find(x => x.title === 'Order the switches'); calItemOpen(chip.id); const opens = /Task 1\.1 details/i.test(document.getElementById('cal-item').innerText); calItemClose(); calItemOpen(it.id); const page = CV.sec === 'proj' && PJ.page === 'detail'; return { has, link: ev && ev.projId === it.id, ty: o && cvTy(o), chip: !!chip, cont: !!(cont && cont._cont), opens, page }; }, k);
  ok(r.has && r.link && r.ty === 'proj' && r.chip && r.cont && r.opens && r.page, 'a task can have Category: Project and pick the project (a Project activity); project tasks run from start to target date on the calendar and open their details; opening the project goes to its page ' + JSON.stringify(r));
  // a several-day event is a span, not something to do every day
  // (Dec 6 h: OFF / PTO days are skipped by a several-day item; that is checked in dec6h.js, so here every day counts as a working day)
  r = await p.evaluate(k => { const _cr = calRest; calRest = () => false; CAL.push({ id: 'span1', title: 'Conference week', typ: 'event', kind: 'meeting', scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', s: calMs(k, '09:00'), e: calMs(calAddK(k, 4), '17:00'), dk: k, dk2: calAddK(k, 4), links: [], subs: [], rm: [] }); calOpen(k, 'Jeff Bote'); calSec('cal'); calView('month'); const cell = d => document.querySelector(`#cal-modal .cv-d[data-k="${calAddK(k, d)}"]`); const first = !!cell(0) && /Conference week/.test(cell(0).innerText) && !cell(0).querySelector('.cv-span'); const c2 = cell(2), span2 = !!(c2 && c2.querySelector('.cv-span')), chip2 = c2 ? [...c2.querySelectorAll('*')].some(e => e.className && /chip/.test(String(e.className)) && /Conference week/.test(e.textContent) && !e.classList.contains('cv-span')) : false; const focus = calItems('Jeff Bote', calAddK(k, 2)).filter(x => !x._cont).map(x => x.title).join('|'); const upd = [0, 1, 2, 3].map(d => calFor('Jeff Bote', calAddK(k, d)).filter(x => x.id === 'span1' && !x._cont).length); CAL = CAL.filter(x => x.id !== 'span1'); calRest = _cr; return { first, span2, chip2, focus: /Conference week/.test(focus), upd }; }, k);
  ok(r.first && r.span2 && !r.chip2 && !r.focus && JSON.stringify(r.upd) === '[1,0,0,0]', 'a several-day event shows once and as a thin span on the following days (not as something to do every day; not in Today\'s Focus there) ' + JSON.stringify(r));
  await p.evaluate(() => calClose());
  ok(!errs.length, 'no browser errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log('RESULT: ' + (fails ? 'FAIL (' + fails + ')' : 'PASS')); process.exit(fails ? 1 : 0);
})();
