// Dec 16: New Year sounds + yearly countdown; a parade for every season; Vendor Managers out of Agent Status;
// the project task reminder shows the task; Reports ▸ PET Audit findings with a formatted Excel workbook (native charts).
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/tmp';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.addInitScript(() => { window.__say = []; Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: u => { window.__say.push(u.text); window.__sayAt = window.__sayAt || []; const e = document.getElementById('nyc-n'); window.__sayAt.push([u.text, e ? e.textContent : '', performance.now()]) }, cancel: () => window.__say.push('<cancel>'), getVoices: () => [{ name: 'A', lang: 'en-US' }, { name: 'B', lang: 'en-GB' }, { name: 'C', lang: 'en-PH' }] } }); Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, writable: true, value: function (t) { this.text = t } }) });
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  // ---------- New Year: yearly, whatever the season, with sound ----------
  let r = await p.evaluate(async () => { document.getElementById('landing').style.display = 'none'; DBON = false; ME = { role: 'manager', name: 'Jeff Bote' }; SIM_USER = 'Jeff Bote';
    SSN = { kind: 'christmas', from: '11-01', to: '12-30', ny: false, monthly: false }; SSN_SIG = ''; nycClose();
    SIM_OFFSET = unwall(new Date(2027, 0, 1, 0, 0, 0)) - 4500 - Date.now(); __say.length = 0; window.__sayAt = []; nycTick(); const on = NYC.on, n = (document.getElementById('nyc-n') || {}).textContent;
    await new Promise(r => setTimeout(r, 5200)); const w = (document.getElementById('ssn-ny27') || {}).innerText || '';
    return { on, n, w, done: window.__nycDone, say: __say.slice(), at: __sayAt.filter(x => /^(one|two|three|four|five)$/.test(x[0])).map(x => x[0] + '@' + x[1]), nodes: NYS.nodes.length }; });
  ok(r.on && r.n === '5' && /Welcome 2027!/.test(r.w) && r.done === 2027, 'the countdown runs on Dec 31 even when the New Year season is off (it is yearly) ' + JSON.stringify({ on: r.on, n: r.n, done: r.done }));
  ok(['five', 'four', 'three', 'two', 'one'].every(x => r.say.includes(x)), 'a voice counts down: ' + r.say.join(','));
  { const W = { one: 1, two: 2, three: 3, four: 4, five: 5 }; ok(r.at.length >= 4 && r.at.every(x => { const [w, d] = x.split('@'), n = W[w]; return d === '' || +d === n || +d === n + 1 }) && r.at.map(x => W[x.split('@')[0]]).every((n, i, A) => !i || n === A[i - 1] - 1), 'each number is spoken as it shows (started just before, never behind) ' + r.at.join(' ')); }
  ok(r.say.some(x => /Happy New Year! Welcome, twenty twenty-seven!/.test(x)) && !r.say.some(x => /2027/.test(x)) && r.nodes > 20, 'then fireworks, horns and cheering, and a clear voice: "Happy New Year! Welcome, twenty twenty-seven!" (' + r.nodes + ' sound nodes) ' + r.say.slice(-2).join(' | '));
  await p.screenshot({ path: SH + '/d16_welcome.png' });
  r = await p.evaluate(async () => { nycClose(); window.__nycDone = 0; SIM_OFFSET = unwall(new Date(2028, 0, 1, 0, 0, 0)) - 2500 - Date.now(); __say.length = 0; nycTick(); await new Promise(r => setTimeout(r, 3800)); const w = (document.getElementById('ssn-ny27') || {}).innerText || ''; nycClose(); return { w, say: __say.slice() }; });
  ok(/Welcome 2028!/.test(r.w) && r.say.some(x => /twenty twenty-eight/.test(x)), 'next year it welcomes 2028 by itself ("twenty twenty-eight")');
  r = await p.evaluate(() => [2027, 2030, 2041, 2099, 2100, 2105, 2005, 2000].map(nysYear));
  ok(JSON.stringify(r) === JSON.stringify(['twenty twenty-seven', 'twenty thirty', 'twenty forty-one', 'twenty ninety-nine', 'twenty-one hundred', 'twenty-one oh-five', 'two thousand five', 'two thousand']), 'years are said the way people say them ' + r.join(', '));
  r = await p.evaluate(async () => { window.__nycDone = 0; SSN = Object.assign({}, SSN, { nysnd: false }); SIM_OFFSET = unwall(new Date(2027, 0, 1, 0, 0, 0)) - 2500 - Date.now(); __say.length = 0; nycTick(); const on1 = NYC.on; await new Promise(r => setTimeout(r, 3300)); nycClose();
    const s1 = __say.filter(x => x !== '<cancel>').length; SSN = Object.assign({}, SSN, { nyc: false }); window.__nycDone = 0; SIM_OFFSET = unwall(new Date(2027, 0, 1, 0, 0, 0)) - 2500 - Date.now(); nycTick(); const on2 = NYC.on; SIM_OFFSET = 0; return { on1, s1, on2 }; });
  ok(r.on1 && r.s1 === 0 && !r.on2, 'Settings: "With sound" off keeps it silent; the countdown switch turns it off ' + JSON.stringify(r));
  r = await p.evaluate(() => { SSN_DRAFT = null; SSN = { kind: 'monthly' }; show('settings'); setTabTo('theme'); const t = document.getElementById('settings').innerText; hide('settings'); return /New Year countdown every Dec 31/.test(t) && /With sound/.test(t) && /Preview the New Year countdown \(with sound\)/.test(t); });
  ok(r, 'the two switches and the preview are in Settings → Theme');
  // ---------- a parade for every season ----------
  r = await p.evaluate(() => Object.keys(SPK).filter(k => k !== 'christmas').map(k => { const h = spParade(k); return [k, (h.match(/sl-elf/g) || []).length, h.includes('sl-bob'), (h.match(/sp-/g) || []).length > 0] }));
  ok(r.length === 11 && r.every(x => x[1] === 3 && x[2]), 'every season has a parade like the sleigh: three marchers lead and the mascot rides behind ' + JSON.stringify(r.map(x => x[0] + ':' + x[1])));
  r = await p.evaluate(() => { SSN = { kind: 'pride', from: '06-01', to: '06-30', sleigh: true }; SSN_SIG = ''; const k = SSN.kind; return { opt: [...document.createRange().createContextualFragment('<select>' + Object.entries(SEASONS).map(([k, v]) => `<option value="${k}">${v.n}</option>`).join('') + '</select>').querySelectorAll('option')].some(o => o.value === 'pride'), june: spMonthKind('06-15'), lbl: SPK.pride.trL } });
  ok(r.opt && r.june === 'pride', 'June is Pride Month (its own theme, in the Season list) ' + JSON.stringify(r));
  // ---------- Vendor Managers out of Agent Status ----------
  r = await p.evaluate(() => { const T = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }, n = minOf(simNow());
    const ag = (name, role) => ({ name, role, start: T(n - 60), end: T(n + 420), days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile', 'Incident Manager'), ag('Vina Cruz', 'Vendor Manager'), ag('Mark Reyes', 'Incident Manager'), { name: 'Jeff Bote', role: 'IM Manager', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }];
    STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true; TEAMS = { 'Mark Reyes': 'vm' }; render();
    const t = document.getElementById('agent-list').innerText; return { t, karen: /Karen Sabile/.test(t), vina: /Vina Cruz/.test(t), mark: /Mark Reyes/.test(t), sum: document.getElementById('agent-sum').innerText.replace(/\s+/g, ' '), abs: isAbsentNow(pers('Mark Reyes'), simNow()), agents: tAgents() }; });
  ok(r.karen && !r.vina && !r.mark, 'Agent Status lists the agents only: no Vendor Manager (by role or by team) ' + JSON.stringify({ k: r.karen, v: r.vina, m: r.mark }));
  ok(!r.abs, 'a Vendor Manager by team is never Absent either');
  // ---------- the project task reminder shows the task ----------
  r = await p.evaluate(async () => { ME = { role: 'manager', name: 'Jeff Bote' }; SIM_USER = 'Jeff Bote'; const k = calTodayK();
    calPut({ id: 'pp1', title: 'Store Rollout', kind: 'task', typ: 'event', allDay: true, scope: 'me', by: 'Jeff Bote', who: 'Jeff Bote', proj: true, pm: 'Jeff Bote', ptype: 'Operations', pri: 'high', pst: 'act', dk: k, dk2: calAddK(k, 20), s: calMs(k, '00:00'), note: 'Roll out the new kiosks', rm: [], links: [], act: [],
      ms: [{ id: 'm1', t: 'Pilot stores', d0: k, d: calAddK(k, 9) }], subs: [{ id: 't1', t: 'Install kiosks', m: 'm1', d: k, d2: calAddK(k, 3), who: ['Karen Sabile', 'Ella Ong'], desc: 'Bring the brackets and the network cables', rem: 15, kids: [{ id: 'c1', t: 'Confirm the store window', d: k, d2: k, who: ['Karen Sabile'], done: true }, { id: 'c2', t: 'Book the lift', d: k, d2: k }] }] });
    CAL_OPENPOP = null; CALQ.length = 0; CALQ.push({ k: 'test|pp1|t1', t: 'cal', id: 'pp1', s: Date.now() + 15 * 6e4, sub: 't1' }); calPopNext(); await new Promise(r => setTimeout(r, 300));
    const c = document.getElementById('cal-pop-card'), t = c ? c.innerText : '';
    return { t }; });
  ok(['PROJECT TASK REMINDER', 'Install kiosks', 'Store Rollout', 'Pilot stores', 'Dates', 'Owner(s)', 'Karen Sabile, Ella Ong', 'Progress', 'Bring the brackets', 'Subtasks', 'Confirm the store window', 'Book the lift', 'Open task details', 'Got it'].every(x => r.t.toLowerCase().includes(x.toLowerCase())), 'the reminder pop-up shows the task: project, milestone, dates, owners, progress, description and subtasks ' + JSON.stringify(r.t).slice(0, 900));
  await p.screenshot({ path: SH + '/d16_reminder.png' });
  r = await p.evaluate(async () => { const b = [...document.querySelectorAll('#cal-pop-card button')].find(x => /Open task details/.test(x.textContent)); b.click(); await new Promise(r => setTimeout(r, 400)); const t = (document.getElementById('cal-item-card') || {}).innerText || ''; calItemClose(); return t; });
  ok(/Install kiosks/.test(r) && /Task/.test(r), '"Open task details" opens the full task window');
  // ---------- Reports ▸ PET Audit findings ----------
  r = await p.evaluate(() => { const H = 36e5, now = Date.now(), own = ['Karen Sabile', 'Ella Ong'], yn = ['Y', 'N', 'NA', ''];
    for (let i = 0; i < 12; i++) { const at = now - (i + 0.2) * 24 * H, pe = at + 20 * H; TASKS.push({ id: 'AUD-X' + i, kind: 'audit', ref: 'PET-' + (500 + i), owner: own[i % 2], patOwner: ['Ana Lim', 'Ben Tan'][i % 2], pEta: pe, delAt: i % 3 === 0 ? pe + 5 * H : pe - H, feEta: pe + 2 * H, liftC: yn[i % 4], lift: pe, spot: yn[(i + 1) % 4], mwT2: 'Y', mwSt: i % 2 ? 'N' : 'Y', risk: i === 2 ? 'Y' : 'N', nap: '', rev: i === 4 ? 'Y' : 'N', revR: i === 4 ? 'Wrong part' : '', miss: i === 5 ? 'Vendor' : i === 6 ? 'FE' : '', missNote: '', st: i % 2 ? 'done' : 'open', at, ts: at }) }
    TASKS.push({ id: 'AUD-OLD', kind: 'audit', ref: 'PET-OLD', owner: 'Karen Sabile', at: now - 90 * 24 * H, st: 'done' });
    AR.from = ymd(new Date(now - 20 * 24 * H)); AR.to = ymd(new Date(now)); AR.own = 'all'; AR.st = 'all'; show('settings'); setTabTo('reports'); rptView('audit');
    const t = document.getElementById('settings').innerText, D = arData(); return { t, n: D.k.n, late: D.byF.find(x => x.k === 'partLate').n, risk: D.k.risk, noNap: D.k.noNap, miss: D.k.miss }; });
  ok(/PET Audit findings/.test(r.t) && /Key findings/.test(r.t) && /Findings by type/.test(r.t) && /Misses by category/.test(r.t) && /Readiness checks/.test(r.t) && /By owner/.test(r.t) && /By PAT case owner/.test(r.t), 'Reports has a PET Audit findings page: KPIs, key findings, charts, by owner, by PAT case owner, every case');
  ok(r.n === 12 && r.late === 4 && r.risk === 1 && r.noNap === 1 && r.miss === 2, 'the findings are counted for the period only ' + JSON.stringify({ n: r.n, late: r.late, risk: r.risk, noNap: r.noNap, miss: r.miss }));
  await (await p.$('#ar-rpt')).screenshot({ path: SH + '/d16_audit_report.png' });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => arExcel())]);
  const file = path.join(require('os').tmpdir(), 'd16_audit.xlsx'); await dl.saveAs(file);
  ok(/^PET_Audit_Findings_\d{4}-\d\d-\d\d_to_\d{4}-\d\d-\d\d\.xlsx$/.test(dl.suggestedFilename()) && fs.statSync(file).size > 5000, 'the Excel downloads at once (no library to fetch) ' + dl.suggestedFilename());
  const py = require('child_process').spawnSync('python3', ['-c', `
import openpyxl,zipfile,json,sys
f=sys.argv[1];wb=openpyxl.load_workbook(f);z=zipfile.ZipFile(f)
s=wb['Summary'];a=wb['Audited Cases']
print(json.dumps({'sheets':wb.sheetnames,'charts':len([n for n in z.namelist() if n.startswith('xl/charts/chart')]),'title':s['A1'].value,'kpi':s['A6'].value,'fill':s['A1'].fill.fgColor.rgb,'merged':len(s.merged_cells.ranges),'filter':a.auto_filter.ref,'freeze':a.freeze_panes,'rows':a.max_row,'date':a['B4'].number_format,'risk':[c.value for c in a['O']].count('Yes'),'ins':any('audited' in str(c.value) for c in s['A'])}))`, file], { encoding: 'utf8' });
  let x = {}; try { x = JSON.parse(py.stdout) } catch (e) { console.log(py.stderr) }
  ok(JSON.stringify(x.sheets) === '["Summary","By Owner","Audited Cases","Findings Detail"]' && x.charts === 5 && /PET Audit Findings Report/.test(x.title) && x.kpi === 12 && x.fill === 'FF6D28D9' && x.merged > 20 && x.ins, 'the workbook: Summary (banner, KPI tiles, key findings, 4 native charts), By Owner (chart), Audited Cases, Findings Detail ' + JSON.stringify(x));
  ok(x.filter === 'A3:Y15' && x.freeze === 'B4' && x.rows === 15 && /mmm d, yyyy/.test(x.date) && x.risk === 1, 'Audited Cases: filters, frozen header, real dates, coloured Yes / No');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(fails ? 'SOME FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
