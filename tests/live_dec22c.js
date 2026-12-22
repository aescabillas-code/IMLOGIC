// Dec 22 (c), live: real pages, the real server code and the real MongoDB store on a pretend database that is far away, with 1200 cases.
// Ownership changes: how fast they are saved and seen, the latest one wins, also when the page is refreshed right after it; how long a refresh takes.
// Run: MONGO_MS=120 SEED=1200 python3 tests/live_host.py . 8765 & node tests/live_dec22c.js 8765
const { chromium } = require('playwright'); const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
(async () => {
  const url = 'http://127.0.0.1:' + (process.argv[2] || 8765) + '/', b = await chromium.launch(), doc = async (c, i) => (await fetch(url + 'doc/' + c + '/' + i)).json();
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: 'Asia/Manila' }), p = await ctx.newPage(), X = { p, errs: [], bytes: 0, get f() { return p.frames().find(x => x.url().includes('/app')); } };
    p.on('pageerror', e => { if (!/Failed to fetch/.test(e)) X.errs.push(String(e).slice(0, 200)); }); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to (load|fetch)/.test(m.text())) X.errs.push(m.text().slice(0, 200)); });
    p.on('response', async r => { if (/\/pre$/.test(r.url())) try { X.bytes += (await r.body()).length; } catch (e) {} });
    await p.route(/googleapis|cdnjs/, r => r.abort()); const t = Date.now(); await p.goto(url); X.open = await live(X, t); return X;
  };
  const wait = async (X, fn, a, t = 15000) => { const s = Date.now(); while (Date.now() - s < t) { if (await X.f.evaluate(fn, a).catch(() => false)) return Date.now() - s; await sleep(15); } return -1; };
  const live = async (X, t) => { while (Date.now() - t < 40000) { try { if (await X.f.evaluate(() => typeof CASES !== 'undefined' && CASES.length > 900 && window.__petLive() && GOT.att && GOT.act)) return Date.now() - t; } catch (e) {} await sleep(20); } return -1; };
  const as = (X, n) => X.f.evaluate(n => { lpEnter(n); try { hideWelcome(); } catch (e) {} lpHide(); }, n);
  const A = await open(), B = await open(); console.log('first opening', A.open, 'ms and', B.open, 'ms');
  await A.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); const n = minOf(simNow()), T = m => { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
    STAFF = ['Ana One', 'Ben Two', 'Cy Three', 'Dan Four'].map(x => ({ name: x, role: 'Incident Manager', shift: 'Day', start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' })); saveStaff(true, true); });
  await wait(B, () => STAFF.some(p => p.name === 'Dan Four')); await as(A, 'Ana One'); await as(B, 'Ben Two'); await sleep(1500);
  const C = await open(); await as(C, 'Cy Three'); await sleep(1500);
  // ---- 1. a transfer: in the database and on the other screens
  let save = [], see = [];
  for (let i = 0; i < 8; i++) {
    const id = 'SEED' + i, to = i % 2 ? 'Dan Four' : 'Cy Three', t = Date.now(); await A.f.evaluate(([id, to]) => doTransfer(id, to), [id, to]);
    const w = Promise.all([wait(B, ([id, to]) => getCase(id).owner === to, [id, to]), wait(C, ([id, to]) => getCase(id).owner === to, [id, to])]);
    while ((await doc('cases', id)).owner !== to && Date.now() - t < 15000) await sleep(10); save.push(Date.now() - t); see.push(...await w); await sleep(150);
  }
  const med = l => l.slice().sort((a, b) => a - b)[l.length >> 1]; console.log('transfer saved: typical', med(save), 'ms, slowest', Math.max(...save), 'ms · seen by others: typical', med(see), 'ms, slowest', Math.max(...see), 'ms');
  ok(Math.max(...save) < 1500 && med(save) < 900, 'a transfer is in the database within a second', save); ok(see.every(x => x >= 0 && x < 2500), 'and on the other screens without a refresh', see);
  // ---- 2. changed twice, then refreshed at once: the latest stays, and the screen never goes back
  let bad = [];
  for (const [i, gap, wt] of [[20, 0, 0], [21, 120, 0], [22, 300, 40], [23, 420, 150], [24, 700, 0]]) {
    const id = 'SEED' + i; await A.f.evaluate(id => doTransfer(id, 'Cy Three'), id); await sleep(gap); await A.f.evaluate(id => doTransfer(id, 'Dan Four'), id); await sleep(wt);
    const old = A.f; await A.p.reload({ waitUntil: 'commit' }); const seen = new Set(), t = Date.now(); let lv = -1;
    while (Date.now() - t < 9000) { try { const r = await A.f.evaluate(id => typeof CASES !== 'undefined' && getCase(id) ? [getCase(id).owner, window.__petLive()] : null, id); if (r) { seen.add(r[0]); if (r[1] && lv < 0) lv = Date.now() - t; } } catch (e) {} if (lv >= 0 && Date.now() - t - lv > 1500) break; await sleep(15); }
    const d = (await doc('cases', id)).owner; if (d !== 'Dan Four' || seen.size !== 1 || !seen.has('Dan Four')) bad.push([id, gap, wt, d, [...seen]]);
  }
  ok(!bad.length, 'changed twice and refreshed right away: the latest owner is saved, and shown from the first moment after the refresh', bad);
  let r = await wait(B, () => ['SEED20', 'SEED21', 'SEED22', 'SEED23', 'SEED24'].every(i => getCase(i).owner === 'Dan Four')); ok(r >= 0, 'the other screens show the latest owner too', r);
  r = await A.f.evaluate(() => { const c = getCase('SEED24'); return (c.log || []).filter(l => l.action === 'Ownership transferred').map(l => l.id + ' ' + l.by + ' ' + l.details); }); ok(r.length === 2, 'both changes are in the case history, once each', r);
  // ---- 2b. given away and taken back, a checklist item added each time, before the first save is answered
  bad = []; for (const [i, gap] of [[40, 150], [41, 320], [42, 450], [43, 700]]) {
    const id = 'SEED' + i, was = await A.f.evaluate(id => getCase(id).owner, id), other = was === 'Ben Two' ? 'Ana One' : 'Ben Two', step = (o, n) => A.f.evaluate(([id, o, n]) => { doTransfer(id, o); const c = getCase(id); c.items.push({ id: n, text: n, done: false }); logc(c, 'Item added', 'Ana One', n); }, [id, o, n]);
    await step(other, 'n1'); await sleep(gap); await step(was, 'n2'); await sleep(3000); const d = await doc('cases', id), q = await B.f.evaluate(id => [getCase(id).owner, getCase(id).items.filter(x => /^n/.test(x.id)).length], id);
    if (d.owner !== was || d.items.filter(x => /^n/.test(x.id)).length !== 2 || q[0] !== was || q[1] !== 2) bad.push([id, gap, was, d.owner, d.items.map(x => x.id), q]);
  }
  ok(!bad.length, 'given away and taken back quickly, with a checklist item added each time: owner and both items are right everywhere', bad);
  // ---- 3. no connection for a while: the newer transfer of somebody else stays
  let off = true; await A.p.route(/\/(pre|post)$/, x => off ? x.abort() : x.continue()); await sleep(300); await A.f.evaluate(() => { doTransfer('SEED30', 'Cy Three'); cdSet('SEED31', 'model', 'AP-1'); }); await sleep(1500);
  await B.f.evaluate(() => doTransfer('SEED30', 'Ben Two')); await sleep(4500); off = false; await A.p.evaluate(() => { running = false; loop(); }); await A.p.unroute(/\/(pre|post)$/);
  r = await wait(B, () => getCase('SEED31').model === 'AP-1', null, 20000); ok(r >= 0, 'a change made without a connection arrives when it is back (' + r + ' ms)');
  r = await wait(A, () => getCase('SEED30').owner === 'Ben Two', null, 12000); await sleep(1200); const own = await Promise.all([A, B, C].map(X => X.f.evaluate(() => getCase('SEED30').owner)));
  ok(r >= 0 && own.every(x => x === 'Ben Two') && (await doc('cases', 'SEED30')).owner === 'Ben Two', 'a transfer that was held up does not replace the newer one made by somebody else', own);
  // ---- 4. refresh: time and size
  await sleep(2500); let tm = [], sz = [];
  for (let i = 0; i < 2; i++) { await sleep(1000); await C.f.evaluate(() => { localStorage.removeItem('pet_opens'); window.__petResync(); }); await sleep(2600); C.bytes = 0; const t = Date.now(); await C.p.reload({ waitUntil: 'commit' }); tm.push(await live(C, t)); await sleep(100); sz.push(C.bytes); }
  console.log('refresh: up to date after', tm, 'ms, downloaded', sz.map(x => Math.round(x / 1024) + ' KB')); ok(tm.every(x => x > 0 && x < 4000) && sz.every(x => x < 200 * 1024), 'a refresh is up to date within seconds and downloads only what changed', [tm, sz]);
  // ---- 5. a log-in: at once on every screen, as a small message
  await sleep(1500); B.bytes = 0; let t5 = Date.now(); const D = await open(); D.bytes = 0; B.bytes = 0; t5 = Date.now(); await as(D, 'Dan Four'); r = await wait(B, () => { const p = pers('Dan Four'); return p && attLoginOf(p, simNow()) > 0; }); await sleep(600);
  console.log('log-in seen after', r, 'ms,', Math.round(B.bytes / 1024), 'KB'); ok(r >= 0 && r < 6000 && B.bytes < 300 * 1024, 'a log-in shows on the other screens at once, without downloading all attendance again', [r, B.bytes]);
  // ---- 6. a new case, given away and edited straight after it was added
  await B.f.evaluate(() => { const c = mkCase('NEW-9', 'Ben Two', { sev: 'Sev 2' }); CASES.unshift(c); logc(c, 'Case created', 'Ben Two', 'x'); }); await sleep(260); await B.f.evaluate(() => doTransfer('NEW-9', 'Cy Three')); await sleep(260); await B.f.evaluate(() => { cdSet('NEW-9', 'model', 'AP-9'); doTransfer('NEW-9', 'Dan Four'); });
  r = await wait(C, () => { const c = getCase('NEW-9'); return c && c.owner === 'Dan Four' && c.model === 'AP-9'; }); await sleep(800); const nd = await doc('cases', 'NEW-9'); ok(r >= 0 && nd.owner === 'Dan Four' && nd.model === 'AP-9' && nd.ownh.map(x => x.n).join() === 'Ben Two,Cy Three,Dan Four', 'a new case given away twice right after it was added ends with the last person, with every step', nd && nd.ownh);
  // ---- 7. the panel
  r = await B.f.evaluate(() => document.getElementById('agent-list').innerText); ok(/Ana One/.test(r) && /Available/.test(r) && /Logged in/.test(r) && !/cases today|handover|\bnew\b/i.test(r), 'Incident Managers & Status shows the name, the status and the log-in, without "Cases today"', r.slice(0, 300));
  // ---- 8. in the end every screen shows what is saved
  await sleep(1500); r = await Promise.all([A, B, C, D].map(X => X.f.evaluate(() => JSON.stringify(CASES.slice(0, 200).map(c => [c.id, c.owner, c.model, c.closed]).sort())))); ok(r.every(x => x === r[0]), 'all four screens show the same cases');
  ok([A, B, C, D].every(X => !X.errs.length), 'no errors on any page', [A, B, C, D].map(X => X.errs)); await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
