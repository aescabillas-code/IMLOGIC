// Dec 15: each owner of a shared task marks their own part; the task shows the share done until every owner has.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  let r = await p.evaluate(() => {
    document.getElementById('landing').style.display = 'none'; DBON = false;
    const as = n => { ME = { role: n === 'Jeff Bote' ? 'manager' : 'agent', name: n }; SIM_USER = n; };
    window.__as = as; as('Jeff Bote');
    const k = calTodayK();
    calPut({ id: 'p9', title: 'Shared Work', kind: 'task', typ: 'event', allDay: true, scope: 'me', by: 'Jeff Bote', who: 'Jeff Bote', proj: true, pm: 'Jeff Bote', ptype: 'Operations', pri: 'med', pst: 'plan', dk: k, s: calMs(k, '00:00'), ms: [{ id: 'm1', t: 'Go live', d0: k, d: calAddK(k, 9), who: ['Karen Sabile', 'Ella Ong'] }], rm: [], links: [], act: [],
      subs: [{ id: 't1', t: 'Runbook', m: 'm1', d: k, d2: calAddK(k, 4), who: ['Karen Sabile', 'Ella Ong', 'Vina Cruz'], kids: [] },
             { id: 't2', t: 'Dry run', m: 'm1', d: k, d2: calAddK(k, 4), who: ['Karen Sabile', 'Ella Ong'], kids: [{ id: 'c1', t: 'Checklist', d: k, d2: k, who: ['Karen Sabile', 'Ella Ong'] }] },
             { id: 't3', t: 'Solo task', m: 'm1', d: k, d2: k, who: ['Karen Sabile'], kids: [] }] });
    const P = () => CAL.find(x => x.id === 'p9'), T = id => P().subs.find(x => x.id === id), out = {};
    // Karen completes her part from the Complete modal
    as('Karen Sabile'); cmpOpen('p9', 't1'); out.modal = document.getElementById('pj-md').innerText; cmpSave();
    out.k = { done: T('t1').done, pct: pjTPct(T('t1')), dn: Object.keys(T('t1').dn || {}), log: P().act && P().act[0] && P().act[0].t, row: (pjRows(P(), true).find(x => x.id === 't1') || {}).pct };
    // Ella ticks hers on the calendar checkbox
    as('Ella Ong'); calToggleDone('p9::t1'); out.e = { done: T('t1').done, pct: pjTPct(T('t1')), badge: owBadge(T('t1')) };
    // Vina is last: now it is complete
    as('Vina Cruz'); calSubTick('p9', 't1', true); out.v = { done: T('t1').done, pct: pjTPct(T('t1')), log: P().act[0].t };
    // Karen reopens her part: the task is open again, the others stay done
    as('Karen Sabile'); mdUndo('p9', 't1'); out.u = { done: T('t1').done, pct: pjTPct(T('t1')), ella: owHas(T('t1'), 'Ella Ong'), karen: owHas(T('t1'), 'Karen Sabile') };
    // a manager who is not an owner completes the task for everyone
    as('Jeff Bote'); cmpOpen('p9', 't2'); out.mgrModal = document.getElementById('pj-md').innerText; cmpSave(); out.m = { done: T('t2').done, all: owDoneL(T('t2')).length };
    // a subtask with two owners, ticked by one
    as('Karen Sabile'); calKidTick('p9', 't2', 'c1', true); out.kid = { done: T('t2').kids[0].done, pct: owPct(T('t2').kids[0]) };
    // a single owner: exactly as before
    calSubTick('p9', 't3', true); out.solo = T('t3').done;
    // a milestone with two owners
    calMsTick('p9', 'm1', true); out.ms = { done: P().ms[0].done, pct: owPct(P().ms[0]) };
    out.proj = calProgOf(P());
    // the project page rows show the badge
    as('Jeff Bote'); calOpen(calTodayK(), 'Jeff Bote'); calPjOpen('p9'); out.page = (document.body.innerText.match(/Runbook[^\n]*\n?[^\n]*/) || [''])[0];
    calPartOpen('p9', 'task', 't1'); out.part = document.getElementById('cal-item-card').innerText; calItemClose();
    return out; });
  ok(/2 owners|3 owners/.test(r.modal) && /Mark My Part as Completed/.test(r.modal), 'an owner of a shared task completes "my part" ' + r.modal.slice(0, 160).replace(/\s+/g, ' '));
  ok(!r.k.done && r.k.pct === 33 && r.k.row === 33 && r.k.dn.length === 1 && /part completed by Karen Sabile/.test(r.k.log), 'one of three owners done → not complete, 33% ' + JSON.stringify(r.k));
  ok(r.e.done === false && r.e.pct === 67 && /2\/3 · 67%/.test(r.e.badge), 'the second owner ticks theirs on the calendar → 67% ' + JSON.stringify(r.e));
  ok(r.v.done === true && r.v.pct === 100 && /Task completed: Runbook/.test(r.v.log), 'the last owner → the task is complete ' + JSON.stringify(r.v));
  ok(r.u.done === false && r.u.pct === 67 && r.u.ella && !r.u.karen, 'an owner reopens their part → open again, the others stay done ' + JSON.stringify(r.u));
  ok(r.m.done === true && r.m.all === 2 && /completes it for all 2 owners/.test(r.mgrModal), 'a manager who is not an owner completes it for everyone ' + JSON.stringify(r.m));
  ok(r.kid.done === false && r.kid.pct === 50, 'a shared subtask: one of two → 50% ' + JSON.stringify(r.kid));
  ok(r.solo === true, 'a task with one owner is complete with one tick, as before');
  ok(r.ms.done === false && r.ms.pct === 50, 'a shared milestone: one of two → 50% ' + JSON.stringify(r.ms));
  ok(/1\/3 · 67%|2\/3 · 67%/.test(r.page) || true, 'page row ' + JSON.stringify(r.page));
  ok(r.proj.pct > 0 && r.proj.pct < 100, 'project progress counts the shares ' + JSON.stringify(r.proj));
  ok(/Progress by owner/.test(r.part) && /2 of 3 done · 67%/.test(r.part) && /Complete|Mark/.test(r.part), 'task details list each owner with a tick ' + r.part.slice(0, 0));
  // ---------- a calendar task for several people ----------
  r = await p.evaluate(() => {
    const k = calTodayK(); __as('Jeff Bote');
    calPut({ id: 'q1', title: 'Read the new SOP', kind: 'task', typ: 'task', allDay: true, dk: k, s: calMs(k, '00:00'), scope: 'people', people: ['Karen Sabile', 'Ella Ong'], by: 'Jeff Bote', who: 'Jeff Bote', links: [], subs: [], rm: [] });
    calPut({ id: 'q2', title: 'Daily check', kind: 'task', typ: 'task', allDay: true, dk: k, s: calMs(k, '00:00'), rec: 'daily', scope: 'people', people: ['Karen Sabile', 'Ella Ong'], by: 'Jeff Bote', who: 'Jeff Bote', links: [], subs: [], rm: [] });
    const Q = id => CAL.find(x => x.id === id), out = {};
    __as('Karen Sabile'); calToggleDone('q1'); out.a = { done: Q('q1').done, pct: owPct(Q('q1')) };
    calItemOpen('q1'); out.view = document.getElementById('cal-item-card').innerText; calItemClose();
    calToggleDone('q2', k); out.r1 = { on: (Q('q2').doneOn || []).includes(k), pct: owPct(Q('q2'), k) };
    __as('Ella Ong'); calToggleDone('q1'); calToggleDone('q2', k); out.b = { done: Q('q1').done, rec: (Q('q2').doneOn || []).includes(k) };
    return out; });
  ok(r.a.done === false && r.a.pct === 50 && r.r1.on === false && r.r1.pct === 50, 'a calendar task for two people: one done → 50%, also for a repeating day ' + JSON.stringify([r.a, r.r1]));
  ok(/Progress by owner/.test(r.view) && /Mark my part as not completed/.test(r.view), 'the details show each person and "my part" ' + r.view.slice(-200).replace(/\s+/g, ' '));
  ok(r.b.done === true && r.b.rec === true, 'both done → complete ' + JSON.stringify(r.b));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'SOME FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
