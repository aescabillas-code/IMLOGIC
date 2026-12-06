// Dec 7 (a): Weekly / Daily tidy (whole-shift items in the All day row, at most 2 / 4 side by side, "+N more"), Agenda shows every
// activity, Focus for Today / Upcoming only what is assigned to the person, a manager's schedule from Calendar Settings, the
// published plan at full height, the calendar not redrawn behind Create Project, and a project from the Excel template.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
const TPL = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'pj_template_aoa.json'), 'utf8'));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = (n, s, e) => ({ name: n, role: 'Incident Manager', start: s || '15:00', end: e || '00:00', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Mark Reyes'), ag('Haina Azuela'), Object.assign(ag('Jeff Bote', '09:00', '18:00'), { role: 'IM Manager' })]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {} CPREF.app = false; CAL = []; return calTodayK(); });
  let r;
  // ---------- Weekly: whole-shift items in the All day row (3 shown, "+N more"); at most 3 side by side ----------
  r = await p.evaluate(k => { const K = 'Karen Sabile', mk = (i, o) => Object.assign({ id: 'w' + i, typ: 'task', kind: 'task', title: 'Item ' + i, dk: k, scope: 'me', who: K, by: K, ts: Date.now() }, o);
    calOpen(k, K); calSec('cal'); CAL.length = 0; for (let i = 0; i < 10; i++) CAL.push(mk(i, { title: 'Shift-long ' + i, s: calMs(k, '00:00'), e: null, allDay: true }));
    for (let i = 0; i < 6; i++) CAL.push(mk(20 + i, { title: 'Overlap ' + i, s: calMs(k, '16:00'), e: calMs(k, '17:00') }));
    CV.who = K; calGo(k, 'week'); calDraw(false); const col = document.querySelector(`#cal-modal .cv-col[data-k="${k}"]`), M = document.getElementById('cal-modal');
    const evs = [...col.querySelectorAll('.cv-ev')].map(x => x.textContent), more = col.querySelector('.cv-mr'), adCells = [...M.querySelectorAll('.cv-ad')], ad = adCells.find(x => /Shift-long/.test(x.textContent));
    const out = { ev: evs.length, shiftInGrid: evs.some(t => /Shift-long/.test(t)), more: more && more.textContent, adChips: ad && ad.querySelectorAll('.cv-chip').length, adMore: ad && (ad.querySelector('.cv-more') || {}).textContent };
    if (!more) return Object.assign(out, { dbg: calItems(K, k).map(x => x.title + ':' + !!x._fs + ':' + x.allDay + ':' + x._ad).slice(0, 12), cols: document.querySelectorAll('#cal-modal .cv-col').length, v: CV.v });
    more.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 400, clientY: 400 })); const menu = document.getElementById('cv-menu'); out.list = menu && menu.style.display !== 'none' ? menu.querySelectorAll('.cv-mri').length : 0;
    ad.querySelector('.cv-more').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 400, clientY: 300 })); out.list2 = document.getElementById('cv-menu').querySelectorAll('.cv-mri').length;
    const w = [...col.querySelectorAll('.cv-ev')].map(x => x.getBoundingClientRect().width); out.minW = Math.round(Math.min(...w)); out.colW = Math.round(col.getBoundingClientRect().width); return out; }, k);
  ok(r.ev === 1 && !r.shiftInGrid && r.more === '+5 more' && r.list === 5 && r.adChips === 2 && r.adMore === '+8 more' && r.list2 === 8 && r.minW > r.colW / 2 - 12,
    'Weekly: whole-shift items sit in the All day row (2 shown, "+8 more"), overlapping items at most 2 side by side with "+5 more", and each "+N more" lists the rest ' + JSON.stringify(r));
  await p.mouse.click(5, 5); await p.screenshot({ path: SH + '/d7a_week.png' });
  // ---------- Daily: up to 4 side by side, whole-shift items in the All day row ----------
  r = await p.evaluate(k => { calGo(k, 'day'); calDraw(false); const M = document.getElementById('cal-modal'), col = M.querySelector('.cv-g.day .cv-col');
    return { bars: col.querySelectorAll('.cv-wb').length, more: (col.querySelector('.cv-mr') || {}).textContent, shiftInGrid: [...col.querySelectorAll('.cv-wb')].some(x => /Shift-long/.test(x.textContent)), adChips: M.querySelectorAll('.cv-ad.day .cv-chip').length }; }, k);
  ok(r.bars === 3 && r.more === '+3 more' && !r.shiftInGrid && r.adChips === 10, 'Daily: whole-shift items are listed in the All day row (all 10), the grid shows up to 4 side by side with "+3 more" (nothing hidden under a full-block bar) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d7a_day.png' });
  // ---------- Agenda: an open day shows every activity ----------
  r = await p.evaluate(k => { CV.ag = {}; calGo(k, 'agenda'); calDraw(false); const g = document.querySelector('#cal-modal .cv-agg.op'), rows = g.querySelectorAll('.cv-agr'), last = rows[rows.length - 1].getBoundingClientRect(), gr = g.getBoundingClientRect();
    return { rows: rows.length, fits: last.bottom <= gr.bottom + 1, h: Math.round(gr.height) }; }, k);
  ok(r.rows === 16 && r.fits && r.h > 16 * 30, 'Agenda: an open day grows to show all its activities (16 rows, none cut off) ' + JSON.stringify(r));
  // ---------- Focus for Today / Upcoming: only what is assigned to the person ----------
  r = await p.evaluate(k => { const P = { id: 'P1', proj: true, typ: 'event', kind: 'meeting', title: 'Ops', dk: k, dk2: calAddK(k, 60), s: calMs(k, '00:00'), allDay: true, scope: 'people', people: ['Jeff Bote'], who: 'Jeff Bote', pm: 'Jeff Bote', by: 'Jeff Bote', team: ['Karen Sabile'],
      ms: [{ id: 'mx', t: 'Kickoff milestone', d0: k, d: k, who: ['Karen Sabile'] }], subs: [{ id: 'a1', t: 'Jeff task', d: k, d2: k, who: ['Jeff Bote'], kids: [] }, { id: 'a2', t: 'Karen task', d: k, d2: k, who: ['Karen Sabile'], kids: [] }, { id: 'a3', t: 'Mark task', d: calAddK(k, 1), d2: calAddK(k, 1), who: ['Mark Reyes'], kids: [] }], rm: [], inCal: true, active: true, ts: 1 };
    CAL = [P]; CV.who = 'Jeff Bote'; calGo(k, 'week'); calDraw(false); const M = document.getElementById('cal-modal'), f = [...M.querySelectorAll('.cv-focus .cv-fr b')].map(x => x.textContent), u = [...M.querySelectorAll('.cv-ur b')].map(x => x.textContent);
    const grid = calItems('Jeff Bote', k).map(x => x.title); return { f, u, grid }; }, k);
  ok(JSON.stringify(r.f) === '["Jeff task"]' && !r.u.some(t => /Karen|Mark|Kickoff/.test(t)) && r.grid.includes('Karen task'), 'Focus for Today and Upcoming list only the project work assigned to the person (the project owner still sees the whole project on the calendar) ' + JSON.stringify(r));
  // ---------- a manager's schedule comes from Calendar Settings ----------
  r = await p.evaluate(k => { const J = STAFF.find(x => x.name === 'Jeff Bote'), d = calD(k).getDay(); J.sch = [0, 1, 2, 3, 4, 5, 6].map(() => '09:00-18:00'); J.msch = { [k]: '15:00-00:00' };
    const before = calShift('Jeff Bote', k).v; applyMonth({ out: [{ name: 'Jeff Bote', m: { [k]: '15:00-00:00', [calAddK(k, 1)]: '15:00-00:00' } }, { name: 'Karen Sabile', m: { [k]: '07:00-16:00' } }], warn: 0, keys: [k] });
    const J2 = STAFF.find(x => x.name === 'Jeff Bote'); return { before, after: calShift('Jeff Bote', calAddK(k, 1)).v, sch: J2.sch[d], karen: calShift('Karen Sabile', k).v }; }, k);
  ok(r.before === '09:00-18:00' && r.after === '09:00-18:00' && r.sch === '09:00-18:00' && r.karen === '07:00-16:00', 'a manager\'s schedule comes from Calendar Settings: an uploaded shift schedule does not change it (staff rows still update) ' + JSON.stringify(r));
  // ---------- Excel: template download and import ----------
  r = await p.evaluate(() => { const b = atob(PJXL_TPL); return { zip: b.slice(0, 2) === 'PK', kb: Math.round(b.length / 1024) }; });
  ok(r.zip && r.kb > 5, 'the formatted project template is inside the app, ready to download ' + JSON.stringify(r));
  r = await p.evaluate(T => { pwClose(); const keep = window.XLSX; window.XLSX = { utils: { sheet_to_json: ws => ws.aoa } }; const wb = { SheetNames: T.SheetNames, Sheets: {} }; T.SheetNames.forEach(n => wb.Sheets[n] = { aoa: T.aoa[n] });
    wb.Sheets['Work Items'].aoa[2][5] = 'Karen, Nobody Here'; const res = pjXlParse(wb); pjXlApply(res, 'plan.xlsx'); window.XLSX = keep; const d = PW.d, m1 = d.ms[0], t2 = d.subs[1], dsg = d.subs.find(x => x.t === 'Solution Design');
    const R = { ok: res.ok, step: PW.step, who0: d.subs[0].who, title: d.title, type: d.ptype, dk: d.dk, dk2: d.dk2, ms: d.ms.length, tasks: d.subs.length, kids: dsg && dsg.kids.length, ws: [m1.wst, d.subs[0].wst, dsg.wst], m1: [m1.t, m1.d0, m1.d], dep: t2.dep && t2.dep.on === d.subs[0].id, mdep: d.ms[1].dep.on === m1.id, inMs: d.subs[0].m === m1.id, who: t2.who, dels: d.dels.map(x => x.t), warn: res.warn, banner: !!document.querySelector('#pj-wiz .pw-imp') };
    PW.d.pm = 'Jeff Bote'; pwSave(false); const P = CAL.find(x => x.title === 'Service Fulfillment Enhancement'); R.saved = !!P && !P.draft && P.subs.length === 6; pwClose(); return R; }, TPL);
  ok(r.ok && r.step === 2 && r.title === 'Service Fulfillment Enhancement' && r.type === 'Process Improvement' && r.dk === '2027-01-05' && r.dk2 === '2027-05-31' && r.ms === 4 && r.tasks === 6 && r.kids === 1 && JSON.stringify(r.ws) === '["Process","People","Technology"]' && JSON.stringify(r.m1) === '["M1: Initiation","2027-01-05","2027-01-11"]' && r.dep && r.mdep && r.inMs && JSON.stringify(r.who0) === '["Karen Sabile"]' && r.dels.length === 3,
    'importing the template fills Create Project: details, 4 milestones, 6 tasks, a subtask, workstreams, owners, dates and dependencies, then opens Plan & Schedule ' + JSON.stringify(r));
  ok(r.warn.some(w => /Nobody Here/.test(w)) && r.banner && r.saved, 'names the app does not know are listed for checking, and the imported project saves ' + JSON.stringify({ warn: r.warn, saved: r.saved }));
  r = await p.evaluate(() => { const keep = window.XLSX; window.XLSX = { utils: { sheet_to_json: ws => ws.aoa } }; const x = pjXlParse({ SheetNames: ['Sheet1'], Sheets: { Sheet1: { aoa: [['a']] } } }); window.XLSX = keep; return x; });
  ok(!r.ok && /not the project template/.test(r.msg), 'a file that is not the template is refused with a clear message ' + JSON.stringify(r));
  r = await p.evaluate(() => [...document.querySelectorAll('#cal-modal .pj-btn')].some(x => /Import from Excel/.test(x.textContent)) || (calSec('proj'), PJ.page = 'list', calDraw(false), [...document.querySelectorAll('#cal-modal button')].some(x => /Import from Excel/.test(x.textContent))));
  const r2 = await p.evaluate(() => { pjNew(); const t = [...document.querySelectorAll('#pj-wiz .pw-xl button')].map(x => x.textContent.trim()); pwClose(); return t; });
  ok(r && JSON.stringify(r2) === '["Import from Excel","Template"]', 'Import from Excel is on the Projects list and in Create Project, with the Template download ' + JSON.stringify(r2));
  // ---------- published plan: every row shown, no empty box ----------
  r = await p.evaluate(() => { const P = CAL.find(x => x.title === 'Service Fulfillment Enhancement'); calPjOpen(P.id); PJ.dtab = 'plan'; calDraw(false); const pk = document.querySelector('#cal-modal .pk.vw');
    return { rows: pk.querySelectorAll('.pk-r:not(.pk-h)').length, full: pk.scrollHeight <= pk.clientHeight + 2, h: Math.round(pk.getBoundingClientRect().height) }; });
  ok(r.rows >= 10 && r.full && r.h > r.rows * 28, 'the published plan shows every row at full height (the page scrolls; no short box with empty space under it) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d7a_plan.png' });
  // ---------- the calendar is not redrawn behind Create Project ----------
  r = await p.evaluate(() => { calSec('cal'); calDraw(false); pjNew(); const before = document.getElementById('cal-modal').__h; CAL.push({ id: 'zz', typ: 'task', kind: 'task', title: 'Arrived meanwhile', dk: calTodayK(), s: calMs(calTodayK(), '16:00'), e: calMs(calTodayK(), '17:00'), scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', ts: Date.now() }); calRedraw();
    const same = document.getElementById('cal-modal').__h === before; pwClose(); return { same, after: document.getElementById('cal-modal').__h !== before }; });
  ok(r.same && r.after, 'while Create Project is open the calendar behind it waits, and catches up when it closes ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
