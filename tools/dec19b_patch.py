# Dec 19 (b): no Hand-over queue panel. The IM on duty ticks the cases in the case list (⇄ Assign cases), picks the new
# case owner and clicks Assign; each new owner gets ONE pop-up listing all the cases assigned to them.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n: raise SystemExit("anchor %d/%d: %s" % (c, n, a[:120]))
    s = s.replace(a, b)
Q = "(the IM on duty assigns it, or an agent asks to take it)"
# 1. the panel goes
rep('<div id="eos-xfer"></div> <div id="ho-q"></div>', '<div id="eos-xfer"></div>')
rep("setInterval(()=>{try{hoqRender()}catch(e){}},1000);", "/* Dec 19 (b): no Hand-over queue panel; the IM on duty assigns from the case list (⇄ Assign cases) */")
# 2. wording: the cases wait in the Queue for the IM on duty to assign
rep("case moved to the Hand-over queue " + Q, "case moved to the Queue for the IM on duty to assign " + "(tick it in ⇄ Assign cases)", 5)
rep("At EOS open cases go to the Hand-over queue, where the IM on duty assigns them (anyone can ask to take one).", "At EOS open cases go to the Queue, and the IM on duty assigns them to a new case owner.")
rep("At your EOS your open case${n===1?'':'s'} go${n===1?'es':''} to the Hand-over queue: ${esc(hoqWho())} assigns ${n===1?'it':'them'}, or another agent asks to take ${n===1?'it':'them'}.",
    "At your EOS your open case${n===1?'':'s'} go${n===1?'es':''} to the Queue: ${esc(hoqWho())} assigns ${n===1?'it':'them'} to a new case owner.")
rep("'Move my '+n+' open case'+(n===1?'':'s')+' to the Hand-over queue now'", "'Move my '+n+' open case'+(n===1?'':'s')+' to the Queue now'")
rep("note(n+' case'+(n===1?'':'s')+' moved to the Hand-over queue: '+hoqWho()+' assigns them');eosXferRender();render();hoqRender(true)}",
    "note(n+' case'+(n===1?'':'s')+' moved to the Queue: '+hoqWho()+' assigns them');eosXferRender();render()}")
# 3. selecting: the IM on duty (or a manager when nobody is on duty) may tick every open case; anyone may tick the cases
#    waiting in the Queue after an EOS, to ask for them (that still needs the IM on duty's approval)
rep("function selOk(c){return c&&!c.closed&&(isLead()||SIMON||c.owner===ME.name)}",
    "function selOk(c){return c&&!c.closed&&(isLead()||SIMON||c.owner===ME.name||(typeof hoqBoss==='function'&&hoqBoss())||(c.owner===QUEUE&&!!c.qho))}")
# 4. the bar: for the IM on duty it reads "New case owner … Assign N case(s)", with a quick "select the EOS cases in the Queue"
rep("function selBar(view){window.__selView=view;const b=$('sel-bar'),btn=$('sel-btn');if(btn)btn.innerHTML=SELX?'✕ Done selecting':'⇄ Transfer cases';",
    "function selBar(view){window.__selView=view;const b=$('sel-bar'),btn=$('sel-btn'),AS=selAsg();if(btn)btn.innerHTML=SELX?'✕ Done selecting':AS?'⇄ Assign cases':'⇄ Transfer cases';")
rep("""<span class="flex-1"></span><span class="font-semibold nw">Transfer to</span><select id="bx-to" onchange="SELX.to=this.value" class="border rounded-lg px-2 py-1.5 font-semibold bg-white max-w-[260px]"><option value="__next" ${SELX.to==='__next'?'selected':''}>Next available agent (for each case)</option>""",
    """${AS?selQBtn():''}<span class="flex-1"></span><span class="font-semibold nw">${AS?'New case owner':'Transfer to'}</span><select id="bx-to" onchange="SELX.to=this.value" class="border rounded-lg px-2 py-1.5 font-semibold bg-white max-w-[260px]">${AS?`<option value="" ${!SELX.to||SELX.to==='__next'?'selected':''}>Choose the new case owner…</option>`:`<option value="__next" ${SELX.to==='__next'?'selected':''}>Next available agent (for each case)</option>`}""")
rep(""">Transfer ${n} case(s)</button></div>`;b.classList.remove('hidden')}""", """>${AS?'Assign':'Transfer'} ${n} case(s)</button></div>`;b.classList.remove('hidden')}""")
# 5. assigning: at once (no approval for the IM on duty), closes any waiting request, and one pop-up per new owner
rep("function bulkGo(pick){if(!SELX)return;const to=pick||SELX.to||'__next',ids=[...SELX.ids];if(!ids.length){note('Tick at least one case');return}let n=0,skip=0;",
    "function bulkGo(pick){if(!SELX)return;if(selAsg())return selAssign(pick);const to=pick||SELX.to||'__next',ids=[...SELX.ids];if(!ids.length){note('Tick at least one case');return}let n=0,skip=0;")
