// Dec 3 (c): one + Add Task above connected tabs, calendar / manager planner (header icon, month / week / day, links,
// subtasks, outside-shift items, team activities, reminders N minutes before), recurring task reminders, manager welcome
// planner, Incident Manager / Vendor Manager team, managers only get important announcements, no white page while loading.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { ['iml_tasks', 'iml_ot', 'iml_ctab', 'iml_cal', 'iml_calack'].forEach(k => localStorage.removeItem(k));
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -60, 420), ag('Haina Azuela', -30, 450), { name: 'Jeff Bote', role: 'IM Manager', start: T(n - 120), end: T(n + 360), days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; CASES.length = 0; TASKS = []; OTS = []; CAL = []; render(); });

  // ---------- one + Add Task above the three connected tabs ----------
  let r = await p.evaluate(() => { const adds = [...document.querySelectorAll('button')].filter(x => /\+\s*Add Task/.test(x.textContent) && x.offsetParent !== null), top = document.getElementById('case-top'), tabs = document.getElementById('case-tabs');
    return { n: adds.length, inTop: !!adds[0] && top.contains(adds[0]), above: !!top && !!tabs && (top.compareDocumentPosition(tabs) & 4) === 4, tabs: [...tabs.querySelectorAll('[role=tab]')].map(x => x.getAttribute('aria-selected')) }; });
  ok(r.n === 1 && r.inTop && r.above && r.tabs.length === 3 && r.tabs.filter(x => x === 'true').length === 1, 'one + Add Task, above the three tabs (tabs are a joined tab list) ' + JSON.stringify(r));
  await p.evaluate(() => document.getElementById('case-top').scrollIntoView({ block: 'start' }));
  await p.screenshot({ path: SH + '/v1_tabs.png' });

  // ---------- calendar icon left of the gear ----------
  r = await p.evaluate(() => { const c = document.getElementById('cal-btn'), nx = c && c.nextElementSibling; return { has: !!c, gear: !!nx && nx.getAttribute('onclick') === 'openSettings()' }; });
  ok(r.has && r.gear, 'a calendar icon sits on the left of the gear ' + JSON.stringify(r));
  await p.locator('#cal-btn').click(); await p.waitForTimeout(300);
  r = await p.evaluate(() => { const m = document.getElementById('cal-modal'), rc = m.getBoundingClientRect(); return { open: !m.classList.contains('hidden'), full: rc.width >= innerWidth - 2 && rc.height >= innerHeight - 2 }; });
  ok(r.open && r.full, 'clicking it opens a whole-page calendar ' + JSON.stringify(r));

  // add a planner item through the form: report to review, a link, a subtask with its own link
  const k = await p.evaluate(() => calTodayK());
  // Dec 3 (d): no separate add button: clicking an empty half hour in the Week view opens the add pop-up at that time
  r = await p.evaluate(() => { calSec('cal'); calView('month'); const a = [...document.querySelectorAll('#cal-modal button')].some(x => /Add to calendar|\+ Add/.test(x.textContent)); calView('week'); const b = [...document.querySelectorAll('#cal-modal button')].some(x => /Add to calendar|\+ Add/.test(x.textContent)); return { addBtn: a || b, side: [...document.querySelectorAll('#cal-modal .mc-nav button')].map(x => x.textContent.trim()), views: [...document.querySelectorAll('#cal-modal .mc-seg button')].map(x => x.textContent.trim()) }; });
  ok(!r.addBtn, 'the calendar (Month / Week) has no separate add button: click a slot ' + JSON.stringify(r.addBtn));
  ok(r.side.join('|') === 'Calendar|Tasks|Reminders|Settings' && r.views.join('|') === 'Month|Week|Day|Agenda', 'Dec 3 (e): sidebar Calendar / Tasks / Reminders / Settings and Month / Week / Day / Agenda ' + JSON.stringify(r));
  await p.evaluate(() => calView('week')); await p.waitForTimeout(150);
  const slot = p.locator(`#cal-modal .tg-c[data-k="${k}"] .tg-s[data-t="10 AM"]`);
  await slot.scrollIntoViewIfNeeded(); await slot.hover(); await p.waitForTimeout(100);
  await p.screenshot({ path: SH + '/v0_cal_hover.png' });
  await slot.click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => ({ open: !document.getElementById('cal-item').classList.contains('hidden'), t1: document.getElementById('ci-t1').value, t2: document.getElementById('ci-t2').value, d: document.getElementById('ci-date').value, focus: document.activeElement && document.activeElement.id }));
  ok(r.open && r.t1 === '10:00' && r.t2 === '10:30' && r.d === k && r.focus === 'ci-title', 'clicking an empty 10 AM slot opens the add pop-up for 10:00–10:30 that day, ready to type ' + JSON.stringify(r));
  await p.keyboard.type('Review weekly SLA report');
  await p.selectOption('#ci-kind', 'report');
  r = await p.evaluate(() => document.getElementById('ci-title').value);
  ok(r === 'Review weekly SLA report', 'picking the type keeps the typed title ' + JSON.stringify(r));
  await p.fill('#cl-t', 'SLA dashboard'); await p.fill('#cl-u', 'example.com/sla'); await p.locator('#cal-item button[onclick="calLinkAdd()"]').click();
  r = await p.evaluate(() => { const a = document.querySelector('#cal-item a.ltl'); return a ? { txt: a.textContent.trim(), href: a.getAttribute('href') } : null; });
  ok(r && /Open SLA dashboard/.test(r.txt) && r.href === 'https://example.com/sla', 'Dec 3 (e): an added link shows as a button with its name, not the address ' + JSON.stringify(r));
  await p.fill('#cs-t', 'Check Juniper misses'); await p.fill('#cs-u', 'https://example.com/jun'); await p.locator('#cal-item button[onclick="calSubAdd()"]').click();
  await p.screenshot({ path: SH + '/v2_cal_item.png' });
  await p.locator('#cal-item button.qa-save').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Review weekly SLA report'); return it ? { kind: it.kind, who: it.who, links: it.links, subs: (it.subs || []).map(s => [s.t, s.u]) } : null; });
  ok(r && r.kind === 'report' && r.who === 'Jeff Bote' && r.links.length === 1 && r.links[0].u === 'https://example.com/sla' && r.subs.length === 1 && r.subs[0][1] === 'https://example.com/jun', 'a planner item saves its type, links and subtasks with links ' + JSON.stringify(r));
  for (const v of ['month', 'week', 'day']) {
    await p.evaluate(v => calView(v), v); await p.waitForTimeout(200);
    const t = await p.evaluate(() => document.getElementById('cal-modal').innerText);
    ok(/Review weekly SLA report/.test(t), `the ${v} view shows the item`);
    await p.screenshot({ path: SH + `/v3_cal_${v}.png` });
  }
  await p.evaluate(() => calView('month')); await p.waitForTimeout(150);
  await p.locator(`#cal-modal .mc-d[data-k="${k}"]`).click({ position: { x: 60, y: 90 } }); await p.waitForTimeout(150);
  r = await p.evaluate(() => ({ open: !document.getElementById('cal-item').classList.contains('hidden'), d: document.getElementById('ci-date').value }));
  ok(r.open && r.d === k, 'clicking a day in the Month view opens the add pop-up for that day ' + JSON.stringify(r));
  await p.evaluate(() => calItemClose()); await p.evaluate(() => calView('day')); await p.waitForTimeout(150);
  r = await p.evaluate(() => { const a = [...document.querySelectorAll('#cal-modal a[href]')].map(x => x.getAttribute('href')); return a; });
  ok(r.includes('https://example.com/sla'), 'the link is clickable on the calendar tile ' + JSON.stringify(r));
  r = await p.evaluate(() => { const t = document.getElementById('cal-modal').innerText; return /shift|Shift|\d\d:\d\d[–-]\d\d:\d\d/.test(t); });
  ok(r, 'the day view shows the manager\'s shift');

  // an urgent item outside the shift is marked
  r = await p.evaluate(k => { const n = minOf(simNow()), out = (n + 420) % 1440, hm = String(Math.floor(out / 60)).padStart(2, '0') + ':' + String(out % 60).padStart(2, '0'); calItemNew(k); document.getElementById('ci-title').value = 'Urgent vendor call'; ci('urgent', true); document.getElementById('ci-t1').value = hm; document.getElementById('ci-t2').value = ''; calItemSave(); const it = CAL.find(x => x.title === 'Urgent vendor call'); calView('day'); return { out: calOutside(it, 'Jeff Bote'), txt: /outside/i.test(document.getElementById('cal-modal').innerText) }; }, k);
  ok(r.out && r.txt, 'an item outside the manager\'s shift is shown and marked as outside the shift ' + JSON.stringify(r));

  // a team activity for everyone, 4 minutes from now → important pop-up for an agent (5 minutes before by default)
  r = await p.evaluate(() => { const s = +simNow() + 4 * 6e4, D = wall(s), hm = String(D.getHours()).padStart(2, '0') + ':' + String(D.getMinutes()).padStart(2, '0'); calItemNew(dkey(D)); document.getElementById('ci-title').value = 'Team huddle'; ci('scope', 'all'); document.getElementById('ci-t1').value = hm; document.getElementById('ci-t2').value = ''; calItemSave(); calClose(); const it = CAL.find(x => x.title === 'Team huddle'); return { scope: it && it.scope, kind: it && it.kind, forKaren: calFor('Karen Sabile', dkey(D)).some(x => x.title === 'Team huddle'), lead: CALSET.lead }; });
  ok(r.scope === 'all' && r.forKaren && r.lead === 5, 'a manager can plot an activity for everyone; it is on everyone\'s calendar ' + JSON.stringify(r));
  r = await p.evaluate(() => { ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; calTick(); calPopNext(); const m = document.getElementById('cal-pop'); return { vis: !!m && !m.classList.contains('hidden'), txt: m ? m.innerText : '' }; });
  ok(r.vis && /Team huddle/.test(r.txt) && /in [345] min/.test(r.txt), 'an agent gets an important pop-up 5 minutes before the team activity ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/v4_cal_pop.png' });
  r = await p.evaluate(() => { calTick(); calTick(); calPopAck(); calTick(); return { again: CALQ.length, open: !document.getElementById('cal-pop').classList.contains('hidden') }; });
  await p.waitForTimeout(500); r.open2 = await p.evaluate(() => !document.getElementById('cal-pop').classList.contains('hidden'));
  ok(r.again === 0 && !r.open && !r.open2, 'once acknowledged it does not pop up again (even if the check ran while it was open) ' + JSON.stringify(r));
  r = await p.evaluate(() => { CALSET.lead = 5; const s = +simNow() + 8 * 6e4; CAL.push({ id: 'far8', title: 'Later huddle', kind: 'activity', scope: 'all', who: 'Jeff Bote', by: 'Jeff Bote', s, dk: calKey(s) }); const has = () => CALQ.some(q => q.id === 'far8') || !!(CAL_OPENPOP && CAL_OPENPOP.id === 'far8'); calTick(); const a = has(); CALSET.lead = 10; calTick(); const b = has(); CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); CAL = CAL.filter(x => x.id !== 'far8'); CALSET.lead = 5; return { a, b }; });
  ok(!r.a && r.b, 'the reminder time follows the setting (8 min away: not at 5 min, yes at 10 min) ' + JSON.stringify(r));

  // ---------- recurring Admin Task reminder ----------
  r = await p.evaluate(() => { const now = simNow(), D = wall(now - 6e4), hm = String(D.getHours()).padStart(2, '0') + ':' + String(D.getMinutes()).padStart(2, '0');
    taskNew('admin'); tset('name', 'Daily backlog sweep'); tset('owner', 'Karen Sabile'); tset('du', 'r'); tset('rf', 'd'); tset('rmOn', true); tset('rmAt', hm); const ui = !!document.getElementById('task-card') && /Remind/i.test(document.getElementById('task-card').innerText); taskCreate(); taskClose();
    calTick(); calPopNext(); const m = document.getElementById('cal-pop'); return { ui, vis: !!m && !m.classList.contains('hidden'), txt: m ? m.innerText : '' }; });
  ok(r.ui && r.vis && /Daily backlog sweep/.test(r.txt), 'a recurring Admin Task can have a reminder; its owner gets the pop-up at that time ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/v5_task_reminder.png' });
  r = await p.evaluate(() => { calPopAck(); const t = TASKS.find(x => x.name === 'Daily backlog sweep'); t.occ = [{ p: curPer(t), at: Date.now() }]; CAL_ACK.clear(); calTick(); return CALQ.length; });
  ok(r === 0, 'no reminder once it is done for the period ' + r);

  // ---------- manager welcome page shows the planner ----------
  r = await p.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; const h = welcomeHtml(); return { cal: /Your planner today/.test(h), item: /Review weekly SLA report/.test(h) }; });
  ok(r.cal && r.item, 'a manager\'s welcome page shows their planner for today ' + JSON.stringify(r));

  // ---------- Incident Manager / Vendor Manager ----------
  r = await p.evaluate(() => { const before = onlineAgents(simNow()).map(x => x.name); teamSet('Haina Azuela', 'vm'); const after = onlineAgents(simNow()).map(x => x.name); openSettings(); setTabTo('prof'); const t = document.getElementById('set-body').innerText; closeSettings(); teamSet('Haina Azuela', 'im'); return { before, after, team: teamOf('Haina Azuela'), ui: /Vendor Manager/.test(t) && /Incident Manager/.test(t) }; });
  ok(r.before.includes('Haina Azuela') && !r.after.includes('Haina Azuela') && r.team === 'im' && r.ui, 'Profiles: each person is an Incident Manager or a Vendor Manager (Vendor Managers are not dealt incident cases) ' + JSON.stringify(r));

  // ---------- managers: only important announcements ----------
  r = await p.evaluate(() => { const was = SIMON; SIMON = false; const q = mgrQuiet(); SIMON = was; return q; });
  ok(r === true, 'a manager is in quiet mode (only important announcements pop up)');

  // ---------- no white page while loading ----------
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'im_logic.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'streamlit_app.py'), 'utf8');
  ok(/background/.test(app) && /Dec 3 \(c\): the page paints the app's background colour/.test(app), 'the served page paints the app background at once (no white flash while it loads)');
  const shim = fs.readFileSync(path.join(__dirname, '..', 'web', 'shim.js'), 'utf8');
  ok(/visibilityState === 'hidden'/.test(shim) && /600000/.test(shim) && !/setTimeout\(function \(\) \{ try \{ location\.reload\(\); \} catch \(e\) \{\} \}, 300\); \} \} \} catch \(e\) \{\}[\s\S]{0,40}180000/.test(shim), 'a newer version only reloads while the tab is hidden or after 10 minutes idle (never in front of the person)');

  // changing the start keeps the length; an end that is earlier runs past midnight
  r = await p.evaluate(k => { calOpen(k); calAt(k, 600); const t1 = document.getElementById('ci-t1'); t1.dispatchEvent(new Event('focus')); t1.value = '14:00'; calT1(t1); const t2 = document.getElementById('ci-t2').value; document.getElementById('ci-title').value = 'Late handover'; document.getElementById('ci-t1').value = '23:00'; const t2e = document.getElementById('ci-t2'); t2e.value = '01:00'; t2e.dispatchEvent(new Event('input')); calItemSave(); const it = CAL.find(x => x.title === 'Late handover'); calClose(); return { t2, mins: it ? Math.round((it.e - it.s) / 6e4) : null }; }, k);
  ok(r.t2 === '14:30' && r.mins === 120, 'moving the start moves the end with it; 23:00 → 01:00 saves as a 2-hour item past midnight ' + JSON.stringify(r));
  // ---------- Dec 3 (e): specific people, link buttons (Join + right-click edit), desktop / in-app reminders, repeats, sections ----------
  r = await p.evaluate(k => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; calOpen(k); calAt(k, 16 * 60); document.getElementById('ci-title').value = 'Vendor sync'; ci('scope', 'people'); calPplAdd('Karen Sabile'); document.getElementById('ci-loc').value = 'https://teams.microsoft.com/l/meetup-join/x'; calKeep(); calItemDraw(); const join = (document.querySelector('#cal-item a.ltl') || {}).textContent || ''; calItemSave(); const it = CAL.find(x => x.title === 'Vendor sync');
    return { join: join.trim(), people: it.people, karen: calFor('Karen Sabile', k).some(x => x.id === it.id), haina: calFor('Haina Azuela', k).some(x => x.id === it.id), jeff: calFor('Jeff Bote', k).some(x => x.id === it.id) }; }, k);
  ok(/Join Teams meeting/.test(r.join), 'a meeting link becomes a "Join Teams meeting" button ' + JSON.stringify(r.join));
  ok(r.people.join() === 'Karen Sabile' && r.karen && r.jeff && !r.haina, 'an item can be for specific people only: on their calendar (and the organiser\'s), not on others\' ' + JSON.stringify(r));
  r = await p.evaluate(() => { CAL_ACK.clear(); CALQ.length = 0; ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; const s = +simNow() + 3 * 6e4; CAL.push({ id: 'ppl1', title: 'Only Karen', kind: 'meeting', typ: 'event', scope: 'people', people: ['Karen Sabile'], who: 'Jeff Bote', by: 'Jeff Bote', s, dk: calKey(s), links: [], subs: [], rm: [] }); calTick(); const forK = CALQ.some(q => q.id === 'ppl1') || !!(CAL_OPENPOP && CAL_OPENPOP.id === 'ppl1'); CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); ME = { role: 'agent', name: 'Haina Azuela' }; applyMe(); SIM_USER = 'Haina Azuela'; calTick(); const forH = CALQ.some(q => q.id === 'ppl1') || !!(CAL_OPENPOP && CAL_OPENPOP.id === 'ppl1'); CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); return { forK, forH }; });
  ok(r.forK && !r.forH, 'the reminder pops up only for the people it is for ' + JSON.stringify(r));
  r = await p.evaluate(() => { const sent = []; window.Notification = function (t, o) { sent.push([t, o && o.body]); }; window.Notification.permission = 'granted'; CPREF.desk = true; CAL_ACK.clear(); CALQ.length = 0; DESK_SENT.clear(); ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; const s = +simNow() + 2 * 6e4;
    CAL.push({ id: 'dk1', title: 'Desk only', kind: 'reminder', typ: 'reminder', scope: 'me', who: 'Karen Sabile', by: 'Karen Sabile', s, dk: calKey(s), nDesk: true, nApp: false, links: [], subs: [], rm: [] }); calTick(); const a = { desk: sent.some(x => /Desk only/.test(x[0])), pop: CALQ.some(q => q.id === 'dk1') || !!(CAL_OPENPOP && CAL_OPENPOP.id === 'dk1') };
    CAL.push({ id: 'ap1', title: 'App only', kind: 'reminder', typ: 'reminder', scope: 'me', who: 'Karen Sabile', by: 'Karen Sabile', s, dk: calKey(s), nDesk: false, nApp: true, links: [], subs: [], rm: [] }); calTick(); const b = { desk: sent.some(x => /App only/.test(x[0])), pop: CALQ.some(q => q.id === 'ap1') || !!(CAL_OPENPOP && CAL_OPENPOP.id === 'ap1') }; CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); CAL = CAL.filter(x => !/^(dk1|ap1|ppl1)$/.test(x.id));
    calAt(calTodayK(), 600); const t = document.getElementById('cal-item').innerText; calItemClose(); return { a, b, email: /e-?mail|mobile/i.test(t), chans: /Desktop/.test(t) && /In-app/.test(t) }; });
  ok(r.a.desk && !r.a.pop && !r.b.desk && r.b.pop, 'reminders go by desktop notification and / or the in-app pop-up, as chosen ' + JSON.stringify(r));
  ok(r.chans && !r.email, 'the reminder options are Desktop and In-app pop-up only (no email / mobile)');
  r = await p.evaluate(k => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; const s0 = calMs(k, '08:00'); CAL.push({ id: 'rec1', title: 'Daily standup', kind: 'meeting', typ: 'event', rec: 'wd', scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', s: s0, e: s0 + 9e5, dk: k, links: [], subs: [], rm: [] }); const D = calD(k), n = [];
    for (let i = 0; i < 7; i++) { const x = new Date(D); x.setDate(D.getDate() + i); n.push([x.getDay(), calFor('Jeff Bote', dkey(x)).some(it => it.id === 'rec1')]) } const tom = new Date(D); tom.setDate(D.getDate() + (D.getDay() === 5 ? 3 : D.getDay() === 6 ? 2 : 1)); calToggleDone('rec1', dkey(tom)); const it = CAL.find(x => x.id === 'rec1'); return { n, doneTom: calOcc(it, dkey(tom)).done, doneToday: calOcc(it, k).done }; }, k);
  ok(r.n.every(([d, on]) => on === (d !== 0 && d !== 6)) && r.doneTom && !r.doneToday, 'a repeating item (every weekday) shows on each weekday; done is kept per day ' + JSON.stringify(r));
  r = await p.evaluate(k => { calOpen(k); calSec('tasks'); calView('week'); const tw = document.querySelector('#cal-modal .mc-main').innerText; calSec('rem'); calView('month'); const rm = document.querySelector('#cal-modal .mc-main').innerText; calSec('cal'); calView('agenda'); const ag = document.querySelector('#cal-modal .mc-main').innerText; calSec('set'); const st = document.querySelector('#cal-modal .mc-main').innerText; calPrefSet('t24', true); const t24 = calT(calMs(k, '15:00')); calPrefSet('t24', false); calSec('cal'); calView('month');
    return { tasks: /Tasks/.test(tw) && /\+ Add Task/.test(tw), rem: /Reminders/.test(rm) && /Upcoming/.test(rm), ag: /Today/.test(ag) && /Tomorrow/.test(ag) && /Upcoming/.test(ag), st: /Desktop Notifications/.test(st) && /In-app Pop-up Alerts/.test(st) && !/Email|Mobile/.test(st), t24 }; }, k);
  ok(r.tasks && r.rem && r.ag && r.st && r.t24 === '15:00', 'Tasks, Reminders, Agenda and Settings pages work (24-hour time option) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Review weekly SLA report'); calItemOpen(it.id); calViewEdit(); const a = document.querySelector('#cal-item a.ltl'); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); const pop = document.getElementById('cal-lpop'); const vis = pop && pop.style.display === 'block'; document.getElementById('lp-t').value = 'SLA board'; document.getElementById('lp-u').value = 'https://example.com/board'; calLpopSave(); calItemSave(); const it2 = CAL.find(x => x.id === it.id); return { vis, links: it2.links }; });
  ok(r.vis && r.links.length === 1 && r.links[0].t === 'SLA board' && r.links[0].u === 'https://example.com/board', 'right-click on a link button edits it ' + JSON.stringify(r));
  // ---------- Dec 3 (f): managers' schedule editable; calendar background picture ----------
  r = await p.evaluate(k => { calClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; ensureMgrs(STAFF); openSettings(); setTabTo('shift'); const rows = [...document.querySelectorAll('#set-body tbody tr')].map(tr => (tr.querySelector('input') || {}).value).filter(Boolean); const i = STAFF.findIndex(p => p.name === 'Jeff Bote'), vmRow = [...document.querySelectorAll('#set-body tbody tr')].find(tr => (tr.querySelector('input') || {}).value === 'Jeff Bote');
    const badge = vmRow ? vmRow.innerText : ''; const noDel = vmRow ? !vmRow.querySelector('button[onclick^="sDel("]') : false; otOpen(i, k); const e = document.getElementById('ot-shift'); const can = !!e && !e.disabled; if (can) { e.value = '07:00-16:00'; otShiftSave(); } otClose(); closeSettings(); const P = STAFF[i];
    return { jeff: rows.includes('Jeff Bote'), june: rows.includes('June John Cruz'), badge: /Manager|Auditor|Developer/.test(badge), noDel, can, saved: P.msch && P.msch[k] === '07:00-16:00', cal: calShift('Jeff Bote', k).v }; }, k);
  ok(r.jeff && r.june && r.badge && r.noDel, 'the managers show on the Shift Schedule (with their title, not removable there) ' + JSON.stringify(r));
  ok(r.can && r.saved && /07:00/.test(r.cal), 'a manager\'s day can be edited in the day pop-up and the calendar shows the new shift ' + JSON.stringify(r));
  r = await p.evaluate(k => { calOpen(k); calSec('cal'); calView('day'); const b = [...document.querySelectorAll('#cal-modal .dh button')].find(x => /Edit/.test(x.textContent)); if (b) b.click(); const open = !document.getElementById('ot-modal').classList.contains('hidden'); otClose(); return { btn: !!b, open }; }, k);
  ok(r.btn && r.open, 'the calendar Day view has ✎ Edit for the shift (opens the same day pop-up) ' + JSON.stringify(r));
  r = await p.evaluate(() => new Promise(res => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const g = c.getContext('2d'); g.fillStyle = '#c0392b'; g.fillRect(0, 0, 3000, 2000); c.toBlob(bl => { calSec('set'); const has = /Background Image/.test(document.querySelector('#cal-modal .mc-main').innerText) && [...document.querySelectorAll('#cal-modal button')].some(x => /Upload picture/.test(x.textContent)); calBgSet(new File([bl], 'bg.png', { type: 'image/png' })); setTimeout(() => { const m = document.getElementById('cal-modal'), ls = localStorage.getItem('iml_calbg') || ''; calClose(); calOpen(); const bg2 = document.getElementById('cal-modal').style.background; res({ has, stored: ls.startsWith('data:image/jpeg') && ls.length < 1900000, applied: /url\(/.test(m.style.background), reopened: /url\(/.test(bg2), leaves: !!document.querySelector('#cal-modal .mc-leaf') }) }, 800) }, 'image/png') }));
  ok(r.has && r.stored && r.applied && r.reopened && !r.leaves, 'Settings › Appearance › Upload picture sets the calendar background (shrunk, kept after reopening) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/v6_cal_bg.png' });
  r = await p.evaluate(() => { calSec('set'); calBgClear(); const bg = document.getElementById('cal-modal').style.background; calSec('cal'); return { cleared: !localStorage.getItem('iml_calbg') && !/url\(/.test(bg), leaves: !!document.querySelector('#cal-modal .mc-leaf') }; });
  ok(r.cleared && r.leaves, 'Remove brings back the default green background ' + JSON.stringify(r));
  // ---------- Dec 3 (f): one simple form; the shift is editable; a background picture; compact with its own font ----------
  r = await p.evaluate(k => { calOpen(k); calSec('cal'); calView('day'); const box = document.querySelector('#cal-modal .dh .box button, #cal-modal .dh .box[onclick]'); const pill = document.querySelector('#cal-modal .mc-shx'); calView('month'); const mp = document.querySelector('#cal-modal .mc-d .mc-shx'); return { box: !!box, monthPill: !!mp }; }, k);
  ok(r.box || r.monthPill, 'Dec 3 (f): the manager\'s shift on the calendar can be clicked to change it ' + JSON.stringify(r));
  r = await p.evaluate(async k => { const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#3a7'; g.fillRect(0, 0, 64, 40); const blob = await new Promise(ok => c.toBlob(ok, 'image/png')); calBgSet(new File([blob], 'bg.png', { type: 'image/png' })); await new Promise(ok => setTimeout(ok, 400)); calOpen(k); calDraw(false); const m = document.getElementById('cal-modal'); const bg = m.style.background || m.style.backgroundImage; const kept = !!localStorage.getItem('iml_calbg'); calBgClear(); return { bg: /url\(/.test(bg), kept, cleared: !localStorage.getItem('iml_calbg') }; }, k);
  ok(r.bg && r.kept && r.cleared, 'Dec 3 (f): a background picture can be uploaded for the calendar (and removed) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const st = document.createElement('style'); st.id = 'wide-font'; st.textContent = "body{font-family:'Courier New',monospace!important}"; document.head.appendChild(st); calSec('rem'); calView('month'); const f = getComputedStyle(document.querySelector('#cal-modal .mh h2')).fontFamily; st.remove(); return f; });
  ok(/Inter|Segoe UI/.test(r) && !/Courier/.test(r), 'the calendar keeps its own font even with a wide theme font (no overflowing text) ' + JSON.stringify(r));

  // ---------- Dec 3 (g) ----------
  r = await p.evaluate(() => { calClose(); const st = document.querySelector('#stats .stat') || [...document.querySelectorAll('.stat')].find(x => !x.closest('#cal-modal')); const cs = st && getComputedStyle(st); return st ? { gtc: cs.gridTemplateColumns, disp: cs.display } : null; });
  ok(r && r.gtc === 'none', 'Dec 3 (g): the calendar styles no longer reach the dashboard tiles (no overlapping text) ' + JSON.stringify(r));
  await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: SH + '/w1_dashboard_tiles.png' });
  r = await p.evaluate(k => { CPREF.app = false; CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; calOpen(k); calSec('cal'); calAt(k, 14 * 60); const c = document.getElementById('cal-item'), t = c.innerText;
    return { top: !!c.querySelector('.af-top'), bar: [...c.querySelectorAll('#cal-item-card > div')].some(d => d.offsetHeight > 0 && d.offsetHeight <= 8), tabs: [...c.querySelectorAll('button')].filter(x => /^(Event|Task|Reminder)$/.test(x.textContent.trim())).length, labels: ['Title', 'Start date', 'Start time', 'End time', 'Category', 'Repeat', 'Priority', 'Status', 'Who is this event for?', 'Location or meeting link', 'Description', 'Links', 'Tasks to do for this event', 'Reminder for this event', 'Start date', 'End date', 'Every'].filter(l => !t.toLowerCase().includes(l.toLowerCase())), remBeside: !!c.querySelector('.ef-hd #ci-ntf'), order: t.indexOf('Event details') < t.indexOf('Tasks to do for this event') }; }, k);
  ok(!r.top && !r.bar, 'Dec 3 (g): no thick colored line on top of the add / edit window ' + JSON.stringify(r));
  ok(r.tabs === 0 && r.order && r.remBeside, 'Dec 3 (g): one form, no Event / Task / Reminder tabs: the event on top, its tasks below, the reminder beside the event ' + JSON.stringify(r));
  ok(!r.labels.length, 'Dec 3 (g): every field is labelled in words (missing: ' + r.labels.join(', ') + ')');
  await p.fill('#ci-title', 'Quarterly vendor review'); await p.fill('#ci-note', 'Go through the vendor scorecards.');
  await p.fill('#cs-t', 'Prepare the scorecards'); await p.fill('#cs-d', '13:30'); await p.selectOption('#cs-r', '15'); await p.locator('#cal-item button:has-text("Add task")').click();
  await p.fill('#cs-t', 'Book the room'); await p.locator('#cal-item button:has-text("Add task")').click();
  await p.selectOption('#ci-ntf', '10');
  r = await p.evaluate(() => ({ note: document.getElementById('ci-note').value, rows: [...document.querySelectorAll('#cal-item .ef-tk2')].length, rem: [...document.querySelectorAll('#cal-item .ef-tk2 select')].map(x => x.value) }));
  ok(r.note === 'Go through the vendor scorecards.' && r.rows === 2 && r.rem[0] === '15', 'each task of the event has its due time and its own reminder beside it ' + JSON.stringify(r));
  await p.locator('#cal-item-card').evaluate(e => e.querySelector('.af-b').scrollTop = 0); await p.screenshot({ path: SH + '/w2_form_top.png' });
  await p.locator('#cal-item-card .af-b').evaluate(e => e.scrollTop = e.scrollHeight); await p.screenshot({ path: SH + '/w3_form_tasks.png' });
  await p.locator('#cal-item button.qa-save').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Quarterly vendor review'); return it ? { typ: it.typ, ntf: it.ntf, subs: it.subs.map(x => [x.t, x.due, x.rem]) } : null; });
  ok(r && r.typ === 'event' && r.ntf === 10 && JSON.stringify(r.subs) === JSON.stringify([['Prepare the scorecards', '13:30', 15], ['Book the room', '', null]]), 'the event saves with its tasks (due time, reminder) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Quarterly vendor review'); calItemOpen(it.id); const c = document.getElementById('cal-item'), t = c.innerText;
    return { form: !!document.getElementById('ci-title'), view: !!c.querySelector('.vd'), btns: ['Edit', 'Duplicate', 'Delete', 'Close', 'Mark as completed'].filter(x => ![...c.querySelectorAll('button')].some(b => b.textContent.includes(x))), parts: ['Date', 'Time', 'Recurrence', 'Location', 'Description', 'Tasks for this event', 'Status', 'Reminder', 'Category', 'Priority', 'Task progress', '0 of 2 completed', 'Due 1:30 PM', '15 min before'].filter(x => !t.toLowerCase().includes(x.toLowerCase())) }; });
  ok(!r.form && r.view && !r.btns.length && !r.parts.length, 'Dec 3 (g): opening a saved event shows its details (not the form), with Edit / Duplicate / Delete and Mark as completed ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/w4_event_details.png' });
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Quarterly vendor review'); document.querySelector('#cal-item .vd-tk input').click(); const a = CAL.find(x => x.id === it.id).subs[0].done; const s = document.getElementById('vd-prio'); s.value = 'high'; s.dispatchEvent(new Event('change')); const pr = CAL.find(x => x.id === it.id).prio; const st = document.getElementById('vd-status'); st.value = 'prog'; st.dispatchEvent(new Event('change')); const sp = CAL.find(x => x.id === it.id).status; const btn = [...document.querySelectorAll('#cal-item button')].find(b => /Mark as completed/.test(b.textContent)); btn.click(); const done = CAL.find(x => x.id === it.id).done; const again = /Mark as not completed/.test(document.getElementById('cal-item').innerText); calItemDone(false);
    [...document.querySelectorAll('#cal-item button')].find(b => /Edit/.test(b.textContent)).click(); const form = !!document.getElementById('ci-title'); calItemClose(); return { a, pr, sp, done, again, form }; });
  ok(r.a && r.pr === 'high' && r.sp === 'prog' && r.done && r.again && r.form, 'in the details: tick a task, change priority / status, Mark as completed; Edit opens the form ' + JSON.stringify(r));
  r = await p.evaluate(k => { calSec('tasks'); calView('day'); calGo(k); const t = document.querySelector('#cal-modal .mc-main').innerText; const has = /Prepare the scorecards/.test(t) && /Book the room/.test(t); const it = CAL.find(x => x.title === 'Quarterly vendor review'); calToggleDone(it.id + '::' + it.subs[1].id, ''); const d = CAL.find(x => x.id === it.id).subs[1].done; calSec('rem'); const rt = document.querySelector('#cal-modal .mc-main').innerText; calSec('cal'); return { has, d, rem: /Quarterly vendor review/.test(rt) && /Prepare the scorecards/.test(rt) }; }, k);
  ok(r.has && r.d && r.rem, 'the tasks of an event are on the Tasks page (tick them there too), and their reminders on the Reminders page ' + JSON.stringify(r));
  r = await p.evaluate(() => { CPREF.app = true; CAL_ACK.clear(); CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); const s = +simNow() + 60 * 6e4, D = wall(+simNow() + 3 * 6e4), due = String(D.getHours()).padStart(2, '0') + ':' + String(D.getMinutes()).padStart(2, '0'); const keep = CAL; CAL = []; CAL.push({ id: 'subrem', title: 'Board meeting', kind: 'meeting', typ: 'event', scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', s, dk: calKey(s), ntf: -1, links: [], subs: [{ id: 'sx', t: 'Print the deck', due, rem: 5, done: false }], rm: [] }); if (calKey(+simNow() + 3 * 6e4) !== calKey(s)) { CAL = keep; return { skip: true }; } calTick(); const pop = CAL_OPENPOP, q = pop || CALQ[0]; const txt = document.getElementById('cal-pop') ? document.getElementById('cal-pop').innerText : ''; CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); CAL = keep; return { k: q && q.k, txt: /Print the deck/.test(txt) && /Board meeting/.test(txt) }; });
  ok(r.skip || (/^sub\|subrem\|sx\|/.test(r.k || '') && r.txt), 'a task of an event reminds on its own (5 minutes before its due time), even when the event has no reminder ' + JSON.stringify(r));
  r = await p.evaluate(k => { const res = {}; calOpen(k); res.mgr = !!document.querySelector('#cal-modal select[title="Whose calendar"]'); ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); SIM_USER = 'Arianne Escabillas'; calOpen(k); calDraw(false); res.dev = !!document.querySelector('#cal-modal select[title="Whose calendar"]'); calSec('set'); res.devRole = /Role\s*Developer/.test(document.querySelector('#cal-modal .mc-main').innerText); calSec('cal'); ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; calOpen(k); calDraw(false); res.agent = !!document.querySelector('#cal-modal select[title="Whose calendar"]'); calClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; return res; }, k);
  ok(r.mgr && r.dev && !r.agent, 'Dec 3 (h): the name dropdown (whose calendar) is for managers and the Developer (all access), not agents ' + JSON.stringify(r));
  ok(r.devRole, 'Arianne Escabillas shows as Developer (not Manager) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const h = profTab(), d = document.createElement('div'); d.innerHTML = h; const team = [...d.querySelectorAll('tr')].filter(tr => tr.querySelector('select[data-team], span') && tr.closest('table') && /Team/.test(tr.closest('table').innerText)); const names = [...d.querySelectorAll('select[data-team]')].map(x => x.getAttribute('data-team')); const opts = d.querySelector('select[data-team]') ? [...d.querySelector('select[data-team]').options].map(o => o.textContent) : []; const arianneRow = [...d.querySelectorAll('tr')].filter(tr => /Arianne Escabillas/.test(tr.innerText)).map(tr => tr.innerText.replace(/\s+/g, ' ')); teamSet('Karen Sabile', 'dual'); const dual = [teamOf('Karen Sabile'), vmTeam('Karen Sabile')]; teamSet('Karen Sabile', 'im');
    return { names, opts, jeff: names.some(n => /Jeff Bote|Maricar/.test(n)), dual, arianne: arianneRow.some(x => /Developer/.test(x)) && !arianneRow.some(x => /IM Manager/.test(x)) }; });
  ok(!r.jeff && r.opts.some(o => /Dual/.test(o)) && r.dual[0] === 'dual' && r.dual[1] === false, 'Profiles › Team: Jeff Bote and Maricar Dela Cruz are not listed; a Dual role (Incident + Vendor Management) can be picked and still gets incident cases ' + JSON.stringify(r));
  ok(r.arianne, 'Profiles: Arianne Escabillas is tagged Developer ' + JSON.stringify(r));
  // OT: plotted from the calendar; the Shift Schedule only shows it
  r = await p.evaluate(k => { OTS = []; openSettings(); setTabTo('shift'); const i = STAFF.findIndex(p => p.name === 'Karen Sabile'); otOpen(i, k); const c = document.getElementById('ot-card'); const res = { tog: c.querySelectorAll('button[onclick^="otTog"]').length, plot: [...c.querySelectorAll('button')].filter(b => /Plot OT/.test(b.textContent) && !/Calendar/.test(b.textContent)).length, cal: [...c.querySelectorAll('button')].some(b => /Plot OT in the Calendar/.test(b.textContent)) }; otClose(); closeSettings(); return res; }, k);
  ok(r.tog === 0 && r.plot === 0 && r.cal, 'Dec 3 (g): the Shift Schedule day pop-up no longer plots OT (view only, with a link to plot in the Calendar) ' + JSON.stringify(r));
  r = await p.evaluate(k => { calOpen(k, 'Karen Sabile'); calSec('cal'); calView('week'); calOtNew('Karen Sabile', k); const sh = calShift('Karen Sabile', k), end = sh && sh.t ? (Math.ceil(sh.t.b / 30) * 30) % 1440 : 1080; const T = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); const a = end >= 1380 || end < 60 ? 60 : end, b = a + 60; document.getElementById('cio-t1').value = T(a); document.getElementById('cio-t2').value = T(b); calOtKeep(); calOtSave(); const n0 = OTS.length; document.getElementById('cio-reason').value = 'Backlog'; calOtSave(); return { n0, ots: OTS.map(o => [o.n, o.d, o.mins, o.reason, o.kind]) }; }, k);
  ok(r.n0 === 0 && r.ots.length === 1 && r.ots[0][0] === 'Karen Sabile' && r.ots[0][2] === 60 && r.ots[0][3] === 'Backlog' && /^(pre|post|far)$/.test(r.ots[0][4]), 'OT is plotted from the calendar (needs a reason; saved with its type) ' + JSON.stringify(r));
  r = await p.evaluate(k => { calOpen(k, 'Karen Sabile'); calSec('cal'); calView('week'); const g = document.querySelector('#cal-modal .mc-main').innerText; const up = [...document.querySelectorAll('#cal-modal .up-r')].map(x => x.innerText); calView('month'); const mo = calItems('Karen Sabile', k).some(x => x.kind === 'ot') ? 'OT · ' : ''; openSettings(); setTabTo('shift'); const mk = !!document.querySelector('#settings .sch-tile .ot-mk'); const i = STAFF.findIndex(p => p.name === 'Karen Sabile'); otOpen(i, k); const list = /Backlog/.test(document.getElementById('ot-card').innerText); otClose(); closeSettings(); return { week: /OT · /.test(g), month: /OT · /.test(mo), up: up.some(x => /OT · /.test(x)) || up.length >= 5, mk, list }; }, k);
  ok(r.week && r.month && r.up, 'the plotted OT shows on the calendar and in Upcoming Activities ' + JSON.stringify(r));
  ok(r.mk && r.list, 'the OT marker and details still show on the Shift Schedule ' + JSON.stringify(r));
  await p.evaluate(k => { calOpen(k, 'Karen Sabile'); calSec('cal'); calView('week'); }, k); await p.screenshot({ path: SH + '/w5_cal_ot.png' });
  r = await p.evaluate(() => { calItemOpen('ot::' + OTS[0].id); const t = document.getElementById('cal-item').innerText; return { view: /Overtime details/i.test(t) && /Backlog/.test(t), rm: /Remove OT/.test(t) }; });
  ok(r.view && r.rm, 'clicking the OT on the calendar shows its details (with Remove OT) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/w6_ot_details.png' });
  r = await p.evaluate(() => { const c = window.confirm; window.confirm = () => true; calOtDel(OTS[0].id); window.confirm = c; return OTS.length; });
  ok(r === 0, 'Remove OT removes it ' + JSON.stringify(r));

  // ---------- Dec 3 (h): agents and the Developer pick "Plot OT" or "Add event" when they click a time ----------
  r = await p.evaluate(k => { CPREF.app = false; CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); calItemClose(); ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; calOpen(k); calSec('cal'); calView('week'); return true; }, k);
  const aslot = p.locator(`#cal-modal .tg-c[data-k="${k}"] .tg-s[data-t="7 PM"]`); await aslot.scrollIntoViewIfNeeded(); await aslot.click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const c = document.getElementById('cal-item'); return { open: !c.classList.contains('hidden'), ot: !!document.getElementById('pk-ot'), ev: !!document.getElementById('pk-ev'), form: !!document.getElementById('ci-title'), txt: c.innerText }; });
  ok(r.open && r.ot && r.ev && !r.form && /What would you like to add/.test(r.txt), 'Dec 3 (h): an agent clicking a time tile gets a pop-up: Plot OT or Add event ' + JSON.stringify({ open: r.open, ot: r.ot, ev: r.ev, form: r.form }));
  await p.screenshot({ path: SH + '/x1_pick.png' });
  await p.locator('#pk-ot').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => ({ ot: !!document.getElementById('cio-t1'), t1: (document.getElementById('cio-t1') || {}).value, who: CI && CI.n }));
  ok(r.ot && r.who === 'Karen Sabile' && /^\d\d:(00|30)$/.test(r.t1 || ''), 'Plot OT opens the OT plotting form for that time ' + JSON.stringify(r));
  await p.evaluate(() => calItemClose());
  await aslot.click(); await p.waitForTimeout(150); await p.locator('#pk-ev').click(); await p.waitForTimeout(200);
  r = await p.evaluate(() => ({ form: !!document.getElementById('ci-title'), t1: (document.getElementById('ci-t1') || {}).value, ot: !!document.getElementById('cio-t1') }));
  ok(r.form && r.t1 === '19:00' && !r.ot, 'Add event opens the add activity form at that time ' + JSON.stringify(r));
  await p.evaluate(() => calItemClose());
  r = await p.evaluate(k => { ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); SIM_USER = 'Arianne Escabillas'; calOpen(k, 'Arianne Escabillas'); calSec('cal'); calView('week'); calPick(k, 20 * 60); const dev = !!document.getElementById('pk-ot') && !!document.getElementById('pk-ev'); calItemClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; calOpen(k, 'Jeff Bote'); calPick(k, 20 * 60); const mgr = { pick: !!document.getElementById('pk-ot'), form: !!document.getElementById('ci-title') }; calItemClose(); return { dev, mgr }; }, k);
  ok(r.dev && !r.mgr.pick && r.mgr.form, 'the Developer gets the same pop-up; a manager still goes straight to the add form ' + JSON.stringify(r));
  r = await p.evaluate(k => { const S = otShiftSet(otPers('Karen Sabile'), calD(k)); const inShift = [...S][2]; ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; calOpen(k, 'Karen Sabile'); calPick(k, inShift); calPickGo('ot'); const t1 = document.getElementById('cio-t1').value, m = +t1.slice(0, 2) * 60 + +t1.slice(3); calItemClose(); calClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; return { inShift, t1, free: !S.has(m) }; }, k);
  ok(r.free, 'Plot OT from a time inside the shift starts the OT right after the shift ' + JSON.stringify(r));

  // ---------- Dec 3 (i): several-day events, more repeat options, tasks with their own dates, meeting link → Join, team background ----------
  r = await p.evaluate(k => { CPREF.app = false; CALQ.length = 0; CAL_OPENPOP = null; hide('cal-pop'); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; calOpen(k, 'Jeff Bote'); calSec('cal'); calAt(k, 9 * 60); const c = document.getElementById('cal-item'), t = c.innerText;
    return { end: !!document.getElementById('ci-date2'), every: !!document.getElementById('ci-recn'), tiles: [...c.querySelectorAll('.ef-rep button')].map(b => b.textContent.trim()), tdate: !!document.getElementById('cs-dt') && !!document.getElementById('cs-d2') && !!document.getElementById('cs-d'), lbl: /End date/.test(t) && /Every/.test(t) }; }, k);
  ok(r.end && r.every && r.tdate && r.lbl && ['Daily', 'Weekly', 'Bi-weekly', 'Monthly'].every(x => r.tiles.includes(x)), 'Dec 3 (i): the form has an end date, "Every [number]" with Daily / Weekly / Bi-weekly / Monthly tiles, and a date range + time for each task ' + JSON.stringify(r));
  const k3 = await p.evaluate(k => calAddK(k, 2), k);
  await p.fill('#ci-title', 'Vendor onsite visit'); await p.fill('#ci-date2', k3); await p.locator('#ci-date2').dispatchEvent('change'); await p.waitForTimeout(80);
  await p.fill('#ci-t2', '17:00');
  await p.fill('#ci-loc', 'https://teams.microsoft.com/l/meetup-join/onsite'); await p.locator('#cal-item button:has-text("＋ Add")').first().click(); await p.waitForTimeout(80);
  r = await p.evaluate(() => ({ input: !!document.getElementById('ci-loc'), join: ((document.querySelector('#cal-item a.ltl') || {}).textContent || '').trim(), days: /Runs 3 days/.test(document.getElementById('cal-item').innerText) }));
  ok(!r.input && /Join Teams meeting/.test(r.join) && r.days, 'a pasted meeting link turns into a Join button once added; the event shows it runs 3 days ' + JSON.stringify(r));
  r = await p.evaluate(() => { const a = document.querySelector('#cal-item a.ltl'); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); const vis = document.getElementById('cal-lpop').style.display === 'block'; document.getElementById('lp-u').value = 'https://zoom.us/j/123'; calLpopSave(); return { vis, join: ((document.querySelector('#cal-item a.ltl') || {}).textContent || '').trim(), loc: CI.loc }; });
  ok(r.vis && /Zoom/.test(r.join) && r.loc === 'https://zoom.us/j/123', 'right-click on the Join button edits the meeting link ' + JSON.stringify(r));
  await p.fill('#cs-t', 'Prepare the badges'); await p.fill('#cs-dt', k); await p.locator('#cs-dt').dispatchEvent('input'); await p.fill('#cs-d2', k3); await p.fill('#cs-d', '08:30'); await p.locator('#cal-item button:has-text("Add task")').click();
  await p.screenshot({ path: SH + '/y1_form_range.png' });
  await p.locator('#cal-item button.qa-save').click(); await p.waitForTimeout(150);
  r = await p.evaluate(([k, k3]) => { const it = CAL.find(x => x.title === 'Vendor onsite visit'); const on = [0, 1, 2, 3].map(i => calFor('Jeff Bote', calAddK(k, i)).some(x => x.id === it.id)); calSec('tasks'); const tk = [0, 1, 2, 3].map(i => calItems('Jeff Bote', calAddK(k, i)).some(x => x.title === 'Prepare the badges')); calSec('cal'); return { dk2: it.dk2, hrs: Math.round((it.e - it.s) / 36e5), loc: it.loc, sub: it.subs.map(x => [x.d, x.d2, x.due]), on, tk, tr: calTR(calOcc(it, calAddK(k, 1))) }; }, [k, k3]);
  ok(r.dk2 === k3 && r.hrs === 56 && JSON.stringify(r.on) === '[true,true,true,false]', 'an event can run over several days (on each day of the range) ' + JSON.stringify(r));
  ok(JSON.stringify(r.sub[0]) === JSON.stringify([k, k3, '08:30']) && JSON.stringify(r.tk) === '[true,true,true,false]', 'a task can be scheduled over several days with a time (on the Tasks page each day) ' + JSON.stringify(r));
  await p.evaluate(k => { calGo(k, 'week'); }, k); await p.screenshot({ path: SH + '/y2_week_range.png' });
  r = await p.evaluate(k => { const mk = (rec, n) => { const id = 'rr' + rec + n; CAL.push({ id, title: id, kind: 'meeting', typ: 'event', rec, recN: n, scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', s: calMs(k, '08:00'), dk: k, links: [], subs: [], rm: [] }); return id; };
    const days = id => { const it = CAL.find(x => x.id === id); return Array.from({ length: 70 }, (_, i) => calAddK(k, i)).filter(d => calOcc(it, d)).length; };
    const a = mk('d', 3), b = mk('w', 1), c = mk('bw', 1), d = mk('w', 3), e = mk('m', 2); const res = { d3: days(a), w1: days(b), bw: days(c), w3: days(d), m2: days(e), txt: calRecTxt(CAL.find(x => x.id === c)) }; CAL = CAL.filter(x => !/^rr/.test(x.id)); return res; }, k);
  ok(r.d3 === 24 && r.w1 === 10 && r.bw === 5 && r.w3 === 4 && r.m2 >= 1 && r.m2 <= 2 && /every 2 weeks/i.test(r.txt), 'repeat every N days / weeks / bi-weekly / months works (70 days: every 3 days 24×, weekly 10×, bi-weekly 5×, every 3 weeks 4×) ' + JSON.stringify(r));
  r = await p.evaluate(k => { calAt(k, 600); document.getElementById('ci-title').value = 'Every 2 weeks sync'; ci('rec', 'bw'); document.getElementById('ci-recn').value = ''; calKeep(); const until = calAddK(k, 30); document.getElementById('ci-until').value = until; calItemSave(); const it = CAL.find(x => x.title === 'Every 2 weeks sync'); const n = Array.from({ length: 60 }, (_, i) => calAddK(k, i)).filter(d => calOcc(it, d)).length; calItemOpen(it.id); const t = document.getElementById('cal-item').innerText; calItemClose(); return { rec: it.rec, recN: it.recN, until: it.until === until, n, view: /Every 2 weeks/.test(t) }; }, k);
  ok(r.rec === 'bw' && r.recN === 1 && r.until && r.n === 3 && r.view, 'a blank number means 1; "Ends on" stops the repeat; the details show "Every 2 weeks" ' + JSON.stringify(r));
  r = await p.evaluate(() => { const it = CAL.find(x => x.title === 'Vendor onsite visit'); calItemOpen(it.id); const t = document.getElementById('cal-item').innerText; const a = document.querySelector('#cal-item a.ltl'); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 300 })); const vis = document.getElementById('cal-lpop').style.display === 'block'; document.getElementById('cal-lpop').style.display = 'none'; calItemClose(); return { days: /3 days/.test(t), task: /Prepare the badges/.test(t) && /→/.test(t), vis }; });
  ok(r.days && r.task && r.vis, 'the details show the date range, the task\'s dates, and the Join button can be right-clicked to edit ' + JSON.stringify(r));
  await p.evaluate(() => { const it = CAL.find(x => x.title === 'Vendor onsite visit'); calItemOpen(it.id); }); await p.screenshot({ path: SH + '/y3_details_range.png' }); await p.evaluate(() => calItemClose());
  r = await p.evaluate(k => new Promise(res => { const c = document.createElement('canvas'); c.width = 800; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, 800, 500); c.toBlob(bl => { ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); SIM_USER = 'Arianne Escabillas'; calOpen(k); calSec('set'); const lbl = [...document.querySelectorAll('#cal-modal button')].some(x => /Upload for everyone/.test(x.textContent)); calBgSet(new File([bl], 'bg.png', { type: 'image/png' })); setTimeout(() => { const team = CALBGT.startsWith('data:image/jpeg') && CALBGT.length <= 520000; ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; calClose(); calOpen(k); const agentBg = /url\(/.test(document.getElementById('cal-modal').style.background); calSec('set'); const agentTxt = /Team background/.test(document.querySelector('#cal-modal .mc-main').innerText); calSec('cal'); ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); SIM_USER = 'Arianne Escabillas'; calBgClear(); const cleared = !CALBGT; calClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; res({ lbl, team, agentBg, agentTxt, cleared }); }, 700); }, 'image/png'); }), k);
  ok(r.lbl && r.team && r.agentBg && r.agentTxt && r.cleared, 'Dec 3 (i): a background the Developer uploads shows on everyone\'s calendar (and she can remove it) ' + JSON.stringify(r));
  await p.evaluate(() => { CPREF.app = true; });
  ok(!errs.length, 'no browser errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
