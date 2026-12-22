/* PET Station runtime shim (Streamlit component bridge)
 * The app talks to a tiny `window.claude.use(...)` runtime (db, user, assets, downloads).
 * This file implements that surface by sending requests to the Streamlit server (streamlit_app.py), which
 * reads/writes MongoDB directly. No separate API server and no browser -> API connection is needed.
 *
 * Browser -> server : setComponentValue({cid, tick, reqs:[{id, op, a}], ack:[ids]})
 * Server -> browser : streamlit:render args.reply = {ok, err, store, vers:{collection:version}, res:{id:{ok|err}}}
 * Live updates      : every reply carries the change counter of each collection; watchers refetch what changed.
 */
/* Storage fallback: if the browser blocks localStorage for this embedded page, keep the same API alive through the
 * parent page's storage (same origin), sessionStorage, a cookie (small identity keys) and memory, so the chosen profile,
 * the device id and the theme survive a refresh. Normal browsers are untouched. */
(function () {
  function ok(s) { try { var k = '__pet_t'; s.setItem(k, '1'); s.removeItem(k); return true; } catch (e) { return false; } }
  var native = null; try { native = window.localStorage; } catch (e) {}
  if (native && ok(native)) return;
  var mem = {}, small = /^(pet_me|pet_uid|pet_shim_uid|pet_signed_in_at)$/, back = [];
  try { var pl = window.parent.localStorage; if (pl && ok(pl)) back.push(pl); } catch (e) {}
  try { if (window.sessionStorage && ok(window.sessionStorage)) back.push(window.sessionStorage); } catch (e) {}
  function ck(k) { try { var m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } }
  function ckSet(k, v) { try { var b = k + '=' + encodeURIComponent(v) + ';path=/;max-age=31536000'; document.cookie = b + ';SameSite=None;Secure'; if (ck(k) !== v) document.cookie = b; } catch (e) {} }
  var S = {
    getItem: function (k) { k = String(k); if (Object.prototype.hasOwnProperty.call(mem, k)) return mem[k]; for (var i = 0; i < back.length; i++) { try { var v = back[i].getItem(k); if (v !== null) { mem[k] = v; return v; } } catch (e) {} } if (small.test(k)) { var c = ck(k); if (c !== null) { mem[k] = c; return c; } } return null; },
    setItem: function (k, v) { k = String(k); v = String(v); mem[k] = v; back.forEach(function (b) { try { b.setItem(k, v); } catch (e) {} }); if (small.test(k)) ckSet(k, v); },
    removeItem: function (k) { k = String(k); delete mem[k]; back.forEach(function (b) { try { b.removeItem(k); } catch (e) {} }); if (small.test(k)) { try { document.cookie = k + '=;path=/;max-age=0'; } catch (e) {} } },
    key: function (i) { return Object.keys(mem)[i] || null; },
    clear: function () { Object.keys(mem).forEach(function (k) { S.removeItem(k); }); }
  };
  Object.defineProperty(S, 'length', { get: function () { return Object.keys(mem).length; }, configurable: true });
  var P = new Proxy(S, { ownKeys: function () { return Object.keys(mem); }, getOwnPropertyDescriptor: function (tg, k) { return Object.prototype.hasOwnProperty.call(mem, k) ? { enumerable: true, configurable: true, value: mem[k] } : Object.getOwnPropertyDescriptor(tg, k); } });
  try { Object.defineProperty(window, 'localStorage', { value: P, configurable: true }); } catch (e) {}
})();
/* END STORAGE FALLBACK */
(function () {
  /* Dec 22 (b): this file keeps using the computer's own clock (Date below is the original one). The app gets a corrected
   * clock when this computer's clock is wrong, see clockSet. */
  var Date = window.Date;
  var POLL = 1000, HOLD = 4000, TIMEOUT = 25000, MAX_ASSET = 10 * 1024 * 1024;
  /* Connection resilience: a save is never dropped because the database or the connection hiccups. It is kept (also in
   * this browser's storage, so even a page reload does not lose it) and sent again with a short back-off until it is saved. */
  var WRITE_OPS = { put: 1, patch: 1, delete: 1, status: 1, asset_put: 1, asset_del: 1 }, WRITE_MAX = 15 * 60000, OUTBOX = 'pet_outbox', DOWN = false;
  var CID = 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  var SEQ = 0, TICK = 0, PEND = {}, ACK = [], SYNC = false, VERS = {}, STORE = '', ERR = '', lastOk = 0, kickT = null, AWAIT = 0;
  var BOOT = {}, BOOT_OK = false, readyRes, READY = new Promise(function (r) { readyRes = r; });   // BOOT: everything saved so far, delivered with the very first render
  /* Nov 18: the last data this browser saw is kept in its storage. When the page reloads (Streamlit reconnecting, a
   * refresh), it is shown straight away instead of zeros, and replaced as soon as the server's copy arrives.
   * While only this copy is shown (window.__petCacheOnly), the app moves no cases on its own. */
  /* Nov 19: the kept copy lives in IndexedDB (was localStorage). localStorage holds about 5 MB as text, so with many cases
   * the copy was too big and dropped, and after a reload the dashboard showed only the tiles and no cases until the
   * server answered. IndexedDB has room for it and stores it without turning it into text (no stutter). */
  var OLDCOPY = false, BCACHE = 'pet_boot_cache', CACHED = false, cacheT = null, cacheSig = '', IDBN = 'pet_cache', IDBS = 'kv';
  function idb() { return new Promise(function (res, rej) { try { var r = indexedDB.open(IDBN, 1); r.onupgradeneeded = function () { r.result.createObjectStore(IDBS); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; } catch (e) { rej(e); } }); }
  function idbGet(k) { return idb().then(function (d) { return new Promise(function (res) { try { var q = d.transaction(IDBS, 'readonly').objectStore(IDBS).get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }).catch(function () { return null; }); }
  function idbPut(k, v) { return idb().then(function (d) { return new Promise(function (res) { try { var t = d.transaction(IDBS, 'readwrite'); t.objectStore(IDBS).put(v, k); t.oncomplete = function () { res(true); }; t.onerror = function () { res(false); }; } catch (e) { res(false); } }); }).catch(function () { return false; }); }
  window.__petCacheClear = function () { try { localStorage.removeItem(BCACHE); } catch (e) {} return idb().then(function (d) { return new Promise(function (res) { try { var t = d.transaction(IDBS, 'readwrite'); t.objectStore(IDBS).clear(); t.oncomplete = function () { res(true); }; t.onerror = function () { res(false); }; } catch (e) { res(false); } }); }).catch(function () { return false; }); };
  function cacheSave() {
    if (!BOOT_OK || CACHED) return;
    try {
      var sig = JSON.stringify(VERS); if (sig === cacheSig) return; cacheSig = sig;   // only when something changed
      var keep = {};
      Object.keys(BOOT).forEach(function (c) { var b = BOOT[c]; if (b && !b.partial && b.docs && c.charAt(0) !== '_' && !/^assets/.test(c)) keep[c] = b; });
      var bc = { at: Date.now(), f: 2, vers: VERS, boot: keep };
      /* Dec 6 (g): where IndexedDB is blocked (some browsers, in an embedded frame), the copy is kept as text when it fits */
      idbPut('boot', bc).then(function (ok) { try { if (ok) { localStorage.removeItem(BCACHE); return; } var t = JSON.stringify(bc); if (t.length < 2500000) localStorage.setItem(BCACHE, t); } catch (e) {} });
    } catch (e) {}
  }
  /* Dec 6 (g): the first copy is kept 2 s after the server's data arrives (was: 20 s after a change, or when the page closed,
   * which often did not finish), so a quick refresh already starts from it */
  var cacheFirst = true;
  function cacheSoon() { if (cacheT) return; var d = cacheFirst ? 2000 : 20000; cacheFirst = false; cacheT = setTimeout(function () { cacheT = null; cacheSave(); }, d); }
  function cacheUse(bc) { if (!BOOT_OK && bc && bc.boot && bc.vers && Date.now() - (bc.at || 0) < 3 * 864e5) {   /* Dec 6 (g): up to 3 days (was 12 hours: every first opening of the day waited for the server); it is replaced as soon as the server answers */ BOOT = bc.boot; BOOT_OK = true; CACHED = true; if (bc.f !== 2) OLDCOPY = true; VERS = bc.vers; window.__petCacheOnly = true; return true; } return false; }
  try { cacheUse(JSON.parse(localStorage.getItem(BCACHE) || 'null')); } catch (e) {}   // the copy kept as text: browsers where IndexedDB is blocked in this frame (see cacheSave)
  var CACHE_P = CACHED ? Promise.resolve(true) : idbGet('boot').then(function (bc) { try { return cacheUse(bc); } catch (e) { return false; } });
  try { document.addEventListener('visibilitychange', function () { if (document.hidden) cacheSave(); }); window.addEventListener('pagehide', cacheSave); } catch (e) {}

  function send(type, extra) { try { window.parent.postMessage(Object.assign({ isStreamlitMessage: true, type: type }, extra || {}), '*'); } catch (e) {} }
  function mkErr(msg, code) { var e = new Error(msg); e.code = code; return e; }

  /* ---------- request / response over the component value ---------- */
  function flush() {
    if (!SYNC) return;
    var now = Date.now(), reqs = [];
    /* one message at a time: while the server is still answering the last one, wait (the answer triggers the next send).
       A second message sent too early can cut the first one off on a slow connection. After HOLD ms we send anyway. */
    /* Dec 22 (c): a save does not wait behind a quiet check that is still being answered (nothing is lost if that one is cut off) */
    if (AWAIT && now - AWAIT < (NEEDSYNC ? (SYNCN > 2 ? 12000 : SYNCN > 1 ? 6000 : 3000) : HOLD) && !(AWAITQ && now - AWAIT > 20 && Object.keys(PEND).some(function (k) { var p = PEND[k]; return p.w && !p.sent && !(p.after && now < p.after); }))) return;
    /* Nov 18 (16:00): saves go first and every message stays small. Before, all waiting requests went in one message;
     * a report reading a whole month made one very large answer that held up the saves behind it (the delay) and
     * could choke the page (the white screen). Now: every save, then at most 4 list reads and 25 single reads; the
     * rest follow in the next messages. */
    var ws = [], ls = [], gs = [], busy = {};
    /* Dec 22 (c): in the order they were made. A later save of the same document never overtakes an earlier one that is still
     * unanswered or waiting to be sent again; saves of the same document that are both ready go together, in order. */
    Object.keys(PEND).map(function (k) { return PEND[k]; }).sort(function (a, b) { return a.n - b.n; }).forEach(function (p) {
      var dk = docKey(p), go = !(p.after && now < p.after) && (!p.sent || now - p.sent > 10000);
      if (dk) { if (busy[dk]) return; if (!go) { busy[dk] = 1; return; } }
      if (go) (p.w ? ws : p.op === 'list' ? ls : gs).push(p);
    });
    /* a message with saves carries only the saves, so its answer comes straight back (no waiting behind reads) */
    (ws.length ? ws : NEEDSYNC ? [] : ls.slice(0, 4).concat(gs.slice(0, 25))).forEach(function (p) { p.sent = now; p.tk = TICK + 1; reqs.push({ id: p.id, op: p.op, a: madeAt(p) }); });
    AWAIT = now; AWAITQ = !reqs.length && !NEEDSYNC; SENT[TICK + 1] = now; delete SENT[TICK - 40];
    var m = { cid: CID, tick: ++TICK, reqs: reqs, ack: ACK.splice(0), have: haveVers(), b: window.__BUILD || '', sv: 1 }; if (NEEDSYNC) { m.sync = 1; SYNCN++; }
    send('streamlit:setComponentValue', { value: m, dataType: 'json' });
  }
  /* Dec 22 (c): which document a save is about (saves of one document keep their order) */
  var AWAITQ = false, NEEDSYNC = false, HAVE0 = false, OPENING = false, SYNCN = 0, SYNCF = 0, RT = 0;
  function docKey(p) { var a = p.a || {}; return p.op === 'status' ? 'config/staff' : (p.op === 'put' || p.op === 'patch' || p.op === 'delete') ? a.c + '/' + a.id : ''; }
  /* a transfer says when it was made (server time). If it arrives late (the connection was down, or the page was refreshed before
   * it was sent), the server leaves it out when the case was transferred again in the meantime */
  function madeAt(p) { var a = p.a; return p.op === 'patch' && a.c === 'cases' && a.data && a.data.owner !== undefined ? Object.assign({}, a, { at: Math.round(p.t0 + (SKEW || 0)) }) : a; }
  /* the version of each collection this page already holds: the server sends back only what is newer */
  function haveVers() { var h = {}; if (NEEDSYNC) { if (!HAVE0) Object.keys(BOOT).forEach(function (c) { var b = BOOT[c]; if (b && b.docs && !b.partial && b.version > 0) h[c] = b.version; }); return h; } try { W.forEach(function (w) { if (w.v != null && (h[w.coll] === undefined || w.v < h[w.coll])) h[w.coll] = w.v; }); Object.keys(BOOT).forEach(function (c) { var b = BOOT[c]; if (b && !b.partial && b.version > 0) h[c] = b.version; }); } catch (e) {} return h; }   // the local copy's version: the server then sends only the documents changed since
  function kick() { if (kickT) return; kickT = setTimeout(function () { kickT = null; flush(); }, 40); }
  function localRead(op, a) {
    if (!BOOT_OK) return undefined;
    if (op === 'versions') return VERS;
    if (op !== 'get' && op !== 'list') return undefined;
    var b = BOOT[a.c];
    if (b && b.floor) return floorRead(b, op, a);
    if (b && (VERS[a.c] || 0) !== b.version) return undefined;                  // the local copy is behind: ask the server (the copy is kept, changes are applied to it)
    if (!b) { if (VERS[a.c]) return undefined; b = { version: 0, docs: {} }; }
    if (b.partial) return undefined;
    if (a.w) return undefined;                                                   // filtered reads (one case's history, a date range) go to the server
    /* a copy of only the newest N (first load of the big, growing collections) answers only "newest first, up to N" */
    if (b.top && (op === 'get' ? b.docs[a.id] === undefined : !(a.ob === b.top.ob && a.dir === 'desc' && a.lim && a.lim <= b.top.n))) return undefined;
    if (op === 'get') { var d = b.docs[a.id]; d = d === undefined ? undefined : JSON.parse(JSON.stringify(d)); if (UNSENT) d = unsentOn(a.c, a.id, d); return { version: b.version, id: a.id, exists: d !== undefined, data: d === undefined ? null : d }; }
    var items = Object.keys(b.docs).map(function (id) { return { id: id, data: JSON.parse(JSON.stringify(b.docs[id])) }; });
    if (UNSENT) items = unsentList(a.c, items);
    if (a.ob) {
      var f = a.ob, sg = a.dir === 'desc' ? -1 : 1;
      items.sort(function (x, y) { var u = x.data[f], v = y.data[f]; if (u === v) return 0; if (u === undefined || u === null) return -sg; if (v === undefined || v === null) return sg; return (u < v ? -1 : 1) * sg; });
    }
    var lim = a.lim || 1000; if (items.length > lim) items = items.slice(0, lim);
    return { version: b.version, count: items.length, items: items };
  }
  /* Dec 22 (c): attendance. The page keeps it too (from a date on), so a log-in reaches every screen as one small record. Before,
   * each log-in made every open page download the attendance of the last 100 days again, all at once at the start of a shift. */
  function floorRead(b, op, a) {
    if ((VERS[a.c] || 0) !== b.version) return undefined;
    if (op === 'get') { var d = b.docs[a.id]; return d === undefined ? undefined : { version: b.version, id: a.id, exists: true, data: JSON.parse(JSON.stringify(d)) }; }
    var w = a.w || []; if (w.length !== 1 || a.ob || w[0][0] !== b.floor.f || w[0][1] !== '>=' || !(w[0][2] >= b.floor.v)) return undefined;
    var it = [], f = b.floor.f, v = w[0][2]; Object.keys(b.docs).forEach(function (id) { var x = b.docs[id]; if (x && typeof x[f] === 'number' && x[f] >= v) it.push({ id: id, data: JSON.parse(JSON.stringify(x)) }); });
    if (a.lim && it.length > a.lim) return undefined;
    return { version: b.version, count: it.length, items: it };
  }
  /* Dec 22 (c): changes made just before a refresh that are still on their way are shown on top of the copy this page starts
   * with, so the screen never goes back to the state before them. Each one leaves this list as soon as the server answers. */
  var UNSENT = null;
  function unsentLoad() {
    var o = obRead(), l = []; Object.keys(o).forEach(function (k) { var e = outTake(o[k]); if (e && k.indexOf(CID + ':') !== 0 && e.a && e.a.c === 'cases' && (e.op === 'patch' || e.op === 'put')) l.push({ k: k, t: e.t || 0, n: +k.slice(k.lastIndexOf(':') + 1) || 0, op: e.op, a: e.a }); });
    l.sort(function (x, y) { return x.t - y.t || x.n - y.n; }); UNSENT = l.length ? l : null;
  }
  function unsentDone(k) { if (!UNSENT) return; UNSENT = UNSENT.filter(function (x) { return x.k !== k; }); if (!UNSENT.length) UNSENT = null; }
  function unsentOn(c, id, d) {
    UNSENT.forEach(function (x) {
      if (x.a.c !== c || x.a.id !== id || !x.a.data) return; var v = JSON.parse(JSON.stringify(x.a.data));
      if (x.op === 'put') { d = v; return; } if (d === undefined) return;
      Object.keys(v).forEach(function (f) { if (f === '__base' || f === '__own' || f.indexOf('.') >= 0) return; if (v.__base && v.__base[f] !== undefined && Array.isArray(d[f])) { listOn(d, f, v.__base[f], v[f]); return; } d[f] = v[f]; });
    });
    return d;
  }
  /* what this change did to a list (added, edited, removed entries), applied to the list as it is now: the server does the same */
  function listOn(d, f, base, loc) {
    if (!Array.isArray(base) || !Array.isArray(loc)) { d[f] = loc; return; }
    var key = function (x) { return x && typeof x === 'object' && x.id != null ? 'i:' + x.id : 'j:' + JSON.stringify(x); }, B = {}, L = {}, out = d[f].slice();
    var at = function (k) { for (var i = 0; i < out.length; i++) if (key(out[i]) === k) return i; return -1; };
    base.forEach(function (x) { B[key(x)] = JSON.stringify(x); });
    loc.forEach(function (x) { var k = key(x), i = at(k); L[k] = 1; if (B[k] === undefined) { if (i < 0) out.push(x); } else if (B[k] !== JSON.stringify(x)) { if (i >= 0) out[i] = x; else out.push(x); } });
    base.forEach(function (x) { var k = key(x); if (!L[k]) { var i = at(k); if (i >= 0) out.splice(i, 1); } }); d[f] = out;
  }
  function unsentList(c, items) {
    var ids = {}, seen = {}; UNSENT.forEach(function (x) { if (x.a.c === c) ids[x.a.id] = 1; });
    items.forEach(function (it) { if (ids[it.id]) { seen[it.id] = 1; it.data = unsentOn(c, it.id, it.data); } });
    Object.keys(ids).forEach(function (id) { if (!seen[id]) { var d = unsentOn(c, id, undefined); if (d !== undefined) items.push({ id: id, data: d }); } });
    return items;
  }
  /* outbox: unsaved changes survive a reload / a dropped connection and are sent again when the page is back */
  /* the server's clock, for things several screens must agree on (who runs the hand-over, the order of schedule saves) */
  var SKEW = null; window.__petNow = function () { return Math.round(Date.now() + (SKEW || 0)); };
  /* Dec 22 (b): how far this computer's clock is off, measured like a time server does: the server's time in an answer is
   * compared with the middle of the moment the question left and the moment the answer came; of the last 20 measurements the
   * quickest one counts. (Before, the delay of a slow answer was counted as clock error, just when the app was busy.)
   * A computer that is more than 30 seconds off gets a corrected clock for the whole app: shift ends, transfers, the station
   * clock and the history then use the same time on every screen. A computer with the right time is not touched. */
  var SENT = {}, CLK = [], OFF = 0, REAL = Date;
  function clockSet(off) {
    var o = Math.abs(off) > 30000 ? Math.round(off) : 0; if (o === OFF || (o && OFF && Math.abs(o - OFF) < 2000)) return;
    OFF = o; try { if (OFF) localStorage.setItem('pet_clock', JSON.stringify({ off: OFF, at: REAL.now() })); else localStorage.removeItem('pet_clock'); } catch (e) {}
    if (OFF && window.Date === REAL) {
      var D = function (a, b, c, d, e, f, g) {
        var n = arguments.length; if (!(this instanceof D)) return new REAL(REAL.now() + OFF).toString();
        return n === 0 ? new REAL(REAL.now() + OFF) : n === 1 ? new REAL(a) : new REAL(a, b, c === undefined ? 1 : c, d || 0, e || 0, f || 0, g || 0);
      };
      D.prototype = REAL.prototype; D.now = function () { return REAL.now() + OFF; }; D.parse = REAL.parse; D.UTC = REAL.UTC; window.Date = D;
    }
  }
  try { var ck0 = JSON.parse(localStorage.getItem('pet_clock') || 'null'); if (ck0 && ck0.off && Math.abs(REAL.now() - ck0.at) < 12 * 3600000) clockSet(+ck0.off); } catch (e) {}
  function clockTake(re, srv) {
    var i = String(re || '').lastIndexOf(':'), t0 = i > 0 && re.slice(0, i) === CID ? SENT[re.slice(i + 1)] : 0; if (!t0) return;
    delete SENT[re.slice(i + 1)]; var t1 = Date.now(), rt = t1 - t0; if (rt >= 0) RT = RT ? RT * .6 + Math.min(rt, 8000) * .4 : rt; if (rt < 0 || rt > 15000) return;
    var o = srv - (t0 + rt / 2); if (CLK.length && Math.abs(o - SKEW) > 20000 + rt) CLK = [];   // the clock of this computer was changed
    CLK.push({ rt: rt, o: o }); if (CLK.length > 20) CLK.shift();
    SKEW = CLK.reduce(function (a, b) { return b.rt < a.rt ? b : a; }).o; clockSet(SKEW);
  }
  /* Dec 22 (b): is what this page shows really up to date? Only such a page runs the end-of-shift check. */
  var LASTNOW = 0, LIVEAT = 0; window.__petLive = function () { return SYNC && !DOWN && !CACHED && !NEEDSYNC && Date.now() - LIVEAT < 15000; };
  function obRead() { try { return JSON.parse(localStorage.getItem(OUTBOX) || '{}') || {}; } catch (e) { return {}; } }
  function obWrite(o) { try { if (Object.keys(o).length) localStorage.setItem(OUTBOX, JSON.stringify(o)); else localStorage.removeItem(OUTBOX); } catch (e) {} }
  function obAdd(p) { if (p.op === 'asset_put' || p.op === 'asset_del') return; var o = obRead(); o[p.ob] = { op: p.op, a: p.a, t: p.t0 }; obWrite(o); }
  function obDel(p) { if (!p.ob) return; var o = obRead(); if (o[p.ob]) { delete o[p.ob]; obWrite(o); } }
  function rpc(op, a, timeout, t0, uk) {
    var loc = localRead(op, a);                                                  // (our own writes come back as a small change, see 'delta')
    if (loc !== undefined) return Promise.resolve(loc);
    return new Promise(function (resolve, reject) {
      var id = ++SEQ, w = !!WRITE_OPS[op];
      var p = PEND[id] = { id: id, n: id, t0: t0 || Date.now(), uk: uk, op: op, a: a, resolve: resolve, reject: reject, sent: 0, w: w, due: Date.now() + Math.max(timeout || TIMEOUT, w ? WRITE_MAX : 0) };
      if (w) { p.ob = CID + ':' + id; obAdd(p); }
      kick();
    });
  }
  /* a request the server could not complete because the database was briefly unreachable: send it again (new id) */
  function retryLater(p) {
    var now = Date.now(); if (now > p.due) return false;
    p.tries = (p.tries || 0) + 1; if (!p.firstFail) p.firstFail = now;
    var id = ++SEQ; p.id = id; p.sent = 0; p.after = now + Math.min(500 * Math.pow(2, p.tries - 1), 8000);
    PEND[id] = p; return true;
  }
  /* changes left unsaved by a previous page (closed or reloaded while the connection was down) are sent once now */
  /* Nov 18 (11:45): case history lines (act) and attendance records (att) are never dropped. Each is its own record, so
   * sending one late cannot overwrite anything newer; before, they were thrown away after 15 minutes without a
   * connection (or 2 minutes after a reload), and those actions were missing from productivity and the scorecard. */
  /* Dec 6 (g): also never dropped: a sign-in (avail: carries the shift's log-in; the server keeps every sign-in time and the
   * first log-in, so a late copy changes nothing newer) for 12 hours, and a case change made only of list fields the server
   * merges (checklist items with their reminders, orders, ...: sent with their base) for 7 days. */
  var KEEP = { act: KEEP_MAX_D(7), att: KEEP_MAX_D(7), avail: 12 * 3600000 }, KEEP_MAX = 7 * 864e5;
  function KEEP_MAX_D(d) { return d * 864e5; }
  function mergeOnly(op, a) { var d = a && a.data; return op === 'patch' && a.c === 'cases' && !!d && !!d.__base && typeof d.__base === 'object' && Object.keys(d).every(function (k) { return k === '__base' || Object.prototype.hasOwnProperty.call(d.__base, k); }); }
  /* Dec 22 (b): the IM POC on duty and status changes are sent late too (30 minutes): the server keeps whichever is newest */
  function latestWins(op, a) { return op === 'status' || (!!a && a.c === 'config' && a.id === 'cod'); }
  function keepFor(op, a) { return !a ? 0 : latestWins(op, a) ? 30 * 60000 : KEEP[a.c] || (mergeOnly(op, a) ? KEEP_MAX : 0); }
  function keepIt(a, op) { return keepFor(op, a) > 0; }
  /* Dec 22: a late case change is no longer dropped as a whole when it also holds plain fields (the first reminder of the day
   * is saved together with the agent's work-day mark). Its list fields (checklist items with their reminders, orders, ...) are
   * merged by the server, so they are still sent; only the plain fields are left out, as a newer value may exist. */
  function listPart(op, a) {
    var d = a && a.data, b = d && d.__base; if (op !== 'patch' || !a || a.c !== 'cases' || !b || typeof b !== 'object') return null;
    var o = { __base: {} }, n = 0; Object.keys(b).forEach(function (k) { if (k !== '__base' && d[k] !== undefined) { o[k] = d[k]; o.__base[k] = b[k]; n++; } });
    return n ? { c: a.c, id: a.id, data: o } : null;
  }
  /* Dec 22 (c): the same for a transfer that could not be sent for more than 2 minutes: who the case went to is still sent, for
   * 30 minutes. The server leaves it out if the case was transferred again since (it compares the times of the transfers). */
  var OWNF = ['owner', 'qho', 'credit', 'credits', 'ownh', 'xfer', 'eos', 'bal', 'hop', 'rr', 'nw', 'xreq'];
  function ownPart(op, a, age) {
    var d = a && a.data; if (op !== 'patch' || !a || a.c !== 'cases' || !d || d.owner === undefined || d.__own || !d.xfer || !d.xfer.at || !(age < 30 * 60000)) return null;
    var lp = listPart(op, a), o = lp ? lp.data : {}; OWNF.forEach(function (k) { if (d[k] !== undefined) o[k] = d[k]; });
    return { c: a.c, id: a.id, data: o };
  }
  /* what is still sent of a change left by a previous page: { op, a, t }, or null when it is too old (a newer value may exist) */
  function outTake(e) {
    if (!e || !e.op || !WRITE_OPS[e.op]) return null; var age = Date.now() - (e.t || 0);
    if (age > 2 * 60000 && !keepIt(e.a, e.op) && age < KEEP_MAX) { var lp = ownPart(e.op, e.a, age) || listPart(e.op, e.a); if (!lp) return null; return { op: e.op, a: lp, t: e.t }; }
    if (age > 2 * 60000 && !(age < keepFor(e.op, e.a))) return null;    // too old: newer data may exist (history, attendance, sign-ins and merged case lists are always sent: a late copy cannot overwrite anything newer)
    if (e.a && (e.a.c === 'config' || e.a.c === 'seat') && !latestWins(e.op, e.a)) return null;   // settings (the shift schedule, ...) are never replayed: a newer copy may have been saved since (Nov 17)
    return e;
  }
  function obKeepLists(p) { var lp = ownPart(p.op, p.a, Date.now() - p.t0) || listPart(p.op, p.a), o = obRead(), e = p.ob && o[p.ob]; if (!lp || !e) { obDel(p); return; } o[p.ob] = { op: p.op, a: lp, t: e.t }; obWrite(o); }
  function replayOutbox(mine) {
    var live = {}; Object.keys(PEND).forEach(function (k) { if (PEND[k].ob) live[PEND[k].ob] = 1; });
    var o = obRead(), now = Date.now(), keys = Object.keys(o).filter(function (k) { return mine ? (!live[k] && keepIt(o[k] && o[k].a, o[k] && o[k].op)) : k.indexOf(CID + ':') !== 0; });
    var no = function (k) { return +k.slice(k.lastIndexOf(':') + 1) || 0; };
    keys.sort(function (x, y) { return (o[x].t || 0) - (o[y].t || 0) || no(x) - no(y); });
    if (!keys.length) return;
    var cur = obRead(); keys.forEach(function (k) { delete cur[k]; }); obWrite(cur);   // each one is re-added under this page while it is sent
    keys.forEach(function (k) {
      var e = outTake(o[k]); if (!e) { unsentDone(k); return; }
      var end = function () { unsentDone(k); try { bump(e.a.c); } catch (x) {} };
      rpc(e.op, e.a, 0, e.t, k).then(end, end);
    });
  }
  try { unsentLoad(); } catch (e) {}
  /* Dec 22 (c): opening. The first message says which versions this browser kept from last time (and carries the changes that
   * were still waiting to be sent); the answer brings only what changed since. Before, every refresh downloaded all cases, the
   * history and the settings again. Whoever refreshes three times within a minute gets everything again, as before. */
  function opening(r) {
    if (SKEW == null && typeof r.now === 'number') SKEW = r.now - Date.now();
    STORE = r.store || STORE; DOWN = !!r.down;
    if (SYNC) { if (!NEEDSYNC) { AWAIT = 0; flush(); } return; }                  // the connection was renewed: ask for what changed meanwhile
    if (OPENING) return; OPENING = true;
    try { var l = (JSON.parse(localStorage.getItem('pet_opens') || '[]') || []).filter(function (t) { return Date.now() - t < 60000; }); HAVE0 = l.length >= 2; l.push(Date.now()); localStorage.setItem('pet_opens', JSON.stringify(l.slice(-3))); } catch (e) {}
    var go = function () { if (SYNC) return; NEEDSYNC = true; SYNC = true; AWAIT = 0; if (OLDCOPY) HAVE0 = true; try { replayOutbox(); } catch (e) {} flush(); };
    Promise.race([CACHE_P, new Promise(function (res) { setTimeout(res, 1200); })]).then(go, go);
  }
  function takeSync(r) {
    var keep = CACHED && !HAVE0 ? BOOT : {}, nb = {}, bad = false;
    Object.keys(r.boot || {}).forEach(function (c) { nb[c] = r.boot[c]; });
    Object.keys(r.delta || {}).forEach(function (c) {
      var dl = r.delta[c], b = keep[c]; if (!b || !b.docs || b.version !== dl.from) { bad = true; return; }
      Object.keys(dl.docs).forEach(function (id) { var d = dl.docs[id]; if (d === null) delete b.docs[id]; else b.docs[id] = d; }); b.version = dl.version; nb[c] = b;
    });
    if (bad) { HAVE0 = true; return false; }                                     // should not happen: ask for everything
    BOOT = nb; BOOT_OK = true; CACHED = false; NEEDSYNC = HAVE0 = false; window.__petCacheOnly = false; return true;
  }
  function beat() {
    var now = Date.now();
    Object.keys(PEND).forEach(function (k) {
      var p = PEND[k];
      if (now > p.due) { delete PEND[k]; if (!keepIt(p.a, p.op)) obKeepLists(p); p.reject(mkErr('Cannot reach the database', 'unavailable')); }   // history, attendance, sign-ins and merged case lists stay in the outbox and are sent later
    });
    flush();
  }
  /* Real time (Nov 21): while the page is visible and used (a key, a click, a scroll in the last 2 minutes) it asks the
     server for news every 0.4 s; idle or in a background tab once a second, as before. Saves never wait for this:
     they are sent at once (kick). */
  var LASTUSE = Date.now();
  try { ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'].forEach(function (ev) { addEventListener(ev, function () { LASTUSE = Date.now(); }, { passive: true, capture: true }); }); } catch (e) {}
  function pollMs() { try { if (document.hidden) return POLL; } catch (e) {} return Date.now() - LASTUSE < 120000 ? 400 : POLL; }
  /* Dec 22 (c): when answers take long (the server or the connection is overloaded), quiet checks leave more room between them,
   * so saves are answered first. With normal answers nothing changes. */
  function gapMs() { var g = pollMs(); return RT > 700 ? Math.max(g, Math.min(4000, RT)) : g; }
  (function loop() { try { beat(); } catch (e) {} setTimeout(loop, gapMs()); })();
  setInterval(function () { if (SYNC && !DOWN) try { replayOutbox(true); } catch (e) {} }, 60000);   // history/attendance left over from a long outage
  /* Dec 22 (b): a new version reaches everybody. When the server runs a newer build than this page, a notice counts down and
   * the page refreshes: after 10 seconds, or up to 60 seconds while something is being typed or a window is open (what is
   * typed in a case is kept as a draft, the open case opens again). Changes still on their way are sent first and stay in
   * the outbox. At most twice for the same build, so it can never go round in circles. */
  var NB = null;
  function nbTries(b, add) { try { var o = JSON.parse(sessionStorage.getItem('pet_rl') || 'null'); if (!o || o.b !== b || Date.now() - o.t > 600000) o = { b: b, n: 0, t: Date.now() }; if (add) { o.n++; sessionStorage.setItem('pet_rl', JSON.stringify(o)); } return o.n; } catch (e) { return 0; } }
  function nbShow(n) { try { if (typeof window.__newBuild === 'function') window.__newBuild(n); } catch (e) {} }
  function newBuild(b) {
    if (!b || !window.__BUILD || window.__RELOADING) return;
    if (b === window.__BUILD) { if (NB) { NB = null; nbShow(-1); } return; }
    if (!NB || NB.b !== b) { if (nbTries(b) >= 2) return; NB = { b: b, t: Date.now() }; setTimeout(nbTick, 0); }
  }
  function nbTick() {
    if (!NB || window.__RELOADING) return;
    var el = Date.now() - NB.t, safe = true, hid = false; try { safe = typeof window.__safeReload === 'function' ? !!window.__safeReload() : true; } catch (e) {} try { hid = document.visibilityState === 'hidden'; } catch (e) {}
    var lim = safe ? (hid ? 0 : 10000) : 60000;
    if (NB.go || el >= lim) {
      var w = Object.keys(PEND).some(function (k) { return PEND[k].w; });
      if (w && !NB.w) NB.w = Date.now(); if (w && Date.now() - NB.w < 8000) { AWAIT = 0; flush(); nbShow(0); setTimeout(nbTick, 400); return; }
      window.__RELOADING = 1; nbTries(NB.b, true); nbShow(0); setTimeout(function () { try { location.reload(); } catch (e) {} }, 150); return;
    }
    nbShow(Math.max(1, Math.ceil((lim - el) / 1000))); setTimeout(nbTick, 500);
  }
  window.__reloadNow = function () { if (NB) { NB.go = 1; nbTick(); } };
  /* coming back to the tab (browsers slow timers down in background tabs): ask for the latest at once */
  function wake() { if (!SYNC) return; AWAIT = 0; flush(); }
  try { document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); }); window.addEventListener('focus', wake); window.addEventListener('online', wake); } catch (e) {}

  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.type !== 'streamlit:render') return;
    var r = (d.args || {}).reply || {};
    try { newBuild(r.build); } catch (e) {}
    if (r.lazy) { opening(r); return; }
    var first = !SYNC, wait = false, synced = false;
    if (NEEDSYNC) {
      if (r.boot && !r.sync) NEEDSYNC = false;
      else if (r.sync) { synced = takeSync(r); wait = !synced; }
      else if (r.vers && !r.down && ++SYNCF >= 4) NEEDSYNC = false;              // no copy to be had: everything is read from the server, one by one
      else wait = true;                                                          // the database is just starting: what is shown stays, the next message asks again
    }
    if (typeof r.now === 'number') { if (SKEW == null) SKEW = r.now - Date.now(); if (r.re) clockTake(String(r.re), r.now); if (r.now > LASTNOW) { LASTNOW = r.now; if (r.vers && !r.down) LIVEAT = Date.now(); } }   // the server's clock (Nov 17)
    if (r.boot && !r.sync && (!BOOT_OK || CACHED)) { BOOT = r.boot; BOOT_OK = true; CACHED = false; window.__petCacheOnly = false; }
    else if (CACHED && r.vers && !wait) { BOOT = {}; CACHED = false; window.__petCacheOnly = false; }   // no copy came with the answer: the stored one is dropped and everything is read from the server
    SYNC = true; AWAIT = 0; if (!wait) readyRes();
    STORE = r.store || STORE;
    DOWN = !!r.down;
    ERR = r.ok === false && !DOWN ? (r.err || 'storage error') : '';
    if (first) setTimeout(replayOutbox, 0);
    var res = r.res || {};
    Object.keys(res).forEach(function (id) {
      var p = PEND[id]; if (!p) { if (ACK.indexOf(+id) < 0) ACK.push(+id); return; }   // already received: tell the server again so it stops re-sending it
      delete PEND[id]; ACK.push(+id);
      var x = res[id] || {};
      if (x.err && x.err.code === 'unavailable' && (p.w || x.err.retry) && retryLater(p)) return;   // kept: sent again shortly
      lastOk = Date.now(); obDel(p); if (p.uk) unsentDone(p.uk);
      if (x.err) p.reject(mkErr(x.err.message || 'Request failed', x.err.code || 'unavailable')); else p.resolve(x.ok === undefined ? null : x.ok);
    });
    if (wait) { if (synced === false && HAVE0) kick(); return; }
    if (r.fresh && BOOT_OK) Object.keys(r.fresh).forEach(function (c) { var f = r.fresh[c]; if (f && f.docs && (!BOOT[c] || BOOT[c].version !== f.version)) BOOT[c] = f; });   // changed data that came with the answer: watchers read it from here
    /* only the documents that changed since this page's copy: applied in place (fast, small) */
    if (r.delta && BOOT_OK && !synced) Object.keys(r.delta).forEach(function (c) {
      var dl = r.delta[c], b = BOOT[c];
      if (!dl || !dl.docs || !b || b.partial || b.version < dl.from || b.version > dl.version) return;    // not the version it was made for: the whole collection is fetched instead (a copy that is a little newer than `from` is fine: the documents are the latest)
      Object.keys(dl.docs).forEach(function (id) { var d = dl.docs[id]; if (d === null) delete b.docs[id]; else b.docs[id] = d; });
      b.version = dl.version;
    });
    /* Dec 22 (c): the documents this page just saved, as they are on the server now */
    var mine = []; if (r.own && BOOT_OK) Object.keys(r.own).forEach(function (c) {
      var b = BOOT[c], ch = false; if (!b || !b.docs || b.partial) return;
      Object.keys(r.own[c]).forEach(function (id) { var d = r.own[c][id]; if (d === null) { if (b.docs[id] !== undefined) { delete b.docs[id]; ch = true; } } else if (JSON.stringify(b.docs[id]) !== JSON.stringify(d)) { b.docs[id] = d; ch = true; } });
      if (ch) mine.push(c);
    });
    if (r.vers) { VERS = r.vers; onVers(); cacheSoon(); }
    mine.forEach(function (c) { try { bump(c); } catch (e) {} });
    /* Dec 3: a message can be replaced by the next one before the server reads it (the newest value wins, as in Streamlit).
     * A save still unanswered after two later messages were answered is sent again at once (was: after 10 s).
     * The server never applies the same request twice, so sending it again is safe. */
    Object.keys(PEND).forEach(function (k) { var p = PEND[k]; if (p.w && p.sent && p.tk && TICK - p.tk >= 2) { p.sent = 0; p.tk = 0; } });
    if (Object.keys(PEND).some(function (k) { return !PEND[k].sent; })) kick();
  });

  var SEG = /^[A-Za-z0-9_\-]+$/, DOCID = /^[A-Za-z0-9_.\-~:@+]{1,200}$/;
  function parts(p) { return String(p).split('/').filter(Boolean); }
  function coll(a) { a.forEach(function (s) { if (!SEG.test(s)) throw mkErr('Invalid path', 'invalid_argument'); }); return a.join('__'); }
  function parseDoc(p) { var a = parts(p); if (a.length < 2 || a.length % 2) throw mkErr('Invalid document path', 'invalid_argument'); var id = a[a.length - 1]; if (!DOCID.test(id)) throw mkErr('Invalid document id', 'invalid_argument'); return { coll: coll(a.slice(0, -1)), id: id }; }
  function parseCol(p) { var a = parts(p); if (!a.length || a.length % 2 === 0) throw mkErr('Invalid collection path', 'invalid_argument'); return coll(a); }
  function autoId() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* ---------- assets (shared alert audio, stored in MongoDB) ---------- */
  var ASSET_CACHE = {}, ASSET_LOADING = {};
  function prefetch(id) {
    if (!id || ASSET_CACHE[id] || ASSET_LOADING[id]) return;
    ASSET_LOADING[id] = true;
    rpc('asset_get', { id: id }, 60000).then(function (r) { if (r && r.data) ASSET_CACHE[id] = r.data; }, function () {}).then(function () { delete ASSET_LOADING[id]; });
  }
  window.__assetUrl = function (id) {
    if (ASSET_CACHE[id]) return ASSET_CACHE[id];
    prefetch(id);
    return '';                                  // the app plays its built-in tone until the shared sound has loaded
  };

  /* real account names live only on the server (Streamlit secrets); they are fetched when a report is extracted */
  window.__petRealNames = function (names) { return rpc('real_names', { names: names }, 30000); };
  /* the shift schedule template is the file in the repo (templates/), read by the server on every download */
  window.__petTemplate = function (name) { return rpc('template', { name: name }, 30000); };
  /* IVM•LOGIC: read-only search of the PET Station database (server side, see pet_lookup in streamlit_app.py) */
  window.__petLookup = function (q) { return rpc('pet_lookup', { q: q }, 30000); };
  window.__petGet = function (id) { return rpc('pet_get', { id: id }, 30000); };
  /* linked PET cases changed since a time (keeps linked cases up to date with PET), and the IVM•LOGIC ⇄ PET message thread */
  window.__petSync = function (ids, since) { return rpc('pet_sync', { ids: ids, since: since || 0 }, 30000); };
  /* Dec 8: names on the PAT shift schedule (read only, cached on the server for a minute) */
  window.__petStaff = function () { return rpc('pet_staff', {}, 20000); };
  /* Dec 22 (b): status changes of the people named, written by the server onto the schedule as it is saved now */
  window.__petStatus = function (list) { return rpc('status', { list: list }).then(function (r) { bump('config'); return r; }); };
  window.__bridge = function (op, args) { return rpc(op, args || {}, 20000); };

  /* ---------- live updates ---------- */
  var W = [];
  async function refresh(w, force) {
    if (w.busy) { w.again = true; return; }
    w.busy = true;
    var res;
    try { res = await w.fetch(); }
    catch (e) { w.busy = false; var n = Date.now(); if (w.err && n - (w.le || 0) > 10000) { w.le = n; w.err(e); } return; }
    w.busy = false; w.v = res.version;
    var sig = JSON.stringify(res.sig);
    if (force || sig !== w.sig) { w.sig = sig; try { w.cb(res.snap()); } catch (e) { if (window.console) console.error(e); } }
    if (w.again) { w.again = false; if ((VERS[w.coll] || 0) !== w.v) refresh(w); }
  }
  function onVers() { W.slice().forEach(function (w) { if ((VERS[w.coll] || 0) !== w.v) refresh(w); }); }
  function sub(w) { W.push(w); refresh(w, true); return function () { var i = W.indexOf(w); if (i >= 0) W.splice(i, 1); }; }
  function bump(c) { W.forEach(function (w) { if (w.coll === c) refresh(w); }); }
  window.__petResync = function () { cacheSig = ''; W.slice().forEach(function (w) { w.sig = null; refresh(w, true); }); kick(); return true; };

  function docSnap(r, id) {
    var data = r && r.exists ? clone(r.data) : undefined;
    if (data && typeof data.sndId === 'string' && data.sndId) prefetch(data.sndId);
    if (data && data.sounds && typeof data.sounds === 'object') Object.keys(data.sounds).forEach(function (k) { var s = data.sounds[k]; if (s && s.id) prefetch(s.id); });
    return { id: id, exists: !!(r && r.exists), data: function () { return clone(data); }, metadata: { hasPendingWrites: false, fromCache: false } };
  }
  function querySnap(items) {
    var docs = items.map(function (it) { var d = clone(it.data); return { id: it.id, exists: true, data: function () { return clone(d); }, metadata: { hasPendingWrites: false } }; });
    return { docs: docs, size: docs.length, empty: !docs.length, metadata: { hasPendingWrites: false }, forEach: function (f) { docs.forEach(f); } };
  }

  /* ---------- db ---------- */
  function docRef(path) {
    var p = parseDoc(path), a = { c: p.coll, id: p.id };
    return {
      id: p.id, path: path,
      get: async function () { return docSnap(await rpc('get', a), p.id); },
      set: async function (data, base) { var a2 = { c: p.coll, id: p.id, data: data }; if (base) a2.base = base; var r = await rpc('put', a2); bump(p.coll); return r; },
      update: async function (patch) { var r = await rpc('patch', { c: p.coll, id: p.id, data: patch }); bump(p.coll); return r; },
      delete: async function () { await rpc('delete', a); bump(p.coll); },
      onSnapshot: function (cb, err) {
        return sub({ coll: p.coll, cb: cb, err: err, fetch: async function () { var r = await rpc('get', a); return { version: r.version, sig: r.exists ? r.data : null, snap: function () { return docSnap(r, p.id); } }; } });
      }
    };
  }
  function colRef(path, q) {
    q = q || {}; var c = parseCol(path);
    function args() { var r = { c: c, ob: q.ob || null, dir: q.dir || 'asc', lim: q.lim || 0 }; if (q.w && q.w.length) r.w = q.w; return r; }
    return {
      path: path,
      doc: function (id) { return docRef(path + '/' + (id || autoId())); },
      orderBy: function (f, d) { return colRef(path, { ob: f, dir: d || 'asc', lim: q.lim, w: q.w }); },
      limit: function (n) { return colRef(path, { ob: q.ob, dir: q.dir, lim: n, w: q.w }); },
      where: function (f, op, v) { return colRef(path, { ob: q.ob, dir: q.dir, lim: q.lim, w: (q.w || []).concat([[f, op, v]]) }); },
      get: async function () { return querySnap((await rpc('list', args())).items); },
      add: async function (data) { var r = docRef(path + '/' + autoId()); await r.set(data); return r; },
      onSnapshot: function (cb, err) {
        return sub({ coll: c, cb: cb, err: err, fetch: async function () {
          var r = await rpc('list', args());
          /* a complete collection read from the server becomes the local copy again, so later changes arrive as small deltas */
          try { if (BOOT_OK && !q.w && r && r.items && (!BOOT[c] || BOOT[c].version < r.version) && (!q.lim || r.items.length < q.lim) && r.version) { var docs = {}; r.items.forEach(function (it) { docs[it.id] = it.data; }); BOOT[c] = { version: r.version, docs: docs }; } } catch (e) {}
          return { version: r.version, sig: r.items, snap: function () { return querySnap(r.items); } };
        } });
      }
    };
  }
  var DB = { collection: colRef, doc: docRef };

  /* ---------- user ---------- */
  function uid() { try { var k = localStorage.getItem('pet_shim_uid'); if (!k) { k = 'u' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('pet_shim_uid', k); } return k; } catch (e) { return 'u' + Math.random().toString(36).slice(2); } }
  var USER = {
    id: async function () { return uid(); }, me: async function () { return { id: uid(), name: '', guest: false }; },
    isOwner: function () { return false; }, canEdit: function () { return false; }, can: function () { return null; },
    profiles: async function (ids) { var o = {}; (ids || []).forEach(function (i) { o[i] = { id: i, name: '' }; }); return o; }
  };

  /* ---------- assets API ---------- */
  function readDataUrl(blob) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej(mkErr('Could not read the file', 'invalid_argument')); }; fr.readAsDataURL(blob); }); }
  var ASSETS = {
    upload: async function (blob) {
      if (blob && blob.size > MAX_ASSET) throw mkErr('File is larger than ' + (MAX_ASSET / 1048576) + ' MB', 'too_large');
      var data = await readDataUrl(blob);
      var r = await rpc('asset_put', { name: blob.name || 'upload', type: blob.type || 'application/octet-stream', data: data }, 90000);
      ASSET_CACHE[r.id] = data; r.url = data; return r;
    },
    list: async function () { return rpc('asset_list', {}); },
    delete: async function (id) { delete ASSET_CACHE[id]; await rpc('asset_del', { id: id }); }
  };

  /* ---------- downloads (browser save) ---------- */
  var DOWNLOADS = {
    save: async function (o) {
      var b = (o.data instanceof Blob) ? o.data : new Blob([o.data]); var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = o.filename || 'download'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return { saved: true };
    }
  };

  /* ---------- claude.use ---------- */
  var probe = null;
  window.claude = {
    use: async function (name) {
      if (name === 'db') {
        if (window.parent === window) return null;                       // opened outside Streamlit: local mode
        if (!probe) probe = CACHED ? Promise.resolve(true) : Promise.race([READY.then(function () { return true; }), CACHE_P.then(function (ok) { return ok ? true : READY.then(function () { return true; }); })]);   // Nov 18: with a kept copy the page starts at once      // never fall back to local mode just because the first connection is slow (the status badge says when it is not connected)
        return (await probe) ? DB : null;
      }
      if (name === 'user') return USER;
      if (name === 'assets') return ASSETS;
      if (name === 'downloads') return DOWNLOADS;
      return null;
    }
  };

  /* ---------- Streamlit frame + status badge ---------- */
  var lastH = 0;
  function height(force) { var h = 700; try { var top = 0; try { top = Math.max(0, window.frameElement.getBoundingClientRect().top + (window.parent.scrollY || window.parent.pageYOffset || 0)); } catch (e) {}   /* position on the page, not on the screen: scrolling must not change the height (Nov 17) */ h = Math.max(420, (window.parent.innerHeight || 800) - top - 8); } catch (e) {} if (force === true || Math.abs(h - lastH) > 2) { lastH = h; send('streamlit:setFrameHeight', { height: h }); } }
  try { window.addEventListener('resize', height); } catch (e) {}
  send('streamlit:componentReady', { apiVersion: 1 }); height(true);
  /* Dec 22: until the server's first answer arrives, the page says again that it is ready (Streamlit answers each time with
   * the latest data). Before, it was said only once: when a page reloaded while the server was busy and that one message was
   * missed, the page stayed on its stored copy and never sent the changes left in the outbox (reminders seemed lost). */
  (function hello(n) { setTimeout(function () { if (SYNC) return; send('streamlit:componentReady', { apiVersion: 1 }); if (lastH) send('streamlit:setFrameHeight', { height: lastH }); hello(n + 1); }, n < 5 ? 2000 : 5000); })(0);
  /* the page around the app can change (a message above it, the sidebar): keep the frame filling the window, and resend
     it now and then in case Streamlit redrew the frame at another size (an almost empty screen) */
  /* the height is worked out at start and when the window is resized (never while scrolling: that moved the page);
     the same height is sent again now and then in case Streamlit redrew the frame at another size */
  setInterval(function () { if (lastH) send('streamlit:setFrameHeight', { height: lastH }); }, 30000);
  try { document.addEventListener('visibilitychange', function () { if (!document.hidden && lastH) send('streamlit:setFrameHeight', { height: lastH }); }); } catch (e) {}

  /* Status badge: silent while everything works (like the rest of the page, saves just happen).
   * It appears only when something needs attention, and its text never changes while it is shown. */
  try {
    var pill = null, shown = '', t0 = Date.now(), pend = '', pendAt = 0;
    setInterval(function () {
      var t = '', bg = '#b45309';
      var now = Date.now(), waiting = Object.keys(PEND).some(function (k) { var p = PEND[k]; return p.w && ((p.firstFail && now - p.firstFail > 8000) || (p.sent && now - p.sent > 20000)); });
      if (!SYNC) { if (now - t0 > 10000) t = '⚠ Not connected — changes are NOT saved'; }
      else if (DOWN || waiting) t = '⏳ Reconnecting to the database — your changes are kept and will save automatically';
      else if (ERR) { t = '❌ Storage error — changes may not be saved'; bg = '#b91c1c'; }
      else if (STORE === 'memory') t = '⚠ MongoDB not connected — data is NOT saved';
      /* Nov 18: connection trouble is handled quietly in the background; a notice appears only if it lasts more than a minute */
      if (t && t !== shown) { if (t !== pend) { pend = t; pendAt = now; } if (now - pendAt < (t.indexOf('MongoDB not connected') >= 0 ? 6000 : 60000)) return; } else pend = '';   // reconnecting happens quietly in the background; it is shown only if it lasts
      if (t === shown) return;
      shown = t;
      if (!t) { if (pill) pill.style.display = 'none'; return; }
      if (!pill && document.body) {
        pill = document.createElement('div');
        pill.style.cssText = 'position:fixed;left:12px;bottom:10px;z-index:99999;font:600 11px system-ui,sans-serif;padding:4px 10px;border-radius:999px;color:#fff;opacity:.92;pointer-events:none';
        document.body.appendChild(pill);
      }
      if (pill) { pill.textContent = t; pill.style.background = bg; pill.style.display = ''; }
    }, 1500);
  } catch (e) {}
})();
