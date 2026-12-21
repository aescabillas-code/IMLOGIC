# Dec 21 (b): if the app ever fails to start, a box says why (instead of a blank page), with a "Try again" button.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
BOX = r"""<script>/* Dec 21 (b): start-up guard. Shown only if the app did not start (a script error while loading, or it never got going):
   a box with the reason and "Try again", instead of a blank page. Once the app is running this does nothing. */
(function(){var E=[];function box(){if(window.__appUp||document.getElementById('boot-err'))return;var d=document.createElement('div');d.id='boot-err';d.setAttribute('role','alert');d.style.cssText='position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#f4f7f9;font:14px system-ui,sans-serif;color:#0A1C2E;padding:16px';d.innerHTML='<div style="max-width:560px;background:#fff;border:1px solid #e1e9ee;border-radius:16px;padding:20px 22px;box-shadow:0 10px 30px rgba(0,0,0,.08)"><div style="font-weight:800;font-size:16px;margin-bottom:6px">IVM\u2022LOGIC could not start</div><div style="margin-bottom:10px">Please take a screenshot of this box for the person who looks after the app, then click Try again.</div><pre id="boot-err-t" style="white-space:pre-wrap;word-break:break-word;background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:8px;max-height:220px;overflow:auto;font-size:12px;margin:0"></pre><button onclick="location.reload()" style="margin-top:10px;padding:8px 14px;border-radius:8px;background:#0b5bd3;color:#fff;font-weight:700;border:0;cursor:pointer">Try again</button></div>';(document.body||document.documentElement).appendChild(d);document.getElementById('boot-err-t').textContent=(E.join('\n')||'The page did not finish starting.')+'\n'+navigator.userAgent}
window.addEventListener('error',function(e){if(window.__appUp||!e||!e.message)return;E.push(e.message+(e.lineno?' (line '+e.lineno+':'+e.colno+')':''));setTimeout(box,1500)});
window.addEventListener('load',function(){setTimeout(function(){if(!window.__appUp)box()},6000)})})();</script>"""
i = s.find("<head>")
if i < 0: raise SystemExit("no head")
s = s[:i + 6] + BOX + s[i + 6:]
a = "lpWait();renderUser();render();initDb();"
if s.count(a) != 1: raise SystemExit("start anchor %d" % s.count(a))
s = s.replace(a, a + "window.__appUp=1;")
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
