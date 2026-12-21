// Dec 6 (g): web/shim.js outbox after a reload: a sign-in (avail) and a case change made only of merged list fields
// (checklist items with reminders) are sent again by the next page even when they are old; settings are still never
// replayed, and other old case changes are still dropped after 2 minutes.
const vm = require('vm'), fs = require('fs'), path = require('path');
const shim = fs.readFileSync(path.join(__dirname, '..', 'web/shim.js'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function browser(ls, server, miss) {
  const handlers = [];
  const render = reply => setTimeout(() => handlers.forEach(h => h({ data: { type: 'streamlit:render', args: { reply } } })), 5);
  const ctx = vm.createContext({
    console, Promise, Date, JSON, Math, Object, Array, String, Number, RegExp, Blob, URL, setTimeout, setInterval, clearTimeout, clearInterval,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } },
    document: { body: null, createElement: () => ({ style: {} }), cookie: '' },
    addEventListener: (t, f) => { if (t === 'message') handlers.push(f); },
    parent: { innerHeight: 800, postMessage(m) { if (m.type === 'streamlit:componentReady') { if (miss > 0) { miss--; return; } render(server(null)); } else if (m.type === 'streamlit:setComponentValue') render(server(m.value)); } }
  });
  ctx.window = ctx; ctx.window.parent = ctx.parent;
  vm.runInContext(shim, ctx);
  return ctx;
}

(async () => {
  const got = []; let c3 = null;
  const server = msg => {
    const base = { ok: true, down: false, store: 'mongodb', vers: { cases: 1 } };
    if (!msg) return Object.assign(base, { synced: false, res: {}, boot: { cases: { version: 1, docs: {} } } });
    const res = {};
    (msg.reqs || []).forEach(r => { got.push(r.op + ' ' + r.a.c + '/' + r.a.id); if (r.a.id === 'C3') c3 = r.a.data; res[r.id] = { ok: { id: r.a.id, version: 2 } }; });
    return Object.assign(base, { synced: true, res });
  };
  const old = Date.now() - 30 * 60000;                       // left by a page closed half an hour ago
  const ls = { pet_outbox: JSON.stringify({
    'cOld:1': { op: 'put', a: { c: 'avail', id: 'karen', data: { inAt: old, att: { id: 'k-1', doc: { in: old } } } }, t: old },
    'cOld:2': { op: 'patch', a: { c: 'cases', id: 'C1', data: { items: [{ id: 'i1', rem: { at: 1, text: 'x' } }], __base: { items: [] } } }, t: old },
    'cOld:3': { op: 'patch', a: { c: 'cases', id: 'C2', data: { status: 'closed' } }, t: old },
    'cOld:7': { op: 'patch', a: { c: 'cases', id: 'C3', data: { items: [{ id: 'i2', rem: { at: 2, text: 'y' } }], wk: { Karen: [1] }, cstatus: 'Pending', __base: { items: [] } } }, t: old },
    'cOld:4': { op: 'put', a: { c: 'config', id: 'staff', data: { list: [] } }, t: Date.now() - 1000 },
    'cOld:5': { op: 'put', a: { c: 'act', id: 'a1', data: { case: 'C1' } }, t: old },
    'cOld:6': { op: 'put', a: { c: 'avail', id: 'mark', data: { inAt: 1 } }, t: Date.now() - 13 * 3600000 }
  }) };
  browser(ls, server);
  await sleep(1500);
  ok(got.includes('put avail/karen'), 'a sign-in left in the outbox is sent again by the next page (it carries the shift\'s log-in) ' + JSON.stringify(got));
  ok(got.includes('patch cases/C1'), 'a case change of merged list fields only (checklist items with reminders) is sent again even when old');
  ok(got.includes('put act/a1'), 'case history is still always sent again');
  ok(!got.includes('patch cases/C2'), 'an old change to a plain case field is still not replayed (a newer value may exist)');
  ok(!got.includes('put config/staff'), 'settings (the shift schedule) are still never replayed');
  ok(!got.includes('put avail/mark'), 'a sign-in older than 12 hours is not sent again');
  ok(c3 && c3.items && c3.items[0].rem.text === 'y' && !('cstatus' in c3) && !('wk' in c3) && Object.keys(c3.__base).join() === 'items', 'Dec 22: an old change that holds reminders and plain fields: the reminders are sent, the plain fields are left out ' + JSON.stringify(c3));
  await sleep(300);
  ok(!JSON.parse(ls.pet_outbox || '{}')['cOld:1'], 'once saved, the replayed entries leave the outbox');
  // Dec 22: the first message of a reloaded page is missed (server busy): it says again that it is ready, and the outbox is sent
  got.length = 0; const ls2 = { pet_outbox: JSON.stringify({ 'cOld:1': { op: 'patch', a: { c: 'cases', id: 'C1', data: { items: [{ id: 'i1', rem: { at: 1, text: 'x' } }], wk: { Karen: [1] }, __base: { items: [] } } }, t: Date.now() - 500 } }) };
  browser(ls2, server, 2); await sleep(1500); const early = got.length; await sleep(4500);
  ok(early === 0 && got.filter(x => x === 'patch cases/C1').length === 1 && !JSON.parse(ls2.pet_outbox || '{}')['cOld:1'], 'Dec 22: a page whose first message was missed connects by itself and sends its unsaved reminders once ' + JSON.stringify(got));
  console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
