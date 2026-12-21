// Live check (tests/live_host.py): a case transferred by hand (⇄ Transfer cases, or the case window) is saved:
// after a refresh it is still with the new owner, its history has the transfer, and other screens see it.
// Usage: python tests/live_host.py . 8765 & node tests/live_transfer.js 8765
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = 'http://127.0.0.1:' + process.argv[2] + '/';
  const b = await chromium.launch();
  const open = async () => { const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto(url); await sleep(3500); return { p, f: p.frames().find(x => x.url().includes('/app')), errs } };
  let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
  const A = await open(), B = await open();
  const wait = async (X, fn, arg, max = 8000) => { const t = Date.now(); while (Date.now() - t < max) { if (await X.f.evaluate(fn, arg)) return Date.now() - t; await sleep(50); } return -1; };
  for (const X of [A, B]) await X.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render() });
  const ag = await A.f.evaluate(() => STAFF.filter(p => !isMgr(p)).map(p => p.name));
  // three cases waiting in the Queue after an end of shift, one with an owner before
  await A.f.evaluate(ag => { for (let i = 0; i < 3; i++) { const c = mkCase('TR-' + i, ag[0], { caseType: 'att', account: 'Account T', recv: Date.now() - i * 1000 }); CASES.unshift(c); logc(c, 'Case created', 'Jeff Bote', 'live transfer test'); queueSave(c) } }, ag);
  await sleep(1500);
  await A.f.evaluate(() => { batchR(() => ['TR-0', 'TR-1', 'TR-2'].forEach(id => { const c = getCase(id); const f = c.owner; reassign(c, QUEUE, `${f} reached end of shift (EOS): case moved to the Queue`, 'System'); c.qho = { from: f, at: Date.now(), why: 'eos' }; queueSave(c) })) });
  check('B sees the 3 cases in the Queue', await wait(B, () => ['TR-0', 'TR-1', 'TR-2'].every(id => (getCase(id) || {}).owner === 'Queue')) >= 0);
  // A transfers TR-0 and TR-1 with ⇄ Transfer cases, TR-2 from the case window
  const to = ag[1] || ag[0];
  console.log('A dbg', JSON.stringify(await A.f.evaluate(to => { const N = []; const _n = note; note = x => { N.push(x); _n(x) }; SELX = null; bulkOpen(); const s0 = !!SELX; ['TR-0', 'TR-1'].forEach(id => selTog(id, true)); const ids = SELX && [...SELX.ids]; SELX.to = to; bulkGo(); doTransfer('TR-2', to); note = _n; return { to, s0, ids, N, asg: selAsg(), ok: selOk(getCase('TR-0')), me: ME.name } }, to)));
  console.log('A after transfer', JSON.stringify(await A.f.evaluate(() => ['TR-0', 'TR-1', 'TR-2'].map(id => { const c = getCase(id); return [c.owner, c.log.slice(0, 2).map(l => l.action + ': ' + l.details)] }))));
  await sleep(2500);
  console.log('A 2.5s later', JSON.stringify(await A.f.evaluate(() => ['TR-0', 'TR-1', 'TR-2'].map(id => { const c = getCase(id); return [c.owner, c.log.slice(0, 2).map(l => l.action + ': ' + l.details)] }))));
  const own = () => ['TR-0', 'TR-1', 'TR-2'].map(id => (getCase(id) || {}).owner);
  check('B sees the new owner', await wait(B, (to) => ['TR-0', 'TR-1', 'TR-2'].every(id => (getCase(id) || {}).owner === to), to) >= 0, await B.f.evaluate(own));
  for (let i = 0; i < 4; i++) { await B.f.evaluate(() => { try { eosCheck() } catch (e) {} }); await sleep(600) }   // other screens run their end-of-shift checks
  await A.p.reload(); await sleep(4500); A.f = A.p.frames().find(x => x.url().includes('/app')); await A.f.evaluate(() => { try { hideWelcome() } catch (e) {} });
  await wait(A, () => CASES.some(c => c.id === 'TR-0'));
  const r = await A.f.evaluate(() => ['TR-0', 'TR-1', 'TR-2'].map(id => { const c = getCase(id); return { o: c.owner, log: c.log.some(l => l.action === 'Ownership transferred' && /Transferred by Jeff Bote/.test(l.details)), qho: !!c.qho } }));
  check('after a refresh the cases are still with the new owner (not back in the Queue)', r.every(x => x.o === to && !x.qho), r);
  check('…and the transfer is in the case history', r.every(x => x.log), r);
  const B2 = await open(); await B2.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); lpHide(); try { hideWelcome() } catch (e) {} });
  await wait(B2, () => CASES.some(c => c.id === 'TR-0'));
  check('a new screen opened afterwards shows the same', await B2.f.evaluate(to => ['TR-0', 'TR-1', 'TR-2'].every(id => getCase(id).owner === to && getCase(id).log.some(l => l.action === 'Ownership transferred' && /Jeff Bote/.test(l.details))), to));
  // the case is moved by hand to someone on shift who is not signed in (not working yet), on a case with no owner before (no credit);
  // B is the screen that runs the end-of-shift check; after a refresh of both, the case must still be with that person
  const nb = await B.f.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const p = { name: 'Nora Bautista', role: 'Incident Manager', start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'unavailable' }; p.sch = mkSch(p); STAFF.push(p); saveStatus && 0; return p.name });
  await A.f.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    if (!pers('Nora Bautista')) { const p = { name: 'Nora Bautista', role: 'Incident Manager', start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'unavailable' }; p.sch = mkSch(p); STAFF.push(p) }
    const c = mkCase('TR-9', QUEUE, { caseType: 'att', account: 'Account N', recv: Date.now() }); c.credit = null; CASES.unshift(c); logc(c, 'Case created', 'Jeff Bote', 'waiting in the Queue'); queueSave(c) });
  await wait(B, () => !!getCase('TR-9'));
  await A.f.evaluate(() => doTransfer('TR-9', 'Nora Bautista')); await sleep(2000);
  for (let i = 0; i < 4; i++) { await B.f.evaluate(() => { try { eosCheck() } catch (e) {} }); await sleep(700) }
  await A.p.reload(); await sleep(4500); A.f = A.p.frames().find(x => x.url().includes('/app')); await wait(A, () => !!getCase('TR-9'));
  const n9 = await A.f.evaluate(() => { const c = getCase('TR-9'); return { o: c.owner, log: c.log.some(l => l.action === 'Ownership transferred' && /Transferred by Jeff Bote/.test(l.details)), back: c.log.some(l => /→ Queue/.test(l.details)) } });
  check('a case moved by hand to someone on shift who has not signed in yet stays with them (the screen running the EOS check respects it)', n9.o === 'Nora Bautista' && n9.log && !n9.back, n9);
  check('no browser errors', !A.errs.length && !B.errs.length && !B2.errs.length, [A.errs, B.errs, B2.errs]);
  console.log('RESULT: ' + (fails ? 'FAIL' : 'PASS')); await b.close(); process.exit(fails ? 1 : 0);
})();
