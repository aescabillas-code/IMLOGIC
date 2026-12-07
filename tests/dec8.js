// Dec 8: Store Hours as "Mon-Sat: 6:00am - 10:00pm"; PAT Case Owner from the PAT shift schedule (server op pet_staff).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 950 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.addInitScript(() => { window.__PATCALLS = 0; window.__petStaff = () => { window.__PATCALLS++; return window.__PATFAIL ? Promise.reject({ message: 'PET database not reachable' }) : Promise.resolve({ names: ['Ana PAT', 'Ben PAT', 'Cora PAT'] }); }; });
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { localStorage.removeItem('iml_tasks'); localStorage.removeItem('iml_patstaff');
    STAFF = [{ name: 'Karen Sabile', role: 'Incident Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' }, { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; TASKS = []; render(); });
  await p.evaluate(() => { openAdd(); taskPickGo('audit'); }); await p.waitForTimeout(300);
  let r = await p.evaluate(() => { const c = document.getElementById('task-card'), s = document.getElementById('tk-pat'); return { t: c.innerText, opts: s ? [...s.options].map(o => o.textContent) : null, d1: !!document.getElementById('tk-sh-d1'), o: document.getElementById('tk-sh-o') && document.getElementById('tk-sh-o').type, calls: window.__PATCALLS }; });
  ok(/PAT Case Owner/.test(r.t) && r.opts && r.opts.slice(1).join() === 'Ana PAT,Ben PAT,Cora PAT' && r.calls === 1, 'the PET Audit window has a PAT Case Owner list filled from the PAT shift schedule ' + JSON.stringify(r.opts));
  ok(r.d1 && r.o === 'time' && /Store Hours/.test(r.t) && /Mon-Sat: 6:00am - 10:00pm/.test(r.t), 'Store Hours has first day, last day, opening and closing time, with the example format');
  r = await p.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); };
    set('tk-sh-d1', 'Mon'); const part = TDRAFT.storeHrs, hint = document.getElementById('tk-sh-v').textContent; set('tk-sh-d2', 'Sat'); set('tk-sh-o', '06:00'); set('tk-sh-c', '22:00');
    const a = TDRAFT.storeHrs; set('tk-sh-d2', ''); const one = TDRAFT.storeHrs; set('tk-sh-d2', 'Sat'); set('tk-sh-c', '00:30'); const mid = TDRAFT.storeHrs; set('tk-sh-c', '22:00'); set('tk-sh-o', '12:15'); const noon = TDRAFT.storeHrs; set('tk-sh-o', '06:00');
    return { part, hint, a, one, mid, noon, shown: document.getElementById('tk-sh-v').textContent }; });
  ok(r.part === '' && /both times/.test(r.hint), 'nothing is saved until the days and both times are picked ' + JSON.stringify(r.hint));
  ok(r.a === 'Mon-Sat: 6:00am - 10:00pm' && r.one === 'Mon: 6:00am - 10:00pm' && r.mid === 'Mon-Sat: 6:00am - 12:30am' && r.noon === 'Mon-Sat: 12:15pm - 10:00pm' && /Shows as: Mon-Sat: 6:00am - 10:00pm/.test(r.shown), 'Store Hours is saved as "Mon-Sat: 6:00am - 10:00pm" ' + JSON.stringify(r));
  r = await p.evaluate(() => { const s = document.getElementById('tk-pat'); s.value = 'Ben PAT'; s.dispatchEvent(new Event('change')); document.getElementById('tk-ref').value = 'PET-77'; tset('ref', 'PET-77'); taskCreate(); const t = TASKS[0]; taskOpen(t.id);
    const back = { d1: document.getElementById('tk-sh-d1').value, d2: document.getElementById('tk-sh-d2').value, o: document.getElementById('tk-sh-o').value, c: document.getElementById('tk-sh-c').value, pat: document.getElementById('tk-pat').value };
    const s2 = document.getElementById('tk-pat'); s2.value = 'Cora PAT'; s2.dispatchEvent(new Event('change')); return { sh: t.storeHrs, pat: TASKS[0].patOwner, back, log: TASKS[0].log[0] }; });
  ok(r.sh === 'Mon-Sat: 6:00am - 10:00pm' && r.back.d1 === 'Mon' && r.back.d2 === 'Sat' && r.back.o === '06:00' && r.back.c === '22:00' && r.back.pat === 'Ben PAT', 'the audit keeps both fields and shows them again when it is opened ' + JSON.stringify(r.back));
  ok(r.pat === 'Cora PAT' && r.log.a === 'PAT case owner updated' && r.log.d === 'Ben PAT → Cora PAT', 'a change of PAT case owner is saved and written to the history ' + JSON.stringify(r.log));
  await p.screenshot({ path: SH + '/d8_audit.png' });
  // an older audit with a date-time store hours value still opens; PAT not reachable keeps the last list
  r = await p.evaluate(async () => { taskClose(); const t = TASKS[0]; t.storeHrs = Date.now(); window.__PATFAIL = 1; PATSTAFF_AT = 0; taskOpen(t.id); await new Promise(z => setTimeout(z, 50));
    const s = document.getElementById('tk-pat'); return { v: document.getElementById('tk-sh-v').textContent, opts: [...s.options].map(o => o.textContent), note: document.getElementById('tk-pat-n').textContent }; });
  ok(/Earlier entry/.test(r.v), 'an audit saved with the old date-time Store Hours still opens and shows the earlier entry ' + r.v);
  ok(r.opts.includes('Ana PAT') && /last list/.test(r.note), 'when PAT cannot be reached the last list read stays, with a note ' + JSON.stringify(r.note));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
