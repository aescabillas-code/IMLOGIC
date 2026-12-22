// Hand-over rule check (Dec 22: manual transfer only): random shifts, statuses, EOS, new cases, closures and transfers by hand run
// through the real app code; every automatic move is checked against the rules (R1 never to a manager, R2 at EOS every open case of
// someone off shift goes to the Queue, R3 a hand-over never leaves the Queue on its own, R4 a new case in the Queue goes to an online
// agent by round robin, R5 cases of an agent on shift are never moved automatically, R6 running again moves nothing, R7 a case
// transferred by hand stays where it was put until that person's next EOS, R8 a case somebody received or added after their shift
// ended is not taken from them).
// Original header: End-to-end check of web/shim.js + the real Python Bridge (tests/bridge_server.py, in-memory store, no MongoDB/Streamlit needed).
// Two simulated browsers run the real app script. Verifies: a case created on one screen is saved and appears on the other,
// edits propagate back, and an uploaded shared audio file can be loaded by the second screen.
const vm = require('vm'), fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'web/im_logic.html'), 'utf8');
const shim = fs.readFileSync(path.join(root, 'web/shim.js'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
new (require('vm').Script)(scripts[scripts.length - 1]);   // the whole page script, boot line included, must parse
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

let FAILS = 0;
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (extra || ''))); if (!ok) FAILS++; };
const J = s => JSON.parse(s);
let A; const setv = (id, v) => { A.ctx.document.getElementById(id).value = v; };
(async () => {
  A = client({ role: 'manager', name: 'Jeff Bote' });
  await A.run('initDb()'); await sleep(2500);
  A.run(`window.note=()=>{};SIMON=false;ATT_OFF=true;/* attendance has its own checks; here every agent counts as logged in */window.__V=[];window.__PH='other';window.__moves=0;
  /* half of the cases are from two days ago, the others arrive now; __got = since when the case is with its owner */
  const __age=(c,old)=>{if(old)c.ts-=2*864e5;c.__got=c.ts;return c},__eos=p=>{let e=0;for(let k=0;k<9;k++)e=Math.max(e,lastEosAt(p,+simNow()-k*864e5));return e},__since=c=>Math.max(c.credit&&c.credit.manTo===c.owner?+c.credit.manAt||0:0,+c.__got||+c.ts||0);
  const __ra=reassign;
  reassign=function(c,to,why,by){const fr=c.owner,now=simNow(),q=!!c.qho&&fr===QUEUE;
    if(__PH==='auto'){__moves++;
      if(fr===QUEUE){if(q)__V.push('R3 hand-over '+c.id+' left the Queue on its own, to '+to);const on=onlineAgents(now);if(!on.some(x=>x.name===to))__V.push('R4 '+c.id+' given to agent not online: '+to);else if(lastNewAt(to)>Math.min(...on.map(x=>lastNewAt(x.name))))__V.push('R4 queued new case '+c.id+' skipped the round robin turn');if(isMgr(pers(to)))__V.push('R1 '+c.id+' given to manager '+to)}
      else{if(to!==QUEUE)__V.push('R5 '+c.id+' moved from '+fr+' to '+to+' automatically');const p=pers(fr);if(p&&__since(c)>__eos(p))__V.push('R8 '+c.id+' taken from '+fr+' although they received it after their shift ended');if(p&&onWork(p,now))__V.push('R5 '+c.id+' taken from '+fr+', who is on shift')}}
    __ra(c,to,why,by);c.__got=Date.now()};`);
  const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const nowM = A.run('minOf(simNow())');
  let seed = 7; const R = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const ag = (name, a, b, st) => ({ name, role: 'Support', start: T(nowM + a), end: T(nowM + b), days: [1, 1, 1, 1, 1, 1, 1], status: st || 'available' });
  let scen = 0, steps = 0, totalMoves = 0, hand = 0;
  for (scen = 0; scen < 60; scen++) {
    const n = 3 + R(4), staff = {};
    for (let i = 0; i < n; i++) { const nm = 'A' + i; const lateStart = R(5) === 0; staff[nm] = ag(nm, lateStart ? 60 + R(120) : -(30 + R(300)), 200 + R(300), R(4) === 0 ? 'unavailable' : 'available'); }
    const lv = ['L0', 'L1']; lv.forEach(l => { staff[l] = ag(l, -400, 200 + R(200)); });
    staff['Near'] = ag('Near', -400, 10 + R(15));
    const push = () => A.run('STAFF=' + JSON.stringify(Object.values(staff)) + ';ensureMgrs(STAFF);STAFFLOADED=true');
    push();
    A.run(`CASES.length=0;__PH='other';AVAILIN={};`);
    // cases held by leaving agents and some hand-over cases already with agents
    lv.concat(['Near']).forEach(l => A.run(`for(let i=0;i<${R(35)};i++)CASES.push(__age(mkCase('${l}-${scen}-'+i,'${l}',{}),i%3))`));
    Object.keys(staff).filter(k => k[0] === 'A').forEach(k => A.run(`for(let i=0;i<${R(8)};i++){const c=mkCase('${k}-${scen}-h'+i,'${k}',{});__age(c,i%2);c.credit={n:'Old',at:Date.now()-36e5};c.xfer={from:'Old',to:'${k}',at:Date.now()-6e4};if(${R(6) === 0})c.credit.manTo='${k}',c.credit.manAt=Date.now();CASES.push(c)}for(let i=0;i<${R(3)};i++)CASES.push(__age(mkCase('${k}-${scen}-n'+i,'${k}',{}),i%2))`));
    for (let s = 0; s < 8; s++) {
      steps++;
      const act = R(7), agents = Object.keys(staff).filter(k => k[0] === 'A');
      if (act === 0) { const k = agents[R(agents.length)]; staff[k].status = staff[k].status === 'unavailable' ? 'available' : 'unavailable'; if (staff[k].status === 'available') staff[k].availAt = Date.now() + s; push(); }
      else if (act === 1) { A.run(`__PH='new';for(let i=0;i<${1 + R(4)};i++){const o=coverFor(simNow(),null,undefined,true)||(hasAgents()?QUEUE:'');const c=mkCase('N-${scen}-${s}-'+i,o||QUEUE,{nw:1});rrMark(c,o);CASES.unshift(c)}`); }
      else if (act === 2) { const l = lv[R(2)]; staff[l].end = T(nowM - 2); staff[l].start = T(nowM - 500); push(); }
      else if (act === 3) { const k = agents[R(agents.length)]; A.run(`CASES.filter(c=>c.owner==='${k}'&&!c.closed).slice(0,${R(5)}).forEach(c=>c.closed=true)`); }
      else if (act === 4) { const k = agents.filter(x => staff[x].start > T(nowM))[0]; if (k) { staff[k].start = T(nowM - 3); push(); } }
      else if (act === 5) { const all = Object.keys(staff), k = all[R(all.length)]; A.run(`CASES.filter(c=>!c.closed&&c.owner===QUEUE).slice(0,${1 + R(12)}).forEach(c=>{doTransfer(c.id,'${k}');c.__hand='${k}'})`); hand++; }
      // the automatic check (as the leader screen does every second)
      A.run("__PH='auto';eosCheck();__PH='other'");
      const bad = J(A.run(`JSON.stringify((()=>{const v=[],now=simNow(),on=onlineAgents(now);
        CASES.forEach(c=>{if(c.closed)return;if(c.owner===QUEUE){if(!c.qho&&on.length)v.push('R4 new case '+c.id+' left in the Queue while agents are online');return}const p=pers(c.owner);if(isMgr(p))v.push('R1 '+c.id+' with manager');if(p&&!onWork(p,now)&&__eos(p)&&__since(c)<=__eos(p))v.push('R2 '+c.id+' left with off-shift '+c.owner)});
        CASES.forEach(c=>{const h=c.__hand;if(!h||c.closed)return;if(c.owner!==h){const p=pers(h);if(!p||onWork(p,now)||!(c.qho&&c.qho.from===h))v.push('R7 '+c.id+' given to '+h+' by hand is now with '+c.owner);c.__hand=''}});return v})())`));
      bad.forEach(b => A.run(`__V.push(${JSON.stringify(b)})`));
      const m0 = A.run('__moves'); A.run("__PH='auto';eosCheck();eosCheck();__PH='other'");
      if (A.run('__moves') !== m0) A.run(`__V.push('R6 a second run moved '+(__moves-${m0})+' more case(s) in scenario ${scen} step ${s}')`);
    }
    totalMoves = A.run('__moves');
  }
  const V = J(A.run('JSON.stringify(__V)'));
  const groups = {}; V.forEach(v => { const k = v.split(' ')[0]; (groups[k] = groups[k] || []).push(v); });
  console.log(JSON.stringify({ scenarios: scen, steps, moves: totalMoves, byHand: hand, violations: V.length, byRule: Object.fromEntries(Object.entries(groups).map(([k, l]) => [k, { n: l.length, ex: l.slice(0, 3) }])) }, null, 1));
  console.log('RESULT: ' + (V.length ? 'FAIL' : 'PASS'));
  py.kill(); process.exit(V.length ? 1 : 0);
})();
