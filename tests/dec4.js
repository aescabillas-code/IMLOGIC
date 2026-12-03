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
  // ---------- planner + project tracker ----------
  const k = await p.evaluate(() => calTodayK()), add = d => p.evaluate(d => calAddK(calTodayK(), d), d);
  await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('cal'); calView('month'); calAt(k, 9 * 60); }, k);
  r = await p.evaluate(() => ({ box: !!document.getElementById('ci-proj'), pm: !!document.getElementById('ci-pm') }));
  ok(r.box && !r.pm, 'the add form has "Track as a project" (project manager and milestones appear when ticked) ' + JSON.stringify(r));
  await p.fill('#ci-title', 'Store network rollout'); await p.check('#ci-proj'); await p.waitForTimeout(80);
  await p.selectOption('#ci-pm', 'Karen Sabile');
  for (const [t, d] of [['Kick-off', 1], ['Pilot stores live', 9], ['Go-live', 18]]) { await p.fill('#cms-t', t); await p.fill('#cms-d', await add(d)); await p.click('#cal-item button:has-text("＋ Add milestone")'); }
  const mid = await p.evaluate(() => CI.ms[0].id);
  await p.selectOption(`#cal-item .ef-tk2:has(#cmt-${mid}) .ef-wsel`, 'Mark Reyes');
  await p.fill('#cs-t', 'Order the switches'); await p.fill('#cs-dt', await add(2)); await p.locator('#cs-dt').dispatchEvent('input'); await p.fill('#cs-d2', await add(5)); await p.click('#cal-item button:has-text("＋ Add task")');
  const sid = await p.evaluate(() => CI.subs[0].id);
  await p.selectOption(`#cal-item .ef-tk2:has(#cst-${sid}) .ef-wsel`, 'Haina Azuela');
  await p.fill(`#ckn-${sid}`, 'Get the quote'); await p.click(`#cal-item .ef-tk2:has(#cst-${sid}) button:has-text("＋ Add subtask")`);
  await p.fill(`#ckn-${sid}`, 'Raise the PO'); await p.press(`#ckn-${sid}`, 'Enter');
  const cid = await p.evaluate(s => CI.subs.find(x => x.id === s).kids[1].id, sid);
  await p.selectOption(`#cal-item .ef-kid:has(#ckt-${sid}-${cid}) .ef-wsel`, 'Mark Reyes');
  await p.evaluate(() => ci('scope', 'people')); await p.click('#cal-item button:has-text("Add everyone")');
  r = await p.evaluate(() => CI.people.slice().sort());
  ok(r.includes('Karen Sabile') && r.includes('Haina Azuela') && r.includes('Mark Reyes') && r.includes('June John Cruz'), '"👥 Add everyone" invites the whole team as attendees ' + JSON.stringify(r));
  await p.locator('#cal-item-card .af-b').evaluate(e => e.scrollTop = 0); await p.screenshot({ path: SH + '/d4_project_form.png' });
  await p.click('#cal-item button.qa-save'); await p.waitForTimeout(150);
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Store network rollout'); return it ? { proj: it.proj, pm: it.pm, ms: it.ms.map(m => [m.t, m.who]), sub: it.subs.map(x => [x.t, x.who, x.kids.map(c => [c.t, c.who])]), ppl: it.people.length } : null; });
  ok(r && r.proj && r.pm === 'Karen Sabile' && r.ms.length === 3 && JSON.stringify(r.ms[0][1]) === '["Mark Reyes"]' && JSON.stringify(r.sub[0]) === JSON.stringify(['Order the switches', ['Haina Azuela'], [['Get the quote', []], ['Raise the PO', ['Mark Reyes']]]]), 'Dec 4: a project saves its manager, milestones, tasks and subtasks, each with its own assignees ' + JSON.stringify(r));
  // Dec 4 (d): no Gantt chart in the Calendar tab (it is on the Projects page)
  r = await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('cal'); calView('month'); return { gantt: !!document.querySelector('#cal-modal .gt-card,#cal-modal .tl-card'), grid: !!document.querySelector('#cal-modal .mg-wrap') }; }, k);
  ok(!r.gantt && r.grid, 'Dec 4 (d): the Calendar tab has no Gantt chart (the month grid only) ' + JSON.stringify(r));
  // milestones on the calendar days; assignees see the project; they can tick their own items
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Store network rollout'), d1 = calAddK(k, 1); const chip = calItems('Jeff Bote', d1).some(x => x.kind === 'ms' && x.title === 'Kick-off'); const seen = ['Mark Reyes', 'Haina Azuela', 'Karen Sabile'].map(n => calVisible(it, n)); ME = { role: 'agent', name: 'Mark Reyes' }; applyMe(); SIM_USER = 'Mark Reyes'; const canEdit = calCanEdit(it); calMsTick(it.id, it.ms[0].id, true); const msDone = CAL.find(x => x.id === it.id).ms[0].done; calKidTick(it.id, it.subs[0].id, it.subs[0].kids[1].id, true); const kidDone = CAL.find(x => x.id === it.id).subs[0].kids[1].done; calKidTick(it.id, it.subs[0].id, it.subs[0].kids[0].id, true); const notMine = CAL.find(x => x.id === it.id).subs[0].kids[0].done; ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; const pmEdit = calCanEdit(it); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; return { chip, seen, canEdit, msDone, kidDone, notMine, pmEdit, prog: calProgOf(CAL.find(x => x.id === it.id)) }; }, k);
  ok(r.chip && r.seen.every(Boolean), 'milestones show on their calendar day; the project manager and everyone assigned see the project ' + JSON.stringify(r));
  ok(r.msDone && r.kidDone && r.pmEdit && r.prog.n === 6 && r.prog.d === 3, 'an assignee ticks their milestone / subtask; the project manager can edit; progress counts milestones, tasks and subtasks (who may tick what is checked in the live test) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Store network rollout'); calItemOpen(it.id); const t = document.getElementById('cal-item').innerText; calItemClose(); return { pm: /Project manager\s*Karen Sabile/i.test(t), ms: /Milestones/.test(t) && /Pilot stores live/.test(t), kid: /Raise the PO/.test(t) && /Mark Reyes/.test(t), prog: /Project progress/i.test(t) && /3 \/ 6/.test(t), chip: /📊 Project/.test(t) }; });
  ok(r.pm && r.ms && r.kid && r.prog && r.chip, 'the project details show its manager, milestones, tasks with subtasks and assignees, and the project progress ' + JSON.stringify(r));
  await p.evaluate(() => calItemOpen(CAL.find(x => x.title === 'Store network rollout').id)); await p.waitForTimeout(100); await p.screenshot({ path: SH + '/d4_project_details.png' }); await p.evaluate(() => calItemClose());
  // typed text stays when the form is redrawn by a live update
  r = await p.evaluate(k => { calAt(k, 600); const t = document.getElementById('ci-note'); t.value = 'half-typed note'; const s = document.getElementById('cs-t'); s.value = 'typed task'; calItemDraw.call(null); CI.title = CI.title; calRD(); return new Promise(res => setTimeout(() => { const v = [document.getElementById('ci-note').value, document.getElementById('cs-t').value]; calSubAdd(); const after = document.getElementById('cs-t').value; calItemClose(); res({ v, after }); }, 30)); }, k);
  ok(r.v[0] === 'half-typed note' && r.v[1] === 'typed task' && r.after === '', 'text typed but not saved yet stays through a redraw (and an added task clears its field) ' + JSON.stringify(r));

  // ---------- Dec 4 (c): Projects page (Project Tracker) ----------
  r = await p.evaluate(k => { calOpen(k, 'Jeff Bote'); const nav = [...document.querySelectorAll('#cal-modal .mc-nav button')].map(b => b.innerText.trim()); calSec('proj'); const m = document.querySelector('#cal-modal .mc-main'), rt = document.querySelector('#cal-modal .mc-right'); const t = m.innerText, tr = rt ? rt.innerText : '';
    return { nav, parts: ['Project Tracker', 'Manage projects, timelines, tasks, and key milestones in one place.', 'Overall Progress', 'Total Tasks', 'Completed', 'In Progress', 'Not Started', 'Project Timeline & Milestones', 'Gantt Chart', 'Task / Phase', 'Start', 'End', 'Progress', 'Calendar – Project View', 'Month', 'Week', 'Day', 'Agenda'].filter(x => !t.includes(x)), right: ['Upcoming Activities', 'View All', 'Project Key Dates'].filter(x => !tr.includes(x)), sel: (document.getElementById('pj-sel') || {}).value, steps: document.querySelectorAll('#cal-modal .pj-step').length, rows: document.querySelectorAll('#cal-modal .pj-gr:not(.pj-gh)').length, status: (document.querySelector('#cal-modal .pj-st') || {}).textContent }; }, k);
  ok(JSON.stringify(r.nav) === JSON.stringify(['Calendar', 'Tasks', 'Projects', 'Reminders', 'Settings']) && !r.parts.length && !r.right.length && r.steps === 3 && r.rows === 1 && /^(On Track|At Risk|Behind|Not Started|Completed|Overdue)$/.test(r.status), 'Dec 4 (c): the side menu gains only Projects; the Project Tracker has the picker, summary, timeline & milestones, Gantt chart, project calendar, upcoming activities and key dates ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d4c_projects.png' });
  // everything opens: milestone step, Gantt row, subtask row, key date, upcoming, project calendar chips
  r = await p.evaluate(() => { const res = {}; const cl = () => { const t = document.getElementById('cal-item'); const v = t && !t.classList.contains('hidden') ? t.innerText : ''; calItemClose(); return v; };
    document.querySelector('#cal-modal .pj-step').click(); res.step = /Milestone details/i.test(res.s1 = cl());
    document.querySelector('#cal-modal .pj-gr:not(.pj-gh)').click(); res.row = /Task details/i.test(cl()) ;
    document.querySelector('#cal-modal .pj-chev').click(); res.kids = document.querySelectorAll('#cal-modal .pj-gr.kid').length; document.querySelector('#cal-modal .pj-gr.kid').click(); res.kid = /Subtask details/i.test(cl());
    document.querySelector('#cal-modal .pj-kd').click(); res.kd = /Milestone details/i.test(cl());
    const up = document.querySelector('#cal-modal .pj-up'); if (up) { up.click(); res.up = cl().length > 0 } else res.up = 'none';
    const cc = document.querySelector('#cal-modal .pj-cc'); if (cc) { cc.click(); res.cc = cl().length > 0 } else res.cc = 'none';
    const sumB = document.querySelector('#cal-modal .pj-id'); sumB.click(); res.sum = /Event details/i.test(cl());
    return res; });
  ok(r.step && r.row && r.kids === 2 && r.kid && r.kd && r.up !== false && r.cc !== false && r.sum, 'everything on the Projects page opens: milestones (timeline, key dates), tasks and subtasks (Gantt), activities and the project ' + JSON.stringify(r));
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Store network rollout'); calPartOpen(it.id, 'task', it.subs[0].id); const t = document.getElementById('cal-item').innerText; const btn = [...document.querySelectorAll('#cal-item button')].find(b => /Mark as done/.test(b.textContent)); btn.click(); const done = CAL.find(x => x.id === it.id).subs[0].done; const again = /Mark as not done/.test(document.getElementById('cal-item').innerText); [...document.querySelectorAll('#cal-item button')].find(b => /Mark as not done/.test(b.textContent)).click(); const undone = !CAL.find(x => x.id === it.id).subs[0].done; calItemClose(); return { t: /Assigned to/.test(t) && /Haina Azuela/.test(t) && /Subtasks/.test(t), done, again, undone }; });
  ok(r.t && r.done && r.again && r.undone, 'a task\'s details show its dates, assignees and subtasks, and Mark as done / not done saves straight away ' + JSON.stringify(r));
  r = await p.evaluate(() => { const before = document.querySelectorAll('#cal-modal .pj-gr:not(.pj-gh):not(.kid)').length; [...document.querySelectorAll('#cal-modal .pj-kpi')].find(b => /Completed/.test(b.innerText)).click(); const after = document.querySelectorAll('#cal-modal .pj-gr:not(.pj-gh):not(.kid)').length; const chip = !!document.querySelector('#cal-modal .pj-chip'); PJ.f = ''; calDraw(false); [...document.querySelectorAll('#cal-modal .pj-seg button')].find(b => b.textContent === 'Agenda').click(); const ag = !!document.querySelector('#cal-modal .pj-ag'); PJ.cv = 'month'; calDraw(false); return { before, after, chip, ag }; });
  ok(r.before === 1 && r.after === 0 && r.chip && r.ag, 'the task counts filter the Gantt chart; the project calendar switches to Agenda ' + JSON.stringify(r));
  // events linked to the project; project tasks show in the main calendar and open the task
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Store network rollout'); calSec('cal'); calAt(calAddK(k, 3), 15 * 60); const has = !!document.getElementById('ci-pjid'); document.getElementById('ci-title').value = 'Vendor sync for rollout'; document.getElementById('ci-pjid').value = it.id; document.getElementById('ci-pjid').dispatchEvent(new Event('change')); calItemSave(); const ev = CAL.find(x => x.title === 'Vendor sync for rollout'); calSec('proj'); PJ.cv = 'agenda'; PJ.d = k; calDraw(false); const inProj = /Vendor sync for rollout/.test(document.querySelector('#cal-modal .mc-main').innerText) && /Vendor sync for rollout/.test(document.querySelector('#cal-modal .mc-right').innerText); PJ.cv = 'month'; calSec('cal');
    const due = it.subs[0].d2 || it.subs[0].d; const chip = calItems('Jeff Bote', due).find(x => x.title === 'Order the switches' && x.kind === 'task'); calItemOpen(chip.id); const opens = /Task details/i.test(document.getElementById('cal-item').innerText); calItemClose(); return { has, link: ev && ev.projId === it.id, inProj, chip: !!chip, opens }; }, k);
  ok(r.has && r.link && r.inProj && r.chip && r.opens, 'an event can be "Part of project" (it shows in the project calendar and upcoming); project tasks show in the main calendar on their due day and open their details ' + JSON.stringify(r));
  // a several-day event is a span, not something to do every day
  r = await p.evaluate(k => { CAL.push({ id: 'span1', title: 'Conference week', typ: 'event', kind: 'meeting', scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', s: calMs(k, '09:00'), e: calMs(calAddK(k, 4), '17:00'), dk: k, dk2: calAddK(k, 4), links: [], subs: [], rm: [] }); calOpen(k, 'Jeff Bote'); calSec('cal'); calView('month'); const cell = d => document.querySelector(`#cal-modal .mc-d[data-k="${calAddK(k, d)}"]`); const first = !!cell(0) && /Conference week/.test(cell(0).innerText) && !cell(0).querySelector('.mc-span'); const c2 = cell(2), span2 = !!(c2 && c2.querySelector('.mc-span')), chip2 = c2 ? [...c2.querySelectorAll('*')].some(e => e.className && /chip/.test(String(e.className)) && /Conference week/.test(e.textContent) && !e.classList.contains('mc-span')) : false; const focus = calFocusCard('Jeff Bote', calAddK(k, 2)); const upd = [0, 1, 2, 3].map(d => calFor('Jeff Bote', calAddK(k, d)).filter(x => x.id === 'span1' && !x._cont).length); CAL = CAL.filter(x => x.id !== 'span1'); return { first, span2, chip2, focus: /Conference week/.test(focus), upd }; }, k);
  ok(r.first && r.span2 && !r.chip2 && !r.focus && JSON.stringify(r.upd) === '[1,0,0,0]', 'a several-day event shows once and as a thin span on the following days (not as something to do every day; not in Today\'s Focus there) ' + JSON.stringify(r));
  await p.evaluate(() => calClose());
  ok(!errs.length, 'no browser errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log('RESULT: ' + (fails ? 'FAIL (' + fails + ')' : 'PASS')); process.exit(fails ? 1 : 0);
})();
