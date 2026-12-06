// Live check (Dec 6 e): when the app opens, the login page shows the current login picture straight away. Neither the built-in
// face placeholders nor the picture kept from an earlier visit (the browser's copy) are shown first.
// Usage: python tests/live_host.py . 8765 & node tests/live_login_fresh.js 8765
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = 'http://127.0.0.1:' + process.argv[2] + '/';
  const b = await chromium.launch();
  let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
  // records, every frame from the very start, what the login page shows
  const SAMPLER = () => { if (!/\/app/.test(location.pathname)) return; window.__lpLog = []; const t0 = performance.now(); const tick = () => { try { const L = document.getElementById('landing'), st = L && L.querySelector('.stage'), im = document.getElementById('landing-img'); if (L && st && im) { const vis = getComputedStyle(L).display !== 'none' && getComputedStyle(st).visibility !== 'hidden'; window.__lpLog.push({ t: Math.round(performance.now() - t0), on: L.classList.contains('on'), vis, custom: L.classList.contains('custom'), src: (im.getAttribute('src') || '').slice(0, 120) }); } } catch (e) {} if (performance.now() - t0 < 6000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  const open = async ctx => { const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto(url); await sleep(4000); const f = p.frames().find(x => x.url().includes('/app')); return { p, f, errs }; };
  const mctx = await b.newContext({ viewport: { width: 1366, height: 900 } }), M = await open(mctx);
  await M.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} });
  const setPic = (X, color) => X.f.evaluate(async color => { const c = document.createElement('canvas'); c.width = 800; c.height = 450; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 800, 450); g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.fillText(color, 260, 240); const u = c.toDataURL('image/jpeg', .8);
    const land = { web: { w: 800, h: 450, url: u }, faces: [{ id: 'f1', g: [200, 225, 120, 120] }, { id: 'f2', g: [600, 225, 120, 120], name: 'Jeff Bote' }], ts: Date.now() };
    await dbq.doc('config/landing').set({ land, sland: null, by: 'Jeff Bote', ts: land.ts }); return u.slice(0, 120); }, color);
  const v1 = await setPic(M, '#c2410c'); await sleep(800);
  const cctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); await cctx.addInitScript(SAMPLER);
  let C = await open(cctx);
  let log = await C.f.evaluate(() => window.__lpLog);
  let shown = log.filter(x => x.on && x.vis);
  check('first visit: the login page never shows the built-in face picture; the first picture shown is the current one', shown.length > 0 && shown.every(x => x.custom && x.src === v1), { frames: log.length, firstShown: shown[0] && shown[0].t, bad: shown.filter(x => !(x.custom && x.src === v1)).slice(0, 2) });
  check('…and it shows quickly (under 3 s)', shown.length > 0 && shown[0].t < 3000, shown[0] && shown[0].t);
  // the manager changes the picture; this browser still has the old one kept from its last visit
  const v2 = await setPic(M, '#1d4ed8'); await sleep(800);
  const kept = await C.f.evaluate(() => (JSON.parse(localStorage.getItem('pat_land') || 'null') || { web: {} }).web.url.slice(0, 120));
  await C.p.close(); C = await open(cctx);
  log = await C.f.evaluate(() => window.__lpLog); shown = log.filter(x => x.on && x.vis);
  check('next visit after the picture changed: the old copy kept by this browser is never shown; the new picture is', kept === v1 && shown.length > 0 && shown.every(x => x.custom && x.src === v2), { kept: kept === v1, frames: log.length, firstShown: shown[0] && shown[0].t, bad: shown.filter(x => x.src !== v2).slice(0, 2).map(x => ({ t: x.t, old: x.src === v1, builtin: /landing-img/.test(x.src) })) });
  // back to the built-in picture: it shows (with its faces)
  await M.f.evaluate(async () => { await dbq.doc('config/landing').set({ land: null, sland: null, by: 'Jeff Bote', ts: Date.now() }); }); await sleep(800);
  await C.p.close(); C = await open(cctx);
  log = await C.f.evaluate(() => window.__lpLog); shown = log.filter(x => x.on && x.vis);
  const faces = await C.f.evaluate(() => document.querySelectorAll('#l-hs .hs').length);
  check('with the built-in picture in use, it shows (with its faces) once the current setting is known', shown.length > 0 && shown.every(x => !x.custom && /landing-img\.webp|data:image\/webp/.test(x.src)) && faces === 15, { firstShown: shown[0] && shown[0].t, faces, bad: shown.filter(x => x.custom).length });
  // Dec 6 (f): a layout saved on the earlier built-in (placeholder) picture: its old face areas are not used
  await M.f.evaluate(async () => { await dbq.doc('config/landing').set({ land: { web: { builtin: 'w', w: 1672, h: 941 }, mob: { builtin: 'm', w: 937, h: 1678 }, faces: [{ id: 's1', g: [115, 465, 110, 140], m: [55, 915, 85, 100], name: '' }, { id: 'j2', g: [730, 440, 140, 170], m: null, name: 'Jeff Bote' }], ts: Date.now() }, sland: null, by: 'Jeff Bote', ts: Date.now() }); }); await sleep(800);
  await C.p.close(); C = await open(cctx);
  const old = await C.f.evaluate(() => ({ ids: SEAT_IDS.join(), w: LPD.w, faces: document.querySelectorAll('#l-hs .hs').length, local: localStorage.getItem('pat_land') }));
  check('a layout saved on the earlier placeholder picture is not used: the new picture shows with its 15 faces', old.ids === 'f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13,f14,f15' && old.w === 1670 && old.faces === 15 && !old.local, old);
  check('no browser errors', !M.errs.length && !C.errs.length, M.errs.concat(C.errs));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
