# Dec 21 (c): anyone transfers cases straight away (no approval), to anyone, the POC (IM on duty) included.
# ⇄ Transfer cases → tick one or many cases → Transfer to … → Transfer. Each new owner gets one pop-up for all their cases.
# The start-up code (Dec 21 b) and the server / shim / config are not touched.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n: raise SystemExit("anchor %d/%d: %s" % (c, n, a[:120]))
    s = s.replace(a, b)
# no approval (the old approval flow stays in the code, switched off; only older automated tests switch it on)
rep("function needApproval(){return !SIMON&&!!codName()&&!amCod()}",
    "var XFER_APPROVAL=false;   /* Dec 21 (c): transfers need no approval any more */\nfunction needApproval(){return XFER_APPROVAL&&!SIMON&&!!codName()&&!amCod()}")
# anyone may tick any open case
rep("function selOk(c){return c&&!c.closed&&(isLead()||SIMON||c.owner===ME.name||(typeof hoqBoss==='function'&&hoqBoss())||(c.owner===QUEUE&&!!c.qho))}",
    "function selOk(c){return c&&!c.closed&&(XFER_APPROVAL?(isLead()||SIMON||c.owner===ME.name||(typeof hoqBoss==='function'&&hoqBoss())||(c.owner===QUEUE&&!!c.qho)):true)}")
# everyone uses the direct transfer with one pop-up per new owner; "Next available agent" still works as before
rep("const selAsg=()=>!SIMON&&amCod();   /* the IM on duty; with nobody on duty, managers keep the usual Transfer bar */",
    "const selAsg=()=>!SIMON&&(XFER_APPROVAL?amCod():true);   /* Dec 21 (c): everyone transfers straight away */")
rep("function bulkGo(pick){if(!SELX)return;if(selAsg())return selAssign(pick);",
    "function bulkGo(pick){if(!SELX)return;if(selAsg()&&(pick||SELX.to)&&(pick||SELX.to)!=='__next')return selAssign(pick);")
# the bar reads Transfer for everyone, lists the POC too, and keeps "Next available agent"
rep("btn.innerHTML=SELX?'✕ Done selecting':AS?'⇄ Assign cases':'⇄ Transfer cases';", "btn.innerHTML=SELX?'✕ Done selecting':'⇄ Transfer cases';")
rep("const ag=STAFF.filter(p=>!isMgr(p)&&!(typeof vmTeam==='function'?vmTeam(p.name):isVMR(p))&&!isCodP(p)).sort(",
    "const ag=STAFF.filter(p=>!isMgr(p)&&!(typeof vmTeam==='function'?vmTeam(p.name):isVMR(p))&&(!XFER_APPROVAL||!isCodP(p))).sort(")
rep("""<span class="font-semibold nw">${AS?'New case owner':'Transfer to'}</span>""", """<span class="font-semibold nw">Transfer to</span>""")
rep("""${AS?`<option value="" ${!SELX.to||SELX.to==='__next'?'selected':''}>Choose the new case owner…</option>`:`<option value="__next" ${SELX.to==='__next'?'selected':''}>Next available agent (for each case)</option>`}""",
    """<option value="__next" ${!SELX.to||SELX.to==='__next'?'selected':''}>Next available agent (for each case)</option>""")
rep("""${esc(p.name)}${onShiftAt(p,now)?'':' (off shift)'}${p.status==='unavailable'?' (unavailable)':''}</option>`).join('')}</select><button id="bx-go\"""",
    """${esc(p.name)}${isCodP(p)?' (Incident Manager POC)':''}${onShiftAt(p,now)?'':' (off shift)'}${p.status==='unavailable'&&!isCodP(p)?' (unavailable)':''}</option>`).join('')}</select><button id="bx-go\"""")
rep(""">${AS?'Assign':'Transfer'} ${n} case(s)</button>""", """>Transfer ${n} case(s)</button>""")
# the log and the pop-up say "transferred"
rep(" const by=SIM_USER+(amCod()?' (IM on duty)':''),moved=[];let skip=0;", " const by=SIM_USER+(amCod()?' (Incident Manager POC)':''),moved=[];let skip=0;")
rep("reassign(c,to,`Assigned by ${by}`+(was===QUEUE?' from the Queue':''),SIM_USER);", "reassign(c,to,`Transferred by ${by}`+(was===QUEUE?' from the Queue':''),SIM_USER);")
rep("glog('Cases assigned',SIM_USER,`${moved.length} case(s) to ${to}`);note(moved.length?`${moved.length} case(s) assigned to ${to}",
    "glog('Cases transferred',SIM_USER,`${moved.length} case(s) to ${to}`);note(moved.length?`${moved.length} case(s) transferred to ${to}")
