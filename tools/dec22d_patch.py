"""Dec 22 (d): a manual transfer and a change of the Incident Manager POC on duty are checked against the database.
A few seconds after the change the page reads the saved copy back. If it is not there, the change is sent again (up to 3
times); if it still is not saved, a clear message says so (with the reason), instead of the change going back on refresh."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'web/im_logic.html'
s = open(P, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)

VER_OLD = 'Version Dec 22 (c)'
rep(VER_OLD, 'Version Dec 22 (d)')

JS = r"""
/* ===================== Dec 22 (d): saved-or-not check for manual transfers and the POC on duty =====================
   After ⇄ Transfer cases, the case window's Transfer, or a change of the Incident Manager POC, the page reads the saved
   copy back from the database (after 4 s, 12 s and 30 s). When the database does not have the change yet and this screen
   still shows it, the change is sent again. If it is still not saved after the last try, a message says so. */
var VFY={c:{},cod:null};
function vfyNote(t){try{note(t)}catch(e){}}
const vfyF=c=>({owner:c.owner,xfer:J(c.xfer||null),mh:J(c.mh||null),credit:J(c.credit||null),qho:J(c.qho||null),eos:J(c.eos||null)});
function vfyCase(id,to){if(SIMON||!DBON||!id||!to)return;const v=VFY.c[id]={to,n:0,at:Date.now()-50,f:null};setTimeout(()=>{const c=getCase(id);if(c&&c.owner===to)v.f=vfyF(c)},0);[4000,12000,30000].forEach((ms,k)=>setTimeout(()=>vfyCaseRun(id,v,k===2),ms))}
function vfyCaseRun(id,v,last){if(VFY.c[id]!==v||!v.f)return;const c=getCase(id);if(!c||c.closed){delete VFY.c[id];return}
 const newer=x=>!!x&&x.xfer&&(+x.xfer.at||0)>v.at+1000&&x.owner!==v.to;   /* moved again by someone after this transfer: that newer move counts */
 if(newer(c)){delete VFY.c[id];return}
 dbq.doc('cases/'+id).get().then(s=>{const d=s&&s.exists?s.data():null;if(d&&(d.owner===v.to||newer(d))){delete VFY.c[id];return}
  if(c.owner!==v.to){Object.assign(c,J(v.f));try{render();if(openId===id)renderCase()}catch(e){}}   /* this screen took the old copy back: show the transfer again */
  v.n++;(d?dbq.doc('cases/'+id).update(J(v.f)):dbq.doc('cases/'+id).set(fullDoc(c))).then(()=>{},e=>{if(last)vfyNote(`⚠ ${id}: could not save the transfer to ${v.to}: ${(e&&(e.message||e.code))||'error'}`)});
  if(last){delete VFY.c[id];setTimeout(()=>dbq.doc('cases/'+id).get().then(s2=>{const d2=s2&&s2.exists?s2.data():null;if(!(d2&&(d2.owner===v.to||newer(d2))))vfyNote(`⚠ ${id}: the transfer to ${v.to} could not be saved${d2&&d2.owner?` (the database still has ${d2.owner})`:''}. Please reboot the app (Manage app → Reboot app) and transfer it again.`)},()=>{}),8000)}},()=>{})}
function vfyCod(n){if(SIMON||!DBON)return;const v=VFY.cod={n:n||'',at:Date.now()-50,cur:J(COD.cur||null),hist:J(COD.hist||[])};[4000,12000,30000].forEach((ms,k)=>setTimeout(()=>vfyCodRun(v,k===2),ms))}
function vfyCodRun(v,last){if(VFY.cod!==v)return;const newer=x=>!!(x&&x.cur&&(+x.cur.from||0)>v.at+1000)||!!(x&&!x.cur&&(+x.ts||0)>v.at+1000);
 if(newer(COD)&&(codName()||'')!==v.n){VFY.cod=null;return}   /* set again since (here or on another screen): that newer choice counts */
 dbq.doc('config/cod').get().then(s=>{const d=s&&s.exists?s.data():null,got=(d&&d.cur&&d.cur.n)||'';if(got===v.n||newer(d)){VFY.cod=null;return}
  if((codName()||'')!==v.n){COD={cur:J(v.cur),hist:J(v.hist)};try{render()}catch(e){}}
  dbq.doc('config/cod').set({cur:J(v.cur),hist:J(v.hist),ts:Date.now()}).then(()=>{},e=>{if(last)vfyNote('⚠ Could not save the Incident Manager POC: '+((e&&(e.message||e.code))||'error'))});
  if(last){VFY.cod=null;setTimeout(()=>dbq.doc('config/cod').get().then(s2=>{const d2=s2&&s2.exists?s2.data():null;if(((d2&&d2.cur&&d2.cur.n)||'')!==v.n&&!newer(d2))vfyNote(`⚠ The Incident Manager POC (${v.n||'Nobody'}) could not be saved. Please reboot the app (Manage app → Reboot app) and set it again.`)},()=>{}),8000)}},()=>{})}
/* hooks: the transfer functions and the POC drop-down stay exactly as they are; only the check is added after them */
{const _rv=reassign;reassign=function(c,to,why,by){const r=_rv.apply(this,arguments);try{if(c&&by&&by!=='System'&&to&&to!==QUEUE&&c.owner===to)vfyCase(c.id,to)}catch(e){}return r}}
{const _cs=codSet;codSet=function(n){const was=codName();const r=_cs.apply(this,arguments);try{if(codName()!==was)vfyCod(codName())}catch(e){}return r}}
"""
anchor = "/* one pop-up for the new owner with every case (not one per case) */"
rep(anchor, JS + anchor)
open(P, 'w', encoding='utf-8').write(s); print('ok')
