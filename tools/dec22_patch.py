# Dec 22: a case transferred by hand went back to the Queue. The note "moved by hand, keep it until the new owner's EOS"
# (`mh`, Dec 21 d) was kept only on the screen that made the transfer; it was not saved, so the screen that runs the
# end-of-shift check did not know it and moved the case back to the Queue (for example when the new owner was on shift but
# not signed in yet, or the case had no owner before). `mh` is now saved with the case like every other case field.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n: raise SystemExit("anchor %d/%d: %s" % (c, n, a[:120]))
    s = s.replace(a, b)
rep("'stP','hold','petChk','tso','slaP','qho','taskNo','junNo'],CXD={", "'stP','hold','petChk','tso','slaP','qho','taskNo','junNo','mh'],CXD={")
rep("slaP:'',qho:null,taskNo:'',junNo:''};", "slaP:'',qho:null,taskNo:'',junNo:'',mh:null};")
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
# ---- part 2: a case moved by hand to someone who is not on the shift schedule (no EOS to wait for) stays with them ----
s = open(p, encoding="utf-8").read()
rep("const own=pers(c.owner)||schedPerson(c.owner);if(!own){if(c.owner&&",
    "const own=pers(c.owner)||schedPerson(c.owner);if(!own){if(c.mh&&c.mh.to===c.owner)return;   /* Dec 22: moved there by hand */if(c.owner&&")
open(p, "w", encoding="utf-8").write(s)
print("patched (2)", p, len(s))