rep("from:n===1?'Case assigned to you':n+' cases assigned to you',by,message:`${by} assigned ${n===1?'this case':'these '+n+' cases'} to you: ${ids.join(', ')}.`",
    "from:n===1?'Case transferred to you':n+' cases transferred to you',by,message:`${by} transferred ${n===1?'this case':'these '+n+' cases'} to you: ${ids.join(', ')}.`")
# the case window: the POC is in the list too
rep("const opts=pool().map(x=>`<option value=\"${esc(x.name)}\" ${x.name===c.owner?'selected':''}>${esc(x.name)} · ${t12(x.start)}–${t12(x.end)}${onShiftAt(x,na?new Date(na+SIM_OFFSET):now)?'':' (off shift)'}</option>`).join('');",
    "const opts=(XFER_APPROVAL?pool():pool().concat(STAFF.filter(p=>isCodP(p)&&!pool().includes(p)))).map(x=>`<option value=\"${esc(x.name)}\" ${x.name===c.owner?'selected':''}>${esc(x.name)}${isCodP(x)?' (Incident Manager POC)':''} · ${t12(x.start)}–${t12(x.end)}${onShiftAt(x,na?new Date(na+SIM_OFFSET):now)?'':' (off shift)'}</option>`).join('');")
# wording about the Queue
rep("case moved to the Queue for the IM on duty to assign (tick it in ⇄ Assign cases)", "case moved to the Queue (anyone can transfer it: ⇄ Transfer cases)", 5)
rep("'Waiting for '+esc(hoqWho())+' to assign them to a new case owner (⇄ Assign cases, above the case list)'", "'Waiting for a new case owner: anyone can transfer them (⇄ Transfer cases, above the case list)'")
rep("At your EOS your open case${n===1?'':'s'} go${n===1?'es':''} to the Queue: ${esc(hoqWho())} assigns ${n===1?'it':'them'} to a new case owner.",
    "At your EOS your open case${n===1?'':'s'} go${n===1?'es':''} to the Queue, where anyone can transfer ${n===1?'it':'them'} to a new case owner.")
rep("note(n+' case'+(n===1?'':'s')+' moved to the Queue: '+hoqWho()+' assigns them');", "note(n+' case'+(n===1?'':'s')+' moved to the Queue: anyone can transfer them');")
rep("At EOS open cases go to the Queue, and the IM on duty assigns them to a new case owner.", "At EOS open cases go to the Queue; anyone can transfer cases to anyone (the POC too), no approval needed.")
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
# ---- part 2: "Next available agent" transfers also give one pop-up per new owner; an old waiting request does not block ----
s = open(p, encoding="utf-8").read()
rep("let n=0,skip=0;\nconst ask=needApproval();batchR(()=>ids.forEach(id=>{const c=getCase(id);if(!selOk(c)||c.xreq){skip++;return}",
    "let n=0,skip=0;const GRP={};\nconst ask=needApproval();batchR(()=>ids.forEach(id=>{const c=getCase(id);if(!selOk(c)||(ask&&c.xreq)){skip++;return}if(!ask&&c.xreq){logc(c,'Transfer request closed',SIM_USER,`${SIM_USER} transferred the case; the request by ${c.xreq.by} is closed`);c.xreq=null}")
rep("reassign(c,t,`Transferred by ${SIM_USER} (several cases)`,SIM_USER);n++}));",
    "reassign(c,t,`Transferred by ${SIM_USER} (several cases)`,SIM_USER);if(c.owner===t){if(c.qho)c.qho=null;(GRP[t]=GRP[t]||[]).push(c)}n++}));if(!ask)Object.keys(GRP).forEach(t=>selNotify(t,GRP[t],SIM_USER+(amCod()?' (Incident Manager POC)':'')));")
# the single-case Transfer in the case window: an old waiting request does not block it any more
rep("if(c.xreq){note('A transfer request for this case is already waiting for the Incident Manager POC');return}if(needApproval())",
    "if(c.xreq&&needApproval()){note('A transfer request for this case is already waiting for the Incident Manager POC');return}if(c.xreq){logc(c,'Transfer request closed',SIM_USER,`${SIM_USER} transferred the case; the request by ${c.xreq.by} is closed`);c.xreq=null}if(needApproval())")
open(p, "w", encoding="utf-8").write(s)
print("patched (2)", p, len(s))
