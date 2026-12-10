// Dec 7 (d): the calendar on a phone, and the app header on a phone (the calendar / gear buttons not covered by the app name).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
const ov = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
(async () => {
  const b = await chromium.launch();
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const p = await b.newPage({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route(/^https?:/, r => r.abort());
    await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
    const tag = vp.width + 'px';
    let r = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '17:00', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
      STAFF = [ag('Karen Sabile')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote';
      document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {} try { render() } catch (e) {}
      const R = e => { if (!e || !e.offsetParent) return null; const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom } }, h = document.querySelector('header');
      const name = R(h.querySelector('.brand-pat')), btns = [...h.querySelectorAll('button,#me-btn')].filter(e => e.offsetParent).map(e => ({ id: e.id || e.title || e.className.toString().slice(0, 12), r: R(e) }));
      return { name, btns, sw: document.documentElement.scrollWidth, w: innerWidth }; });
    const hit = r.btns.filter(x => ov(r.name, x.r)), out = r.btns.filter(x => x.r.r > r.w + 1);
    ok(!hit.length && !out.length && r.btns.length >= 4 && r.sw <= r.w, `${tag}: the header's calendar, settings, name and log-out buttons are not covered by the app name and fit the screen ` + JSON.stringify({ hit, out, n: r.btns.length }));
    await p.screenshot({ path: SH + `/d7d_home_${vp.width}.png`, clip: { x: 0, y: 0, width: vp.width, height: 140 } });
    r = await p.evaluate(() => { calOpen(calTodayK(), 'Jeff Bote'); calSec('cal'); calGo(calTodayK(), 'week'); const M = document.getElementById('cal-modal'), R = e => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width } };
      const side = R(M.querySelector('.mc-side')), nav = [...M.querySelectorAll('.mc-nav button')].map(e => e.textContent.trim()), top = [...M.querySelectorAll('.mc-top > *')].filter(e => e.offsetWidth).map(R), body = M.querySelector('.cv-body'), g = M.querySelector('.cv-g'), mw = M.querySelector('.mc-mainw');
      const right = M.querySelector('.mc-right'); return { side, nav, topOut: top.filter(x => x.r > innerWidth + 1).length, gridW: Math.round(g.getBoundingClientRect().width), bodyW: Math.round(body.clientWidth), scrollX: body.scrollWidth > body.clientWidth, right: !!right && getComputedStyle(right).display !== 'none' && right.offsetHeight > 0, mainScroll: mw.scrollHeight > mw.clientHeight, pageW: document.querySelector('#cal-modal .mc-wrap').scrollWidth, w: innerWidth, h: innerHeight, fs: getComputedStyle(M.querySelector('.cv-gh b')).fontSize }; });
    ok(r.side.t >= r.h - 90 && r.side.w >= r.w - 2 && JSON.stringify(r.nav) === '["Calendar","Projects","Workload","Reports","Settings"]', `${tag}: the calendar's sections are in a bar at the bottom of the screen ` + JSON.stringify({ side: r.side, nav: r.nav }));
    ok(!r.topOut && r.pageW <= r.w && r.scrollX && r.gridW > r.bodyW && r.right && r.mainScroll, `${tag}: the header fits, Weekly scrolls sideways inside its box, Focus for Today / Upcoming come under the calendar, and the page scrolls ` + JSON.stringify(r));
    await p.screenshot({ path: SH + `/d7d_week_${vp.width}.png` });
    r = await p.evaluate(() => { const o = {}; for (const [k, f] of [['month', () => calGo(calTodayK(), 'month')], ['day', () => calGo(calTodayK(), 'day')], ['agenda', () => calGo(calTodayK(), 'agenda')], ['proj', () => calSec('proj')], ['rpt', () => calSec('rpt')], ['set', () => calSec('set')]]) { f(); o[k] = document.querySelector('#cal-modal .mc-wrap').scrollWidth <= innerWidth } return o; });
    ok(Object.values(r).every(Boolean), `${tag}: Monthly, Daily, Agenda, Projects, Reports and Settings fit the phone's width (no page sideways scroll) ` + JSON.stringify(r));
    r = await p.evaluate(() => { calSec('rpt'); const k = [...document.querySelectorAll('#cal-modal .rp-kpi')].map(e => Math.round(e.getBoundingClientRect().width)); calSec('proj'); pjNew(); const f = document.querySelector('#pj-wiz .pw-ft'), out = [...f.querySelectorAll('button')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length; pwClose(); return { k: k.slice(0, 2), out }; });
    ok(r.k[0] > 120 && !r.out, `${tag}: report tiles are two to a row and the Create Project buttons fit ` + JSON.stringify(r));
    ok(!errs.length, `${tag}: no page errors ` + JSON.stringify(errs.slice(0, 3)));
    await p.close();
  }
  { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.route(/^https?:/, r => r.abort()); await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2000);
    const r = await p.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); document.getElementById('landing').classList.remove('on'); calOpen(calTodayK(), 'Jeff Bote'); calSec('cal'); const s = document.querySelector('#cal-modal .mc-side').getBoundingClientRect(); return { w: Math.round(s.width), left: Math.round(s.left), zoom: getComputedStyle(document.querySelector('#cal-modal .mc-wrap')).zoom }; });
    ok(r.left < 10 && r.w > 150 && r.zoom === '0.8', 'the desktop layout is unchanged (side bar on the left) ' + JSON.stringify(r)); await p.close(); }
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