add = r'''
/* ===================== Dec 19 (b): assigning several cases at once (IM on duty) =====================
   No Hand-over queue panel. The IM on duty clicks ⇄ Assign cases above the case list, ticks the cases (one by one, "Select all
   on this page", or "☑ Select the N cases waiting in the Queue" after an EOS), picks the new case owner and clicks Assign.
   The cases move at once (no approval: the IM on duty is the approver) and the new owner gets ONE pop-up that lists every
   case assigned to them. Agents can still tick cases waiting in the Queue to ask for them; that request still needs the
   IM on duty's approval, as any transfer. */
const selAsg=()=>!SIMON&&amCod();   /* the IM on duty; with nobody on duty, managers keep the usual Transfer bar */
function selQBtn(){const L=CASES.filter(c=>c&&!c.closed&&c.owner===QUEUE);if(!L.length)return '';const all=L.every(c=>SELX.ids.has(c.id));return `<button onclick="selQueue(${!all})" class="px-2 py-1 rounded border bg-white font-semibold nw" title="The cases waiting in the Queue (for example after an agent's end of shift)">${all?'☐ Unselect':'☑ Select'} the ${L.length} case${L.length===1?'':'s'} in the Queue</button>`}
function selQueue(on){if(!SELX)return;CASES.filter(c=>c&&!c.closed&&c.owner===QUEUE).forEach(c=>{if(on)SELX.ids.add(c.id);else SELX.ids.delete(c.id)});render()}
function selAssign(pick){const to=pick||SELX.to,ids=[...SELX.ids];if(!ids.length){note('Tick at least one case');return}if(!to||to==='__next'){note('Choose the new case owner');try{$('bx-to').focus()}catch(e){}return}
 const by=SIM_USER+(amCod()?' (IM on duty)':''),moved=[];let skip=0;
 batchR(()=>ids.forEach(id=>{const c=getCase(id);if(!c||c.closed||c.owner===to){skip++;return}
  if(c.xreq){logc(c,'Transfer request closed',SIM_USER,`${SIM_USER} assigned the case to ${to}; the request by ${c.xreq.by} is closed`);c.xreq=null}
  const was=c.owner;reassign(c,to,`Assigned by ${by}`+(was===QUEUE?' from the Queue':''),SIM_USER);if(c.qho)c.qho=null;queueSave(c);moved.push(c)}));
 if(moved.length)selNotify(to,moved,by);
 glog('Cases assigned',SIM_USER,`${moved.length} case(s) to ${to}`);note(moved.length?`${moved.length} case(s) assigned to ${to}${skip?` · ${skip} skipped (closed, or already with ${to})`:''}`:'Nothing to assign (already with that person)');
 if(moved.length){SELX=null;render();try{xreqRender()}catch(e){}}}
/* one pop-up for the new owner with every case (not one per case) */
function selNotify(to,L,by){if(!to||profileKey(to)===profileKey(SIM_USER))return;const ids=L.map(c=>c.id),n=ids.length;
 try{sendAgentNotice(to,n===1?'Case assigned to you':n+' cases assigned to you',`${by} assigned ${n===1?'this case':'these '+n+' cases'} to you: ${ids.join(', ')}.`,ids[0])}catch(e){}}
'''
anchor = "/* Dec 19 (b): no Hand-over queue panel; the IM on duty assigns from the case list (⇄ Assign cases) */"
rep(anchor, anchor + add)
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
# ---- part 2: the Queue strip wording, and the pop-up shows every case and who assigned them ----
s = open(p, encoding="utf-8").read()
rep("<div class=\"text-[11px] text-gray-600\">${on?on+' agent'+(on===1?'':'s')+' online: assigning now…':",
    "<div class=\"text-[11px] text-gray-600\">${!HOQ_AUTO&&L.every(c=>c.qho)?'Waiting for '+esc(hoqWho())+' to assign them to a new case owner (⇄ Assign cases, above the case list)':on?on+' agent'+(on===1?'':'s')+' online: assigning now…':")
rep("rows:[['Case #',esc(m.caseId)],['From',esc(m.from)]]", "rows:[[m.ids&&m.ids.length>1?'Cases':'Case #',esc(m.ids&&m.ids.length?m.ids.join(', '):m.caseId)],['From',esc(m.by||m.from)]]")
rep(" try{sendAgentNotice(to,n===1?'Case assigned to you':n+' cases assigned to you',`${by} assigned ${n===1?'this case':'these '+n+' cases'} to you: ${ids.join(', ')}.`,ids[0])}catch(e){}}",
    " try{const m={id:uid(),kind:'notice',caseId:ids[0],ids,owner:to,from:n===1?'Case assigned to you':n+' cases assigned to you',by,message:`${by} assigned ${n===1?'this case':'these '+n+' cases'} to you: ${ids.join(', ')}.`,ts:Date.now(),ack:false,sim:SIMON};if(DBON&&!SIMON)dbq.doc('mentions/'+m.id).set(m).catch(dbErr);else{LOCAL_NOTICES.unshift(m);mentionInboxCheck()}}catch(e){}}")
open(p, "w", encoding="utf-8").write(s)
print("patched (2)", p, len(s))
