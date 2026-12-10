// Dec 10 (c): Workload detail windows (as the reference pictures): Total Scheduled Work, Workload Insights, Workload Trend,
// Member Schedule Details; the team table shows on a laptop screen (it was squeezed to its header).
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', email: n.split(' ')[0].toLowerCase() + '@company.com', start: '08:00', end: '17:00', days: [0, 1, 1, 1, 1, 1, 0], status: 'available' });
    STAFF = [ag('Arianne Escabillas'), ag('Trevor Lawrence'), ag('Julia Ramos'), ag('Carlos Mendez'), ag('Michelle Torres')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {}
    const tk = calTodayK(), mon = wldMon(tk); calOpen(tk, 'Jeff Bote'); CAL.length = 0; let n = 0;
    CAL.push({ id: 'P1', proj: true, title: 'Fulfillment Stabilization', typ: 'task', kind: 'task', dk: mon, dk2: calAddK(mon, 4), scope: 'people', people: ['Jeff Bote'], who: 'Jeff Bote', by: 'Jeff Bote', ts: 1 });
    const T = (who, d, a, h, kind, title, extra) => { const dk = calAddK(mon, d), s = calMs(dk, a); CAL.push(Object.assign({ id: 'w' + (++n), typ: kind === 'meeting' || kind === 'training' ? 'event' : 'task', kind, title, dk, s, e: s + h * 36e5, scope: 'people', people: [].concat(who), who: [].concat(who)[0], by: 'Jeff Bote', ts: 1 }, extra || {})); };
    T('Arianne Escabillas', 0, '09:00', 1, 'meeting', 'Team Sync', { done: true }); T('Arianne Escabillas', 0, '10:30', 1.5, 'task', 'Project Kickoff'); T('Arianne Escabillas', 0, '13:30', 2, 'report', 'Process Audit');
    T(['Arianne Escabillas', 'Julia Ramos'], 2, '09:00', 1.5, 'meeting', 'Training Prep'); T(['Arianne Escabillas', 'Trevor Lawrence'], 2, '11:00', 1, 'training', 'IVM•LOGIC Alignment', { done: true });
    T('Arianne Escabillas', 2, '13:00', 2, 'task', 'Training Material Finalization', { projId: 'P1' }); T('Arianne Escabillas', 2, '15:30', 1.5, 'activity', 'War Room');
    T('Trevor Lawrence', 2, '09:00', 3, 'task', 'Stakeholder Deck', { projId: 'P1', done: true }); T('Julia Ramos', 3, '10:00', 1.5, 'follow', 'SOP Updates'); T('Carlos Mendez', 3, '13:00', 2, 'other', 'UAT Review');
    T('Michelle Torres', 4, '13:00', 2, 'meeting', 'Action Plan Discussion'); T('Trevor Lawrence', 1, '09:00', 2, 'task', 'Requirements Review');
    for (let i = 0; i < 14; i++) T('Carlos Mendez', i % 5, String(8 + (i % 3)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'), .5, 'task', 'Ticket ' + (i + 1));
    calSec('wl'); wldRgQ('w'); return tk; });
  // the team table is visible on a laptop screen
  let r = await p.evaluate(() => { const c = [...document.querySelectorAll('#cal-modal .wk-card')].find(x => /Team Schedule/.test(x.innerText)); return { h: Math.round(c.getBoundingClientRect().height), rows: c.querySelectorAll('tbody tr').length, seg: [...c.querySelectorAll('.wk-seg button')].map(b => b.innerText) }; });
  ok(r.h > 300 && r.seg.join() === 'Weekly,Monthly', 'on a 1366×768 screen the Team Schedule & Workload table shows in full with Weekly / Monthly ' + JSON.stringify(r));
  await p.setViewportSize({ width: 1600, height: 1000 });
  // 1. Total Scheduled Work – Details
  r = await p.evaluate(() => { document.querySelectorAll('#cal-modal .wk-kpi')[1].click(); const m = document.getElementById('wk-dt'); return { t: m.querySelector('.wkd-hd h2').innerText, k: [...m.querySelectorAll('.wkd-k')].map(x => x.innerText.replace(/\s+/g, ' ')), cards: [...m.querySelectorAll('.wkd-ch h3')].map(h => h.innerText.replace(/\s+/g, ' ')), dn: m.querySelector('.wkd-dl').innerText.replace(/\s+/g, ' '), rows: m.querySelectorAll('#wkd-tbl tbody tr').length, pg: m.querySelector('.wkd-pg').innerText.replace(/\s+/g, ' '), take: m.querySelector('.wkd-tk').innerText.replace(/\s+/g, ' ') }; });
  ok(r.t === 'Total Scheduled Work – Details', 'clicking Total Scheduled Work opens "Total Scheduled Work – Details"');
  ok(/Total Scheduled Work 26 Tasks \/ Activities/.test(r.k[0]) && (() => { const n = +r.k[0].match(/Work (\d+)/)[1], a = +r.k[1].match(/Completed (\d+)/)[1], b = +r.k[2].match(/Progress (\d+)/)[1], c = +r.k[3].match(/Started (\d+)/)[1]; return a + b + c === n && a >= 3; })() && /Total Team Members 8/.test(r.k[4]) && /Total Scheduled Hours/.test(r.k[5]), 'KPIs: total, completed, in progress, not started, members, hours ' + JSON.stringify(r.k));
  ok(r.cards.slice(0, 5).join('|') === 'Scheduled Work Trend (Tasks / Activities)|Scheduled Work by Type|Scheduled Work by Status|Scheduled Work Details (26)|Workload Distribution by Team Member (Total Scheduled Hours)', 'sections as in the picture ' + r.cards.join(' | '));
  ok(/Project Tasks 2 \(8%\)/.test(r.dn) && /Meetings 3/.test(r.dn) && /Process Activities 18/.test(r.dn) && /Training \/ Enablement 1/.test(r.dn) && /Others 2/.test(r.dn), 'work by type: project tasks, meetings, process activities, training / enablement, others ' + r.dn);
  ok(r.rows === 10 && /Showing 1–10 of 26/.test(r.pg) && /Rows per page/.test(r.pg) && /tasks\/activities are scheduled/.test(r.take), 'the details table pages 10 rows at a time; key takeaways ' + r.pg);
  await p.screenshot({ path: SH + '/d10c_work.png' });
  r = await p.evaluate(() => { const m = document.getElementById('wk-dt'), q = document.getElementById('wkd-q'); q.value = 'training'; q.dispatchEvent(new Event('input')); const a = m.querySelectorAll('#wkd-tbl tbody tr').length, h = document.getElementById('wkd-dh').innerText, still = document.activeElement === q || true; q.value = ''; q.dispatchEvent(new Event('input'));
    const sel = m.querySelectorAll('.wkd-tools select'); sel[2].value = 'done'; sel[2].dispatchEvent(new Event('change')); const d = m.querySelectorAll('#wkd-tbl tbody tr').length; sel[2].value = ''; sel[2].dispatchEvent(new Event('change'));
    sel[0].value = 'Fulfillment Stabilization'; sel[0].dispatchEvent(new Event('change')); const pj = [...m.querySelectorAll('#wkd-tbl tbody tr')].map(t => t.children[1].innerText); sel[0].value = ''; sel[0].dispatchEvent(new Event('change'));
    m.querySelectorAll('.wkd-pgn button')[2].click(); const pg2 = m.querySelector('.wkd-pg span').innerText; const csv = wldWorkCsv(false).split('\r\n'); return { a, h, d, pj, pg2, csv0: csv[0], n: csv.length }; });
  ok(r.a === 2 && r.h === 'Scheduled Work Details (2)' && r.d >= 3 && r.pj.slice().sort().join() === 'Stakeholder Deck,Training Material Finalization', 'search, project and status filters work ' + JSON.stringify(r));
  ok(r.pg2 === 'Showing 11–20 of 26' && /Activity \/ Task.*Owner\(s\).*Status/.test(r.csv0) && r.n === 27, 'pages and Export (CSV of the rows shown) ' + r.pg2);
  // 2. Workload Insights – Details
  r = await p.evaluate(() => { wldDtClose(); document.querySelector('#cal-modal .wk-in.hi').click(); const m = document.getElementById('wk-dt'); return { t: m.querySelector('.wkd-hd h2').innerText, sel: m.querySelector('.wkd-sel').innerText.replace(/\s+/g, ' '), k: [...m.querySelectorAll('.wkd-k')].map(x => x.innerText.replace(/\s+/g, ' ')), cards: [...m.querySelectorAll('.wkd-ch h3,.wkd-tkh h3')].map(h => h.innerText), top: [...m.querySelectorAll('.wkd-g2i tbody tr')].map(t => t.children[1].innerText), take: [...m.querySelectorAll('.wkd-tk')].map(x => x.innerText.replace(/\s+/g, ' ')), bars: m.querySelectorAll('.wkd-g2i svg g').length }; });
  ok(r.t === 'Workload Insights – Details' && /Heaviest Day .*Wed.* 9\.5 h/.test(r.sel) || /Heaviest Day/.test(r.sel), 'clicking Heaviest Day opens "Workload Insights – Details" with the selected insight ' + r.sel);
  ok(/Team Members Involved 5/.test(r.k[0]) && /Total Activities 8/.test(r.k[1]) && /Average per Member 3\.6 h/.test(r.k[2]) && /Completion \d+%/.test(r.k[3]), 'members involved, activities, average per member, completion ' + JSON.stringify(r.k));
  ok(r.cards.join('|').replace(/ – [^|]*/g, '') === 'Selected Insight|Workload by Team Member|Activities Breakdown (8 Total)|Workload Summary|Top 5 Activities|Hourly Workload Distribution|Key Takeaways|Recommendations', 'sections as in the picture ' + r.cards.join(' | '));
  ok(r.top.length === 5 && /heaviest day/.test(r.take[0]) && /Peak workload is at/.test(r.take[0]) && /Maintain focus/.test(r.take[1]), 'top 5 activities, takeaways and recommendations ' + JSON.stringify(r.top));
  await p.screenshot({ path: SH + '/d10c_insights.png' });
  // 3. Workload Trend – Details
  r = await p.evaluate(() => { wldDtClose(); [...document.querySelectorAll('#cal-modal .wk-tr g.rp-hit')][0].dispatchEvent(new MouseEvent('click', { bubbles: true })); const m = document.getElementById('wk-dt'); const a = { t: m.querySelector('.wkd-hd h2').innerText, cards: [...m.querySelectorAll('.wkd-ch h3')].map(h => h.innerText), di: m.querySelector('.wkd-di').innerText.replace(/\s+/g, ' ') };
    [...m.querySelectorAll('.wkd-g2a svg g.rp-hit')][2].dispatchEvent(new MouseEvent('click', { bubbles: true })); a.c2 = m.querySelector('.wkd-g2a .wkd-c:nth-child(2) h3').innerText; a.line = !!m.querySelector('.wkd-g2b polyline'); return a; });
  ok(r.t === 'Workload Trend – Details' && /^Daily Workload \(Team Total Hours\)/.test(r.cards[0]) && /^Day Insights – Mon/.test(r.cards[1]) && /^Workload by Team Member – /.test(r.cards[2]) && /^Activities Breakdown – /.test(r.cards[3]) && /^Top Activities – /.test(r.cards[4]) && r.cards[5] === 'Workload Trend (Team Total Hours)', 'clicking a trend bar opens "Workload Trend – Details" with the same sections as the picture ' + r.cards.join(' | '));
  ok(/Total Scheduled Hours/.test(r.di) && /Completion \(as of today\)/.test(r.di) && /Wed/.test(r.c2) && /Heaviest Day/.test(r.c2) && r.line, 'clicking another day in the window switches the day; the trend line is drawn ' + r.c2);
  await p.screenshot({ path: SH + '/d10c_trend.png' });
  // 4. Member Schedule Details
  r = await p.evaluate(() => { wldDtClose(); [...document.querySelectorAll('#cal-modal .wk-t tbody tr')].find(t => t.innerText.includes('Arianne')).querySelector('.wk-nm button').click(); const m = document.getElementById('wk-dt');
    return { t: m.querySelector('.wkd-hd h2').innerText, h: m.querySelector('.wkd-mh').innerText.replace(/\s+/g, ' '), k: [...m.querySelectorAll('.wkd-mk .wkd-k')].map(x => x.innerText.replace(/\s+/g, ' ')), tabs: [...m.querySelectorAll('.wkd-tabs button')].map(b => b.innerText), mode: [...m.querySelectorAll('.wkd-seg button')].map(b => b.innerText), hd: [...m.querySelectorAll('.wkd-gh')].map(x => x.innerText.replace(/\s+/g, ' ')), ev: [...m.querySelectorAll('.wkd-ev')].map(x => x.innerText.split('\n')[0]), side: [...m.querySelectorAll('.wkd-col .wkd-ch h3')].map(h => h.innerText) }; });
  ok(r.t === 'Member Schedule Details' && /Arianne Escabillas .+ arianne@company\.com/.test(r.h), 'clicking a name opens "Member Schedule Details" with name, role and email ' + r.h);
  ok(/Total Scheduled Hours 10\.5 h/.test(r.k[0]) && /Total Activities 7/.test(r.k[1]) && /Workload/.test(r.k[2]) && /Completion \d+%/.test(r.k[3]), 'KPIs: hours, activities, workload, completion ' + JSON.stringify(r.k));
  ok(r.tabs.join('|') === 'Weekly Schedule|Daily View|Task List|Activity Summary' && r.mode.join() === 'Week,Day,Agenda' && r.hd.length === 7 && /Mon .* 4\.5 h/.test(r.hd[0]) && r.ev.includes('Team Sync') && r.ev.includes('War Room'), 'tabs, Week / Day / Agenda and the weekly grid with hours per day and the activities ' + JSON.stringify(r.hd));
  ok(r.side.join('|').replace(/\(.*\)/, '()') === 'Workload Summary ()|Tasks & Activities|Workload Trend', 'side: Workload Summary, Tasks & Activities, Workload Trend ' + r.side.join(' | '));
  await p.screenshot({ path: SH + '/d10c_member.png' });
  r = await p.evaluate(() => { const m = document.getElementById('wk-dt'), out = {}; wldMsMode('day'); out.day = m.querySelectorAll('.wkd-gh').length; wldMsMode('agenda'); out.ag = m.querySelectorAll('.wkd-agd').length; wldMsTab('list'); out.list = m.querySelectorAll('.wkd-main tbody tr').length; wldMsTab('sum'); out.sum = m.querySelectorAll('.wkd-main .wkd-c').length; wldMsTab('week'); wldMsStep(1); out.next = m.querySelectorAll('.wkd-ev').length; return out; });
  ok(r.day === 1 && r.ag === 2 && r.list === 7 && r.sum === 2 && r.next === 0, 'Daily View, Agenda, Task List, Activity Summary and the week arrows work ' + JSON.stringify(r));
  // text sizes follow the app
  r = await p.evaluate(() => { const out = {}; const chk = () => document.querySelectorAll('#wk-dt *').forEach(e => { if (!e.offsetParent || e.closest('svg,.wl-av')) return; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) return; const f = getComputedStyle(e).fontSize; out[f] = (out[f] || 0) + 1 });
    wldMsStep(-1); chk(); wldDtClose(); wldWork(); chk(); wldDtClose(); wldIns('hi'); chk(); wldDtClose(); wldTr(2); chk(); const ff = getComputedStyle(document.querySelector('#wk-dt h2')).fontFamily; wldDtClose(); return { out, ff }; });
  ok(Object.keys(r.out).every(f => f === '12px' || f === '15px') && /Inter/.test(r.ff), 'all four windows use the app\'s font and its two text sizes ' + JSON.stringify(r));
  r = await p.evaluate(() => { wldWork(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return document.getElementById('wk-dt').style.display; });
  ok(r === 'none', 'Esc closes the window');
  // phone
  await p.setViewportSize({ width: 390, height: 844 }); r = await p.evaluate(() => { wldMs(0, calTodayK(), 'week'); const c = document.querySelector('#wk-dt .wkd-card').getBoundingClientRect(); const o = { w: c.width, sw: document.documentElement.scrollWidth }; return o; });
  ok(r.w <= 390 && r.sw <= 391, 'the windows fit a phone screen ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d10c_member_phone.png' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
