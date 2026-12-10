// Dec 10: case status "On Hold - Severity Verification" pauses the station SLA clock until the status changes;
// a new case is owned by the person who enters it (no auto-assignment); hand-overs unchanged.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const setup = who => p.evaluate(who => {
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -60, 420), ag('Haina Azuela', -30, 450), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: who === 'Jeff Bote' ? 'manager' : 'agent', name: who }; applyMe(); SIM_USER = who; document.getElementById('landing').style.display = 'none'; render(); }, who);
  const add = (id) => p.evaluate(id => { openAdd(); taskPickGo('im'); document.getElementById('add-id').value = id; document.getElementById('add-recv').value = toLI(simNow().getTime() - 60000); addCase(); try { hide('asg-pop'); } catch (e) {} const c = getCase(id.toUpperCase()); return c ? { owner: c.owner, rr: c.rr || null, log: c.log.find(l => l.action === 'Case created').details, pop: (document.getElementById('asg-pop') || {}).innerText || '' } : null; }, id);
  await setup('Haina Azuela'); await p.evaluate(() => { CASES.length = 0; });
  // Haina enters a case while Karen's round-robin turn would come first
  let r = await add('5001110001');
  ok(r && r.owner === 'Haina Azuela' && !r.rr && /case owner Haina Azuela \(entered the case\)/.test(r.log) && !/auto-assigned/.test(r.log), 'the person who enters the case is the owner, not auto-assigned ' + JSON.stringify(r));
  ok(/Case owner/.test(r.pop) && /You entered this case/.test(r.pop), 'the pop-up after adding says Case owner / You entered this case');
  r = await add('5001110002');
  ok(r.owner === 'Haina Azuela', 'a second case entered by the same person is hers too (no round robin)');
  await setup('Jeff Bote'); r = await add('5001110003');
  ok(r.owner === 'Jeff Bote', 'a manager who enters a case owns it');
  ok(await p.evaluate(() => { openAdd(); taskPickGo('im'); const t = document.getElementById('add-card').innerText; hide('add-modal'); return /The person who enters the case is its owner/.test(t) && !/auto-assigned/.test(t); }), 'the Add Case form says the person who enters the case is its owner');
  await setup('Nobody Listed'); r = await add('5001110004');
  ok(['Karen Sabile', 'Haina Azuela'].includes(r.owner) && /not on the shift schedule/.test(r.log), 'someone not on the shift schedule: the case still gets an on-shift owner (as before) ' + r.owner);
  // hand-over at EOS: the same function and rule as before
  ok(await p.evaluate(() => /hand-over rule: fewest open hand-over cases/.test(coverFor.toString())), 'the hand-over rule (coverFor) is unchanged');

  // ---------- On Hold - Severity Verification ----------
  await setup('Karen Sabile');
  r = await p.evaluate(() => { const L = stOf({}), L2 = stOf({ csr: 1 }); return { a: L.includes(SVH), b: L2.includes(SVH), i: L.indexOf(SVH) - L.indexOf('Customer Hold') }; });
  ok(r.a && r.b && r.i === 1, 'the case status list has "On Hold - Severity Verification" next to Customer Hold');
  r = await p.evaluate(() => { const c = getCase('5001110001'); const s0 = stnSecs(c); cdSet(c.id, 'cstatus', SVH); const on = svOn(c), st = c.cstatus, s1 = stnSecs(c);
    SIM_OFFSET += 20 * 60000; const s2 = stnSecs(c), act = holdActive(c), lbl = RFIELDS.find(f => f.k === 'stState').g(c), risk = slaSegs(c).slice(-1)[0];
    openCaseModal(c.id); const box = document.body.innerText.includes('On Hold - Severity Verification · station clock paused');
    return { on, st, s0, s1, s2, act, lbl, held: risk.held, box, log: c.log.filter(l => /Severity verification/.test(l.action)).map(l => l.action) }; });
  ok(r.on && r.st === 'On Hold - Severity Verification' && r.s2 - r.s1 <= 1 && r.act, 'choosing the status stops the SLA clock: 20 minutes later the time in station has not moved ' + JSON.stringify([r.s1, r.s2]));
  ok(r.lbl === 'Paused (Severity Verification)' && r.held === 'Severity Verification' && r.box, 'the case shows the clock paused for Severity Verification (case window, SLA status, report)');
  await p.screenshot({ path: SH + '/d10_sv_case.png' });
  r = await p.evaluate(() => { const c = getCase('5001110001'); const s1 = stnSecs(c); cdSet(c.id, 'cstatus', 'Pending'); const on = svOn(c), p1 = c.stP; SIM_OFFSET += 5 * 60000; const s2 = stnSecs(c);
    return { on, p1, s1, d: s2 - s1, log: c.log.filter(l => /Severity verification/.test(l.action)).map(l => l.action + ': ' + l.details) }; });
  ok(!r.on && r.p1 >= 20 * 60000 - 1000 && Math.abs(r.d - 300) <= 2, 'changing the status starts the clock again from where it stopped (+5 min after the change) ' + JSON.stringify({ d: r.d, p: r.p1 }));
  { const st = r.log.find(x => /started/.test(x)), en = r.log.find(x => /ended/.test(x)) || ''; ok(r.log.length === 2 && st && /on hold 00:20:0/.test(en) && /not counted against the SLA/.test(en) && /Pending/.test(en), 'the history shows when the hold started and ended and how long ' + en); }
  // a status saved elsewhere (bulk upload, another screen): the hold follows the saved status
  r = await p.evaluate(() => { const c = getCase('5001110002'); const t0 = Date.now() - 10 * 60000; c.cstatus = SVH; c.sh = (c.sh || []).concat([{ s: SVH, ts: t0 }]); svCheck(); const at = c.sv && c.sv.at, s1 = stnSecs(c); SIM_OFFSET += 3 * 60000; const s2 = stnSecs(c);
    c.cstatus = 'Ongoing'; c.sh.push({ s: 'Ongoing', ts: Date.now() }); svCheck(); return { at: at - (t0 + SIM_OFFSET - 3 * 60000), frozen: s2 - s1, off: !svOn(c) }; });
  ok(Math.abs(r.at) < 5 && r.frozen <= 1 && r.off, 'a status set on another screen or by upload pauses from the time it was set, and resumes when it changes ' + JSON.stringify(r));
  // station transfer while on hold: still paused in the next station; closing ends it
  r = await p.evaluate(() => { const c = getCase('5001110003'); cdSet(c.id, 'cstatus', SVH); SIM_OFFSET += 60000; const p = Math.round(stnPaused(c, stnNow()) / 1000); c.station = stnOf(c); const fr = stnOf(c);
    const nx = STATIONS[STATIONS.indexOf(fr) + 1]; c.stH = stnHist(c).concat([{ s: fr, a: stnStart(c), e: stnNow(), p: stnPaused(c, stnNow()), sla: stnSla(fr, c), met: true, by: SIM_USER }]); c.station = nx; c.stAt = stnNow(); c.stP = 0;
    SIM_OFFSET += 4 * 60000; const nxSecs = stnSecs(c); return { p, nxSecs, on: svOn(c) }; });
  ok(r.p >= 59 && r.nxSecs <= 1 && r.on, 'after a station move the case stays paused in the next station until the status changes ' + JSON.stringify(r));
  r = await p.evaluate(() => { const c = getCase('5001110003'); try { finalizeClose(c.id); } catch (e) {}   /* the rest of closing needs the close form; the hold ends first */ return { on: svOn(c), log: c.log.some(l => /Severity verification hold ended/.test(l.action) && /case closed/.test(l.details)) }; });
  ok(!r.on && r.log, 'closing the case ends the hold');
  // Customer Hold still works as before
  r = await p.evaluate(() => { const c = getCase('5001110004'); cdSet(c.id, 'cstatus', 'Customer Hold'); const asked = !!HOLDM && c.cstatus !== 'Customer Hold'; holdClose(); return { asked, sv: svOn(c) }; });
  ok(r.asked && !r.sv, 'Customer Hold still asks for a checklist item with an alarm (unchanged)');
  r = await p.evaluate(() => { const c = getCase('5001110004'); cdSet(c.id, 'cstatus', SVH); cdSet(c.id, 'cstatus', 'Customer Hold'); const stillSv = svOn(c) && c.cstatus === SVH; holdClose(); svCheck(); return { stillSv, after: svOn(c) }; });
  ok(r.stillSv && r.after, 'cancelling the Customer Hold window keeps the Severity Verification hold running');
  r = await p.evaluate(() => { render(); return document.body.innerHTML.includes('⏸ On Hold - Severity Verification'); });
  ok(r, 'the case list shows the status with the pause sign');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
