// Stress (live): an agent works fast on a slow connection while a manager watches. Everything must be saved and must show on
// the manager's screen quickly: reminders set on case items, case history lines, the attendance log-in, status changes.
// Run: DELAY=0.25 python3 tests/live_host.py . 8765 & node tests/live_stress.js 8765
const { chromium } = require('playwright'); const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const url = 'http://127.0.0.1:' + (process.argv[2] || 8765) + '/'; const b = await chromium.launch();
  const open = async () => { const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); const t0 = Date.now(); await p.goto(url); await sleep(3500); const f = p.frames().find(x => x.url().includes('/app')); return { p, f, errs, t0 }; };
  const A = await open();
  await A.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); });
  await A.f.evaluate(() => { const WK = r => [0, 1, 2, 3, 4, 5, 6].map(d => r.includes(d) ? 0 : 1); const n = minOf(simNow()), T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
    STAFF = ['Karen Sabile', 'Jonathan Gaspar'].map(x => ({ name: x, role: 'Incident Manager', shift: 'Day', start: T(n - 30), end: T(n + 420), days: WK([]), status: 'available' }));
    STAFF.forEach(p => { p.sch = mkSch(p) }); ensureMgrs(STAFF); saveStaff(true, true); dbq.doc('config/att').set({ since: Date.now() - 45 * 864e5 }); });
  await sleep(3000);
  const B = await open();
  // the agent signs in (attendance log-in) and adds a case
  await B.f.evaluate(() => { lpEnter('Karen Sabile'); try { hideWelcome() } catch (e) {} });
  await sleep(1500);
  await B.f.evaluate(() => { openAdd(); try { taskPickGo('im') } catch (e) {} $('add-id').value = 'STRESS-1'; $('add-recv').value = toLI(new Date(Date.now() - 60000)); addCase(); });
  const seenCase = async X => { const t = Date.now(); while (Date.now() - t < 15000) { if (await X.f.evaluate(() => !!getCase('STRESS-1'))) return Date.now() - t; await sleep(100); } return -1; };
  const mc = await seenCase(A);
  ok(mc >= 0 && mc < 4000, 'the new case shows on the manager\'s screen (' + mc + ' ms)');
  // 10 reminders and 10 notes, as fast as the agent can click
  const N = 10;
  await B.f.evaluate(N => { const c = getCase('STRESS-1'); if (!c.items || !c.items.length) c.items = []; for (let i = 0; i < N; i++) c.items.push({ id: 'it' + i, t: 'Item ' + i, done: false });
    queueSave(c);
    for (let i = 0; i < N; i++) { const it = c.items.find(x => x.id === 'it' + i); it.rem = { at: Date.now() + 3600000 + i * 60000, text: 'Remind ' + i, fired: false, by: SIM_USER, setAt: Date.now() }; logc(c, 'Reminder set', SIM_USER, 'Remind ' + i); logc(c, 'Note', SIM_USER, 'Note ' + i); } }, N);
  const t1 = Date.now(); let got = null;
  while (Date.now() - t1 < 20000) {
    got = await A.f.evaluate(N => { const c = getCase('STRESS-1'); if (!c) return null; const rems = (c.items || []).filter(it => it.rem && /^Remind \d+$/.test(it.rem.text)).length; const logs = (c.log || []).filter(l => /^(Remind|Note) \d+$/.test(l.details)).length; return { rems, logs }; }, N);
    if (got && got.rems === N && got.logs === 2 * N) break; await sleep(150);
  }
  const ms = Date.now() - t1;
  ok(got && got.rems === N, 'all ' + N + ' reminders reach the manager\'s screen ' + JSON.stringify(got));
  ok(got && got.logs === 2 * N, 'all ' + 2 * N + ' history lines reach the manager\'s screen ' + JSON.stringify(got));
  ok(ms < 6000, '…within a few seconds (' + ms + ' ms)');
  // the server has everything (read straight from the server copy on a fresh screen)
  const C = await open();
  const srv = await C.f.evaluate(async () => { const s = await dbq.doc('cases/STRESS-1').get(); const d = s.exists ? s.data() : {}; const a = await dbq.collection('act').where('case', '==', 'STRESS-1').get(); const k = await dbq.collection('att').get(); return { rems: (d.items || []).filter(it => it.rem && /^Remind \d+$/.test(it.rem.text)).length, acts: a.docs.filter(x => /^(Remind|Note) \d+$/.test(x.data().details)).length, att: k.docs.filter(x => /karen/i.test(x.data().n || '')).length }; });
  ok(srv.rems === N && srv.acts === 2 * N, 'the server holds every reminder and history line ' + JSON.stringify(srv));
  ok(srv.att >= 1, 'the attendance log-in is on the server ' + JSON.stringify(srv));
  const la = await A.f.evaluate(() => { const p = pers('Karen Sabile'), sh = shiftAt(p, simNow()); return !!(sh && ATT[attId(p.name, sh.k)] && ATT[attId(p.name, sh.k)].in); });
  ok(la, 'the manager\'s screen shows her log-in');
  // the frame reloads (a white screen) 150 ms after a burst of changes: nothing may be lost
  await B.f.evaluate(N => { const c = getCase('STRESS-1'); for (let i = 0; i < N; i++) { const it = c.items.find(x => x.id === 'it' + i); it.rem = { at: Date.now() + 7200000 + i * 60000, text: 'Again ' + i, fired: false, by: SIM_USER, setAt: Date.now() }; logc(c, 'Reminder set', SIM_USER, 'Again ' + i); } }, N);
  await sleep(150);
  await B.p.evaluate(() => document.getElementById('f').contentWindow.location.reload());
  await sleep(4000);
  B.f = B.p.frames().find(x => x.url().includes('/app'));
  const t3 = Date.now(); let g2 = null;
  while (Date.now() - t3 < 20000) { g2 = await A.f.evaluate(N => { const c = getCase('STRESS-1'); return { rems: (c.items || []).filter(it => it.rem && /^Again \d+$/.test(it.rem.text)).length, logs: (c.log || []).filter(l => /^Again \d+$/.test(l.details)).length }; }, N); if (g2.rems === N && g2.logs === N) break; await sleep(200); }
  ok(g2.rems === N && g2.logs === N, 'a reload right after a burst of changes (a white screen) loses nothing: every reminder and history line is saved ' + JSON.stringify(g2) + ' ' + (Date.now() - t3) + ' ms');
  // a status change shows on the other screen quickly
  await B.f.evaluate(() => { const p = pers('Karen Sabile'); p.status = 'unavailable'; p.reason = 'Break'; p.reasonAt = Date.now(); saveStatus(p.name); render(); });
  const t2 = Date.now(); let st = '';
  while (Date.now() - t2 < 10000) { st = await A.f.evaluate(() => pers('Karen Sabile').status); if (st === 'unavailable') break; await sleep(100); }
  ok(st === 'unavailable' && Date.now() - t2 < 4000, 'a status change shows on the manager\'s screen (' + (Date.now() - t2) + ' ms)');
  ok(![A, B, C].some(x => x.errs.length), 'no browser errors ' + [A, B, C].map(x => x.errs.join('|')).join(' '));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
