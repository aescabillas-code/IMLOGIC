// Dec 10 (b): Workload dashboard in the calendar (side menu ▸ Workload): KPIs, trend, insights, weekly / monthly team table,
// distribution, hours by member, summary; every chart opens the person's calendar or the list behind it.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '16:00', days: [0, 1, 1, 1, 1, 1, 0], status: 'available' });
    STAFF = [ag('Arianne Escabillas'), ag('Trevor Lawrence'), ag('Julia Ramos'), ag('Carlos Mendez'), ag('Michelle Torres')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {}
    const tk = calTodayK(), mon = wldMon(tk); calOpen(tk, 'Jeff Bote'); CAL.length = 0; let n = 0;
    const T = (who, d, a, h, kind) => { const dk = calAddK(mon, d), s = calMs(dk, a); CAL.push({ id: 'w' + (++n), typ: kind === 'meeting' ? 'event' : 'task', kind: kind || 'task', title: (kind || 'task') + ' ' + n + ' ' + who.split(' ')[0], dk, s, e: s + h * 36e5, scope: 'people', people: [who], who, by: 'Jeff Bote', ts: 1 }); };
    // Arianne: 8+8+8+6+2 = 32 h; Trevor 6+6+8+6+2 = 28; Julia 4+6+4+4+2 = 20; Carlos 4+4+6+2+2 = 18; Michelle 2+4+4+4+2 = 16
    [[8, 8, 8, 6, 2], [6, 6, 8, 6, 2], [4, 6, 4, 4, 2], [4, 4, 6, 2, 2], [2, 4, 4, 4, 2]].forEach((L, i) => L.forEach((h, d) => { const w = STAFF[i].name; let t = 8; for (let r = h; r > 0; r -= 2) { T(w, d, String(t).padStart(2, '0') + ':00', Math.min(2, r), r === h && d === 1 ? 'meeting' : 'task'); t += 2; } }));
    // not workload: a reminder, an OT filing, an item shared with everyone, an all-day event on an OFF day
    CAL.push({ id: 'x1', typ: 'task', kind: 'reminder', title: 'Reminder', dk: mon, s: calMs(mon, '09:00'), scope: 'people', people: ['Julia Ramos'], who: 'Julia Ramos', by: 'Jeff Bote', ts: 1 });
    CAL.push({ id: 'x2', typ: 'event', kind: 'other', title: 'Holiday notice', dk: mon, s: calMs(mon, '00:00'), allDay: true, scope: 'all', by: 'Jeff Bote', ts: 1 });
    return tk; });
  await p.evaluate(() => { calSec('wl'); });
  let r = await p.evaluate(() => { const m = document.getElementById('cal-modal'), nav = [...m.querySelectorAll('.mc-nav button')].map(b => b.innerText.trim());
    return { nav, on: m.querySelector('.mc-nav button.on').innerText.trim(), ttl: m.querySelector('.wk-hd h2').innerText, cards: [...m.querySelectorAll('.wk-card>.wk-chd h3')].map(h => h.innerText), kpi: [...m.querySelectorAll('.wk-kpi')].map(x => x.innerText.replace(/\s+/g, ' ')) }; });
  ok(r.nav.join() === 'Calendar,Projects,Workload,Reports,Settings' && r.on === 'Workload', 'Workload is in the calendar menu between Projects and Reports ' + r.nav.join());
  ok(r.ttl === 'Team Schedule & Workload Dashboard' && r.cards.join('|') === 'Workload Trend (Total Hours)|Workload Insights|Team Schedule & Workload (Weekly View)|Workload Distribution|Workload by Team Member (Total Hours)|Workload Summary', 'the page has the same sections as the picture ' + r.cards.join(' | '));
  r = await p.evaluate(() => { wldRgQ('w'); const m = document.getElementById('cal-modal'); return { kpi: [...m.querySelectorAll('.wk-kpi')].map(x => x.innerText.replace(/\s+/g, ' ')), rows: [...m.querySelectorAll('.wk-t tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\s+/g, ' ').trim())), head: [...m.querySelectorAll('.wk-t thead th')].map(t => t.innerText.replace(/\s+/g, ' ')), ins: m.querySelector('.wk-ins').innerText.replace(/\s+/g, ' '), trend: [...m.querySelectorAll('.wk-tr text.v')].map(t => t.textContent), sum: m.querySelector('.wk-st').innerText.replace(/\s+/g, ' '), dist: m.querySelector('.wk-db').innerText.replace(/\s+/g, ' '), bm: [...m.querySelectorAll('.wk-bm button')].map(b => b.innerText.replace(/\s+/g, ' ')) }; });
  const row = n => r.rows.find(x => x[0].includes(n)) || [];
  ok(/Total Team Members 8/.test(r.kpi[0]) && /Total Scheduled Work 57 Tasks \/ Activities/.test(r.kpi[1]) && /Peak Workload 30\.0 hrs \(Heaviest Day/.test(r.kpi[3]) && /Lowest Workload 10\.0 hrs \(Lightest Day/.test(r.kpi[4]), 'KPIs: team members, scheduled work (tasks / activities), average, peak and lowest day ' + JSON.stringify(r.kpi));
  ok(/Average Workload 14\.3 hrs \/ person \/ week/.test(r.kpi[2]), 'average workload is hours per person per week (114 h / 8 people incl. the 3 managers / 1 week) ' + r.kpi[2]);
  ok(r.head.slice(0, 3).join() === 'Team Member,Total Hours,Workload' && r.head.length === 8 && /^Mon/.test(r.head[3]) && /^Fri/.test(r.head[7]), 'the weekly table has Team Member, Total Hours, Workload, then Mon–Fri (no weekend shifts or work) ' + r.head.join(' | '));
  ok(row('Arianne').slice(1).join('|') === '32.0 h|Medium|8.0 h (4 tasks)|8.0 h (4 tasks)|8.0 h (4 tasks)|6.0 h (3 tasks)|2.0 h (1 task)' && row('Michelle')[1] === '16.0 h' && row('Trevor')[2] === 'Medium' && row('Julia')[2] === 'Light' && row('Michelle')[2] === 'Light', 'each member: total hours, level against scheduled hours (40 h: 32 h = 80% Medium, 20 h = 50% Light) and hours (tasks) per day ' + JSON.stringify([row('Arianne'), row('Julia'), row('Michelle')]));
  ok(r.rows[0][0].includes('Arianne') && r.rows[1][0].includes('Trevor'), 'members are listed busiest first');
  ok(JSON.stringify(r.trend) === JSON.stringify(['24.0 h', '28.0 h', '30.0 h', '22.0 h', '10.0 h']) && /Heaviest Day .*30\.0 hours/.test(r.ins) && /Lightest Day .*10\.0 hours/.test(r.ins) && /Workload Balance Uneven \(Variance: 20\.0 h\)/.test(r.ins), 'trend bars per day with the heaviest and lightest day and the balance ' + JSON.stringify(r.trend) + ' ' + r.ins);
  ok(/Total Scheduled Hours 114\.0 h/.test(r.sum) && /Highest Individual Workload 32\.0 h \(Arianne E\.\)/.test(r.sum) && /Lowest Individual Workload 0\.0 h \(Maricar C\.\)/.test(r.sum), 'summary: total, average per member, highest and lowest ' + r.sum);
  ok(r.bm[0] === 'Arianne E. 32.0 h' && r.bm.length === 8, 'workload by team member, busiest first ' + JSON.stringify(r.bm));
  await p.screenshot({ path: SH + '/d10b_workload.png', fullPage: false });
  await p.evaluate(() => { document.querySelector('#cal-modal .mc-scroll').scrollTop = 2000; }); await p.waitForTimeout(150);
  await p.screenshot({ path: SH + '/d10b_workload2.png' });
  // clicks
  r = await p.evaluate(() => { const cell = [...document.querySelectorAll('#cal-modal .wk-t tbody tr')].find(tr => tr.innerText.includes('Julia')).querySelectorAll('td.wk-c button')[2]; cell.click(); const m = document.getElementById('wk-dt'); const o = { open: m && m.style.display === 'block', t: m.querySelector('.wkd-hd h2').innerText, who: m.querySelector('.wkd-mh h2').innerText, tab: WDT.tab, d: WDT.d, d2: calAddK(wldMon(calTodayK()), 2) }; m.querySelector('.wkd-oc').click(); o.sec = CV.sec; o.cwho = CV.who; o.v = CV.v; o.cd = CV.d; o.closed = m.style.display !== 'block'; return o; });
  ok(r.open && r.t === 'Member Schedule Details' && r.who === 'Julia Ramos' && r.tab === 'day' && r.d === r.d2, 'clicking a day cell opens Member Schedule Details on that day (Daily View) ' + JSON.stringify(r));
  ok(r.sec === 'cal' && r.cwho === 'Julia Ramos' && r.v === 'day' && r.cd === r.d2 && r.closed, '"Open in Calendar" opens that person\'s calendar on that day');
  r = await p.evaluate(() => { calSec('wl'); const g = [...document.querySelectorAll('#cal-modal .wk-tr g.rp-hit')][2]; g.dispatchEvent(new MouseEvent('click', { bubbles: true })); const m = document.getElementById('wk-dt'); const o = { t: m.querySelector('.wkd-hd h2').innerText, cards: [...m.querySelectorAll('.wkd-ch h3')].map(h => h.innerText) }; wldDtClose(); return o; });
  ok(r.t === 'Workload Trend – Details' && /Day Insights – Wed/.test(r.cards[1]) && /\(Heaviest Day\)/.test(r.cards[1]), 'clicking a trend bar opens Workload Trend – Details for that day ' + JSON.stringify(r.cards));
  r = await p.evaluate(() => { [...document.querySelectorAll('#cal-modal .wk-bm button')][1].click(); const m = document.getElementById('wk-dt'); const o = { t: m.querySelector('.wkd-hd h2').innerText, who: m.querySelector('.wkd-mh h2').innerText, tab: WDT.tab }; wldDtClose(); return o; });
  ok(r.t === 'Member Schedule Details' && r.who === 'Trevor Lawrence' && r.tab === 'week', 'clicking a member bar opens that person\'s Member Schedule Details (week) ' + JSON.stringify(r));
  r = await p.evaluate(() => { const s = [...document.querySelectorAll('#cal-modal .wk-db button')]; s[s.length - 1].click(); const dd = document.getElementById('rp-dd'); const t = dd.innerText; rpDDClose(); document.querySelector('#cal-modal .wk-kpi.rp-hit:nth-child(4)').click(); const m = document.getElementById('wk-dt'); const t2 = m.querySelector('.wkd-hd h2').innerText + ' ' + m.querySelector('.wkd-sel').innerText; wldDtClose(); document.querySelector('#cal-modal .wk-in.bl').click(); const t3 = m.querySelector('.wkd-hd h2').innerText + ' ' + m.querySelector('.wkd-sel').innerText; wldDtClose(); return { t, t2, t3, segs: s.map(x => x.innerText) }; });
  ok(/Medium/.test(r.t) && /Arianne Escabillas/.test(r.t) && /Trevor Lawrence/.test(r.t) && !/Julia/.test(r.t) && JSON.stringify(r.segs) === '["75%","25%"]', 'clicking a distribution segment lists the members in it (6 Light incl. managers without work, 2 Medium) ' + JSON.stringify(r.segs));
  ok(/Workload Insights – Details/.test(r.t2) && /Heaviest Day/.test(r.t2) && /Workload Insights – Details/.test(r.t3) && /Workload Balance/.test(r.t3), 'the Peak Workload tile and the balance insight open Workload Insights – Details');
  // monthly view and member filter
  r = await p.evaluate(() => { wldView('month'); const m = document.getElementById('cal-modal'); const h = [...m.querySelectorAll('.wk-t thead th')].map(t => t.innerText.replace(/\s+/g, ' ')); const ttl = [...m.querySelectorAll('.wk-card>.wk-chd h3')][2].innerText; wldMem('Julia Ramos'); const rows = m.querySelectorAll('.wk-t tbody tr').length; wldMem(''); wldView('week'); return { h, ttl, rows }; });
  ok(r.ttl === 'Team Schedule & Workload (Monthly View)' && /^Week 1/.test(r.h[3]) && r.rows === 1, 'Monthly shows the weeks of the month; the member filter shows one person ' + JSON.stringify(r.h.slice(3)));
  r = await p.evaluate(() => { const a = WLD.a; wldStep(1); const nxt = wldPer().a; wldStep(-1); wldRgTog(); const op = !!document.getElementById('wk-ra'); document.getElementById('wk-ra').value = '2026-12-01'; document.getElementById('wk-rb').value = '2026-12-31'; wldRgSet(); return { nxt, op, a: WLD.a, b: WLD.b, n7: calAddK(wldMon(calTodayK()), 7) }; });
  ok(r.nxt === r.n7 && r.op && r.a === '2026-12-01' && r.b === '2026-12-31', 'the week arrows and the date range picker work');
  // text sizes follow the app
  r = await p.evaluate(() => { const out = {}; document.querySelectorAll('#cal-modal .wk-page *').forEach(e => { if (!e.offsetParent || e.closest('svg,.wl-av,.mc-script')) return; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) return; const f = getComputedStyle(e).fontSize; out[f] = (out[f] || 0) + 1 }); const ff = getComputedStyle(document.querySelector('#cal-modal .wk-page h2')).fontFamily; return { out, ff }; });
  ok(Object.keys(r.out).every(f => f === '12px' || f === '15px') && /Inter/.test(r.ff), 'the page uses the app\'s font and its two text sizes ' + JSON.stringify(r));
  // an agent sees their own workload only
  r = await p.evaluate(k => { calClose(); const D0 = DBON, S0 = SIMON; DBON = true; SIMON = false; ME = { role: 'agent', name: 'Julia Ramos' }; applyMe(); SIM_USER = 'Julia Ramos'; CV.who = ''; calSec('wl'); show('cal-modal'); const m = document.getElementById('cal-modal'); const rows = [...m.querySelectorAll('.wk-t tbody tr')].map(tr => tr.querySelector('.wk-nm b').innerText); m.querySelector('.wk-t td.wk-c button').click(); const dt = document.getElementById('wk-dt'); const out = { rows, sec: 'cal', who: dt.querySelector('.wkd-mh h2').innerText, adm: calAdmin(), oc: !!dt.querySelector('.wkd-oc') }; wldDtClose(); DBON = D0; SIMON = S0; return out; }, k);
  ok(r.rows.length === 1 && /Julia Ramos/.test(r.rows[0]) && r.sec === 'cal' && r.who === 'Julia Ramos', 'someone who is not a manager sees their own workload and opens their own schedule ' + JSON.stringify(r));
  // the other sections are unchanged
  r = await p.evaluate(() => { calSec('rpt'); const a = !!document.querySelector('#cal-modal .rp-kpi'); calSec('proj'); const b = document.querySelector('#cal-modal .cv-ttl, #cal-modal .pd-top, #cal-modal h1') !== null; calSec('set'); const c = /Settings/.test(document.querySelector('#cal-modal .cv-ttl h1').innerText); calSec('cal'); const d = !!document.querySelector('#cal-modal .cv-focus'); return { a, b, c, d }; });
  ok(r.a && r.b && r.c && r.d, 'Calendar, Projects, Reports and Settings still open as before ' + JSON.stringify(r));
  // mobile
  await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(k => { calClose(); ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; calOpen(k, 'Jeff Bote'); calSec('wl'); }, k); await p.waitForTimeout(200);
  r = await p.evaluate(() => { const m = document.querySelector('#cal-modal .wk-page'); return { sw: document.documentElement.scrollWidth, w: innerWidth, navN: document.querySelectorAll('#cal-modal .mc-nav button').length, pw: m.getBoundingClientRect().width }; });
  ok(r.sw <= r.w + 1 && r.pw <= r.w, 'on a phone the page fits the screen (the table scrolls sideways) ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d10b_mobile.png' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
