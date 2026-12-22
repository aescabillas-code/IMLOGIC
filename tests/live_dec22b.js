// Dec 22 (b), live (several screens through the real server code): cases of people whose shift ended, the IM POC, the India IM hold
// on computers with another clock / time zone, changes made right before a refresh, dates in checklist and history, a new version.
// Run: python3 tests/live_host.py . 8765 & node tests/live_dec22b.js 8765
const { chromium } = require('playwright'); const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); if (!c) fails++; };
(async () => {
  const url = 'http://127.0.0.1:' + (process.argv[2] || 8765) + '/', b = await chromium.launch();
  const open = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 1300, height: 900 }, timezoneId: o.tz || 'Asia/Manila' }); const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load|net::/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await p.route(/googleapis|cdnjs/, r => r.abort());
    if (o.ahead) await p.addInitScript(ms => { const R = Date, D = function (...a) { return !(this instanceof D) ? new R(R.now() + ms).toString() : a.length ? new R(...a) : new R(R.now() + ms); }; D.prototype = R.prototype; D.now = () => R.now() + ms; D.parse = R.parse; D.UTC = R.UTC; window.Date = D; }, o.ahead);
    await p.goto(url); await sleep(3200); const X = { p, errs, get f() { return p.frames().find(x => x.url().includes('/app')); } }; return X; };
  const as = (X, n) => X.f.evaluate(n => { lpEnter(n); try { hideWelcome(); } catch (e) {} lpHide(); }, n), wait = async (X, fn, a, t = 8000) => { const s = Date.now(); while (Date.now() - s < t) { if (await X.f.evaluate(fn, a).catch(() => false)) return Date.now() - s; await sleep(50); } return -1; };
  const FOUR = ['June John Cruz', 'Jane Paula Manlangit', 'Jhe Beringuel', 'John Linnel Adagao'];
  const A = await open();
  await A.f.evaluate(F => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); const n = minOf(simNow()), T = m => { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
    STAFF = F.slice(0, 3).map(x => [x, -600, -60]).concat([['On Shift', -60, 420], ['Second One', -60, 420]]).map(([x, a, e]) => ({ name: x, role: 'Incident Manager', shift: 'Day', start: T(n + a), end: T(n + e), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' })); STAFF.forEach(p => { p.sch = mkSch(p); }); ensureMgrs(STAFF); saveStaff(true, true);
    COORDS = F.slice(); dbq.doc('config/coordinators').set({ list: F }); ATT_OFF = true; dbq.doc('config/att').set({ since: Date.now() - 45 * 864e5 }); }, FOUR);
  await sleep(1500);
  const US = await open({ tz: 'America/New_York' }), FAST = await open({ ahead: 20 * 60000 }), SLOW = await open({ ahead: -3 * 3600000 }), ALL = [A, US, FAST, SLOW];
  let r = await Promise.all(ALL.map(X => X.f.evaluate(() => ({ tz: TZ, off: Math.abs(Date.now() - (window.__petNow ? __petNow() : 0)), now: Date.now() }))));
  ok(r.every(x => x.tz === 'Asia/Manila'), 'every screen works in Manila time, also a computer set to New York', r); const t0 = Date.now();
  ok(r.every(x => Math.abs(x.now - t0) < 5000), 'computers 20 minutes ahead or 3 hours behind use the correct time in the app', r.map(x => x.now - t0));
  // ---- the four people, after the end of their shift
  await as(US, 'Jhe Beringuel'); await as(FAST, 'Second One'); await as(SLOW, 'On Shift'); await sleep(1200);
  for (const X of [US, FAST, SLOW]) await X.f.evaluate(() => { ATT_OFF = true; });
  await US.f.evaluate(F => { F.forEach((n, i) => { SIM_USER = n; const c = mkCase('OWN-' + i, n, { sev: 'Sev 2' }); CASES.unshift(c); logc(c, 'Case created', n, 'added after the shift ended'); }); SIM_USER = 'Jhe Beringuel'; }, FOUR);
  await SLOW.f.evaluate(F => { F.forEach((n, i) => { const c = mkCase('GIV-' + i, 'On Shift', {}); CASES.unshift(c); logc(c, 'Case created', 'On Shift', 'x'); }); }, FOUR); await sleep(900);
  await SLOW.f.evaluate(F => F.forEach((n, i) => doTransfer('GIV-' + i, n)), FOUR);
  await A.f.evaluate(() => { const c = mkCase('OLD-1', 'Jhe Beringuel', {}); c.ts = Date.now() - 5 * 3600000; c.credit.at = c.ts; CASES.unshift(c); queueSave(c); });
  await sleep(14000);
  const own = X => X.f.evaluate(() => Object.fromEntries(CASES.map(c => [c.id, c.owner]))); r = await Promise.all(ALL.map(own));
  ok(r.every(o => FOUR.every((n, i) => o['OWN-' + i] === n)), 'cases added by June, Jane, Jhe and John after their shift stay with them on every screen (14 s, four screens open)', r[0]);
  ok(r.every(o => FOUR.every((n, i) => o['GIV-' + i] === n)), 'cases given to them by another agent stay with them (John is not even on the schedule)', r[0]);
  ok(r.every(o => o['OLD-1'] === 'Queue'), 'a case from before the end of the shift still goes to the Queue', r.map(o => o['OLD-1']));
  await US.f.evaluate(() => { openCaseModal('GIV-2'); cdSet('GIV-2', 'model', 'AP-635'); const c = getCase('GIV-2'); c.items.push({ id: 'nw1', text: 'Call the store', done: false, by: SIM_USER, at: Date.now() }); logc(c, 'Item added', SIM_USER, 'Call the store'); });
  let ms = await wait(A, () => { const c = getCase('GIV-2'); return c && c.model === 'AP-635' && c.items.some(i => i.id === 'nw1') && c.log.some(l => l.action === 'Item added'); }); ok(ms >= 0, 'changes Jhe makes show on the other screens (' + ms + ' ms)');
  // ---- IM POC
  await A.f.evaluate(() => codSet('Jane Paula Manlangit')); await wait(SLOW, () => codName() === 'Jane Paula Manlangit');
  r = await SLOW.f.evaluate(() => { openCaseModal('GIV-0'); const o = [...document.getElementById('own-sel').options].map(x => x.textContent); closeCase(); const c = mkCase('POC-1', 'On Shift', {}); CASES.unshift(c); logc(c, 'Case created', 'On Shift', 'x'); doTransfer('POC-1', 'Jane Paula Manlangit'); return { o, own: c.owner, x: c.xreq }; });
  ok(r.o.some(x => /Jane Paula Manlangit.*IM POC on duty/.test(x)) && r.own === 'Jane Paula Manlangit' && !r.x, 'an agent gives a case to the IM POC on duty with the normal transfer, at once', r);
  await A.f.evaluate(() => { codSet('John Linnel Adagao'); }); await A.p.evaluate(() => document.getElementById('f').contentWindow.location.reload()); await sleep(4500);
  r = await Promise.all(ALL.map(X => X.f.evaluate(() => codName()))); ok(r.every(n => n === 'John Linnel Adagao'), 'the IM POC replaced right before a refresh stays replaced, on every screen', r);
  await A.f.evaluate(() => { codSet('Jhe Beringuel'); }); await sleep(2500); for (const X of [US, FAST]) await X.p.reload(); await sleep(4000); r = await Promise.all(ALL.map(X => X.f.evaluate(() => codName() + '|' + ((pers('Jhe Beringuel') || {}).reason || '')))); ok(r.every(n => n === 'Jhe Beringuel|COD'), 'and after other people refresh it is still the new one', r);
  r = await own(A); ok(r['POC-1'] === 'Jane Paula Manlangit', 'the case given to the IM POC is still with her', r['POC-1']);
  // ---- status and schedule: a screen that is behind does not undo them
  await SLOW.f.evaluate(() => { const p = pers('On Shift'); p.status = 'unavailable'; p.reason = 'Break'; p.reasonAt = Date.now(); saveStatus(p.name); });
  await A.f.evaluate(() => { const p = pers('Second One'); p.msch = { '2027-01-05': 'PTO' }; saveStaff(true, true); }); await sleep(2500);
  r = await Promise.all(ALL.map(X => X.f.evaluate(() => (pers('On Shift') || {}).status + '|' + JSON.stringify((pers('Second One') || {}).msch)))); ok(r.every(x => x === 'unavailable|{"2027-01-05":"PTO"}'), 'a status change and a schedule change made at the same time are both kept on every screen', r);
  // ---- India IM hold
  await FAST.f.evaluate(() => { const c = mkCase('IND-1', 'Second One', { sev: 'Sev 1' }); c.stAt = Date.now() - 600000; CASES.unshift(c); logc(c, 'Case created', 'Second One', 'x'); }); await wait(SLOW, () => !!getCase('IND-1'));
  await FAST.f.evaluate(() => { openCaseModal('IND-1'); const s = [...document.querySelectorAll('#case-body select')].find(e => e.title === 'Case status'); s.value = IMH; s.dispatchEvent(new Event('change', { bubbles: true })); closeCase(); });
  for (const X of ALL) await wait(X, () => { const c = getCase('IND-1'); return c && c.sv && c.cstatus === IMH; }); const secs = () => Promise.all(ALL.map(X => X.f.evaluate(() => stnSecs(getCase('IND-1'))))); const s1 = await secs(); await sleep(6000); const s2 = await secs();
  ok(s1.every((x, i) => x === s2[i]) && Math.max(...s1) - Math.min(...s1) <= 2, 'On Hold - Handed Over to India IM stops the station clock on all four screens (set on the computer 20 min ahead)', [s1, s2]);
  await SLOW.f.evaluate(() => cdSet('IND-1', 'cstatus', 'Ongoing')); await sleep(4000); const s3 = await secs(); ok(s3.every((x, i) => x - s2[i] >= 2 && x - s2[i] <= 8), 'and it runs again from where it stopped when the status is changed', [s2, s3]);
  // ---- dates
  r = await SLOW.f.evaluate(() => { openCaseModal('GIV-2'); const t = document.getElementById('case-body').innerText, D = new Intl.DateTimeFormat([], { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(new Date()); const rows = [...document.querySelectorAll('#case-body .log-r')].map(e => e.firstChild.textContent); const o = { D, item: /Added by Jhe Beringuel · (\w+ \d+), \d+:\d\d/.exec(t), n: rows.length, all: rows.every(x => x.startsWith(D) && /\d:\d\d/.test(x)), row: rows[0] }; closeCase(); return o; });
  ok(r.item && r.item[1] === r.D && r.n >= 3 && r.all, 'the checklist and the case history show the date with the time (' + r.row + ')', r);
  // ---- attendance
  r = await A.f.evaluate(() => ({ a: attLoginOf(pers('On Shift'), simNow()), n: Date.now() })); ok(r.a > 0 && r.n - r.a < 200000 && r.a <= r.n, 'the log-in of an agent whose computer is 3 hours behind is recorded with the right time', r);
  // ---- a new version
  await SLOW.f.evaluate(() => { openCaseModal('GIV-3'); document.getElementById('cd-model').focus(); }); await SLOW.f.type('#cd-model', 'typed');
  await A.p.evaluate(() => fetch('/newbuild', { method: 'POST', body: '{}' })); await sleep(2500);
  r = await A.f.evaluate(() => (document.getElementById('newver') || {}).innerText || ''); ok(/was updated.*refreshes in \d+ s/.test(r), 'a new version: every open page shows a notice', r);
  ms = await wait(A, () => /^new/.test(window.__BUILD) && !!GOT.cases, null, 20000); const m2 = await wait(US, () => /^new/.test(window.__BUILD) && !!GOT.cases, null, 8000); ok(ms >= 0 && m2 >= 0, 'and refreshes by itself to the new version (' + ms + ' ms)');
  r = await SLOW.f.evaluate(() => ({ b: window.__BUILD, v: document.getElementById('cd-model').value })); ok(!/^new/.test(r.b) && r.v === 'typed', 'somebody typing gets up to a minute first', r);
  await SLOW.f.evaluate(() => window.__reloadNow()); ms = await wait(SLOW, () => /^new/.test(window.__BUILD) && !!getCase('GIV-3'), null, 15000); r = await own(SLOW); ok(ms >= 0 && r['GIV-3'] === 'John Linnel Adagao' && r['IND-1'], '"Refresh now" loads it at once, with all the data', [ms, r]);
  await sleep(3000); r = await A.f.evaluate(() => !!document.getElementById('newver')); ok(!r, 'no second refresh after that');
  r = ALL.map(X => X.errs); ok(r.every(e => !e.length), 'no browser errors', r);
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
