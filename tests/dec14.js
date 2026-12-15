// Dec 14: Vendor Managers never Absent; project dates keep their durations; a task at everyone's own shift start / end.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  // ---------- Vendor Managers ----------
  let r = await p.evaluate(() => {
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, role, a, e) => ({ name, role, start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', 'Incident Manager', -60, 420), ag('Vina Cruz', 'Vendor Manager', -60, 420), ag('Ella Ong', 'Vendor Manager', -600, -60), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }];
    STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; document.getElementById('landing').style.display = 'none';
    window.__w = []; DBON = true; GOT.att = 1; GOT.tz = 1; ATT_SINCE = Date.now() - 5 * 864e5; ATT = {}; AVAILIN = {};
    dbq = { doc: id => ({ set: d => { window.__w.push([id, JSON.parse(JSON.stringify(d))]); return Promise.resolve(); }, onSnapshot: () => {} }), collection: () => ({ where: () => ({ limit: () => ({ onSnapshot: () => {} }) }) }) };
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote';
    const now = simNow(), k = pers('Karen Sabile'), v = pers('Vina Cruz');
    const out = { attOn: attOn(), agentAbs: isAbsentNow(k, now), vmAbs: isAbsentNow(v, now) };
    __w.length = 0; attEosCheck(); out.eosWrites = __w.map(x => x[0]);
    const sh = shiftAt(pers('Ella Ong'), +now - 3 * 36e5, 0); ATT[attId('Ella Ong', sh.k)] = { n: 'Ella Ong', d: sh.k, st: sh.st, en: sh.en, in: null, absent: true, ts: 1 };
    out.auto = attAutoAbsent(pers('Ella Ong'), sh.k); out.att = attOf('Vina Cruz', +now - 3 * 864e5, +now); out.attK = attOf('Karen Sabile', +now - 3 * 864e5, +now).sch;
    render(); const rows = [...document.querySelectorAll('main aside tr')].map(t => t.innerText.replace(/\s+/g, ' ')); out.panel = rows.filter(x => /Vina|Karen/.test(x));
    return out; });
  ok(r.attOn && r.agentAbs === true && r.vmAbs === false, 'an agent on shift with no log-in is Absent; a Vendor Manager on shift with no log-in is not ' + JSON.stringify(r));
  ok(!r.eosWrites.some(x => /Ella|Vina/.test(x)), 'no automatic Absent is written for Vendor Managers at EOS ' + JSON.stringify(r.eosWrites));
  ok(r.auto === false && r.att.sch === 0 && r.att.abs === 0, 'an Absent saved earlier for a Vendor Manager is not shown; the attendance report does not count them ' + JSON.stringify(r.att));
  ok(r.panel.some(x => /Karen/.test(x) && /Absent/.test(x)) && !r.panel.some(x => /Vina/.test(x) && /Absent/.test(x)), 'Agent Status: the agent shows Absent, the Vendor Manager does not ' + JSON.stringify(r.panel));
  r = await p.evaluate(() => { openSettings(); setTabTo('shift'); const t = [...document.querySelectorAll('#set-body tr')].map(x => [...x.querySelectorAll('input,select,.sch-c')].map(i => i.value != null && i.tagName !== 'DIV' ? i.value : i.innerText).join(' ')).filter(x => /Ella Ong|Vina Cruz|Karen Sabile/.test(x)); try { hide('settings') } catch (e) {} return t; });
  ok(r.length >= 2 && !r.some(x => /(Ella Ong|Vina Cruz)/.test(x) && /Absent/.test(x)), 'Shift Schedule: Vendor Managers never show Absent ' + JSON.stringify(r.map(x => x.slice(0, 120))));
  // ---------- project dates keep their durations ----------
  r = await p.evaluate(() => { DBON = false; const MS = [{ id: 'm1', t: 'Plan', d0: '2027-01-04', d: '2027-01-15' }, { id: 'm2', t: 'Build', d0: '2027-01-18', d: '2027-01-29', dep: { on: 'm1', ty: 'FS' } }];
    const S = [{ id: 't1', t: 'Kickoff', m: 'm1', d: '2027-01-04', d2: '2027-01-06', kids: [{ id: 'k1', t: 'Deck', d: '2027-01-04', d2: '2027-01-05' }] }, { id: 't2', t: 'Charter', m: 'm1', d: '2027-01-07', d2: '2027-01-12', dep: { on: 't1', ty: 'FS' }, kids: [] }, { id: 't3', t: 'Design', m: 'm2', d: '2027-01-18', d2: '2027-01-22', dep: { on: 'm1', ty: 'FS' }, kids: [] }, { id: 't4', t: 'Done one', m: 'm1', d: '2027-01-07', d2: '2027-01-08', dep: { on: 't1', ty: 'FS' }, done: true, kids: [] }];
    const o = S[0], ov = o.d; o.d = '2027-01-06'; const n = pjCascade(MS, S, o, 'd', ov, '2027-01-06'); return { n, t1: [S[0].d, S[0].d2], k1: [S[0].kids[0].d, S[0].kids[0].d2], t2: [S[1].d, S[1].d2], t4: [S[3].d, S[3].d2], m1: [MS[0].d0, MS[0].d], m2: [MS[1].d0, MS[1].d], t3: [S[2].d, S[2].d2] }; });
  ok(r.t1.join() === '2027-01-06,2027-01-08' && r.k1.join() === '2027-01-06,2027-01-07', 'moving a task start by 2 days moves its target and its subtasks by 2 days (same length) ' + JSON.stringify(r));
  ok(r.t2.join() === '2027-01-09,2027-01-14' && r.t4.join() === '2027-01-07,2027-01-08', 'the task that depends on it moves by the same days; a completed one stays ' + JSON.stringify([r.t2, r.t4]));
  ok(r.m1.join() === '2027-01-04,2027-01-15' && r.m2.join() === '2027-01-18,2027-01-29', 'the milestone still covers its tasks, so it and what follows it stay ' + JSON.stringify([r.m1, r.m2]));
  r = await p.evaluate(() => { const MS = [{ id: 'm1', t: 'Plan', d0: '2027-01-04', d: '2027-01-15' }, { id: 'm2', t: 'Build', d0: '2027-01-18', d: '2027-01-29', dep: { on: 'm1', ty: 'FS' } }];
    const S = [{ id: 't1', t: 'Kickoff', m: 'm1', d: '2027-01-04', d2: '2027-01-14', kids: [] }, { id: 't3', t: 'Design', m: 'm2', d: '2027-01-18', d2: '2027-01-22', kids: [] }];
    const m = MS[0]; m.d = '2027-01-20'; const n = pjCascade(MS, S, m, 'd', '2027-01-15', '2027-01-20');
    const m2 = MS[1], ov = m2.d0; m2.d0 = '2027-01-25'; const n2 = pjCascade(MS, S, m2, 'd0', ov, '2027-01-25'); return { n, n2, m1: [MS[0].d0, MS[0].d], m2: [MS[1].d0, MS[1].d], t3: [S[1].d, S[1].d2], t1: [S[0].d, S[0].d2] }; });
  ok(r.m1.join() === '2027-01-04,2027-01-20' && r.t1.join() === '2027-01-04,2027-01-14', 'a later milestone target changes its length only');
  ok(r.m2.join() === '2027-01-25,2027-02-05' && r.t3.join() === '2027-01-25,2027-01-29', 'the next milestone moved first with it (+5), then its own start move took its target and its tasks with it ' + JSON.stringify(r));
  r = await p.evaluate(() => { const T = { dk: '2027-01-04', dk2: '2027-03-31', ms: [{ id: 'm1', d0: '2027-01-04', d: '2027-01-15' }], subs: [{ id: 't1', d: '2027-01-04', d2: '2027-01-06', kids: [{ id: 'k', d: '2027-01-05', d2: '2027-01-05' }] }, { id: 't2', d: '2027-01-07', d2: '2027-01-07', done: true, kids: [] }] };
    const n = pjMoveAll(T, '2027-01-04', '2027-01-11'); return { n, dk2: T.dk2, m: [T.ms[0].d0, T.ms[0].d], t1: [T.subs[0].d, T.subs[0].d2], k: T.subs[0].kids[0].d, t2: T.subs[1].d }; });
  ok(r.dk2 === '2027-04-07' && r.m.join() === '2027-01-11,2027-01-22' && r.t1.join() === '2027-01-11,2027-01-13' && r.k === '2027-01-12' && r.t2 === '2027-01-07' && r.n === 3, 'moving the project start moves its end and the whole plan by the same days (not completed items) ' + JSON.stringify(r));
  // in the Create Project window (wizard)
  r = await p.evaluate(() => { try { pwOpen({}); } catch (e) { return 'open ' + e.message } const out = {}; PW.d.dk = '2027-01-04'; PW.d.dk2 = '2027-02-26'; pwV('dk', '2027-01-06'); out.dk2 = PW.d.dk2; return out; });
  ok(r && r.dk2 === '2027-02-28', 'Create Project: changing the start date moves the end date (same duration) ' + JSON.stringify(r));
  r = await p.evaluate(() => { try { wiOpen() } catch (e) { return 'wi ' + e.message } wiAddMs(1); wiAddTask(WI.ms[0].id, 1); wiAddTask(WI.ms[0].id, 1); const a = WI.subs[0], b2 = WI.subs[1]; a.d = '2027-01-06'; a.d2 = '2027-01-08'; b2.d = '2027-01-11'; b2.d2 = '2027-01-12'; WI.ms[0].d0 = '2027-01-06'; WI.ms[0].d = '2027-01-20';
    wiV('t', a.id, '', 'd', '2027-01-07', 1); return { a: [a.d, a.d2], b: [b2.d, b2.d2], dep: b2.dep && b2.dep.on === a.id }; });
  ok(r.a && r.a.join() === '2027-01-07,2027-01-09' && r.b.join() === '2027-01-12,2027-01-13' && r.dep, 'Work items: a task start moved by a day moves its target and the next task (chained by default) ' + JSON.stringify(r));
  await p.evaluate(() => { try { wiClose && wiClose() } catch (e) {} try { pwClose() } catch (e) {} });
  // ---------- a task at everyone's own shift start / end ----------
  r = await p.evaluate(() => { DBON = false; STAFF = [{ name: 'Ana Day', role: 'Incident Manager', start: '06:00', end: '15:00', days: [1, 1, 1, 1, 1, 1, 1] }, { name: 'Ben Night', role: 'Incident Manager', start: '14:00', end: '23:00', days: [1, 1, 1, 1, 1, 1, 1] }, { name: 'Cy Off', role: 'Incident Manager', start: '09:00', end: '18:00', days: [0, 0, 0, 0, 0, 0, 0] }, { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF);
    const k = calAddK(calTodayK(), 1); calOpen(k, 'Jeff Bote'); CAL.length = 0; calAt(k, 600); CI.title = 'Pass-on notes'; CI.own = ['Ana Day', 'Ben Night', 'Cy Off']; calItemDraw();
    const btns = [...document.querySelectorAll('#cal-item .nt-at button')].map(b => b.innerText); [...document.querySelectorAll('#cal-item .nt-at button')][2].click(); const lbl = document.querySelector('#cal-item .nt-ad').innerText, dur = !!document.getElementById('ci-atdur');
    document.getElementById('ci-atdur').value = '60'; document.getElementById('ci-atdur').dispatchEvent(new Event('change')); calItemSave(); const it = CAL.find(x => x.title === 'Pass-on notes');
    const at = n => { const L = calItems(n, k).filter(x => x.id === it.id); return L.map(x => x.allDay ? 'all-day' : calHM(x.s) + '-' + calHM(x.e)).join() };
    return { btns, lbl, dur, at: it && it.atSh, d: it && it.dur, ana: at('Ana Day'), ben: at('Ben Night'), cy: at('Cy Off'), k }; });
  const KK = r.k;
  ok(r.btns.join('|') === 'At a set time|At everyone’s shift start|At everyone’s shift end' && r.dur && /shift end/.test(r.lbl), 'the task form offers: at a set time, at everyone’s shift start, at everyone’s shift end (with a duration) ' + JSON.stringify(r.btns));
  ok(r.at === 'se' && r.d === 60 && r.ana === '14:00-15:00' && r.ben === '22:00-23:00' && r.cy === 'all-day', 'saved "at shift end, 1 hour": each person sees it at the end of their own shift; someone not scheduled sees it as all day ' + JSON.stringify(r));
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Pass-on notes'); it.atSh = 'ss'; it.dur = 30; const a = calItems('Ana Day', k).find(x => x.id === it.id), b2 = calItems('Ben Night', k).find(x => x.id === it.id); CV.who = 'Ben Night'; calItemOpen(it.id); const v = document.getElementById('cal-item').innerText; calViewEdit(); const on = document.querySelector('#cal-item .nt-at button.on'); const t = on && on.innerText; calItemClose(); CV.who = 'Jeff Bote'; return { a: calHM(a.s) + '-' + calHM(a.e), b: calHM(b2.s) + '-' + calHM(b2.e), t, v: /At each person’s own shift start/.test(v) && /Ben Night’s: /.test(v) }; }, KK);
  ok(r.a === '06:00-06:30' && r.b === '14:00-14:30' && r.t === 'At everyone’s shift start' && r.v, '"at shift start" puts it at each person’s start; opening it again shows the choice ' + JSON.stringify(r));
  // the reminder fires at each person's own time
  r = await p.evaluate(k => { const it = CAL.find(x => x.title === 'Pass-on notes'); it.people = ['Ben Night']; it.scope = 'people'; ME = { role: 'agent', name: 'Ben Night' }; applyMe(); SIM_USER = 'Ben Night'; CALQ.length = 0; CAL_ACK.clear && CAL_ACK.clear();
    const target = calMs(k, '14:00'); SIM_OFFSET = target - 5 * 6e4 - Date.now(); it.ntf = 10; calTick(); const q = CALQ.find(x => x.id === it.id) || (CAL_OPENPOP && CAL_OPENPOP.id === it.id ? CAL_OPENPOP : null); SIM_OFFSET = 0; const o = { q: !!q, s: q && calHM(q.s) }; CALQ.length = 0; CAL_OPENPOP = null; try { hide('cal-pop') } catch (e) {} return o; }, KK);
  ok(r.q && r.s === '14:00', 'the reminder comes at that person’s own shift start ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
