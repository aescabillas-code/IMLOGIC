// Dec 22: 1) case status "On Hold - Handed Over to India IM" pauses the station SLA clock until the status is changed;
//         2) Severity and Case status stay on one line; 3) at end of shift open cases go to the Queue and are assigned by manual transfer only;
//         4) saving, realtime updates, attendance log-in, the EOS status and alerts work as before (two screens on the real Python Bridge).
const { chromium } = require('playwright');
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/im_logic.html'), 'utf8');
const shim = fs.readFileSync(path.join(root, 'web/shim.js'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const app = scripts[scripts.length - 1].replace(/renderUser\(\);render\(\);initDb\(\);setInterval[\s\S]*$/, '');

// ---- the Python side
const py = cp.spawn(process.env.PYTHON || 'python3', [path.join(__dirname, 'bridge_server.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', waiters = [], lastDump = {};
py.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim() && waiters.length) waiters.shift()(JSON.parse(line)); } });
const askPy = (sid, value) => new Promise(r => { waiters.push(r); py.stdin.write(JSON.stringify({ sid, value }) + '\n'); });

let SID = 0;
function client(me) {
  const sid = 's' + (++SID), handlers = [];
  const els = {};
  const mk = () => { const hid = { v: true }; return new Proxy({ value: '', checked: false, style: {}, classList: { add(c) { if (c === 'hidden') hid.v = true; }, remove(c) { if (c === 'hidden') hid.v = false; }, toggle() {}, contains(c) { return c === 'hidden' ? hid.v : false; } }, focus() {}, select() {}, pause() {}, play() { return Promise.resolve(); }, remove() {}, appendChild() {}, setAttribute() {}, textContent: '' }, { get: (t, k) => (k in t ? t[k] : undefined), set: (t, k, v) => { t[k] = v; return true; } }); };
  const ls = { pet_me: JSON.stringify(me) };
  const wrapT = fn => (f, ms) => fn(() => { try { f(); } catch (e) {} }, ms);
  // Streamlit's side of the postMessage protocol, backed by the Python bridge
  let chain = Promise.resolve();
  const render = reply => handlers.forEach(h => h({ data: { type: 'streamlit:render', args: { reply } } }));
  const run = value => { chain = chain.then(async () => { const r = await askPy(sid, value); lastDump = r.dump; r.renders.forEach(render); }); };
  const parent = {
    innerHeight: 900,
    postMessage(m) {
      if (m.type === 'streamlit:componentReady') run(null);
      else if (m.type === 'streamlit:setComponentValue') run(m.value);
    }
  };
  const ctx = vm.createContext({
    console, URL, FormData, Blob, Promise, Date, JSON, Math, Set, Map, Object, Array, String, Number, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, TextEncoder, Uint8Array,
    setTimeout: wrapT(setTimeout), setInterval: wrapT(setInterval), clearTimeout, clearInterval,
    localStorage: { getItem: k => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    Audio: function () { return mk(); }, XLSX: undefined,
    FileReader: function () { this.readAsDataURL = function (b) { setTimeout(() => { this.result = 'data:' + (b.type || 'x') + ';base64,QUJD'; this.onload(); }, 0); }; },
    document: { head: { appendChild() {} }, documentElement: { appendChild() {} }, getElementById: id => els[id] || (els[id] = mk()), querySelector: () => ({ value: 'all' }), querySelectorAll: () => [], activeElement: null, hidden: false, addEventListener() {}, createElement: () => mk(), body: mk() },
    crypto: require('crypto').webcrypto, parent, addEventListener: (t, f) => { if (t === 'message') handlers.push(f); }, removeEventListener() {}
  });
  ctx.window = ctx;
  vm.runInContext(shim, ctx);
  vm.runInContext(app, ctx);
  // the app always opens on the profile page and does not restore a saved profile; the test signs in as `me` directly
  vm.runInContext('ME=' + JSON.stringify(me) + ';applyMe();', ctx);
  return { ctx, run: c => vm.runInContext(c, ctx), els };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));


const IM = 'On Hold - Handed Over to India IM';
const LOGERR = [], _ce = console.error; console.error = (...a) => { LOGERR.push(a.map(x => String(x && x.stack || x)).join(' ').slice(0, 300)); };
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
const team = n => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const ag = (name, a, e) => ({ name, role: 'Incident Manager', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
  return [ag('Gone Gary', -540, -10), ag('Ending Eva', -480, 40), ag('Karen Sabile', -120, 360), ag('Haina Azuela', -60, 420)]; };

(async () => {
  // ================================================================ one real browser: status, clock, layout, EOS
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|net::/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.route(/^https?:/, r => r.abort()); await p.goto('file://' + path.join(root, 'web/im_logic.html')); await p.waitForTimeout(2000);
  const n = await p.evaluate(() => minOf(simNow()));
  await p.evaluate(([team]) => { STAFF = team; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; window.as = nm => { ME = { role: 'agent', name: nm }; applyMe(); SIM_USER = nm; render(); };
    window.add = (id, own, o) => { const c = mkCase(id, own, Object.assign({ caseType: 'aruba', arubaNo: id, sev: 'Sev 2' }, o || {})); c.stAt = stnNow() - 5 * 60000; c.ts -= 864e5;   /* from yesterday: before the owner's last EOS */ CASES.push(c); return c; };
    document.getElementById('landing').style.display = 'none'; CASES.length = 0; as('Karen Sabile'); add('C1', 'Karen Sabile'); add('C2', 'Karen Sabile', { csr: true }); add('C3', 'Karen Sabile', { hp: true }); render(); }, [team(n)]);
  let r = await p.evaluate(IM => ({ a: stOf({}).indexOf(IM) - stOf({}).indexOf(SVH), b: stOf({ csr: 1 }).includes(IM) }), IM);
  ok(r.a === 1 && r.b, 'the status is in the list (after Severity Verification), also for CSR only cases', r);
  r = await p.evaluate(IM => { const c = getCase('C1'), s0 = stnSecs(c); cdSet('C1', 'cstatus', IM); SIM_OFFSET += 3 * 36e5; const s1 = stnSecs(c); stnCheck();
    const o = { s0, s1, lvl: stnLvl(c), rep: RFIELDS.find(f => f.k === 'stState').g(c), n: c.log.filter(l => /India IM hand-over hold started/.test(l.action)).length, alert: c.log.some(l => /^Station SLA/.test(l.action)), modal: !!HOLDM };
    cdSet('C1', 'cstatus', 'Monitoring'); const s2 = stnSecs(c); SIM_OFFSET += 4 * 60000; o.s2 = s2; o.s3 = stnSecs(c); o.on = holdActive(c); o.end = (c.log.find(l => /India IM hand-over hold ended/.test(l.action)) || {}).details || ''; return o; }, IM);
  ok(r.s1 - r.s0 <= 1 && r.lvl === 0 && !r.alert, 'the clock stops at once: 3 hours later nothing was counted and no SLA alert was raised', r);
  ok(r.s2 - r.s0 <= 1 && Math.abs(r.s3 - r.s2 - 240) <= 1 && !r.on, 'changing the status starts the clock from where it stopped (+4 min)', r);
  ok(r.rep === 'Paused (Handed Over to India IM)' && r.n === 1 && /on hold 03:00:0/.test(r.end) && !r.modal, 'report column and history show the hold; no alarm window is asked', r);
  r = await p.evaluate(IM => { const c = getCase('C2'), s0 = stnSecs(c); cdSet('C2', 'cstatus', SVH); SIM_OFFSET += 36e5; cdSet('C2', 'cstatus', IM); SIM_OFFSET += 36e5; svCheck(); const s1 = stnSecs(c), l1 = holdLbl(c); cdSet('C2', 'cstatus', 'Customer Hold'); holdApply(); const s2 = stnSecs(c), l2 = holdLbl(c); cdSet('C2', 'cstatus', IM); SIM_OFFSET += 36e5; const s3 = stnSecs(c); cdSet('C2', 'cstatus', 'Pending'); return { s0, s1, s2, s3, s4: stnSecs(c), l1, l2 }; }, IM);
  ok([r.s1, r.s2, r.s3, r.s4].every(x => x - r.s0 <= 1) && r.l1 === 'Handed Over to India IM' && r.l2 === 'Customer Hold', 'switching Severity Verification → India IM → Customer Hold → India IM keeps the clock stopped all the way', r);
  r = await p.evaluate(IM => { SIM_OFFSET = 0; const c0 = getCase('C3'); c0.stAt = Date.now() - 65 * 60000; cdSet('C3', 'cstatus', IM); c0.sh[c0.sh.length - 1].ts -= 36e5; c0.sv.at -= 36e5; /* on hold for the last hour, 5 min before it */ const s1 = stnSecs(c0); let d = caseFromDoc('C3', JSON.parse(JSON.stringify(fullDoc(c0))), c0); CASES[CASES.findIndex(c => c.id === 'C3')] = d; const s2 = stnSecs(d), h = holdActive(d); cdSet('C3', 'cstatus', 'Ongoing'); const s3 = stnSecs(d); return { s1, s2, s3, h }; }, IM);
  ok(Math.abs(r.s1 - 300) <= 1 && Math.abs(r.s2 - r.s1) <= 1 && r.h && Math.abs(r.s3 - r.s1) <= 1, 'a fresh copy of the case from the database shows the clock paused at once, and resuming at that moment loses no paused time', r);
  r = await p.evaluate(IM => { const c = getCase('C3'); cdSet('C3', 'cstatus', IM); SIM_OFFSET += 6e5; const s = stnSecs(c); finalizeClose('C3', { met: true }); return { s, on: svOn(c), closed: c.closed, s2: stnSecs(c) }; }, IM);
  ok(!r.on && r.s2 - r.s <= 1, 'closing the case ends the hold and keeps the paused time out', r);
  const wrap = [];
  for (const w of [1920, 1366, 1024, 820, 768, 600, 430, 390, 360]) { await p.setViewportSize({ width: w, height: 900 });
    for (const [id, st] of [['C1', IM], ['C1', 'Ongoing'], ['C2', IM], ['C3', IM]]) if (!await p.evaluate(([id, st]) => { const c = getCase(id); c.cstatus = st; openCaseModal(id); const q = t => document.querySelector('#case-body select[title="' + t + '"]').getBoundingClientRect(), a = q('Case severity'), s = q('Case status'), m = document.querySelector('#case-body select[title="Case status"]').closest('.rounded-2xl').getBoundingClientRect(); return Math.abs(a.top - s.top) < 3 && s.right <= m.right + 1; }, [id, st])) wrap.push([w, id, st]); }
  ok(!wrap.length, 'Severity and Case status are on the same line at every window size, 360 to 1920 px, also CSR only and closed cases', wrap);
  await p.setViewportSize({ width: 1366, height: 900 });
  // ---------- end of shift
  r = await p.evaluate(async () => { closeCase(); SIM_OFFSET = 0; CASES.length = 0; for (let i = 1; i < 6; i++) add('G' + i, 'Gone Gary'); add('K1', 'Karen Sabile'); for (let i = 0; i < 6; i++) { const c = add('B' + i, 'Karen Sabile'); c.credit = { n: 'Old Owner', at: 1 }; } render();
    await new Promise(r => setTimeout(r, 2600)); for (let i = 0; i < 5; i++) eosCheck(); as('Haina Azuela'); const h = pers('Haina Azuela'); h.status = 'unavailable'; toggleAvailability(); await new Promise(r => setTimeout(r, 2500)); eosCheck(); render();
    return { q: CASES.filter(c => c.owner === 'Queue').map(c => c.id).join(), k: CASES.filter(c => c.owner === 'Karen Sabile').length, h: CASES.filter(c => c.owner === 'Haina Azuela').length, on: onlineAgents(simNow()).length, n: getCase('G1').log.filter(l => l.action === 'Ownership transferred').length, d: getCase('G1').log[0].details, aux: [pers('Gone Gary').status, pers('Gone Gary').reason], strip: document.getElementById('q-strip').innerText, badge: /Waiting/i.test([...document.querySelectorAll('#rows tr')].find(t => /G1/.test(t.innerText)).innerText) }; });
  ok(r.q === 'G1,G2,G3,G4,G5' && r.on === 3 && r.h === 0 && r.n === 1, 'after EOS the cases go to the Queue and stay there although three agents are online', r);
  ok(r.k === 7, 'the other agents keep their cases: nothing is balanced when someone becomes available', r.k);
  ok(/reached end of shift \(EOS\): case moved to the Queue/.test(r.d) && /assign them by hand/.test(r.strip) && !/automatically/.test(r.strip) && r.badge, 'the history, the Queue card and the list say the cases wait for a manual transfer', r);
  ok(r.aux.join() === 'unavailable,EOS', 'the automatic Unavailable · EOS status still works', r.aux);
  r = await p.evaluate(() => { qShow(); const rows = document.querySelectorAll('#rows tr').length, f = document.getElementById('f-owner').value; FO = 'all'; FSIG = ''; render(); return { rows, f }; });
  ok(r.rows === 5 && r.f === 'Queue', '"Show cases" lists only the cases in the Queue', r);
  r = await p.evaluate(() => { as('Haina Azuela'); openCaseModal('G1'); const o = { def: document.getElementById('own-sel').value, box: /Waiting for a manual transfer/.test(document.getElementById('case-body').innerText) }; doTransfer('G1', document.getElementById('own-sel').value); o.none = getCase('G1').owner;
    document.getElementById('own-sel').value = 'Haina Azuela'; [...document.querySelectorAll('#case-body button')].find(b => b.textContent.trim() === 'Transfer').click(); o.g1 = getCase('G1').owner; o.qho = getCase('G1').qho; o.log = getCase('G1').log[0].details; closeCase();
    doTransfer('G2', nextAvail(getCase('G2'))); o.g2 = getCase('G2').owner; bulkOpen(); o.can = ['G3', 'G4', 'K1'].map(i => !!selOk(getCase(i))); selTog('G3', true); selTog('G4', true); bulkGo('Karen Sabile'); o.g34 = [getCase('G3').owner, getCase('G4').owner];
    doTransfer('G5', 'Gone Gary'); eosCheck(); eosCheck(); o.g5 = getCase('G5').owner; return o; });
  ok(r.def === '' && r.box && r.none === 'Queue' && r.g1 === 'Haina Azuela' && !r.qho && /Transferred by Haina Azuela/.test(r.log), 'any agent assigns a case from the Queue with the normal Transfer (nobody is preselected)', r);
  ok(['Haina Azuela', 'Karen Sabile'].includes(r.g2) && r.can.join() === 'true,true,false' && r.g34.every(o => o === 'Karen Sabile'), 'also with To next available and with Transfer cases (several at once); another agent\'s own cases stay locked', r);
  ok(r.g5 === 'Gone Gary', 'a case given by hand to someone off shift stays with them until their next EOS', r.g5);
  r = await p.evaluate(() => { add('E1', 'Ending Eva'); add('E2', 'Ending Eva'); as('Ending Eva'); const t = document.getElementById('eos-xfer').innerText; xferAll(); const still = CASES.filter(c => c.owner === 'Ending Eva').length; xferAll(); eosCheck(); return { t, still, own: [getCase('E1').owner, getCase('E2').owner], q: [getCase('E1').qho.from, getCase('E2').qho.from], after: document.getElementById('eos-xfer').innerText }; });
  ok(/2 open cases to the Queue/.test(r.t) && /not assigned automatically/.test(r.t) && r.still === 2 && r.own.every(o => o === 'Queue') && r.q.every(o => o === 'Ending Eva') && r.after === '', 'the banner before EOS moves the agent\'s cases to the Queue (after the second click), not to other agents', r);
  r = await p.evaluate(() => { const c = add('Q1', 'Queue'); eosCheck(); const o = { rr: c.owner }; const d = add('Q2', 'Queue'); doTransfer('Q2', 'Gone Gary'); eosCheck(); o.man = d.owner; return o; });
  ok(['Haina Azuela', 'Karen Sabile'].includes(r.rr) && r.man === 'Gone Gary', 'a new case waiting in the Queue still goes to an available agent (unchanged), and stays where it is put by hand', r);
  r = await p.evaluate(() => { CASES.length = 0; FO = 'all'; SELX = null; as('Karen Sabile'); const c0 = COD; COD = { cur: { n: 'Ending Eva' } };
    const q = id => { const c = add(id, 'Queue'); c.qho = { from: 'Gone Gary', at: Date.now(), why: 'eos' }; c.credit = { n: 'Gone Gary', at: 1 }; return c; }, need = () => /approval/i.test(document.getElementById('case-body').innerText), o = {};
    ['P1', 'P2', 'P3', 'P4'].forEach(q); add('O1', 'Karen Sabile'); add('O2', 'Karen Sabile'); getCase('P4').xreq = { to: 'Karen Sabile', by: 'Gone Gary', at: Date.now(), from: 'Gone Gary', cod: 'Ending Eva' };
    openCaseModal('P1'); o.qText = need(); doTransfer('P1', 'Haina Azuela'); o.p1 = [getCase('P1').owner, getCase('P1').xreq]; openCaseModal('O1'); o.oText = need(); doTransfer('O1', 'Haina Azuela'); o.o1 = [getCase('O1').owner, !!getCase('O1').xreq]; closeCase();
    bulkOpen(); ['P2', 'P3', 'O2'].forEach(i => selTog(i, true)); bulkGo('Haina Azuela'); o.bulk = ['P2', 'P3', 'O2'].map(i => getCase(i).owner + (getCase(i).xreq ? '*' : '')).join(); doTransfer('P4', 'Haina Azuela'); o.p4 = [getCase('P4').owner, getCase('P4').xreq]; COD = c0; return o; });
  ok(!r.qText && r.p1[0] === 'Haina Azuela' && !r.p1[1], 'with an Incident Manager POC on duty, a transfer out of the Queue happens at once, without approval', r);
  ok(!r.oText && r.o1[0] === 'Haina Azuela' && !r.o1[1], 'any other transfer happens at once too: nothing asks for approval any more', r);
  ok(r.bulk === 'Haina Azuela,Haina Azuela,Haina Azuela' && r.p4[0] === 'Haina Azuela' && !r.p4[1], 'several at once (Queue and own cases) and a case with an older request: all moved directly', r);
  ok(!errs.length, 'no page errors', errs); await b.close();

  // ================================================================ two screens on the real server code
  const A = client({ role: 'agent', name: 'Karen Sabile' }); await A.run('initDb()'); await sleep(2000);
  A.run(`STAFF=${JSON.stringify(team(A.run('minOf(simNow())')))};STAFF.forEach(p=>{p.sch=mkSch(p)});ensureMgrs(STAFF);STAFFLOADED=true;saveStaff(true);SIM_USER='Karen Sabile';for(const [i,o] of [['RT-1','Karen Sabile'],['RT-2','Gone Gary']]){const c=mkCase(i,o,{caseType:'aruba',arubaNo:i,sev:'Sev 2'});c.stAt=stnNow()-60000;c.ts-=864e5;CASES.unshift(c);logc(c,'Case created','Karen Sabile','t')}render()`); await sleep(2500);
  const B = client({ role: 'agent', name: 'Haina Azuela' }); await B.run('initDb()'); await sleep(2500); B.run("SIM_USER='Haina Azuela'");
  const secs = X => X.run("stnSecs(getCase('RT-1'))"), hist = (X, re) => X.run(`getCase('RT-1').log.filter(l=>${re}.test(l.action)).length`);
  ok(B.run("!!getCase('RT-1')&&!!pers('Karen Sabile')"), 'cases and the schedule reach the second screen');
  A.run(`cdSet('RT-1','cstatus',${JSON.stringify(IM)})`); const s0 = secs(A); let t0 = Date.now();
  while (Date.now() - t0 < 6000 && B.run("getCase('RT-1').cstatus") !== IM) await sleep(25);
  const s1 = secs(B); ok(B.run("getCase('RT-1').cstatus") === IM && B.run("holdActive(getCase('RT-1'))") && Math.abs(s1 - s0) <= 1, 'the status shows on the second screen in real time (' + (Date.now() - t0) + ' ms), paused at the same time', [s0, s1]);
  let mx = 0; for (let i = 0; i < 50; i++) { if (i % 10 === 5) B.run(`logUpdate&&logc(getCase('RT-1'),'Activity update','Haina Azuela','note ${i}')`); mx = Math.max(mx, secs(A), secs(B)); await sleep(100); }
  ok(mx - s0 <= 1, 'the paused clock never moves on either screen while updates keep arriving', [s0, mx]);
  ok(hist(A, '/India IM hand-over hold started/') === 1 && hist(B, '/India IM hand-over hold started/') === 1, 'the history has one "hold started" line on both screens', [hist(A, '/hold started/'), hist(B, '/hold started/')]);
  B.run("cdSet('RT-1','cstatus','Ongoing')"); await sleep(2500);
  const e0 = [secs(A), secs(B)]; await sleep(3000); const e1 = [secs(A), secs(B)];
  ok(!A.run("holdActive(getCase('RT-1'))") && Math.abs(e0[0] - e0[1]) <= 1 && e0[0] - s0 <= 4 && e1[0] - e0[0] >= 2 && e1[1] - e0[1] >= 2, 'changed on the second screen: the clock runs again on both, from where it stopped', [s0, e0, e1]);
  const C = client({ role: 'manager', name: 'Jeff Bote' }); await C.run('initDb()'); await sleep(2500);
  ok(Math.abs(secs(C) - secs(A)) <= 1 && C.run("getCase('RT-1').stP") >= 5000, 'a page opened later reads the same time from the database (paused time saved)', [secs(C), secs(A)]);
  for (let i = 0; i < 6; i++) { for (const X of [A, B, C]) X.run('if(eosLeader()){eosCheck();eosAuxCheck()}'); await sleep(1500); }
  ok([A, B, C].every(X => X.run("getCase('RT-2').owner") === 'Queue'), 'with three screens open the off-shift agent\'s case goes to the Queue on every screen and stays there', [A, B, C].map(X => X.run("getCase('RT-2').owner")));
  ok([A, B, C].every(X => X.run("getCase('RT-2').log.filter(l=>/moved to the Queue/.test(l.details)).length") === 1), 'one history line for the move');
  ok([A, B, C].every(X => X.run("pers('Gone Gary').reason") === 'EOS'), 'the EOS status is set and shared');
  B.run("ATT_SIGNIN=srvNow();recordAtt();AVAILIN['Haina Azuela']=srvNow();dbq.doc('avail/'+akey('Haina Azuela')).set(attSignDoc(pers('Haina Azuela'),srvNow()))"); t0 = Date.now(); while (Date.now() - t0 < 6000 && ![A, C].every(X => X.run("+AVAILIN['Haina Azuela']>0&&!!attLoginOf(pers('Haina Azuela'),simNow())"))) await sleep(25);
  ok([A, C].every(X => X.run("+AVAILIN['Haina Azuela']>0&&!!attLoginOf(pers('Haina Azuela'),simNow())")), 'an attendance log-in shows on the other screens in real time (' + (Date.now() - t0) + ' ms)');
  B.run("doTransfer('RT-2','Haina Azuela')"); t0 = Date.now(); while (Date.now() - t0 < 6000 && ![A, C].every(X => X.run("getCase('RT-2').owner") === 'Haina Azuela')) await sleep(25);
  ok([A, C].every(X => X.run("getCase('RT-2').owner") === 'Haina Azuela'), 'a transfer by hand shows on the other screens in real time (' + (Date.now() - t0) + ' ms)');
  for (let i = 0; i < 3; i++) { for (const X of [A, B, C]) X.run('if(eosLeader())eosCheck()'); await sleep(800); }
  ok(A.run("getCase('RT-2').owner") === 'Haina Azuela', 'and it stays where it was transferred');
  ok(!LOGERR.length, 'no error was logged on any of the screens', LOGERR.slice(0, 3));
  console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'ALL PASS'); py.kill(); process.exit(fails ? 1 : 0);
})().catch(e => { _ce(e); py.kill(); process.exit(1); });
