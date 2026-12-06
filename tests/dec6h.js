// Dec 6 (h): tasks over several days (one piece a day inside the scheduled hours, OFF / PTO skipped; All Day = the scheduled hours),
// project work skips OFF / PTO, green scheduled-hours band, no Break kind, one working tick box in Focus for Today and Upcoming
// Activities, a highlighted Focus card, and the welcome page showing the very same Focus card.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '17:00', days: [0, 1, 1, 1, 1, 1, 0], status: 'available' });
    STAFF = [ag('Karen Sabile')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'agent', name: 'Karen Sabile' }; applyMe(); SIM_USER = 'Karen Sabile'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {} CPREF.app = false;
    let m = calTodayK(); while (calD(m).getDay() !== 1) m = calAddK(m, 1); window.MON = m; CAL = []; });
  let r;
  // ---------- a task over several days ----------
  r = await p.evaluate(() => { const m = MON, end = calAddK(m, 7), K = 'Karen Sabile'; STAFF[0].msch = { [calAddK(m, 2)]: 'PTO' };
    CAL = [{ id: 'md1', typ: 'task', kind: 'task', title: 'Migration', dk: m, dk2: end, s: calMs(m, '10:00'), e: calMs(end, '15:00'), allDay: false, scope: 'me', who: K, by: K, ts: Date.now() }];
    const at = k => { const o = calFor(K, k).find(x => x.id === 'md1'); return o ? calHM(o.s) + '-' + calHM(o.e) : null };
    return Array.from({ length: 8 }, (_, i) => at(calAddK(m, i))); });
  ok(JSON.stringify(r) === JSON.stringify(['10:00-17:00', '08:00-17:00', null, '08:00-17:00', '08:00-17:00', null, null, '08:00-15:00']),
    'a task Mon 10:00 → next Mon 15:00 runs start time → shift end, whole shifts between, shift start → end time, and skips PTO (Wed) and OFF (Sat/Sun) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const m = MON, K = 'Karen Sabile'; CAL.push({ id: 'ad1', typ: 'task', kind: 'task', title: 'Audit day', dk: calAddK(m, 1), s: calMs(calAddK(m, 1), '00:00'), e: null, allDay: true, scope: 'me', who: K, by: K, ts: Date.now() },
      { id: 'ad2', typ: 'task', kind: 'task', title: 'Off-day all day', dk: calAddK(m, 5), s: calMs(calAddK(m, 5), '00:00'), e: null, allDay: true, scope: 'me', who: K, by: K, ts: Date.now() });
    const a = calFor(K, calAddK(m, 1)).find(x => x.id === 'ad1'), z = calFor(K, calAddK(m, 5)).find(x => x.id === 'ad2');
    return { a: calHM(a.s) + '-' + calHM(a.e), ad: a._ad, tr: calTR(a), z: z.allDay }; });
  ok(r.a === '08:00-17:00' && r.ad && /^All day/.test(r.tr) && r.z === true, 'All Day means the whole scheduled hours (08:00–17:00); with no shift that day it stays a whole-day item ' + JSON.stringify(r));
  // ---------- the task form: Start Date / End Date ----------
  r = await p.evaluate(() => { const m = MON; calOpen(m, 'Karen Sabile'); calSec('cal'); calAt(m, 600, false); const d2 = document.getElementById('ci-date2');
    document.getElementById('ci-title').value = 'Rollout'; d2.value = calAddK(m, 3); d2.dispatchEvent(new Event('change')); return !!d2; });
  await p.waitForTimeout(300);
  r = await p.evaluate(h => { const m = MON; document.getElementById('ci-t1').value = '13:00'; document.getElementById('ci-t2').value = '11:00';
    const dur = document.querySelector('#cal-item .nt-dur b').textContent, opts = [...document.querySelectorAll('#ci-kind option')].map(o => o.value); calItemSave(); const it = CAL.find(x => x.title === 'Rollout');
    return { has: h, dur, dk2: it && it.dk2 === calAddK(m, 3), s: it && calHM(it.s), e: it && calKey(it.e) === calAddK(m, 3) && calHM(it.e), brk: opts.includes('break') }; }, r);
  ok(r.has && r.dur === '3 days' && r.dk2 && r.s === '13:00' && r.e === '11:00', 'the task form has an End Date; a task Mon 13:00 → Thu 11:00 saves with its end on the end date (3 working days: Wed is PTO) ' + JSON.stringify(r));
  // ---------- project work skips OFF / PTO ----------
  r = await p.evaluate(() => { const m = MON, K = 'Karen Sabile', fri = calAddK(m, 4), tue = calAddK(m, 8);
    const P = { id: 'pj1', proj: true, typ: 'event', kind: 'meeting', title: 'Proj', dk: m, s: calMs(m, '00:00'), allDay: true, scope: 'me', who: K, pm: K, by: K, team: [K], subs: [{ id: 'x1', t: 'Build', who: [K], d: fri, d2: tue, due: '', kids: [] }], ms: [], rm: [], inCal: true, active: true, ts: Date.now() };
    CAL.push(P); const on = k => calItems(K, k).some(x => x.id === 'pj1::x1');
    return [0, 1, 2, 3, 4].map(i => on(calAddK(fri, i))); });
  ok(JSON.stringify(r) === JSON.stringify([true, false, false, true, true]), 'a project task Fri → Tue is not shown on the OFF days (Sat, Sun) ' + JSON.stringify(r));
  // ---------- Break removed; green scheduled hours ----------
  r = await p.evaluate(() => { calView('week'); calGo(MON, 'week'); CVFL.shift = true; calDraw(false); const sb = document.querySelector('#cal-modal .cv-shb');
    return { brk: typeof CVT.brk, ck: !!CK.break, opt: typeof NTT !== 'undefined' && NTT.some(x => x[0] === 'break'), leg: /Break/.test(document.querySelector('#cal-modal').innerText), bg: sb && getComputedStyle(sb).backgroundColor }; });
  ok(r.brk === 'undefined' && !r.ck && !r.opt && !r.leg && /rgba\(34, 197, 94/.test(r.bg || ''), 'Break is gone (kinds, legend) and the scheduled hours are a clear green band ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6h_week.png' });
  // ---------- Focus for Today: one working tick box; Upcoming: working tick box ----------
  r = await p.evaluate(() => { const K = 'Karen Sabile', k = calTodayK(), t = calAddK(k, 1); CAL = [{ id: 'f1', typ: 'task', kind: 'task', title: 'Focus A', dk: k, s: calMs(k, '23:00'), e: calMs(k, '23:30'), scope: 'me', who: K, by: K, ts: Date.now() },
      { id: 'f2', typ: 'task', kind: 'meeting', title: 'Focus B', dk: k, s: calMs(k, '23:10'), e: calMs(k, '23:40'), scope: 'me', who: K, by: K, ts: Date.now() },
      { id: 'u1', typ: 'task', kind: 'task', title: 'Tomorrow A', dk: t, s: calMs(t, '11:00'), e: calMs(t, '12:00'), scope: 'me', who: K, by: K, ts: Date.now() }];
    calGo(k, 'week'); calDraw(false); const fc = document.querySelector('#cal-modal .cv-focus'), rows = [...fc.querySelectorAll('.cv-fr')];
    const boxes = rows.map(x => x.querySelectorAll('.cv-cb').length + x.querySelectorAll('.cv-ic').length), bg = getComputedStyle(fc).backgroundImage, other = getComputedStyle(document.querySelectorAll('#cal-modal .cv-p')[1]).backgroundColor;
    rows[0].querySelector('.cv-cb').click(); const done = CAL.find(x => x.id === 'f1').done, pc = document.querySelector('#cal-modal .cv-prog b:last-child').textContent;
    const ur = [...document.querySelectorAll('#cal-modal .cv-ur')].find(x => /Tomorrow A/.test(x.textContent)), ucb = ur && ur.querySelector('.cv-cb'), uic = ur && ur.querySelectorAll('.cv-ic').length;
    ucb.click(); const udone = CAL.find(x => x.id === 'u1').done, opened = !document.getElementById('cal-item').classList.contains('hidden') && !!CI;
    return { boxes, bg, other, done, pc, ucb: !!ucb, uic, udone, opened }; });
  ok(JSON.stringify(r.boxes) === '[1,2]' && r.done && r.pc === '50%', 'Focus for Today: a task row has one tick box (no look-alike icon), ticking it completes the task and Today\'s Progress shows 50% ' + JSON.stringify(r));
  ok(/gradient/.test(r.bg) && r.ucb && r.uic === 0 && r.udone && !r.opened, 'the Focus card has its own highlight colour; Upcoming rows have a working tick box that completes the item without opening it ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6h_focus.png' });
  // ---------- welcome page: the same Focus card ----------
  r = await p.evaluate(() => { CAL.find(x => x.id === 'f1').done = false; calRedraw(); const cal = document.querySelector('#cal-modal .cv-focus'), cs = getComputedStyle(cal), ch = getComputedStyle(cal.querySelector('h4')), cr = getComputedStyle(cal.querySelector('.cv-fr b'));
    const a = { bg: cs.backgroundImage, bd: cs.borderTopColor, h: ch.fontSize + ch.fontFamily, r: cr.fontSize + cr.fontWeight, n: cal.querySelectorAll('.cv-fr').length };
    calClose ? calClose() : hide('cal-modal'); showWelcome(); const w = document.querySelector('#welcome .cv-wl .cv-focus'); if (!w) return { a, w: null };
    const ws = getComputedStyle(w), wh = getComputedStyle(w.querySelector('h4')), wr = getComputedStyle(w.querySelector('.cv-fr b'));
    const bw = { bg: ws.backgroundImage, bd: ws.borderTopColor, h: wh.fontSize + wh.fontFamily, r: wr.fontSize + wr.fontWeight, n: w.querySelectorAll('.cv-fr').length };
    w.querySelector('.cv-cb').click(); const tick = CAL.find(x => x.id === 'f1').done; const w2 = document.querySelector('#welcome .cv-wl .cv-prog b:last-child');
    return { a, w: bw, tick, pc: w2 && w2.textContent, old: !!document.querySelector('#welcome .wl-cal') }; });
  ok(r.w && JSON.stringify(r.a) === JSON.stringify(r.w) && !r.old, 'the welcome page shows the same Focus for Today card as the calendar (same colours, fonts, rows) ' + JSON.stringify(r));
  ok(r.tick && r.pc === '50%', 'ticking on the welcome page completes the task and its progress updates at once ' + JSON.stringify({ tick: r.tick, pc: r.pc }));
  await p.screenshot({ path: SH + '/d6h_welcome.png' });
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
