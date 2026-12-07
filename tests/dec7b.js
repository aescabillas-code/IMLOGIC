// Dec 7 (b): a smaller project title, a readable calendar header on any wallpaper, and clickable report charts (details list).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '17:00', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Mark Reyes')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {} CPREF.app = false;
    const k = calTodayK(); calOpen(k, 'Jeff Bote'); CAL.length = 0; const A = n => calAddK(k, n);
    CAL.push({ id: 'p1', proj: true, typ: 'event', kind: 'meeting', title: 'SERVICE FULFILLMENT TEAM | OPERATIONAL TRANSFORMATION, STABILIZATION & GROWTH', ptype: 'Operations', dk: A(-10), dk2: A(60), s: calMs(A(-10), '00:00'), allDay: true, scope: 'people', people: ['Jeff Bote'], who: 'Jeff Bote', pm: 'Jeff Bote', by: 'Jeff Bote', team: ['Karen Sabile'],
      ms: [{ id: 'm1', t: 'Assessment', d0: A(-10), d: A(2), who: ['Karen Sabile'] }, { id: 'm2', t: 'Rollout', d0: A(3), d: A(40), who: ['Mark Reyes'] }],
      subs: [{ id: 's1', m: 'm1', t: 'Done task', d: A(-6), d2: A(-4), who: ['Karen Sabile'], done: true, kids: [] }, { id: 's2', m: 'm1', t: 'Late task', d: A(-5), d2: A(-2), who: ['Karen Sabile'], kids: [] }, { id: 's3', m: 'm1', t: 'Current task', d: A(-1), d2: A(3), who: ['Mark Reyes'], kids: [] }, { id: 's4', m: 'm2', t: 'Future task', d: A(5), d2: A(9), who: ['Mark Reyes'], kids: [] }], rm: [], inCal: true, active: true, ts: 1 });
    CAL.push({ id: 'e1', typ: 'event', kind: 'meeting', title: 'Weekly sync', dk: k, s: calMs(k, '10:00'), e: calMs(k, '11:00'), scope: 'me', who: 'Jeff Bote', by: 'Jeff Bote', ts: 1 });
    return k; });
  let r;
  // ---------- project title size ----------
  r = await p.evaluate(() => { calPjOpen('p1'); const h = document.querySelector('#cal-modal .pd-top h1'), cs = getComputedStyle(h); return { fs: cs.fontSize, h: Math.round(h.getBoundingClientRect().height), title: h.getAttribute('title').length > 40 }; });
  ok(r.fs === '15px' && r.h <= 40 && r.title, 'the project title is smaller (the header size, 15 px since Dec 7 c; at most two lines; the full name on hover) ' + JSON.stringify(r));
  // ---------- header readable on a wallpaper ----------
  r = await p.evaluate(() => { const c = document.querySelector('#cal-modal .cv-crumb'), cs0 = getComputedStyle(c), cs = { backgroundColor: cs0.backgroundColor, backdropFilter: cs0.backdropFilter, webkitBackdropFilter: cs0.webkitBackdropFilter }, ell0 = getComputedStyle(c.lastElementChild).textOverflow, w0 = Math.round(c.getBoundingClientRect().width); calSec('cal'); calDraw(false); const t = document.querySelector('#cal-modal .cv-ttl > div'), ts = getComputedStyle(t);
    return { crumb: cs.backgroundColor, blur: cs.backdropFilter || cs.webkitBackdropFilter, ell: ell0, ttl: ts.backgroundColor, w: w0 }; });
  ok(/rgba\(255, 255, 255, 0\.8/.test(r.crumb) && /blur/.test(r.blur) && /rgba\(255, 255, 255, 0\.8/.test(r.ttl) && r.ell === 'ellipsis' && r.w < 1000, 'the calendar header (page title and breadcrumb) sits on a frosted panel, readable on any wallpaper; a long project name is shortened ' + JSON.stringify(r));
  await p.evaluate(() => calPjOpen('p1')); await p.screenshot({ path: SH + '/d7b_project.png' });
  // ---------- reports: charts open their details ----------
  const tabs = await p.evaluate(() => { calSec('rpt'); const out = {}; for (const t of ['ov', 'pr', 'ta', 'ac', 'tl']) { RP.tab = t; calDraw(false); const M = document.getElementById('cal-modal'); out[t] = { seg: M.querySelectorAll('.rp-don circle.rp-hit').length, rows: M.querySelectorAll('.rp-dl .rp-hit').length, bars: M.querySelectorAll('.rp-tr .rp-hit').length } } return out; });
  ok(Object.values(tabs).every(x => x.seg > 0 && x.rows >= 4) && tabs.ov.bars > 0 && tabs.pr.bars > 0 && tabs.ta.bars > 0 && tabs.ac.bars > 0, 'every report tab\'s donut slices and legend rows are clickable, and so are the trend bars / points ' + JSON.stringify(tabs));
  r = await p.evaluate(() => { RP.tab = 'ta'; calDraw(false); const M = document.getElementById('cal-modal'), row = [...M.querySelectorAll('.rp-dl .rp-hit')].find(x => /Overdue/.test(x.textContent)); row.click(); const dd = document.getElementById('rp-dd'), vis = dd && getComputedStyle(dd).display !== 'none', head = dd.querySelector('.rp-ddh b').textContent, items = [...dd.querySelectorAll('.rp-ddr b')].map(x => x.textContent);
    dd.querySelector('.rp-ddr').click(); const closed = getComputedStyle(dd).display === 'none', opened = !document.getElementById('cal-item').classList.contains('hidden') || !!document.querySelector('#pj-md[style*="flex"]') || !!CI; return { vis, head, items, closed, opened }; });
  ok(r.vis && r.head === 'Overdue tasks' && JSON.stringify(r.items) === '["Late task"]' && r.closed && r.opened, 'clicking a chart legend row lists what it counts (Overdue tasks → Late task); clicking a line opens it ' + JSON.stringify(r));
  await p.evaluate(() => { try { calItemClose() } catch (e) {} try { mdClose() } catch (e) {} });
  r = await p.evaluate(() => { RP.tab = 'ac'; calDraw(false); const M = document.getElementById('cal-modal'), seg = M.querySelector('.rp-don circle.rp-hit'); seg.dispatchEvent(new MouseEvent('click', { bubbles: true })); const dd = document.getElementById('rp-dd'), n = dd.querySelectorAll('.rp-ddr').length, head = dd.querySelector('.rp-ddh b').textContent;
    rpDDClose(); const bar = [...M.querySelectorAll('.rp-tr rect.rp-hit')].find(x => +x.getAttribute('height') > 0); bar.dispatchEvent(new MouseEvent('click', { bubbles: true })); const n2 = dd.querySelectorAll('.rp-ddr').length, h2 = dd.querySelector('.rp-ddh b').textContent; return { head, n, h2, n2 }; });
  ok(r.n > 0 && r.n2 > 0 && /Activities/.test(r.h2), 'a donut slice and a trend bar each open their list of activities ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d7b_reports.png' });
  r = await p.evaluate(() => { rpDDClose(); RP.tab = 'pr'; calDraw(false); const row = [...document.querySelectorAll('#cal-modal .rp-dl .rp-hit')].find(x => /At Risk/.test(x.textContent)); row.click(); const dd = document.getElementById('rp-dd'), items = [...dd.querySelectorAll('.rp-ddr b')].map(x => x.textContent); dd.querySelector('.rp-ddr') && dd.querySelector('.rp-ddr').click(); return { items, page: PJ.page, sec: CV.sec }; });
  ok(r.items.length === 1 && /SERVICE FULFILLMENT/.test(r.items[0]) && r.page === 'detail' && r.sec === 'proj', 'Project Reports: a status opens its projects; clicking one opens the project ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
