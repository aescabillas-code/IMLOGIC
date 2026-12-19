// Dec 19: "On Hold - Handed over to India IM" pauses the station clock until the status changes; no automatic hand-over at EOS:
// cases wait in the Hand-over queue, the IM on duty assigns them, anyone can request one (approved by the IM on duty).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const setup = (who, endK) => p.evaluate(([who, endK]) => {
    const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -300, endK != null && who === 'Karen Sabile' ? endK : 420), ag('Haina Azuela', -30, endK != null && who === 'Haina Azuela' ? endK : 450), ag('Ella Ong', -30, 450), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: who === 'Jeff Bote' ? 'manager' : 'agent', name: who }; applyMe(); SIM_USER = who; document.getElementById('landing').style.display = 'none'; render(); }, [who, endK]);
  const add = (id) => p.evaluate(id => { openAdd(); taskPickGo('im'); document.getElementById('add-id').value = id; document.getElementById('add-recv').value = toLI(simNow().getTime() - 60000); addCase(); try { hide('asg-pop'); } catch (e) {} return (getCase(id) || {}).owner; }, id);
  await setup('Karen Sabile'); await p.evaluate(() => { CASES.length = 0; });
  await add('5001190001'); await add('5001190002'); await add('5001190003');
  // ---------- On Hold - Handed over to India IM ----------
  let r = await p.evaluate(() => { const L = stOf({}), L2 = stOf({ csr: 1 }); return { a: L.includes(SVI), b: L2.includes(SVI), i: L.indexOf(SVI) - L.indexOf(SVH) }; });
  ok(r.a && r.b && r.i === 1, 'the status list has "On Hold - Handed over to India IM" (IM and CSR cases), after Severity Verification ' + JSON.stringify(r));
  r = await p.evaluate(() => { const c = getCase('5001190001'); SIM_OFFSET += 2 * 60000; cdSet(c.id, 'cstatus', SVI); const on = svOn(c), k = svK(c), s1 = stnSecs(c);
    SIM_OFFSET += 25 * 60000; const s2 = stnSecs(c), act = holdActive(c), lbl = holdLbl(c), log = c.log.find(l => /India IM hand-over hold started/.test(l.action)); openCaseModal(c.id); const box = (document.getElementById('case-modal') || document.body).innerText; return { on, k, frozen: s2 - s1, act, lbl, log: !!log, box: /On Hold - Handed over to India IM · station clock paused/.test(box), badge: /⏸ On Hold - Handed over to India IM/.test(document.body.innerText) }; });
  ok(r.on && r.k === 'On Hold - Handed over to India IM' && r.frozen === 0 && r.act && r.log, 'choosing it pauses the station clock (25 min later the duration has not moved) ' + JSON.stringify(r));
  ok(r.box && r.lbl === 'Handed over to India IM', 'the case shows "On Hold - Handed over to India IM · station clock paused" ' + JSON.stringify({ box: r.box, lbl: r.lbl, badge: r.badge }));
  r = await p.evaluate(() => { const c = getCase('5001190001'); const s1 = stnSecs(c), p0 = +c.stP || 0; cdSet(c.id, 'cstatus', 'Ongoing'); const on = svOn(c), p1 = c.stP; SIM_OFFSET += 5 * 60000; const s2 = stnSecs(c); return { on, held: Math.round((p1 - p0) / 60000), run: Math.round(s2 - s1), log: c.log.some(l => /India IM hand-over hold ended/.test(l.action)) }; });
  ok(!r.on && r.held === 25 && r.run === 300 && r.log, 'changing the status starts the clock again from where it stopped (25 min on hold not counted) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const c = getCase('5001190002'); cdSet(c.id, 'cstatus', SVH); const a = +c.sv.at; SIM_OFFSET += 60000; cdSet(c.id, 'cstatus', SVI); const still = svOn(c) && +c.sv.at === a && svK(c) === SVI; const sw = c.log.some(l => l.action === 'Hold reason changed'); cdSet(c.id, 'cstatus', 'Pending'); return { still, sw, off: !svOn(c) }; });
  ok(r.still && r.sw && r.off, 'from Severity Verification to India IM the clock stays paused (one hold), then runs when changed ' + JSON.stringify(r));
  r = await p.evaluate(() => { const c = getCase('5001190003'); const t0 = Date.now() - 10 * 60000; c.cstatus = SVI; c.sh = (c.sh || []).concat([{ s: SVI, ts: t0 }]); svCheck(); const ok1 = svOn(c) && svK(c) === SVI; c.cstatus = 'Ongoing'; c.sh.push({ s: 'Ongoing', ts: Date.now() }); svCheck(); return { ok1, off: !svOn(c) }; });
  ok(r.ok1 && r.off, 'a status saved from another screen or the PET sync pauses and resumes the same way');
  // ---------- EOS: no automatic hand-over; the Hand-over queue ----------
  await setup('Karen Sabile', -1); r = await p.evaluate(() => { try { closeModal('case-modal') } catch (e) { hide('case-modal') } COD = { cur: { n: 'Jeff Bote', from: Date.now() - 6e4 }, hist: [] }; const mine = CASES.filter(c => c.owner === 'Karen Sabile' && !c.closed).map(c => c.id); eosCheck0(); render(); hoqRender(true);
    return { mine, after: mine.map(id => getCase(id).owner), qho: mine.map(id => !!getCase(id).qho), log: getCase(mine[0]).log.map(l => l.details).join(' || '), panel: (document.getElementById('ho-q') || {}).innerText || '' }; });
  ok(r.mine.length === 3 && r.after.every(o => o === 'Queue') && r.qho.every(Boolean), 'at Karen’s EOS her cases go to the Hand-over queue, not to Haina or Ella ' + JSON.stringify(r.after));
  ok(/reached end of shift \(EOS\): case moved to the Hand-over queue/.test(r.log) && /hand-over-queue/.test(r.panel) && /Karen Sabile/.test(r.panel) && /Request this case/.test(r.panel), 'the Hand-over queue shows them, Slack style, with "Request this case" ' + r.panel.slice(0, 160).replace(/\s+/g, ' '));
  r = await p.evaluate(() => { for (let i = 0; i < 3; i++) eosCheck0(); balanceCatchUp(true); balanceOnSignIn('Haina Azuela'); return CASES.filter(c => c.owner === 'Queue').length; });
  ok(r === 3, 'nobody gets them automatically: not later, not at sign-in, not by balancing');
  await p.screenshot({ path: SH + '/d19_queue_agent.png', clip: { x: 0, y: 60, width: 1366, height: 420 } });
  // Haina asks to take one: it waits for the IM on duty
  r = await p.evaluate(() => { ME = { role: 'agent', name: 'Haina Azuela' }; applyMe(); SIM_USER = 'Haina Azuela'; SIMON = false; hoqRender(true); const id = hoqList()[0].id; hoqReq(id); const c = getCase(id); hoqRender(true);
    return { id, owner: c.owner, req: c.xreq && c.xreq.to, panel: document.getElementById('ho-q').innerText, assignBlocked: (hoqAssign(id, 'Haina Azuela'), getCase(id).owner) }; });
  ok(r.owner === 'Queue' && r.req === 'Haina Azuela' && /Your request is waiting for Jeff Bote \(IM on duty\)/.test(r.panel) && r.assignBlocked === 'Queue', 'an agent asks to take a case: it waits for approval by the IM on duty (agents cannot assign) ' + JSON.stringify({ owner: r.owner, req: r.req }));
  // the IM on duty sees the request in the Slack-style transfer approval and in the queue; approves it, and assigns another by hand
  r = await p.evaluate(id => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; xreqRender(); hoqRender(true); const pop = (document.getElementById('xreq-pop') || {}).innerText || '', panel = document.getElementById('ho-q').innerText;
    xreqApprove(id); const c = getCase(id); const second = hoqList()[0].id; hoqAssign(second, 'Ella Ong'); const c2 = getCase(second); hoqRender(true);
    return { pop, panel, own1: c.owner, qho1: !!c.qho, own2: c2.owner, log2: c2.log.map(l => l.details).join(' || '), left: hoqList().length }; }, r.id);
  ok(/Transfer approval needed/.test(r.pop) && /Queue → Haina Azuela/.test(r.pop) && /Approve Haina Azuela/.test(r.panel), 'the IM on duty gets the request as a transfer approval (and in the queue) ' + r.pop.slice(0, 120).replace(/\s+/g, ' '));
  ok(r.own1 === 'Haina Azuela' && !r.qho1, 'approved: the case moves to Haina');
  ok(r.own2 === 'Ella Ong' && /Assigned from the Hand-over queue by Jeff Bote \(IM on duty\)/.test(r.log2) && r.left === 1, 'the IM on duty assigns a case by hand ' + r.log2);
  await p.screenshot({ path: SH + '/d19_queue_im.png', clip: { x: 0, y: 60, width: 1366, height: 420 } });
  // the agent's own button before EOS moves the cases to the queue
  await setup('Haina Azuela', 8); r = await p.evaluate(() => { SIMON = false; const mine = CASES.filter(c => c.owner === 'Haina Azuela' && !c.closed).length; eosXferRender(); const bar = document.getElementById('eos-xfer').innerText; xferAll(); xferAll(); return { dbg: JSON.stringify({ simon: SIMON, me: ME, x: !!xferInfo(), m: minsToEos(pers(ME.name), simNow()) }), mine, bar, inQ: CASES.filter(c => c.owner === 'Queue' && c.qho && c.qho.from === 'Haina Azuela').length }; });
  ok(r.mine === 1 && /go(es)? to the Hand-over queue/.test(r.bar) && r.inQ === 1, 'near EOS an agent can move their cases to the Hand-over queue themselves ' + r.bar.replace(/\s+/g, ' ').slice(0, 160));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'SOME FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
