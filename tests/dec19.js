// Dec 19: "On Hold - Handed over to India IM" pauses the station clock until the status changes; no automatic hand-over at EOS:
// cases wait in the Queue; the IM on duty ticks them in the case list and assigns them (one pop-up per new owner);
// anyone can still ask for a Queue case (approved by the IM on duty).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { XFER_APPROVAL = true; });   // Dec 21 (c): no approval any more (tests/dec21.js); this test keeps checking the Dec 19 flow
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
  // ---------- EOS: no automatic hand-over; the IM on duty ticks the cases and assigns them (Dec 19 b) ----------
  await setup('Karen Sabile', -1); r = await p.evaluate(() => { try { hide('case-modal') } catch (e) {} COD = { cur: { n: 'Jeff Bote', from: Date.now() - 6e4 }, hist: [] }; const mine = CASES.filter(c => c.owner === 'Karen Sabile' && !c.closed).map(c => c.id); eosCheck0(); render();
    return { mine, after: mine.map(id => getCase(id).owner), qho: mine.map(id => !!getCase(id).qho), log: getCase(mine[0]).log.map(l => l.details).join(' || '), panel: !!document.getElementById('ho-q'), hoq: /hand-over-queue/.test(document.body.innerText) }; });
  ok(r.mine.length === 3 && r.after.every(o => o === 'Queue') && r.qho.every(Boolean), 'at Karen’s EOS her cases go to the Queue, not to Haina or Ella ' + JSON.stringify(r.after));
  ok(/reached end of shift \(EOS\): case moved to the Queue/.test(r.log) && !r.panel && !r.hoq, 'no Hand-over queue panel above the list any more');
  r = await p.evaluate(() => { for (let i = 0; i < 3; i++) eosCheck0(); balanceCatchUp(true); balanceOnSignIn('Haina Azuela'); return CASES.filter(c => c.owner === 'Queue').length; });
  ok(r === 3, 'nobody gets them automatically: not later, not at sign-in, not by balancing');
  // an agent can still ask for a case waiting in the Queue (needs the IM on duty's approval)
  r = await p.evaluate(() => { ME = { role: 'agent', name: 'Haina Azuela' }; applyMe(); SIM_USER = 'Haina Azuela'; SIMON = false; bulkOpen(); const q = CASES.filter(c => c.owner === 'Queue'), okQ = q.every(selOk), bar = document.getElementById('sel-bar').innerText;
    const id = q[0].id; selTog(id, true); SELX.to = 'Haina Azuela'; bulkGo(); const c = getCase(id); return { id, okQ, bar, owner: c.owner, req: c.xreq && c.xreq.to }; });
  ok(r.okQ && /Transfer to/.test(r.bar) && r.owner === 'Queue' && r.req === 'Haina Azuela', 'an agent ticks a Queue case and asks for it: it waits for the IM on duty ' + JSON.stringify({ owner: r.owner, req: r.req }));
  const reqId = r.id;
  // the IM on duty (Dec 21 c: the same ⇄ Transfer cases as everyone): tick → Transfer to → Transfer
  r = await p.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; SIMON = false; LOCAL_NOTICES.length = 0; render(); const btn0 = document.getElementById('sel-btn').innerText;
    bulkOpen(); const bar = document.getElementById('sel-bar').innerText; selQueue(true); const n = SELX.ids.size; const nochoice = CASES.filter(c => c.owner === 'Queue').length;   /* Dec 21 (c): Transfer defaults to "Next available agent", so the "no name chosen" step is gone */
    SELX.to = 'Ella Ong'; bulkGo(); const own = CASES.filter(c => /^50011900/.test(c.id)).map(c => c.owner), N = LOCAL_NOTICES.filter(m => m.owner === 'Ella Ong');
    return { btn0, bar, n, nochoice, own, notices: N.length, title: N[0] && N[0].from, msg: N[0] && N[0].message, log: getCase('5001190001').log.map(l => l.details).join(' || '), req: CASES.some(c => c.xreq), sel: SELX }; });
  ok(r.btn0 === '⇄ Transfer cases' && /Transfer to/.test(r.bar) && /Select the 3 cases in the Queue/.test(r.bar) && /Transfer 0 case\(s\)/.test(r.bar), 'the IM on duty sees ⇄ Assign cases, "New case owner" and "Select the 3 cases in the Queue" ' + r.bar.replace(/\s+/g, ' ').slice(0, 200));
  ok(r.n === 3 && r.nochoice === 3, 'tick them all; without a name nothing moves');
  ok(r.own.every(o => o === 'Ella Ong') && /Transferred by Jeff Bote \(Incident Manager POC\) from the Queue/.test(r.log) && !r.req && r.sel === null, 'Assign moves every ticked case to the new owner at once (no approval; the waiting request is closed) ' + JSON.stringify(r.own));
  ok(r.notices === 1 && r.title === '3 cases transferred to you' && /Jeff Bote \(IM on duty\) assigned these 3 cases to you: 5001190001, 5001190002, 5001190003\./.test(r.msg.split(', ').sort().join(', ').replace(/^(.*?)(\d)/, '$1$2')) || (r.notices === 1 && /transferred these 3 cases to you/.test(r.msg) && ['5001190001', '5001190002', '5001190003'].every(x => r.msg.includes(x))), 'Ella gets ONE pop-up listing all 3 cases ' + JSON.stringify({ n: r.notices, title: r.title, msg: r.msg }));
  // what Ella sees
  await p.evaluate(() => { ME = { role: 'agent', name: 'Ella Ong' }; applyMe(); SIM_USER = 'Ella Ong'; SIGNED_IN_AT = 0; NOTICE_OPEN = false; mentionInboxCheck(); });
  await p.waitForTimeout(300); const pop = await p.evaluate(() => (document.getElementById('mention-card') || {}).innerText || '');
  ok(/3 cases transferred to you/.test(pop) && /5001190001/.test(pop) && /5001190003/.test(pop), 'the pop-up shows all the cases in one card');
  await p.screenshot({ path: SH + '/d19b_popup.png' });
  await p.evaluate(() => { try { ackMention() } catch (e) {} ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; CASES.forEach(c => { if (/^50011900/.test(c.id)) { c.owner = 'Queue'; c.qho = { from: 'Karen Sabile', at: Date.now(), why: 'eos' } } }); bulkOpen(); selQueue(true); render(); });
  await p.screenshot({ path: SH + '/d19b_assign.png', clip: { x: 0, y: 0, width: 1366, height: 700 } });
  await p.evaluate(() => { SELX = null; render(); });
  // the agent's own button before EOS moves the cases to the Queue
  await setup('Haina Azuela', 8); r = await p.evaluate(() => { SIMON = false; CASES.forEach(c => { if (c.owner === 'Queue') c.owner = 'Haina Azuela' }); const mine = CASES.filter(c => c.owner === 'Haina Azuela' && !c.closed).length; eosXferRender(); const bar = document.getElementById('eos-xfer').innerText; xferAll(); xferAll(); return { mine, bar, inQ: CASES.filter(c => c.owner === 'Queue' && c.qho && c.qho.from === 'Haina Azuela').length }; });
  ok(r.mine === 3 && /go(es)? to the Queue/.test(r.bar) && r.inQ === 3, 'near EOS an agent can move their cases to the Queue themselves ' + r.bar.replace(/\s+/g, ' ').slice(0, 160));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'SOME FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
