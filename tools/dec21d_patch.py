# Dec 21 (d): a case transferred by hand stays with its new owner until THAT person's end of shift, even when the case had
# no owner history (for example a case waiting in the Queue): a manual transfer now records `mh` {to, at}, and the EOS
# check leaves the case alone until the new owner's next EOS after that moment.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n: raise SystemExit("anchor %d/%d: %s" % (c, n, a[:120]))
    s = s.replace(a, b)
rep("{const _ra=reassign;reassign=function(c,to){const q=c&&c.qho,r=_ra.apply(this,arguments);if(c&&q&&c.owner!==QUEUE){c.qho=null;try{queueSave(c)}catch(e){}}return r}}",
    "{const _ra=reassign;reassign=function(c,to,why,by){const q=c&&c.qho,r=_ra.apply(this,arguments);if(c&&q&&c.owner!==QUEUE){c.qho=null;try{queueSave(c)}catch(e){}}"
    "if(c&&by&&by!=='System'&&to&&to!==QUEUE&&c.owner===to){c.mh={to,at:Date.now()};try{queueSave(c)}catch(e){}}   /* Dec 21 (d): moved by hand: stays until the new owner's EOS */\n"
    "return r}}")
rep("const eosT=lastEosAt(own,nm);if(c.credit&&c.credit.manTo===c.owner&&(c.credit.manAt||0)>eosT)return;",
    "const eosT=lastEosAt(own,nm);if(c.credit&&c.credit.manTo===c.owner&&(c.credit.manAt||0)>eosT)return;if(c.mh&&c.mh.to===c.owner&&(+c.mh.at||0)>eosT)return;   /* Dec 21 (d) */")
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
