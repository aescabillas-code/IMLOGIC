// Dec 14: a seasonal theme for every month (Philippine celebrations); every Christmas piece has its seasonal version;
// New Year: 10-second countdown from 23:59:50 on Dec 31, fireworks, "Welcome <year>" pop-up, Baby New Year's Resolution List.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  await p.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    STAFF = [{ name: 'Karen Sabile', role: 'Incident Manager', start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' }, { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').style.display = 'none'; try { hideWelcome(true) } catch (e) {} WEL.open = false; render(); });
  // which theme shows when
  let r = await p.evaluate(() => { const at = (m, d) => unwall(new Date(2027, m - 1, d, 12, 0, 0)), k = (m, d) => (seasonNow(at(m, d)) || { kind: null }).kind;
    const dates = [[12, 31], [1, 3], [1, 20], [2, 14], [3, 8], [4, 15], [5, 20], [6, 12], [7, 10], [8, 19], [9, 15], [10, 31], [11, 20], [12, 25]];
    SSN = { kind: 'christmas', from: '11-01', to: '12-31', snow: true, sleigh: true, tree: true, santa: true, lights: true, naughty: true, ny: true };
    const saved = dates.map(([m, d]) => k(m, d)); SSN.monthly = false; const off = [k(2, 14), k(12, 31), k(11, 20)]; SSN = { kind: 'monthly', ny: false }; const mo = [k(1, 3), k(2, 14), k(11, 20)]; SSN = { kind: 'none' }; const none = k(2, 14);
    SSN = { kind: 'christmas', from: '12-01', to: '12-31', ny: true }; const custom = [k(11, 20), k(12, 2)]; return { saved, off, mo, none, custom }; });
  ok(r.saved.join() === 'newyear,newyear,sinulog,valentine,womens,summer,flores,pride,tagulan,wika,ber,halloween,christmas,christmas', 'a theme for every month: New Year, Sinulog, Valentine’s, Women’s Month, Summer, Flores de Mayo, Pride, Tag-ulan, Buwan ng Wika, -Ber months, Halloween, Christmas ' + r.saved.join());
  ok(r.off.join() === ',newyear,christmas' && r.mo.join() === ',valentine,christmas' && r.none === null, '"Then a theme for every month" can be switched off; "Every month" works on its own; Off is off ' + JSON.stringify(r));
  ok(r.custom.join() === ',christmas', 'Christmas with its own dates is not shown outside them by the monthly themes ' + JSON.stringify(r.custom));
  // Christmas is unchanged
  r = await p.evaluate(() => { SSN = { kind: 'christmas', from: '01-01', to: '12-31', snow: true, sleigh: true, tree: true, santa: true, lights: true, naughty: true, ny: true }; SSN_SIG = ''; applySeason();
    return { m: MASC() === SANTA_SVG, e: elfSvg('sit').includes('ssg-green'), s: spSack() === SACK_SVG, t: spTraveler() === SLEIGH_SVG, v: spVines('christmas')[0] === VINE_H, list: nlList(), idle: NAUGHTY_MSG.includes(spIdle()), ann: spAnn() }; });
  ok(r.m && r.e && r.s && r.t && r.v && /^📜 Naughty List/.test(r.list) && r.idle && r.ann === '🎄 HO HO HO', 'Christmas keeps Santa, the elves, the sacks, the sleigh, the poinsettias and the Naughty List exactly as before');
  // February: hearts and Cupid; Cupid calls out the due reminders on the Due tile
  r = await p.evaluate(async () => { SSN = { kind: 'valentine', from: '01-01', to: '12-31', snow: true, sleigh: true, tree: true, santa: true, lights: true, naughty: true }; SSN_SIG = ''; naughtyGone(); NL = new Map(); NAUGHTY_SEEN = 0; applySeason();
    SIM_USER = 'Karen Sabile'; openAdd(); taskPickGo('im'); document.getElementById('add-id').value = '5001110091'; document.getElementById('add-recv').value = toLI(simNow().getTime() - 60000); addCase(); try { hide('asg-pop') } catch (e) {} SIM_USER = 'Jeff Bote'; const c0 = getCase('5001110091'); c0.items[0].rem = { at: Date.now() - 60000, done: false }; render();
    await new Promise(z => setTimeout(z, 2700)); const ov = document.getElementById('ssn-naughty'), strip = document.getElementById('ssn-nbstrip');
    return { cls: document.body.className, fx: [...document.querySelectorAll('#ssn-fx span')].slice(0, 3).map(x => x.textContent), cupid: !!(ov && ov.querySelector('.sp-valentine')), bubble: ((ov && ov.querySelector('.nb')) || strip || {}).textContent, lights: document.querySelectorAll('.ssn-fairy').length, corner: !!document.querySelector('#ssn-xmas.k-valentine .sp-art'), hat: getComputedStyle(document.querySelector('.brand-mark'), ':after').backgroundImage.length > 100 }; });
  ok(/ssn-valentine/.test(r.cls) && r.fx.join('').replace(/[♥♡]/g, '') === '' && r.lights > 3 && r.corner && r.hat, 'February is full of hearts: falling hearts, heart lights, Cupid’s corner, a heart on the logo ' + JSON.stringify(r.fx));
  ok(r.cupid && /Cupid here! Karen Sabile 1x, you have been added to my Broken Hearts List/.test(r.bubble), 'Cupid sits on the Due Reminders tile and reminds the owners of their due reminders ' + r.bubble);
  await p.screenshot({ path: SH + '/d14_valentine.png' });
  r = await p.evaluate(() => { const c = CASES.find(x => x.id === '5001110091'); c.items[0].rem.done = true; render(); naughtyTick(); const ov = document.getElementById('ssn-naughty'); return ((ov && ov.querySelector('.nb')) || document.getElementById('ssn-nbstrip') || {}).textContent; });
  ok(/off the Broken Hearts List — all due reminders cleared, everyone is on the Sweethearts List/.test(r), 'when the reminders are cleared Cupid moves them to the Sweethearts List ' + r);
  // the other Christmas pieces in February: helpers in the case window, the traveller, announcements, login vines
  r = await p.evaluate(async () => { openCaseModal('5001110091'); await new Promise(z => setTimeout(z, 300)); caseDeco(); const sit = document.querySelector('#elf-sit svg'), drag = document.querySelector('#elf-drag');
    const out = { sit: !!(sit && sit.classList.contains('sp-h')), drag: !!(drag && drag.querySelector('.ed-sack svg') && drag.innerHTML.includes('M')), write: !!document.querySelector('.elf-write .sp-h') };
    try { closeModal('case-modal') } catch (e) { hide('case-modal') } runSleigh(); out.trav = !!document.querySelector('#ssn-sleigh .sp-valentine, #ssn-sleigh svg') && document.querySelector('#ssn-sleigh').innerHTML.includes('sl-elf');   /* Dec 16: Cupid leads a parade */
    out.ann = santaOn() && MASC().includes('sp-valentine') && spAnn() === '💘 FROM CUPID WITH LOVE'; lpXmas(true); const lp = document.querySelector('#landing .lp-xmas'); out.lp = lp && lp.dataset.k; const before = lp && lp.querySelector('.vb.t').style.backgroundImage; out.lpHeart = before && decodeURIComponent(before).includes('C'); return out; });
  ok(r.sit && r.write && r.drag, 'the case window has Cupid helpers instead of elves (sitting, writing, dragging heart boxes) ' + JSON.stringify(r));
  ok(r.trav && r.ann && r.lp === 'valentine', 'Cupid flies over the cases table, pops out in announcements, and the login page has heart vines ' + JSON.stringify(r));
  // New Year: Baby New Year with the New Year's Resolution List
  r = await p.evaluate(() => { try { localStorage.removeItem('pat_nl_cleared') } catch (e) {} SSN = { kind: 'newyear', from: '01-01', to: '12-31', snow: true, sleigh: true, tree: true, santa: true, lights: true, naughty: true, fireworks: false, flash: false, confetti: true }; SSN_SIG = ''; applySeason(); NL = new Map([['Karen Sabile', 2]]);
    return { m: MASC().includes('sp-newyear'), list: nlList(), join: nlJoinMsg(['Karen Sabile'], NL), trav: spTraveler().includes('sp-flame'), lp: (lpXmas(true), document.querySelector('#landing .lp-xmas').dataset.k) }; });
  ok(r.m && /^📝 New Year’s Resolution List: Karen Sabile 2x/.test(r.list) && /Happy New Year! Karen Sabile 2x, you have been added to my New Year’s Resolution List/.test(r.join) && r.trav && r.lp === 'newyear', 'New Year: Baby New Year replaces Santa and keeps the New Year’s Resolution List; his rocket crosses the table ' + r.join);
  // the countdown at 23:59:50 on Dec 31, then fireworks and Welcome <year>
  r = await p.evaluate(() => { SSN = { kind: 'christmas', from: '11-01', to: '12-31', snow: true, sleigh: true, tree: true, santa: true, lights: true, naughty: true, ny: true }; SSN_SIG = ''; nycClose();
    const ny = unwall(new Date(2027, 0, 1, 0, 0, 0)); SIM_OFFSET = ny - 12000 - Date.now(); return { before: !!document.getElementById('ssn-nyc'), y: nyYear() }; });
  ok(!r.before && r.y === 2027, 'nothing shows before 23:59:50');
  await p.waitForTimeout(2600);
  r = await p.evaluate(() => { const o = document.getElementById('ssn-nyc'), n = document.getElementById('nyc-n'); return { on: !!o, n: n && n.textContent, fs: n && parseFloat(getComputedStyle(n).fontSize), k: o && o.querySelector('.nyc-k').textContent }; });
  ok(r.on && (r.n === '10' || r.n === '9') && r.fs > 100 && /Countdown to 2027/.test(r.k), 'at 23:59:50 a big countdown from 10 fills the screen ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d14_countdown.png' });
  const seen = new Set(); for (let i = 0; i < 22; i++) { const t = await p.evaluate(() => (document.getElementById('nyc-n') || {}).textContent || ''); if (t) seen.add(t); await p.waitForTimeout(450); }
  r = await p.evaluate(() => { const w = document.getElementById('ssn-ny27'); return { gone: !document.getElementById('ssn-nyc'), w: w && w.innerText.replace(/\s+/g, ' '), done: window.__nycDone, fw: !!document.getElementById('ssn-fw') }; });
  ok([...seen].includes('5') && [...seen].includes('1') && seen.size >= 8, 'it counts down 10 … 1 ' + [...seen].join(','));
  ok(r.gone && /Happy New Year!/.test(r.w) && /Welcome 2027!/.test(r.w) && r.done === 2027 && r.fw, 'then fireworks and the "Welcome 2027!" pop-up ' + JSON.stringify(r));
  await p.waitForTimeout(800); await p.screenshot({ path: SH + '/d14_welcome.png' });
  r = await p.evaluate(() => { document.querySelector('#ssn-ny27 button').click(); SIM_OFFSET = 0; return !document.getElementById('ssn-ny27'); });
  ok(r, '"Cheers!" closes the pop-up');
  // settings
  r = await p.evaluate(() => { openSettings(); setTabTo('theme'); const t = document.getElementById('set-body').innerText, opts = [...document.querySelectorAll('#set-body select option')].map(o => o.textContent); const out = { every: opts.includes('📅 Every month (Philippine celebrations)'), flores: opts.includes('🌸 Flores de Mayo'), pride: opts.includes('🏳️‍🌈 Pride Month'), monthlyCk: /Then a theme for every month/.test(t), prev: /Preview the New Year countdown/.test(t) }; ssnKind('monthly'); out.mo = /January: New Year, then Sinulog/.test(document.getElementById('set-body').innerText); ssnKind('flores'); out.fl = /Reyna Elena with the Wilted Flowers List/.test(document.getElementById('set-body').innerText); SSN_DRAFT = null; hide('settings'); return out; });
  ok(r.every && r.flores && r.pride && r.monthlyCk && r.prev && r.mo && r.fl, 'Settings: every season can be picked, "Every month" option, "Then a theme for every month" option, a countdown preview ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
