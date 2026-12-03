// Live check (Dec 3 b): an agent can click the Shift Schedule, plot OT with a reason (real clicks) and change the day's shift;
// it saves through the server and shows on a manager's screen. Names, roles, upload / template / export / add are only for the
// IM Manager, Developer and June John Cruz.
// Usage: python tests/live_host.py . 8765 & node tests/live_dec3b.js 8765
const { chromium } = require('playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const url = 'http://127.0.0.1:' + process.argv[2] + '/';
  const b = await chromium.launch();
  const open = async () => { const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200))); await p.goto(url); await sleep(3500); const f = p.frames().find(x => x.url().includes('/app')); return { p, f, errs }; };
  let fails = 0; const check = (n, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
  const wait = async (X, fn, arg, max = 8000) => { const t = Date.now(); while (Date.now() - t < max) { if (await X.f.evaluate(fn, arg)) return Date.now() - t; await sleep(25); } return -1; };
  const A = await open(), M = await open(), J = await open();
  await M.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} if (!STAFF.some(p => p.name === 'Lea Agent')) { const x = { name: 'Lea Agent', role: 'Incident Manager', shift: '00:00-23:59', start: '00:00', end: '23:59', days: [1, 1, 1, 1, 1, 1, 1] }; x.sch = mkSch(x); STAFF.push(x); } const L = STAFF.find(p => p.name === 'Lea Agent'), D = wall(simNow()), t = new Date(D.getFullYear(), D.getMonth(), D.getDate() + 1), kk = t.getMonth() === D.getMonth() ? dkey(t) : dkey(new Date(D.getFullYear(), D.getMonth(), D.getDate() - 1)); L.msch = Object.assign({}, L.msch || {}, { [kk]: 'OFF' }); sRefresh(true); });
  await wait(A, () => STAFF.some(p => p.name === 'Lea Agent' && p.msch && Object.values(p.msch).includes('OFF')));
  const agent = await A.f.evaluate(() => { const p = STAFF.find(x => x.name === 'Lea Agent'); ME = { role: 'agent', name: p.name }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render(); return p.name; });
  await M.f.evaluate(() => { ME = { role: 'manager', name: 'Jeff Bote' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render() });
  await J.f.evaluate(() => { ME = { role: 'manager', name: 'June John Cruz' }; applyMe(); saveMe(); lpHide(); try { hideWelcome() } catch (e) {} render() });
  const perms = X => X.f.evaluate(() => { openSettings(); setTabTo('shift'); const body = document.getElementById('set-body'), txt = body.innerText, nameIn = body.querySelector('tbody input'), roleSel = body.querySelector('tbody select');
    return { upload: /Upload Shift Schedule/.test(txt) && !!body.querySelector('button[onclick*="sf"]') && body.querySelector('button[onclick*="sf"]').offsetParent !== null, export: !!body.querySelector('button[onclick="sExport()"]') && body.querySelector('button[onclick="sExport()"]').offsetParent !== null, add: !!body.querySelector('button[onclick="sAdd()"]') && body.querySelector('button[onclick="sAdd()"]').offsetParent !== null, nameEdit: !!nameIn && !nameIn.disabled, roleEdit: !!roleSel && !roleSel.disabled, del: !!body.querySelector('button[onclick^="sDel("]'), blocked: !!body.querySelector('.pointer-events-none') }; });
  const pa = await perms(A), pm = await perms(M), pj = await perms(J);
  check('an agent sees the schedule without name / role editing, upload, export, add or remove', !pa.upload && !pa.export && !pa.add && !pa.nameEdit && !pa.roleEdit && !pa.del && !pa.blocked, pa);
  check('the IM Manager has them all', pm.upload && pm.export && pm.add && pm.nameEdit && pm.roleEdit && pm.del, pm);
  check('June John Cruz has them all', pj.upload && pj.export && pj.add && pj.nameEdit && pj.roleEdit && pj.del, pj);
  const blocked = await A.f.evaluate(() => { const n = STAFF.length; sAdd(); return STAFF.length === n; });
  check('an agent cannot add a person even by calling it', blocked);

  // the agent clicks a day with the mouse, plots OT and saves it with a reason
  const k = await A.f.evaluate(() => { const D = wall(simNow()), t = new Date(D.getFullYear(), D.getMonth(), D.getDate() + 1); return t.getMonth() === D.getMonth() ? dkey(t) : dkey(new Date(D.getFullYear(), D.getMonth(), D.getDate() - 1)); });
  const before = await A.f.evaluate(n => OTS.filter(o => o.by === n).length, agent);
  const idx = await A.f.evaluate(n => STAFF.findIndex(p => p.name === n), agent);
  await A.f.locator(`#settings .sch-tile[onclick="otOpen(${idx},'${k}')"]`).click({ timeout: 5000 });
  await sleep(300);
  // Dec 3 (g): the day pop-up only shows OT; the agent plots it in the calendar (button in the pop-up) with the mouse
  const pop = await A.f.evaluate(() => ({ free: [...document.querySelectorAll('#ot-card button.ot-free')].map(b => (b.getAttribute('title') || '').slice(0, 5)).filter(Boolean), tog: document.querySelectorAll('#ot-card button[onclick^="otTog"]').length }));
  check('the agent\'s click opens the day (view only for OT) in 30-minute tiles', pop.free.length > 0 && pop.tog === 0, pop);
  await A.f.locator('#ot-card button:has-text("Plot OT in the Calendar")').click(); await sleep(300);
  const t0 = pop.free[pop.free.length - 1], tm = (+t0.slice(0, 2)) * 60 + (+t0.slice(3)) + 30, t1 = String(Math.floor(tm / 60) % 24).padStart(2, '0') + ':' + String(tm % 60).padStart(2, '0');
  await A.f.fill('#cio-t1', t0); await A.f.fill('#cio-t2', t1 === '00:00' ? '00:00' : t1); await A.f.locator('#cio-t2').dispatchEvent('change'); await sleep(100);
  await A.f.locator('#cio-reason').fill('Backlog cleanup'); await A.f.locator('#cal-item button:has-text("Save OT")').click(); await sleep(300);
  await A.f.evaluate(() => { try { calClose() } catch (e) {} });
  const mine = await A.f.evaluate(n => OTS.filter(o => o.n === n && o.by === n).map(o => ({ k: o.kind, r: o.reason, by: o.by })), agent);
  check('the agent\'s OT is saved with its type and reason', mine.length === before + 1 && /pre|post|far/.test(mine[0].k) && mine[0].r === 'Backlog cleanup' && mine[0].by === agent, mine);
  const ms = await wait(M, n => OTS.some(o => o.n === n && o.by === n && o.reason === 'Backlog cleanup'), agent);
  check('…and shows on the manager\'s screen within about a second', ms >= 0 && ms < 2500, ms);
  // Dec 3 (c): shift changes are for the three admins only; agents plot OT on their own row only (others: view only)
  const day = await A.f.evaluate(() => { const D = wall(simNow()), t = new Date(D.getFullYear(), D.getMonth(), D.getDate() + 3); return dkey(t); }); await A.f.evaluate(() => { openSettings(); setTabTo('shift'); });
  const ash = await A.f.evaluate(([i, d]) => { otClose(); otOpen(i, d); const e = document.getElementById('ot-shift'); const r = { input: !!e && !e.disabled && e.offsetParent !== null }; try { if (e) { e.value = '07:00-16:00'; otShiftSave(); } } catch (x) {} otClose(); return r; }, [idx, day]);
  await sleep(1500);
  const unchanged = await M.f.evaluate(([n, d]) => { const p = STAFF.find(x => x.name === n); return !(p && p.msch && p.msch[d] === '07:00-16:00'); }, [agent, day]);
  check('an agent cannot change a shift in the pop-up (only the IM Manager, Developer and June John Cruz)', !ash.input && unchanged, { ash, unchanged });
  const other = await A.f.evaluate(([n, k]) => { const o = STAFF.find(p => p.name !== n && !isMgr(p)).name; const i = STAFF.findIndex(p => p.name === o); otOpen(i, k); const r = { tog: document.querySelectorAll('#ot-card button[onclick^="otTog"]').length, calBtn: [...document.querySelectorAll('#ot-card button')].some(b => /Plot OT in the Calendar/.test(b.textContent)) }; otClose(); try { calItemClose() } catch (e) {} calOtNew(o, k); r.form = !!document.getElementById('cio-t1') && !document.getElementById('cal-item').classList.contains('hidden'); try { calItemClose() } catch (e) {} return r; }, [agent, k]);
  check('an agent cannot plot OT for other people (view only; no OT form for them)', other.tog === 0 && !other.calBtn && !other.form, other);
  const msh = await M.f.evaluate(([n, d]) => { openSettings(); setTabTo('shift'); const i = STAFF.findIndex(p => p.name === n); otOpen(i, d); const e = document.getElementById('ot-shift'); const ok = !!e && !e.disabled; if (ok) { e.value = '07:00-16:00'; otShiftSave(); } otClose(); return ok; }, [agent, day]);
  const ms2 = await wait(A, ([n, d]) => { const p = STAFF.find(x => x.name === n); return !!p && p.msch && p.msch[d] === '07:00-16:00'; }, [agent, day]);
  check('the manager can change the shift; it saves and shows on the agent\'s screen', msh && ms2 >= 0, { msh, ms2 });
  const mOt = await M.f.evaluate(([n, k]) => { closeSettings(); calOtNew(n, k); const r = !!document.getElementById('cio-n') && document.getElementById('cio-n').tagName === 'SELECT' && document.getElementById('cio-n').value === n; try { calItemClose() } catch (e) {} return r ? 1 : 0; }, [agent, k]);
  check('the manager can plot OT for anyone (calendar OT form with a person picker)', mOt > 0, mOt);
  // Dec 3 (h): the agent clicks a time in the calendar → Plot OT / Add event; Plot OT saves live
  const k2 = day; // the manager set this day's shift to 07:00-16:00 above (the test agent works 00:00-23:59 on other days)
  const slotM = await A.f.evaluate(([n, k]) => { closeSettings(); calOpen(k); calSec('cal'); calView('day'); const S = otShiftSet(otPers(n), calD(k)), busy = new Set(); otDay(n, k).forEach(o => { for (let m = o.a; m < o.b; m += 30) busy.add(m) }); for (let m = 1410; m >= 0; m -= 30) if (!S.has(m) && !busy.has(m) && !S.has(m + 30)) return m; return -1; }, [agent, k2]);
  const lab = slotM < 0 ? '' : ((Math.floor(slotM / 60) % 12 || 12) + (slotM % 60 ? ':30' : '') + (slotM < 720 ? ' AM' : ' PM'));
  await A.f.locator(`#cal-modal .tg-c[data-k="${k2}"] .tg-s[data-t="${lab}"]`).click({ timeout: 5000 }); await sleep(200);
  const pk = await A.f.evaluate(() => ({ ot: !!document.getElementById('pk-ot'), ev: !!document.getElementById('pk-ev') }));
  check('Dec 3 (h): an agent clicking a time in the calendar gets the Plot OT / Add event pop-up', pk.ot && pk.ev, { pk, slotM });
  await A.f.locator('#pk-ot').click(); await sleep(200);
  await A.f.evaluate(m => { const T = x => String(Math.floor(x / 60) % 24).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); document.getElementById('cio-t1').value = T(m); document.getElementById('cio-t2').value = T(m + 30); }, slotM);
  await A.f.locator('#cio-reason').fill('Live OT from the calendar'); await A.f.locator('#cal-item button:has-text("Save OT")').click(); await sleep(200);
  const msOt = await wait(M, ([n, k]) => OTS.some(o => o.n === n && o.d === k && o.reason === 'Live OT from the calendar'), [agent, k2]);
  check('…Plot OT saves the OT and it shows on the manager\'s screen within about a second', msOt >= 0 && msOt < 2500, msOt);
  await A.f.evaluate(() => { try { calClose() } catch (e) {} });

  // ---------- calendar: own items, team activities for everyone, live on other screens ----------
  const today = await A.f.evaluate(() => calTodayK());
  const own = await A.f.evaluate(k => { closeSettings(); calOpen(k); calItemNew(k); document.getElementById('ci-title').value = 'My 1:1 prep'; document.getElementById('ci-t1').value = '09:00'; calItemSave(); const sAll = (() => { calItemNew(k); document.getElementById('ci-title').value = 'Agent all'; try { ci('scope', 'all') } catch (e) {} document.getElementById('ci-t1').value = '09:30'; calItemSave(); return CAL.some(x => x.title === 'Agent all'); })(); calItemClose(); calClose(); return { mine: CAL.some(x => x.title === 'My 1:1 prep' && x.scope !== 'all'), sAll }; }, today);
  check('an agent can add their own calendar items, but not an activity for everyone', own.mine && !own.sAll, own);
  await sleep(1200);
  const mSees = await M.f.evaluate(() => ({ list: calFor('Jeff Bote', calTodayK()).some(x => x.title === 'My 1:1 prep'), stored: CAL.some(x => x.title === 'My 1:1 prep') }));
  check('an agent\'s own item is not on the manager\'s calendar', !mSees.list && mSees.stored, mSees);
  await M.f.evaluate(k => { calOpen(k); calItemNew(k); document.getElementById('ci-title').value = 'Live team huddle'; ci('scope', 'all'); document.getElementById('ci-t1').value = '15:00'; calItemSave(); calClose(); }, today);
  const ms3 = await wait(A, () => calFor(calMe(), calTodayK()).some(x => x.title === 'Live team huddle' && x.scope === 'all'));
  check('a manager\'s activity for everyone shows on an agent\'s calendar within about a second', msOt >= 0 && msOt < 2500, msOt);
  const ms4 = await wait(J, () => calFor(calMe(), calTodayK()).some(x => x.title === 'Live team huddle'));
  check('…and on everyone else\'s', ms4 >= 0, ms4);
  // Dec 3 (e): an item for specific people only reaches them
  await M.f.evaluate(([k, n]) => { calOpen(k); calAt(k, 17 * 60); document.getElementById('ci-title').value = 'Live 1:1 with agent'; ci('scope', 'people'); calPplAdd(n); calItemSave(); calClose(); }, [today, agent]);
  const ms5 = await wait(A, () => calFor(calMe(), calTodayK()).some(x => x.title === 'Live 1:1 with agent'));
  await sleep(800);
  const jSees = await J.f.evaluate(() => ({ list: calFor(calMe(), calTodayK()).some(x => x.title === 'Live 1:1 with agent'), stored: CAL.some(x => x.title === 'Live 1:1 with agent') }));
  check('an item for a specific person shows on that person\'s screen, not on others\'', ms5 >= 0 && ms5 < 2500 && jSees.stored && !jSees.list, { ms5, jSees });
  // Dec 3 (i): a several-day event with a task over several days saves and shows live; the Developer's background reaches everyone
  await M.f.evaluate(k => { calOpen(k); calAt(k, 9 * 60); document.getElementById('ci-title').value = 'Live 3-day offsite'; document.getElementById('ci-date2').value = calAddK(k, 2); document.getElementById('ci-t2').value = '17:00'; ci('scope', 'all'); document.getElementById('cs-t').value = 'Book the bus'; document.getElementById('cs-dt').value = k; document.getElementById('cs-d2').value = calAddK(k, 1); calSubAdd(); calItemSave(); calClose(); }, today);
  const ms6 = await wait(A, k => { const it = CAL.find(x => x.title === 'Live 3-day offsite'); return !!it && it.dk2 === calAddK(k, 2) && [0, 1, 2].every(i => calFor(calMe(), calAddK(k, i)).some(x => x.id === it.id)) && it.subs.some(x => x.t === 'Book the bus' && x.d2 === calAddK(k, 1)); }, today);
  check('Dec 3 (i): a 3-day event (with a task over 2 days) saves and shows on the other screens on each day', ms6 >= 0 && ms6 < 2500, ms6);
  const bgOk = await M.f.evaluate(() => new Promise(res => { const c = document.createElement('canvas'); c.width = 400; c.height = 250; const g = c.getContext('2d'); g.fillStyle = '#946'; g.fillRect(0, 0, 400, 250); c.toBlob(bl => { const me0 = ME; ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); calBgSet(new File([bl], 'bg.png', { type: 'image/png' })); setTimeout(() => { const v = CALBGT; ME = me0; applyMe(); res(v.slice(0, 40)); }, 600); }, 'image/png'); }));
  const ms7 = await wait(A, v => CALBGT.slice(0, 40) === v && CALBGT.length > 100, bgOk);
  const aBg = await A.f.evaluate(() => { calOpen(); const r = /url\(/.test(document.getElementById('cal-modal').style.background); calClose(); return r; });
  check('…a background uploaded by the Developer shows on everyone\'s calendar within about a second', !!bgOk && ms7 >= 0 && ms7 < 2500 && aBg, { ms7, aBg });
  await M.f.evaluate(() => { const me0 = ME; ME = { role: 'manager', name: 'Arianne Escabillas' }; applyMe(); calBgClear(); ME = me0; applyMe(); });
  const ms8 = await wait(J, () => !CALBGT);
  check('…and removing it clears it for everyone', ms8 >= 0, ms8);
  // Dec 3 (j): a manager adds a log-in (wrongly Absent / not saved by the system): saved to the database at once, seen on every screen
  const fixK = today;
  const fx = await M.f.evaluate(([n, k]) => { attFixOpen(n, k); const ok0 = !!document.getElementById('attf-t'); document.getElementById('attf-t').value = '00:05'; document.getElementById('attf-r').value = 'The system did not save the log-in'; attFixSave(); const a = ATT[attId(n, k)]; return { ok0, in: a && a.in, by: a && a.fix && a.fix.by }; }, [agent, fixK]);
  const ms9 = await wait(J, ([n, k, t]) => { const a = ATT[attId(n, k)]; return !!a && +a.in === t && !!a.fix; }, [agent, fixK, fx.in]);
  check('Dec 3 (j): a log-in added by a manager is saved to the database and shows on the other screens within about a second', fx.ok0 && !!fx.in && ms9 >= 0 && ms9 < 2500, { fx, ms9 });
  await J.p.reload(); await sleep(3500); J.f = J.p.frames().find(x => x.url().includes('/app')) || J.f;
  const ms10 = await wait(J, ([n, k, t]) => { const a = ATT[attId(n, k)]; return !!a && +a.in === t && !!a.fix; }, [agent, fixK, fx.in], 12000);
  check('…and it is still there after a reload (kept in the database)', ms10 >= 0, ms10);
  // Dec 3 (k): Jeff sets his weekly schedule once in Calendar › Settings; it saves and reaches the other screens
  const wkOk = await M.f.evaluate(() => { calOpen(); calSec('set'); const e = [...document.querySelectorAll('#cal-modal .ms-in')].find(x => x.getAttribute('data-d') === '2'); if (!e) return false; e.value = '09:30-18:30'; const i = STAFF.findIndex(p => p.name === 'Jeff Bote'); calMySchedSave(i); calClose(); return STAFF[i].sch[2] === '09:30-18:30'; });
  const ms11 = await wait(A, () => { const p = STAFF.find(x => x.name === 'Jeff Bote'); return !!p && Array.isArray(p.sch) && p.sch[2] === '09:30-18:30'; });
  check('Dec 3 (k): a weekly schedule Jeff sets in the calendar saves and shows on the other screens', wkOk && ms11 >= 0 && ms11 < 3000, { wkOk, ms11 });
  // Dec 4: a project (manager, milestones, tasks with assignees) saves live; the assignee sees it and ticks only their own items
  const lpj = await M.f.evaluate(([n, k]) => { calOpen(k); calAt(k, 10 * 60); document.getElementById('ci-title').value = 'Live project'; calKeep(); CI.proj = true; CI.pm = 'Jeff Bote'; CI.ms = [{ id: 'mA', t: 'Live milestone', d: calAddK(k, 1), done: false, who: [n], ts: Date.now() }, { id: 'mB', t: 'Not theirs', d: calAddK(k, 2), done: false, who: ['June John Cruz'], ts: Date.now() }]; CI.subs = [{ id: 'sA', t: 'Live task', d: '', due: '', rem: null, done: false, who: [n], kids: [{ id: 'kA', t: 'Live subtask', done: false, who: [n], ts: Date.now() }], ts: Date.now() }]; calItemSave(); calClose(); const it = CAL.find(x => x.title === 'Live project'); return it && it.id; }, [agent, today]);
  const ms12 = await wait(A, id => { const it = CAL.find(x => x.id === id); return !!it && calVisible(it, calMe()) && (it.ms || []).length === 2; }, lpj);
  check('Dec 4: a project with milestones and tasks assigned to an agent reaches the agent\'s calendar within about a second', !!lpj && ms12 >= 0 && ms12 < 2500, ms12);
  const at = await A.f.evaluate(id => { const it = CAL.find(x => x.id === id); const edit = calCanEdit(it); calMsTick(id, 'mA', true); calMsTick(id, 'mB', true); calKidTick(id, 'sA', 'kA', true); const x = CAL.find(y => y.id === id); return { edit, mine: x.ms.find(m => m.id === 'mA').done, other: x.ms.find(m => m.id === 'mB').done, kid: x.subs[0].kids[0].done }; }, lpj);
  check('…the agent cannot edit the project but ticks their own milestone and subtask (not someone else\'s)', !at.edit && at.mine && !at.other && at.kid, at);
  const ms13 = await wait(M, id => { const x = CAL.find(y => y.id === id); return !!x && x.ms.find(m => m.id === 'mA').done && x.subs[0].kids[0].done && !x.ms.find(m => m.id === 'mB').done; }, lpj);
  check('…and the manager sees the ticks within about a second', ms13 >= 0 && ms13 < 2500, ms13);
  // Dec 4: only the Developer adds a missing log-in record
  const dv = await J.f.evaluate(() => { attAddOpen(); const june = !!document.getElementById('att-fix') && !document.getElementById('att-fix').classList.contains('hidden'); attFixClose(); return { june, can: attDevCan() }; });
  check('Dec 4: June John Cruz (not the Developer) cannot add a log-in record', !dv.june && !dv.can, dv);
  // Dec 4 (c): adding tasks one after another (each saved at once) never resets the ones added before
  await M.f.evaluate(() => { taskNew('admin'); tset('name', 'Live quick subs'); taskCreate(); });
  for (const v of ['one', 'two', 'three', 'four']) { await M.f.fill('#tk-sub', v); await M.f.press('#tk-sub', 'Enter'); await sleep(40); }
  const seenA = []; for (let i = 0; i < 15; i++) { seenA.push(await M.f.evaluate(() => { const t = TASKS.find(x => x.name === 'Live quick subs'); return (t.subs || []).map(x => x.t).join(','); })); await sleep(80); }
  await M.f.evaluate(() => taskClose());
  await M.f.evaluate(k => { calOpen(k); calAt(k, 600); document.getElementById('ci-title').value = 'Live quick tasks'; calItemSave(); }, today); await sleep(300);
  for (const v of ['t1', 't2', 't3']) { await M.f.evaluate(v => { const it = CAL.find(x => x.title === 'Live quick tasks'); calItemOpen(it.id); calViewEdit(); document.getElementById('cs-t').value = v; calSubAdd(); calItemSave(); }, v); await sleep(60); }
  const seenC = []; for (let i = 0; i < 15; i++) { seenC.push(await M.f.evaluate(() => { const t = CAL.find(x => x.title === 'Live quick tasks'); return (t.subs || []).map(x => x.t).join(','); })); await sleep(80); }
  await M.f.evaluate(() => calClose());
  check('Dec 4 (c): tasks / subtasks added one after another stay (the earlier ones are never reset while saving)', [...new Set(seenA)].join('|') === 'one,two,three,four' && [...new Set(seenC)].join('|') === 't1,t2,t3', { a: [...new Set(seenA)], c: [...new Set(seenC)] });
  check('no browser errors', !A.errs.length && !M.errs.length && !J.errs.length, A.errs.concat(M.errs, J.errs));
  await b.close(); console.log(fails ? 'RESULT: FAIL (' + fails + ')' : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
})();
