// Dec 6 (g), live with a slow server (DELAY=2.5): the login page shows at once (it no longer waits for the server's first
// answer), and the app catches up when the answer arrives.
// Run: DELAY=2.5 python3 tests/live_host.py . 8765 & node tests/live_slow_start.js 8765
const { chromium } = require('playwright'); const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const url = 'http://127.0.0.1:' + (process.argv[2] || 8765) + '/'; const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript(() => { if (!/\/app/.test(location.pathname)) return; const T = window.__T = {}; const mk = k => { if (!T[k]) T[k] = Math.round(performance.now()); };
    addEventListener('message', e => { if (e.data && e.data.type === 'streamlit:render') mk('server'); });
    const iv = setInterval(() => { try { const L = document.getElementById('landing'); if (L && L.classList.contains('lp-ready')) mk('landing'); if (typeof DBON !== 'undefined' && DBON) mk('db'); if (T.landing && T.db) clearInterval(iv); } catch (e) {} }, 10); });
  for (const visit of ['first visit', 'second visit']) {
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
    await p.goto(url); await sleep(9000);
    const f = p.frames().find(x => x.url().includes('/app'));
    const T = await f.evaluate(() => window.__T);
    ok(T.landing > 0 && T.landing < 1700, visit + ': the login page shows in ' + T.landing + ' ms, although the server answers only after ' + T.server + ' ms');
    ok(T.db > 0 && (visit === 'first visit' || T.db < 1000), visit + (visit === 'first visit' ? ': the app connects to the server (' : ': the app starts at once from the copy kept by this browser, then the server catches up (') + T.db + ' ms)');
    ok(!errs.length, visit + ': no browser errors ' + errs.join('|'));
    await p.close();
  }
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
