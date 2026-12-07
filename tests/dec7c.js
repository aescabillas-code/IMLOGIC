// Dec 7 (c): two text sizes across the app (headers / sub-headers the same, body text the same, both smaller), KPI tiles and the
// project WBS chart open their details, and a reminder when a project milestone or task is at risk of delay.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Mark Reyes')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {}
    return calTodayK(); });
  // ---------- text sizes ----------
  const sizes = sel => p.evaluate(sel => { const out = {}, skip = '.mc-b1,.mc-b2,.mc-script,.mc-quote,.cv-agb,.au-av,svg,.pd-fi,.cv-tic,[class*="-ic"],.sig,.mx,.stn-bang,#cal-pop,#toast,.toast';
    document.querySelectorAll(sel + ' *').forEach(e => { if (!e.offsetParent || e.closest(skip) || (sel === 'body' && e.closest('#cal-modal'))) return; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) return; const f = getComputedStyle(e).fontSize; out[f] = (out[f] || 0) + 1 }); return out; }, sel);
  const dash = await sizes('body');
  await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('cal'); calGo(k, 'week'); }, k);
  const cal = await sizes('#cal-modal');
  await p.evaluate(() => calSec('rpt')); const rep = await sizes('#cal-modal');
  await p.evaluate(() => calSec('proj')); const proj = await sizes('#cal-modal');
  const allowed = new Set(['12px', '15px']), bad = o => Object.keys(o).filter(f => !allowed.has(f)).map(f => f + '×' + o[f]);
  ok(!bad(cal).length && !bad(rep).length && !bad(proj).length && cal['12px'] && cal['15px'], 'calendar, reports and projects use two text sizes: 15 px for every header / sub-header and 12 px for all body text ' + JSON.stringify({ cal, rep, proj }));
  ok(bad(dash).length === 0, 'the main page uses the same two sizes (logo and icons aside) ' + JSON.stringify(dash));
  r0 = await p.evaluate(() => { const h = document.querySelector('#cal-modal .cv-ttl h1'), t = document.querySelector('#cal-modal .pj-tabs button, #cal-modal .rp-tabs button'); return { h1: getComputedStyle(h).fontSize, root: getComputedStyle(document.documentElement).getPropertyValue('--fs').trim(), hd: getComputedStyle(document.documentElement).getPropertyValue('--fhd').trim() }; });
  ok(r0.h1 === '15px' && r0.root === '12px' && r0.hd === '15px', 'the text sizes follow the theme\'s text-size setting (--fs 12 px, --fhd 15 px at 100 %) ' + JSON.stringify(r0));
  await p.screenshot({ path: SH + '/d7c_projects.png' });
  // ---------- data: a project with work at risk ----------
  let r = await p.evaluate(k => { const A = n => calAddK(k, n); CAL.length = 0;
    CAL.push({ id: 'p1', proj: true, typ: 'event', kind: 'meeting', title: 'Ops Transformation', ptype: 'Operations', dk: A(-20), dk2: A(60), s: calMs(A(-20), '00:00'), allDay: true, scope: 'people', people: ['Jeff Bote'], who: 'Jeff Bote', pm: 'Jeff Bote', by: 'Jeff Bote', team: ['Karen Sabile', 'Mark Reyes'],
      ms: [{ id: 'm1', t: 'Assessment', d0: A(-20), d: A(-1), who: ['Karen Sabile'] }, { id: 'm2', t: 'Rollout', d0: A(0), d: A(40), who: ['Mark Reyes'] }],
      subs: [{ id: 's1', m: 'm1', t: 'Overdue task', d: A(-6), d2: A(-2), who: ['Jeff Bote'], kids: [] }, { id: 's2', m: 'm2', t: 'Due tomorrow, not started', d: A(-1), d2: A(1), who: ['Jeff Bote'], kids: [] },
        { id: 's3', m: 'm2', t: 'Far away task', d: A(5), d2: A(15), who: ['Jeff Bote'], kids: [] }, { id: 's4', m: 'm2', t: 'Karen overdue', d: A(-6), d2: A(-3), who: ['Karen Sabile'], kids: [] }, { id: 's5', m: 'm2', t: 'Done long ago', d: A(-9), d2: A(-8), who: ['Jeff Bote'], done: true, kids: [] }], rm: [], inCal: true, active: true, ts: 1 });
    return { jeff: pjRisk('Jeff Bote').map(x => x.r.o.t + ' — ' + x.why), karen: pjRisk('Karen Sabile').map(x => x.r.o.t) }; }, k);
  ok(JSON.stringify(r.jeff.map(x => x.split(' — ')[0]).sort()) === JSON.stringify(['Assessment', 'Due tomorrow, not started', 'Overdue task', 'Rollout'].sort()) && JSON.stringify(r.karen.sort()) === JSON.stringify(['Assessment', 'Karen overdue']),
    'at risk of delay: overdue tasks, tasks due within 2 days that are behind, and milestones past their date or with an overdue task — each owner gets their own (the project owner also every milestone) ' + JSON.stringify(r));
  // ---------- the reminder pops up once, until acknowledged ----------
  r = await p.evaluate(() => { calClose && calClose(); CPREF.app = true; CAL_ACK.forEach(x => { if (String(x).startsWith('risk')) CAL_ACK.delete(x) }); CALQ.length = 0; CAL_OPENPOP = null; calTick(); const pop = document.getElementById('cal-pop'), vis = pop && !pop.classList.contains('hidden'), txt = vis ? pop.innerText : '';
    return { vis, head: /AT RISK OF DELAY/.test(txt), n: (txt.match(/(Task|Subtask|Milestone): /g) || []).length, karen: /Karen overdue/.test(txt) }; });
  ok(r.vis && r.head && r.n === 4 && !r.karen, 'a reminder pops up listing the person\'s project work at risk of delay ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d7c_risk.png' });
  r = await p.evaluate(() => { calPopAck(); calTick(); const pop = document.getElementById('cal-pop'); return { again: !!(pop && !pop.classList.contains('hidden')), acked: pjRisk('Jeff Bote').every(x => CAL_ACK.has(x.key)) }; });
  ok(!r.again && r.acked, '"Got it" acknowledges them: no repeat today ' + JSON.stringify(r));
  r = await p.evaluate(() => { pjRisk('Jeff Bote').forEach(x => CAL_ACK.delete(x.key)); CALQ.length = 0; CAL_OPENPOP = null; calTick(); const btn = document.querySelector('#cal-pop button.w-full'); btn.click(); return { sec: CV.sec, page: PJ.page, id: PJ.id, open: !document.getElementById('cal-modal').classList.contains('hidden') }; });
  ok(r.sec === 'proj' && r.page === 'detail' && r.id === 'p1' && r.open, 'clicking an item in the reminder opens its project (and the item) ' + JSON.stringify(r));
  await p.evaluate(() => { try { mdClose() } catch (e) {} });
  // ---------- KPI tiles and the WBS chart open their details ----------
  r = await p.evaluate(() => { calSec('rpt'); RP.tab = 'ta'; calDraw(false); const t = [...document.querySelectorAll('#cal-modal .rp-kpi.rp-hit')].find(x => /Overdue Tasks/.test(x.textContent)); t.click(); const dd = document.getElementById('rp-dd'); const out = { tiles: document.querySelectorAll('#cal-modal .rp-kpi.rp-hit').length, head: dd.querySelector('.rp-ddh b').textContent, items: [...dd.querySelectorAll('.rp-ddr b')].map(x => x.textContent) }; rpDDClose(); return out; });
  ok(r.tiles === 5 && r.head === 'Overdue tasks' && r.items.includes('Overdue task') && r.items.includes('Karen overdue'), 'the report KPI tiles open the list of what they count ' + JSON.stringify(r));
  r = await p.evaluate(() => { calPjOpen('p1'); PJ.dtab = 'wbs'; calDraw(false); const seg = document.querySelector('#cal-modal .pd-don circle.rp-hit'), row = [...document.querySelectorAll('#cal-modal .pd-dl .rp-hit')].find(x => /Completed/.test(x.textContent)); row.click(); const dd = document.getElementById('rp-dd'), items = [...dd.querySelectorAll('.rp-ddr b')].map(x => x.textContent); rpDDClose(); return { seg: !!seg, items }; });
  ok(r.seg && JSON.stringify(r.items) === '["Done long ago"]', 'the project\'s WBS Progress chart opens the work items behind each part ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
let r0;
