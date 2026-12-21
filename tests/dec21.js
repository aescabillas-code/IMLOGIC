// Dec 21 (c): anyone transfers cases straight away, no approval, to anyone (the Incident Manager POC too):
// ⇄ Transfer cases → tick → Transfer to → Transfer; each new owner gets ONE pop-up for all their cases. The start-up guard stays.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const as = (who) => p.evaluate(who => { ME = { role: who === 'Jeff Bote' ? 'manager' : 'agent', name: who }; applyMe(); SIM_USER = who; SIMON = false; document.getElementById('landing').style.display = 'none'; render(); }, who);
  let r = await p.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name) => ({ name, role: 'Incident Manager', start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Haina Azuela'), ag('Ella Ong'), ag('Rico Lim'), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    COD = { cur: { n: 'Rico Lim', from: Date.now() - 6e4 }, hist: [] }; return { up: window.__appUp === 1, guard: !document.getElementById('boot-err'), appr: needApproval() }; });
  ok(r.up && r.guard, 'the start-up guard is still there and the app is up');
  const add = (id, who) => p.evaluate(([id, who]) => { ME = { role: 'agent', name: who }; applyMe(); SIM_USER = who; openAdd(); taskPickGo('im'); document.getElementById('add-id').value = id; document.getElementById('add-recv').value = toLI(simNow().getTime() - 60000); addCase(); try { hide('asg-pop') } catch (e) {} return getCase(id).owner }, [id, who]);
  for (const [id, w] of [['5002110001', 'Karen Sabile'], ['5002110002', 'Karen Sabile'], ['5002110003', 'Haina Azuela'], ['5002110004', 'Ella Ong']]) await add(id, w);
  // an agent (not the POC, not a manager) ticks other people's cases and transfers them to the POC: no approval
  await as('Ella Ong');
  r = await p.evaluate(() => { LOCAL_NOTICES.length = 0; const btn = document.getElementById('sel-btn').innerText; bulkOpen(); const bar = document.getElementById('sel-bar').innerText, opt = [...document.querySelectorAll('#bx-to option')].map(o => o.textContent);
    const can = ['5002110001', '5002110002', '5002110003'].every(id => selOk(getCase(id))); ['5002110001', '5002110002', '5002110003'].forEach(id => selTog(id, true)); SELX.to = 'Rico Lim'; bulkGo();
    const own = ['5002110001', '5002110002', '5002110003'].map(id => getCase(id).owner), N = LOCAL_NOTICES.filter(m => m.owner === 'Rico Lim');
    return { btn, bar, opt, can, own, req: ['5002110001', '5002110002', '5002110003'].some(id => getCase(id).xreq), notices: N.length, title: N[0] && N[0].from, msg: N[0] && N[0].message, appr: needApproval(), log: getCase('5002110001').log.map(l => l.details).join(' || '), sel: SELX }; });
  ok(r.btn === '⇄ Transfer cases' && /Transfer to/.test(r.bar) && r.opt.some(o => /Rico Lim \(Incident Manager POC\)/.test(o)) && r.opt.some(o => /Next available agent/.test(o)), 'everyone sees ⇄ Transfer cases; the POC is in the "Transfer to" list ' + JSON.stringify(r.opt));
  ok(r.can && !r.appr, 'an agent can tick anyone’s open cases; no approval is needed');
  ok(r.own.every(o => o === 'Rico Lim') && !r.req && r.sel === null && /Transferred by Ella Ong/.test(r.log), 'Transfer moves all ticked cases at once, even to the POC ' + JSON.stringify(r.own));
  ok(r.notices === 1 && r.title === '3 cases transferred to you' && ['5002110001', '5002110002', '5002110003'].every(x => r.msg.includes(x)), 'the new owner gets ONE pop-up with all 3 cases ' + JSON.stringify({ n: r.notices, title: r.title }));
  // the POC can transfer too, also with "Next available agent"
  await as('Rico Lim');
  r = await p.evaluate(() => { LOCAL_NOTICES.length = 0; bulkOpen(); ['5002110001', '5002110002'].forEach(id => selTog(id, true)); SELX.to = '__next'; bulkGo(); const own = ['5002110001', '5002110002'].map(id => getCase(id).owner);
    const per = {}; own.forEach(o => per[o] = (per[o] || 0) + 1); const N = LOCAL_NOTICES; return { own, per, notices: N.map(m => m.owner + ':' + (m.ids || []).length) }; });
  ok(r.own.every(o => o !== 'Rico Lim' && o !== 'Queue') && r.notices.length === Object.keys(r.per).length, '"Next available agent" works, one pop-up per new owner ' + JSON.stringify(r));
  // one case from the case window, to the POC, no approval
  await as('Karen Sabile');
  r = await p.evaluate(() => { openCaseModal('5002110004'); const opts = [...document.querySelectorAll('#own-sel option')].map(o => o.textContent); doTransfer('5002110004', 'Rico Lim'); const c = getCase('5002110004'); try { hide('case-modal') } catch (e) {} return { opts, owner: c.owner, req: !!c.xreq }; });
  ok(r.opts.some(o => /Rico Lim \(Incident Manager POC\)/.test(o)) && r.owner === 'Rico Lim' && !r.req, 'the case window lists the POC and transfers at once ' + JSON.stringify(r.opts));
  // Queue cases after EOS: anyone transfers them
  r = await p.evaluate(() => { const c = getCase('5002110003'); c.owner = 'Queue'; c.qho = { from: 'Haina Azuela', at: Date.now(), why: 'eos' }; render(); bulkOpen(); const bar = document.getElementById('sel-bar').innerText; selQueue(true); SELX.to = 'Karen Sabile'; bulkGo(); return { bar, owner: c.owner, qho: !!c.qho }; });
  ok(/Select the 1 case in the Queue/.test(r.bar) && r.owner === 'Karen Sabile' && !r.qho, 'cases waiting in the Queue can be ticked in one click and transferred by anyone');
  await p.evaluate(() => { bulkOpen(); ['5002110001', '5002110002'].forEach(id => selTog(id, true)); SELX.to = 'Rico Lim'; render(); });
  await p.screenshot({ path: SH + '/d21c_transfer.png', clip: { x: 0, y: 0, width: 1366, height: 520 } });
  // ---------- a transferred case stays with its new owner until THEIR end of shift, then goes to the Queue ----------
  const stay = await p.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', -60, 30), ag('Haina Azuela', -60, 420), ag('Ella Ong', -60, 420), ag('Rico Lim', -60, 420), ag('Nina Dela', 120, 600), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; COD = { cur: { n: 'Rico Lim', from: Date.now() - 6e4 }, hist: [] };
    ME = { role: 'agent', name: 'Ella Ong' }; applyMe(); SIM_USER = 'Ella Ong';
    const mk = (id, owner, extra) => { const c = Object.assign({ id, owner, station: 'WFM', cstatus: 'Ongoing', recv: Date.now() - 3600e3, ts: Date.now() - 3600e3, closed: false, items: [], log: [], sh: [] }, extra || {}); CASES.push(c); return c };
    mk('5002119001', 'Queue', { qho: { from: 'Somebody Gone', at: Date.now() - 6e4, why: 'off' } });   /* a Queue case with no history of owners at all */
    mk('5002119002', 'Haina Azuela'); mk('5002119003', 'Haina Azuela');
    const go = (ids, to) => { SELX = null; bulkOpen(); ids.forEach(id => selTog(id, true)); SELX.to = to; bulkGo() };
    go(['5002119001'], 'Nina Dela');                       /* to someone whose shift has not started yet */
    go(['5002119002'], 'Karen Sabile');                    /* to someone on shift, whose shift ends in 30 min */
    go(['5002119003'], 'Rico Lim');                        /* to the POC */
    const O = () => ['5002119001', '5002119002', '5002119003'].map(id => getCase(id).owner), out = {};
    for (let i = 0; i < 3; i++) eosCheck(); out.now = O();
    SIM_OFFSET += 45 * 60000; eosCheck(); out.karenEos = O();
    SIM_OFFSET += 3 * 3600e3; eosCheck(); out.later = O();           /* Nina is on shift now, Rico still */
    SIM_OFFSET += 7 * 3600e3; eosCheck(); out.ninaRicoEos = O();      /* Rico's and Nina's shifts have ended */
    SIM_OFFSET -= (45 * 60000 + 10 * 3600e3); return out; });
  ok(JSON.stringify(stay.now) === JSON.stringify(['Nina Dela', 'Karen Sabile', 'Rico Lim']), 'transferred cases stay with the new owners (even someone whose shift has not started, and the POC) ' + JSON.stringify(stay.now));
  ok(JSON.stringify(stay.karenEos) === JSON.stringify(['Nina Dela', 'Queue', 'Rico Lim']), 'at Karen’s EOS only her case goes to the Queue ' + JSON.stringify(stay.karenEos));
  ok(JSON.stringify(stay.later) === JSON.stringify(['Nina Dela', 'Queue', 'Rico Lim']), 'Nina keeps hers through her shift ' + JSON.stringify(stay.later));
  ok(JSON.stringify(stay.ninaRicoEos) === JSON.stringify(['Queue', 'Queue', 'Queue']), 'and at their own EOS Nina’s and the POC’s cases go to the Queue ' + JSON.stringify(stay.ninaRicoEos));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'SOME FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
