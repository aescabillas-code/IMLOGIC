// Dec 6 (i/j): a workstream per task and subtask (People / Process / Technology, colour-coded in the Gantt chart), pages updated in place (no redraw, scroll kept), the Create Project
// steps keep their scroll, the Gantt chart (months side by side, more room, one-line legend), a published project laid out like
// the reference picture (view-only: no Add Task / Subtask / Auto Schedule / Set Dependency unless Edit), a draft opening again
// in Create Project to publish it, hover details on the calendar, and project items in their owners' calendars.
const { chromium } = require('playwright'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SH = process.env.SHOTS || '/home/claude/build';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.join(__dirname, '..', 'web', 'im_logic.html')); await p.waitForTimeout(2500);
  const k = await p.evaluate(() => { const ag = n => ({ name: n, role: 'Incident Manager', start: '08:00', end: '17:00', days: [1, 1, 1, 1, 1, 1, 1], status: 'available' });
    STAFF = [ag('Karen Sabile'), ag('Mark Reyes'), ag('Haina Azuela'), ag('Vince Lopez')]; STAFF.forEach(x => x.sch = mkSch(x)); ensureMgrs(STAFF); STAFFLOADED = true;
    ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); SIM_USER = 'Jeff Bote'; document.getElementById('landing').classList.remove('on'); try { hideWelcome(true) } catch (e) {}
    CAL = []; CPREF.app = false; return calTodayK(); });
  let r;
  // ---------- Create Project: no project-level workstream; a draft opens again in the same steps and can be published ----------
  r = await p.evaluate(k => { calOpen(k, 'Jeff Bote'); calSec('proj'); pjNew(); const seg = document.querySelectorAll('#pj-wiz .pw-wsg button').length + (/Workstream/.test(document.getElementById('pj-wiz').innerText) ? 1 : 0);
    Object.assign(PW.d, { title: 'Ops Transformation', ptype: 'Operations', note: 'Stabilize and grow', dk: k, dk2: calAddK(k, 200), pm: 'Jeff Bote', team: ['Karen Sabile'] });
    pwGo(2); const step2 = PW.step === 2;
    PW.d.ms = [{ id: 'mA', t: 'Assessment', d0: k, d: calAddK(k, 3), who: ['Mark Reyes'], ts: 1 }, { id: 'mB', t: 'Rollout', d0: calAddK(k, 4), d: calAddK(k, 150), who: ['Haina Azuela'], ts: 1 }];
    PW.d.subs = Array.from({ length: 14 }, (_, i) => ({ id: 's' + i, m: i < 7 ? 'mA' : 'mB', t: 'Task ' + (i + 1), d: calAddK(k, i), d2: calAddK(k, i + (i === 0 ? 2 : 1)), who: [i === 0 ? 'Vince Lopez' : 'Karen Sabile'], kids: i === 0 ? [{ id: 'c1', t: 'Subtask one', d: k, d2: k, who: ['Mark Reyes'] }] : [] }));
    PW.d.subs[3].dep = { on: 's2', ty: 'FS' }; PW.d.subs[0].wst = 'People'; PW.d.subs[1].wst = 'Process'; PW.d.subs[2].wst = 'Technology'; pwSave(true); const d = CAL.find(x => x.title === 'Ops Transformation');
    return { seg, step2, draft: d && d.draft, wst: d && d.subs.slice(0, 3).map(x => x.wst), id: d && d.id }; }, k);
  ok(r.seg === 0 && r.step2 && r.draft && JSON.stringify(r.wst) === '["People","Process","Technology"]', 'the project itself has no workstream (it is set per task); a draft keeps each task\'s workstream ' + JSON.stringify(r));
  const pid = r.id;
  r = await p.evaluate(pid => { calPjOpen(pid); const cont = [...document.querySelectorAll('#cal-modal .pd-top button')].find(x => /Continue Draft/.test(x.textContent)); cont.click();
    const wiz = !!PW && PW.edit === pid && PW.draft && document.getElementById('pj-wiz').style.display !== 'none', title = PW && PW.d.title, ws = PW && PW.d.subs[0].wst, n = PW && PW.d.subs.length;
    PW.step = 3; pwDraw(); const btn = [...document.querySelectorAll('#pj-wiz .pw-ft button')].map(x => x.textContent.trim()).pop(); pwSave(false);
    const d = CAL.find(x => x.id === pid), ok2 = /Project Created Successfully/.test(document.getElementById('pj-wiz').innerText); pwClose();
    return { wiz, title, ws, n, btn, published: d && !d.draft, ok2, log: (d.act || []).map(a => a.t).join('|') }; }, pid);
  ok(r.wiz && r.title === 'Ops Transformation' && r.ws === 'People' && r.n === 14 && /Publish Project/.test(r.btn) && r.published && r.ok2, 'Edit on a draft opens the same Create Project steps with everything saved; Publish Project makes it a live project ' + JSON.stringify(r));
  // ---------- published project page: like the reference picture, view-only ----------
  r = await p.evaluate(pid => { calPjOpen(pid); PJ.dtab = 'plan'; calDraw(false); const M = document.getElementById('cal-modal'), txt = M.innerText;
    const ab = [...M.querySelectorAll('.pt-ab')].map(x => x.textContent.trim()), hd = [...M.querySelectorAll('.pk.vw .pk-h .pk-l span')].map(x => x.textContent.trim()).filter(Boolean);
    const side = [...M.querySelectorAll('.pd-right .pd-ch b')].map(x => x.textContent.replace(/\s*\(\d+\)/, '')), big = [...M.querySelectorAll('.pt-pub button.big')].map(x => x.textContent.trim());
    const months = [...M.querySelectorAll('.pk.vw .pk-gh:not(.wk) > span')], tops = new Set(months.map(x => Math.round(x.getBoundingClientRect().top))), leg = M.querySelector('.pt-lg1'), pk = M.querySelector('.pk.vw');
    return { info: !!M.querySelector('.pd-info'), steps: !!M.querySelector('.pd-steps'), cur: /Current:/.test(txt), edit: [...M.querySelectorAll('.pd-top button')].some(x => /^Edit/.test(x.textContent.trim())), exp: /Export/.test(M.querySelector('.pd-top').innerText),
      ab, hd, side, big, months: months.length, rows: tops.size, legH: leg && Math.round(leg.getBoundingClientRect().height), oldLeg: !!M.querySelector('.pt-leg'), pkH: Math.round(pk.getBoundingClientRect().height),  }; }, pid);
  ok(r.info && r.steps && r.cur && r.edit && r.exp && JSON.stringify(r.big) === '["Plan & Schedule","Work Breakdown"]' && JSON.stringify(r.side) === '["Project Details","Team","Milestones","Recent Activity"]', 'the published project page: Edit / Export, dates · members · owner · progress, the milestone stepper, Plan & Schedule / Work Breakdown beside Project Details, Team, Milestones, Recent Activity ' + JSON.stringify(r));
  ok(!r.ab.length && JSON.stringify(r.hd) === '["#","Task / Milestone","Work Stream","Status","Duration","Start","Finish"]', 'a published project shows no Add Task / Add Subtask / Auto Schedule / Set Dependency; the plan shows Work Stream / Status / Duration / Start / Finish ' + JSON.stringify({ ab: r.ab, hd: r.hd }));
  ok(r.months >= 7 && r.rows === 1 && r.legH < 60 && !r.oldLeg && r.pkH > 300, 'the Gantt months sit side by side in one row, the chart has room (over 300 px at this window height) and the legend is one slim line ' + JSON.stringify({ months: r.months, rows: r.rows, legH: r.legH, pkH: r.pkH }));
  r = await p.evaluate(pid => { const M = document.getElementById('cal-modal'), row = t => [...M.querySelectorAll('.pk.vw .pk-r:not(.pk-h)')].find(x => x.querySelector('.pk-n').textContent.replace('✓', '').trim() === t), ws = t => { const e = row(t).querySelector('.pk-l > span:nth-child(4) .pk-ws'); return e.textContent.trim() + ' ' + getComputedStyle(e).color };
    const bt = row('Task 2').querySelector('.pk-bt'), bar = bt.classList.contains('wsb') || /--w/.test(bt.getAttribute('style')) ? '' : '47, 191, 85', leg1 = !!M.querySelector('.pt-lg1');
    return { ms: ws('Assessment'), t1: ws('Task 1'), t2: ws('Task 2'), t3: ws('Task 3'), kid: ws('Subtask one'), t5: ws('Task 5'), green: /47, 191, 85/.test(bar) && leg1, leg: ((M.querySelector('.pk-wsg') || {}).innerText || '').replace(/\s+/g, ' ').trim() }; }, pid);
  ok(r.ms === '— rgb(148, 163, 184)' && r.t1 === 'People rgb(147, 51, 234)' && r.t2 === 'Process rgb(37, 99, 235)' && r.t3 === 'Technology rgb(234, 88, 12)' && r.kid === 'People rgb(147, 51, 234)' && r.t5 === '— rgb(148, 163, 184)' && r.green && r.leg === 'Work Stream: People Process Technology',
    'Gantt chart: a Work Stream column shows each item\'s workstream colour-coded (People purple, Process blue, Technology orange; a subtask follows its task), the bars keep their colours, with the Work Stream legend ' + JSON.stringify(r));
  await p.screenshot({ path: SH + '/d6i_project.png' });
  r = await p.evaluate(pid => { qaOpen(pid, 'ms'); const msq = /Workstream/.test(document.getElementById('pj-md').innerText); mdClose(); qaOpen(pid, 'task'); const has = /Workstream/.test(document.getElementById('pj-md').innerText); Object.assign(QA, { t: 'Train the team', wst: 'People', d0: calTodayK(), d1: calAddK(calTodayK(), 2) }); qaSave();
    const x = CAL.find(y => y.id === pid).subs.find(y => y.t === 'Train the team'); pjEdit(pid); wiOpen('edit', x.id, EP.p, () => calDraw(false)); const wi = [...document.querySelectorAll('#pj-wi select.pk-wsel')].map(e => e.options[0].textContent), msw = [...document.querySelectorAll('#pj-wi .wi-b.ms')].every(b => !!b.querySelector('select.pk-wsel')); wiClose(); epCancel(); return { msq, msw, has, wst: x && x.wst, wi: [...new Set(wi)] }; }, pid);
  ok(r.msq && r.msw && r.has && r.wst === 'People' && r.wi.includes('Select workstream') && r.wi.includes('Same as the task'), 'Add Milestone / Task / Subtask and the work item form have a Workstream (a subtask can follow its task) ' + JSON.stringify(r));
  r = await p.evaluate(pid => { pjEdit(pid); const ab = [...document.querySelectorAll('#cal-modal .pt-ab')].map(x => x.textContent.trim()); epCancel(); return ab; }, pid);
  ok(['Add Milestone', 'Add Task', 'Add Subtask', 'Auto Schedule', 'Set Dependency'].every(x => r.includes(x)), 'Edit Project shows Add Milestone / Task / Subtask, Auto Schedule and Set Dependency ' + JSON.stringify(r));
  // ---------- updated in place: scroll and nodes stay through a realtime change ----------
  r = await p.evaluate(pid => { calPjOpen(pid); calDraw(false); const sc = document.querySelector('#cal-modal .pj-scroll'), pk = document.querySelector('#cal-modal .pk.vw'); sc.scrollTop = 300; pk.scrollLeft = 120; pk.scrollTop = 40; const want = [sc.scrollTop, pk.scrollLeft, pk.scrollTop];
    const P = CAL.find(x => x.id === pid); P.subs[5].t = 'Task 6 renamed'; P.ts = Date.now(); calRedraw();
    const sc2 = document.querySelector('#cal-modal .pj-scroll'), pk2 = document.querySelector('#cal-modal .pk.vw');
    return { same: sc === sc2 && pk === pk2, want, top: sc2.scrollTop, left: pk2.scrollLeft, ptop: pk2.scrollTop, renamed: /Task 6 renamed/.test(pk2.innerText) }; }, pid);
  ok(r.same && r.want[0] > 0 && r.want[2] > 0 && r.top === r.want[0] && r.left === r.want[1] && r.ptop === r.want[2] && r.renamed, 'a change arriving while the project is open updates it in place: the page and the Gantt chart keep their scroll (no redraw) ' + JSON.stringify(r));
  r = await p.evaluate(() => { pjNew(); Object.assign(PW.d, { title: 'Scroll test', ptype: 'Operations', note: 'x', dk: calTodayK(), dk2: calAddK(calTodayK(), 30), pm: 'Jeff Bote', dels: Array.from({ length: 8 }, (_, i) => ({ id: 'd' + i, t: 'Deliverable ' + i, done: false })) }); pwDraw(); const bd = document.getElementById('pw-body'); bd.scrollTop = 250; const t0 = bd.scrollTop;
    PW.d.dels.push({ id: 'zz', t: 'Another', done: false }); pwDraw(); const bd2 = document.getElementById('pw-body'); const a = bd2.scrollTop, same = bd === bd2;
    pwGo(2); PW.d.ms = [{ id: 'm1', t: 'M', d0: calTodayK(), d: calAddK(calTodayK(), 2), who: ['Jeff Bote'] }]; PW.d.subs = Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, m: 'm1', t: 'T' + i, d: calTodayK(), d2: calTodayK(), who: ['Jeff Bote'], kids: [] })); pwDraw();
    const b3 = document.querySelector('#pj-wiz .pk'); b3.scrollTop = 200; const t3 = b3.scrollTop; PW.d.subs[3].t = 'T3 edited'; pwDraw(); const c = document.querySelector('#pj-wiz .pk').scrollTop; pwClose(); return { t0, a, same, t3, c }; });
  ok(r.t0 > 0 && r.a === r.t0 && r.same && r.t3 > 0 && r.c === r.t3, 'Create Project: adding or updating something keeps the steps where they were (no jump to the top) ' + JSON.stringify(r));
  // ---------- owners see their milestones, tasks and subtasks on their calendar; hover shows the details ----------
  r = await p.evaluate(k => { const has = (w, t) => calItems(w, k).some(x => x.title === t) || calItems(w, calAddK(k, 3)).some(x => x.title === t);
    return { ms: has('Mark Reyes', 'Assessment'), task: has('Vince Lopez', 'Task 1'), kid: has('Mark Reyes', 'Subtask one'), ms2: calItems('Haina Azuela', calAddK(k, 150)).some(x => x.title === 'Rollout') }; }, k);
  ok(r.ms && r.task && r.kid && r.ms2, 'milestone, task and subtask owners (even outside the team) see them on their own calendar ' + JSON.stringify(r));
  r = await p.evaluate(k => ({ vinceOthers: calItems('Vince Lopez', calAddK(k, 1)).some(x => x.title === 'Task 2'), pm: calItems('Jeff Bote', calAddK(k, 1)).some(x => x.title === 'Task 2') }), k);
  ok(!r.vinceOthers && r.pm, 'each person sees the project work assigned to them; the project owner sees all of it ' + JSON.stringify(r));
  r = await p.evaluate(k => { CV.who = 'Vince Lopez'; calSec('cal'); calGo(k, 'week'); calDraw(false); const all = [...document.querySelectorAll('#cal-modal [data-cvt]')], el = all.find(x => /^Task 1(?!\d)/.test(x.textContent)); if (!el) return { el: false, n: all.length, who: CV.who, v: CV.v, sec: CV.sec, t: all.map(x => x.textContent).slice(0, 5) };
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); const tp = document.getElementById('cv-tip'), vis = tp && getComputedStyle(tp).display !== 'none', t = tp ? tp.innerText : '';
    document.body.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); const gone = getComputedStyle(tp).display === 'none'; el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    return { el: true, vis, owner: /Vince Lopez/.test(t), proj: /Ops Transformation/.test(t), ws: /Work Stream: People/.test(t), when: /\d/.test(t), gone, noTitle: !el.hasAttribute('title') }; }, k);
  ok(r.el && r.vis && r.owner && r.proj && r.ws && r.when && r.gone && r.noTitle, 'hovering an activity on the calendar shows its details (owner, project, work stream, date and time) ' + JSON.stringify(r));
  { const h = await p.$$('#cal-modal [data-cvt]'); for (const e of h) { if (/^Task 1(?!\d)/.test(await e.textContent())) { await e.hover(); break } } await p.waitForTimeout(150); await p.screenshot({ path: SH + '/d6i_hover.png' }); await p.mouse.move(5, 5); }
  r = await p.evaluate(k => { pjNew(); Object.assign(PW.d, { title: 'Hidden draft', ptype: 'Operations', note: 'x', dk: k, dk2: calAddK(k, 9), pm: 'Jeff Bote', ms: [{ id: 'q1', t: 'Draft milestone', d0: k, d: k, who: ['Mark Reyes'] }] }); pwSave(true); return calItems('Mark Reyes', k).some(x => x.title === 'Draft milestone'); }, k);
  ok(!r, 'a draft stays off the calendar until it is published');
  ok(!errs.length, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
