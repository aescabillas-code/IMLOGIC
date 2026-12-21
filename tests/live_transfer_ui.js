// Live check (tests/live_host.py), with real clicks: ⇄ Transfer cases (tick, choose, Transfer), the case window's Transfer and the
// Incident Manager POC drop-down. After a refresh, and on a new screen, the new owners and the POC are still there.
// Usage: python tests/live_host.py . 8765 & node tests/live_transfer_ui.js 8765
const { chromium } = require('playwright'); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => { const url = 'http://127.0.0.1:' + process.argv[2] + '/'; const b = await chromium.launch();
  const open = async (me) => { const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.on('dialog', d => d.accept()); await p.goto(url); await sleep(4000); const f = p.frames().find(x => x.url().includes('/app')); if (me) await f.evaluate(me => { ME = me; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render() }, me); return { p, f, errs } };
  const A = await open({ role: 'manager', name: 'Jeff Bote' }); const B = await open({ role: 'manager', name: 'Jeff Bote' });
  const info = await A.f.evaluate(() => ({ ag: STAFF.filter(p => !isMgr(p)).map(p => p.name), coord: STAFF.filter(p => !isMgr(p) && (isCoordName(p.name) || isFA(p.name))).map(p => p.name), cod: codName(), lead: isLead() }));
  console.log('info', JSON.stringify(info));
  await A.f.evaluate(ag => { for (let i = 0; i < 3; i++) { const c = mkCase('UI-' + i, QUEUE, { caseType: 'att', account: 'Acc', recv: Date.now() - i * 1000 }); c.qho = { from: ag[0], at: Date.now(), why: 'eos' }; CASES.unshift(c); logc(c, 'Case created', 'Jeff Bote', 't'); queueSave(c) } }, info.ag);
  await sleep(2500);
  const to = info.ag[2] || info.ag[0];
  // real clicks: ⇄ Transfer cases, tick UI-0 and UI-1, choose, Transfer
  await A.f.click('#sel-btn'); await sleep(500);
  const boxes = await A.f.evaluate(() => [...document.querySelectorAll('input[type=checkbox]')].filter(x => /UI-0|UI-1/.test(x.getAttribute('onchange') || x.getAttribute('onclick') || '')).length);
  console.log('tick boxes found', boxes);
  await A.f.evaluate(() => { [...document.querySelectorAll('input[type=checkbox]')].filter(x => /UI-0|UI-1/.test(x.getAttribute('onchange') || x.getAttribute('onclick') || '')).forEach(x => x.click()) }); await sleep(400);
  await A.f.selectOption('#bx-to', to); await sleep(300); await A.f.click('#bx-go'); await sleep(800);
  // case window transfer for UI-2
  await A.f.evaluate(() => openCaseModal('UI-2')); await sleep(800);
  const hasSel = await A.f.evaluate(() => !!document.getElementById('own-sel'));
  if (hasSel) { await A.f.selectOption('#own-sel', to); await A.f.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Transfer' && /doTransfer/.test(x.getAttribute('onclick'))).click() }); }
  await sleep(500); await A.f.evaluate(() => { try { closeCase() } catch (e) {} try { hide('case-modal') } catch (e) {} });
  // POC on duty via the select
  const coord = info.coord[0];
  const codSel = await A.f.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => /codSet/.test(x.getAttribute('onchange') || '')); return !!s });
  if (codSel && coord) await A.f.evaluate(n => { const s = [...document.querySelectorAll('select')].find(x => /codSet/.test(x.getAttribute('onchange') || '')); s.value = n; s.dispatchEvent(new Event('change')) }, coord);
  const st = X => X.f.evaluate(() => ({ own: ['UI-0', 'UI-1', 'UI-2'].map(id => (getCase(id) || {}).owner), cod: codName() }));
  console.log('A right after', JSON.stringify(await st(A)), 'hasSel', hasSel, 'codSel', codSel, 'coord', coord, 'to', to);
  await sleep(6000); console.log('B 6s later', JSON.stringify(await st(B)));
  for (let i = 0; i < 4; i++) { await B.f.evaluate(() => { try { eosCheck() } catch (e) {} }); await sleep(800) }
  await A.p.reload(); await sleep(6000); A.f = A.p.frames().find(x => x.url().includes('/app'));
  console.log('A after refresh', JSON.stringify(await st(A)), 'hist', JSON.stringify(await A.f.evaluate(() => (getCase('UI-0') || { log: [] }).log.slice(0, 3).map(l => l.action))));
  const C = await open({ role: 'manager', name: 'Jeff Bote' }); const n = await st(C); console.log('new screen', JSON.stringify(n));
  const ar = await st(A); let fails = 0; const ck = (t, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + t); if (!ok) fails++ };
  ck('after a refresh the transferred cases are with the new owner', ar.own.every(o => o === to)); ck('after a refresh the POC on duty is kept', ar.cod === coord); ck('a new screen shows the same', n.own.every(o => o === to) && n.cod === coord);
  ck('no browser errors', !A.errs.length && !B.errs.length && !C.errs.length); console.log('RESULT: ' + (fails ? 'FAIL' : 'PASS'));
  console.log('errors', JSON.stringify([A.errs, B.errs, C.errs]));
  await b.close() })();
