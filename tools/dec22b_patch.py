"""Dec 22 (b): hand transfers always carry the manual-transfer mark; a clear warning when the database keeps refusing saves."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'web/im_logic.html'
s = open(P, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)

# 1) a hand transfer out of the Queue (no credit yet) now also records the manual-transfer mark every screen understands
rep("if(by!=='System'){c.eos=null;if(c.credit){c.credit.man=true;",
    "if(by!=='System'){c.eos=null;if(!c.credit&&to!==QUEUE)c.credit={n:to,at:caseStart(c)||Date.now()};   /* Dec 22 (b) */if(c.credit){c.credit.man=true;")

# 2) save watch: the small badge at the bottom-left says "Reconnecting…" both when the connection dropped and when the
#    database answers but refuses the change (for example: storage full). After 2 minutes a clear banner explains it,
#    and a refresh asks first, because a refresh while saves are held back loses them.
G = r"""<script>/* Dec 22 (b): save watch */(function(){var since=0,bar=null;function pillTxt(){var t='';try{document.querySelectorAll('body>div').forEach(function(d){if(d.style&&d.style.position==='fixed'&&d.style.display!=='none'&&/Reconnecting to the database|Storage error/.test(d.textContent||''))t=d.textContent})}catch(e){}return t}
function show(on,min){if(!on){if(bar)bar.style.display='none';return}if(!bar&&document.body){bar=document.createElement('div');bar.id='saveWatch';bar.style.cssText='position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:100000;max-width:min(680px,94vw);background:#7f1d1d;color:#fff;font:600 13px system-ui,sans-serif;padding:10px 14px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);line-height:1.4';document.body.appendChild(bar)}if(bar){bar.innerHTML='⚠ Changes are not reaching the database ('+min+' min). Please <b>do not refresh</b> — changes made since then would be lost. The database is not accepting saves right now: it may be offline, or its storage may be full. Ask the admin to check MongoDB (storage used and that the database user can write).';bar.style.display=''}}
setInterval(function(){var t=pillTxt();if(t){if(!since)since=Date.now()}else since=0;var m=since?Math.floor((Date.now()-since)/60000)+1:0;window.__saveTrouble=since&&Date.now()-since>60000?m:0;show(!!window.__saveTrouble,m)},5000);
addEventListener('beforeunload',function(e){if(window.__saveTrouble){e.preventDefault();e.returnValue='Changes are not saved yet';return 'Changes are not saved yet'}})})();</script>"""
h = s.index("<head><script>/* Dec 21 (b): start-up guard"); i = s.index("</script>", h) + len("</script>"); s = s[:i] + G + s[i:]   # right after the start-up guard (left as is)
open(P, 'w', encoding='utf-8').write(s); print('ok')
