// Live check (Dec 3): PET Audits, Admin Tasks and OT save through the server and show on other screens within about a second;
// two screens working on the same Admin Task at once lose nothing; a reload keeps everything.
// Usage: python tests/live_host.py . 8765 & node tests/live_tasks_ot.js 8765
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = 'http://127.0.0.1:' + process.argv[2] + '/';
  const b = await chromium.launch();
  const open = async () => { const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto(url); await sleep(3500); const f = p.frames().find(x => x.url().includes('/app')); return { p, f, errs, ctx }; };
  let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
  const wait = async (X, fn, arg, max = 8000) => { const t = Date.now(); while (Date.now() - t < max) { if (await X.f.evaluate(fn, arg)) return Date.now() - t; await sleep(25); } return -1; };
  const A = await open(), B = await open();
  for (const X of [A, B]) await X.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render() });

  // PET Audit made on A shows on B
  const audId = await A.f.evaluate(() => { taskNew('audit'); tset('ref', 'PET-LIVE-1'); tset('liftC', 'Y'); tset('miss', 'SC'); tset('missNote', 'Waiting on the part'); taskCreate(); const id = TASKS[0].id; taskClose(); return id; });
  let ms = await wait(B, id => TASKS.some(t => t.id === id && t.ref === 'PET-LIVE-1' && t.miss === 'SC' && t.liftC === 'Y'), audId);
  check('a PET Audit added on one screen shows on another within about a second', ms >= 0 && ms < 2500, ms);
  await B.f.evaluate(() => caseTab('audit'));
  ms = await wait(B, () => /PET-LIVE-1/.test((document.getElementById('task-pane') || {}).innerText || ''));
  check('…and in its PET Audits tab', ms >= 0, ms);

  // Admin Task: both screens add subtasks at the same moment, one ticks
  const admId = await A.f.evaluate(() => { taskNew('admin'); tset('name', 'Live admin'); tset('dur', 60); taskCreate(); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('one'); const id = TASKS[0].id; taskClose(); return id; });
  await wait(B, id => { const t = TASKS.find(x => x.id === id); return t && t.subs.length === 1; }, admId);
  await Promise.all([
    A.f.evaluate(id => { taskOpen(id); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('from A'); }, admId),
    B.f.evaluate(id => { taskOpen(id); const add = v => { document.getElementById('tk-sub').value = v; subAdd(); }; add('from B'); subTick(TASKS.find(x => x.id === id).subs[0].id, true); }, admId),
  ]);
  const both = id => { const t = TASKS.find(x => x.id === id); if (!t) return false; const n = t.subs.map(s => s.t).sort().join(); return n === 'from A,from B,one' && t.subs.find(s => s.t === 'one').done; };
  const msA = await wait(A, both, admId), msB = await wait(B, both, admId);
  check('two screens adding and ticking subtasks of the same Admin Task at once lose nothing', msA >= 0 && msB >= 0, { msA, msB, a: await A.f.evaluate(id => JSON.stringify(TASKS.find(x => x.id === id).subs), admId), b: await B.f.evaluate(id => JSON.stringify(TASKS.find(x => x.id === id).subs), admId) });
  await A.f.evaluate(() => { const e = document.getElementById('tk-sub'); e.focus(); e.value = 'half typ'; });
  await B.f.evaluate(id => subTick(TASKS.find(x => x.id === id).subs.find(s => s.t === 'from B').id, true), admId);
  await wait(A, id => TASKS.find(x => x.id === id).subs.filter(s => s.done).length === 2, admId);
  await sleep(150);
  const bar = await A.f.evaluate(() => (document.getElementById('task-card') || {}).innerText || '');
  const kept = await A.f.evaluate(() => ({ v: document.getElementById('tk-sub').value, f: document.activeElement && document.activeElement.id }));
  check('…while a subtask being typed there keeps its text and cursor', kept.v === 'half typ' && kept.f === 'tk-sub', kept);
  check('the open Admin Task on the other screen shows the new progress live (2 of 3)', /67% · 2 of 3/.test(bar), bar.slice(0, 300));
  await A.f.evaluate(() => taskClose()); await B.f.evaluate(() => taskClose());

  // OT plotted on A shows on B's shift schedule
  const k = await A.f.evaluate(() => dkey(wall(simNow())));
  const ot = await A.f.evaluate(k0 => { openSettings(); setTabTo('shift'); const n0 = OTS.length; const base = new Date(k0 + 'T00:00:00');
    for (let dd = 0; dd < 7; dd++) { const d = new Date(base.getTime() + dd * 864e5), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      for (let i = 0; i < 6; i++) { if (!STAFF[i] || !otCan(STAFF[i].name)) continue; try { otOpen(i, k) } catch (e) { continue } const free = [...document.querySelectorAll('#ot-card .ot-free')].map(b => (b.getAttribute('title') || '').slice(0, 5)).filter(x => /^\d\d:\d\d$/.test(x) && x < '23:30'); if (!free.length) { try { otClose() } catch (e) {} continue }
        const t0 = free[free.length - 1], m = (+t0.slice(0, 2)) * 60 + (+t0.slice(3)) + 30, t1 = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), n = STAFF[i].name; otClose(); closeSettings(); calOpen(k, n); calOtNew(n, k); document.getElementById('cio-t1').value = t0; document.getElementById('cio-t2').value = t1; document.getElementById('cio-reason').value = 'Backlog cleanup'; calOtKeep(); calOtSave(); calClose(); window._otN = OTS.length; return OTS.length - n0; } }
    closeSettings(); return -1; }, k);
  check('OT is saved on the plotting screen', ot === 1, ot);
  const otN = await A.f.evaluate(() => window._otN);
  ms = await wait(B, n => OTS.length === n && OTS.some(o => o.mins === 30 && /Backlog cleanup/.test(o.reason || '')), otN);
  check('the OT shows on another screen within about a second', ms >= 0 && ms < 2500, ms);
  const chip = await B.f.evaluate(() => { const o = OTS.find(x => /Backlog cleanup/.test(x.reason || '')); calOpen(dkey(wall(new Date(+o.s))), o.n); calSec('cal'); calView('day'); const t = document.querySelector('#cal-modal .mc-main').innerText; calClose(); return /Backlog cleanup/.test(t); });
  check('…and in its calendar (Dec 6 (d): OT details are in the Calendar, not on the Shift Schedule)', chip);

  // a reload keeps everything
  await B.p.reload(); await sleep(3500); B.f = B.p.frames().find(x => x.url().includes('/app'));
  ms = await wait(B, ([a, d, n]) => TASKS.some(t => t.id === a) && TASKS.some(t => t.id === d && t.subs.length === 3 && t.subs.filter(x => x.done).length === 2) && OTS.length === n, [audId, admId, otN]);
  check('after a reload the tasks, subtasks and OT are all still there', ms >= 0, ms);

  // case saving still works alongside
  await A.f.evaluate(() => { const c = mkCase('LT-' + Date.now(), STAFF.find(p => !isMgr(p)).name, { caseType: 'foundation', account: 'Account A', recv: Date.now() }); CASES.unshift(c); logc(c, 'Case created', 'Jeff Bote', 't'); render() });
  ms = await wait(B, () => CASES.some(c => /^LT-/.test(c.id) && Date.now() - c.recv < 60000));
  check('cases still save and show live next to tasks and OT', ms >= 0 && ms < 2500, ms);

  check('no browser errors', !A.errs.length && !B.errs.length, A.errs.concat(B.errs));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
