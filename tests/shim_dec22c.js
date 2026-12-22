// Dec 22 (c), web/shim.js on its own: opening with the kept copy, unsent changes shown and sent first, saves of one document in order,
// a save does not wait behind a quiet check, attendance answered from the page's own copy, the saved document in the answer.
const vm = require('vm'), fs = require('fs'), path = require('path');
const shim = fs.readFileSync(path.join(__dirname, '..', 'web/shim.js'), 'utf8');
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function browser(ls) {                                    // every message the page sends lands in X.out; X.say(reply) answers
  const hs = [], X = { out: [], ls, say: r => hs.forEach(h => h({ data: { type: 'streamlit:render', args: { reply: Object.assign({ ok: true, down: false, store: 'mongodb', now: Date.now(), synced: true, res: {} }, r) } } })) };
  const ctx = vm.createContext({ console, Promise, Date, JSON, Math, Object, Array, String, Number, RegExp, Blob, URL, setTimeout, setInterval, clearTimeout, clearInterval,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } }, document: { body: null, createElement: () => ({ style: {} }), cookie: '' },
    addEventListener: (t, f) => { if (t === 'message') hs.push(f); }, parent: { innerHeight: 800, postMessage(m) { if (m.type === 'streamlit:setComponentValue') X.out.push(JSON.parse(JSON.stringify(m.value))); } } });
  ctx.window = ctx; ctx.window.parent = ctx.parent; vm.runInContext(shim, ctx); X.w = ctx; X.last = () => X.out[X.out.length - 1]; X.writes = () => X.out.filter(m => m.reqs.length); return X;
}
const copy = (o, f = 2) => JSON.stringify({ at: Date.now(), f, vers: { cases: 5, att: 3 }, boot: Object.assign({ cases: { version: 5, docs: { A: { owner: 'Ana', ts: 2, ownh: [{ n: 'Ana', at: 1 }] }, B: { owner: 'Ben', ts: 1 } } }, att: { version: 3, docs: { t1: { ts: 1000, in: 1 }, t0: { ts: 10, in: 1 } }, floor: { f: 'ts', v: 5 } } }, o) });
const box = l => JSON.stringify(Object.fromEntries(l.map(([k, id, data, ago]) => [k, { op: 'patch', a: { c: 'cases', id, data }, t: Date.now() - ago }])));
const first = x => x.snap && x.snap.docs.map(d => [d.id, d.data().owner]).join();
(async () => {
  // ---- a refresh with two transfers still on their way
  let X = browser({ pet_boot_cache: copy(), pet_outbox: box([['c0:9', 'A', { owner: 'Cy', xfer: { at: 1 }, ownh: [{ n: 'Ana', at: 1 }, { n: 'Cy', at: 2 }], __base: { ownh: [{ n: 'Ana', at: 1 }] } }, 900], ['c0:12', 'A', { owner: 'Dan', xfer: { at: 2 } }, 600]]) }), db = await X.w.claude.use('db'), cs = {}, at = {}, n = 0;
  db.collection('cases').orderBy('ts', 'desc').limit(1000).onSnapshot(s => { cs.snap = s; n++; }); db.collection('att').where('ts', '>=', 500).limit(20000).onSnapshot(s => { at.snap = s; }); await sleep(20);
  ok(first(cs) === 'A,Dan,B,Ben' && cs.snap.docs[0].data().ownh.length === 2, 'before the server answers the page already shows the latest owner, not the one before the refresh', first(cs));
  ok(!X.out.length && at.snap.docs.length === 1, 'nothing is asked for that; attendance comes from the kept copy too', X.out);
  X.say({ lazy: 1, synced: false, vers: { cases: 7, att: 4 } }); await sleep(30); let m = X.out[0];
  ok(m && m.sync === 1 && m.have.cases === 5 && m.have.att === 3 && m.sv === 1, 'the first message says which copy the page has', m); ok(m.reqs.map(r => r.a.data.owner).join() === 'Cy,Dan' && m.reqs.every(r => r.a.at > 0 && r.a.at <= Date.now() - 500), 'and carries the unsent transfers in the order they were made, with the time they were made', m.reqs);
  X.say({ sync: 1, vers: { cases: 9, att: 4 }, boot: {}, re: '', res: { [m.reqs[0].id]: { ok: {} }, [m.reqs[1].id]: { ok: { kept: 'Eve' } } }, delta: { cases: { from: 5, version: 9, docs: { A: { owner: 'Eve', ts: 2 }, C: { owner: 'Cy', ts: 9 } } }, att: { from: 3, version: 4, docs: { t2: { ts: 2000, in: 1 } } } } }); await sleep(30);
  ok(first(cs) === 'C,Cy,A,Eve,B,Ben', 'the answer brings what changed; a transfer made later by somebody else is shown', first(cs)); ok(at.snap.docs.map(d => d.id).join() === 't1,t2', 'also the new log-in'); ok(!X.ls.pet_outbox && !X.w.__petCacheOnly, 'nothing is left to send, the page is live');
  await sleep(60); X.say({ vers: { cases: 9, att: 4 } }); X.out.length = 0;
  // ---- a save while a quiet check is being answered
  while (!X.out.length) await sleep(10); ok(!X.out[0].reqs.length, 'a quiet check goes out'); await sleep(40); const t = Date.now(); db.doc('cases/A').update({ owner: 'Ana', xfer: { at: 3 } }); await sleep(120);
  ok(X.writes().length === 1 && X.out.length === 2, 'a save does not wait for the answer to it'); db.doc('cases/A').update({ owner: 'Ben', xfer: { at: 4 } }); db.doc('act/h1').set({ x: 1 }); await sleep(200); ok(X.writes().length === 1 && JSON.parse(X.ls.pet_outbox) && Object.keys(JSON.parse(X.ls.pet_outbox)).length === 3, 'the next saves wait for the answer to the first one, kept safe in the browser');
  let id = X.last().reqs[0].id; X.say({ vers: { cases: 9, att: 4 }, res: { [id]: { ok: {} } }, own: { cases: { A: { owner: 'Ana', ts: 2 } } } }); await sleep(10); ok(first(cs) === 'C,Cy,A,Ana,B,Ben', 'the document saved is shown as the server has it, also before the news about it went round', first(cs)); await sleep(80);
  ok(X.writes().length === 2 && X.last().reqs.map(r => r.a.c + '/' + r.a.id).join() === 'cases/A,act/h1', 'then the next ones go together', X.last().reqs); id = X.last().reqs;
  X.say({ vers: { cases: 9, att: 4 }, res: { [id[0].id]: { err: { code: 'unavailable', retry: true, message: 'x' } }, [id[1].id]: { ok: {} } } }); db.doc('cases/A').update({ owner: 'Cy', xfer: { at: 5 } }); await sleep(250); ok(X.writes().length === 2, 'the database was away for a moment: a later transfer of that case waits for the earlier one'); X.say({ vers: { cases: 9, att: 4 } }); await sleep(700); X.say({ vers: { cases: 9, att: 4 } }); await sleep(500);
  ok(X.writes().length === 3 && X.writes()[2].reqs.map(r => r.a.data.owner).join() === 'Ben,Cy', 'and they are sent again in the right order', X.writes().slice(2).map(m => m.reqs));
  // ---- changes on a copy that is already a little newer
  id = X.writes()[2].reqs; X.say({ vers: { cases: 11, att: 4 }, res: { [id[0].id]: { ok: {} }, [id[1].id]: { ok: {} } }, delta: { cases: { from: 9, version: 11, docs: { A: { owner: 'Cy', ts: 2 } } } } }); await sleep(20); X.out.length = 0;
  X.say({ vers: { cases: 12, att: 4 }, delta: { cases: { from: 9, version: 12, docs: { A: { owner: 'Cy', ts: 2 }, B: { owner: 'Dan', ts: 1 } } } } }); await sleep(150); ok(first(cs) === 'C,Cy,A,Cy,B,Dan' && !X.writes().length, 'changes made for a slightly older copy fit too: nothing is downloaded again', [first(cs), X.writes()]);
  // ---- the connection is renewed (a new session on the server)
  X.out.length = 0; X.say({ lazy: 1, synced: false, vers: { cases: 15, att: 4 } }); await sleep(20); ok(X.out.length === 1 && !X.out[0].sync && X.out[0].have.cases === 12 && !X.out[0].reqs.length, 'a renewed connection only asks for what changed', X.out);
  // ---- no copy, a copy of an older version, the third refresh within a minute
  X = browser({}); let got = null; X.w.claude.use('db').then(d => { got = d; }); X.say({ lazy: 1, synced: false, vers: { cases: 5 } }); await sleep(1300); ok(!got && X.out[0].sync === 1 && !Object.keys(X.out[0].have).length, 'a first visit waits for the data', X.out[0]); X.say({ vers: null, down: true }); await sleep(50); ok(!got, 'also when the database is still starting');
  await sleep(1100); ok(X.last().sync === 1 && X.out.length > 1, 'and asks again'); X.say({ sync: 1, vers: { cases: 5 }, delta: {}, boot: { cases: { version: 5, docs: { A: { owner: 'Ana', ts: 1 } } } } }); await sleep(20); ok(!!got && (await got.collection('cases').get()).size === 1, 'then it starts');
  X = browser({ pet_boot_cache: copy({}, 1) }); await X.w.claude.use('db'); X.say({ lazy: 1, synced: false, vers: { cases: 5 } }); await sleep(30); ok(X.out[0].sync && !Object.keys(X.out[0].have).length, 'a copy kept by an older version is shown, but everything is downloaded once');
  X = browser({ pet_boot_cache: copy(), pet_opens: JSON.stringify([Date.now() - 20000, Date.now() - 9000]) }); X.say({ lazy: 1, synced: false, vers: { cases: 5 } }); await sleep(30); ok(X.out[0].sync && !Object.keys(X.out[0].have).length, 'refreshed three times within a minute: everything is downloaded again');
  // ---- transfers left from a longer interruption
  X = browser({ pet_boot_cache: copy(), pet_outbox: box([['c0:1', 'A', { owner: 'Cy', xfer: { at: 1 }, cstatus: 'Pending' }, 10 * 60000], ['c0:2', 'B', { owner: 'Cy', xfer: { at: 1 } }, 40 * 60000], ['c0:3', 'B', { owner: 'Queue', xfer: { at: 1 }, __own: { from: 'Ben' } }, 10 * 60000]]) }); X.say({ lazy: 1, synced: false, vers: { cases: 5 } }); await sleep(30);
  ok(X.out[0].reqs.length === 1 && JSON.stringify(X.out[0].reqs[0].a.data) === '{"owner":"Cy","xfer":{"at":1}}', 'a transfer made by hand is still sent after 10 minutes (only who the case went to), not after 40, and an automatic one is not', X.out[0].reqs);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
