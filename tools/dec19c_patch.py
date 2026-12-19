# Dec 19 (c): the case status sits on the same line as Severity in the case window.
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n: raise SystemExit("anchor %d/%d: %s" % (c, n, a[:120]))
    s = s.replace(a, b)
rep("""const statusBar=`<div class="mb-3 rounded-2xl border px-3 sm:px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-3 ${""",
    """const statusBar=`<div class="cs-bar mb-3 rounded-2xl border px-3 sm:px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-3 ${""")
rep("""${sep}<label class="flex items-center gap-2 sm:ml-auto"><span class="cap">Case status</span><select onchange="cdSet('${c.id}','cstatus',this.value)" class="${IN} !w-auto"><option value="">Select status…</option>${stOf(c).map(k=>`<option ${c.cstatus===k?'selected':''}>${k}</option>`).join('')}${c.cstatus&&!stOf(c).includes(c.cstatus)?`<option selected>${esc(c.cstatus)}</option>`:''}</select>${c.csr?'<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 nw">CSR only</span>':''}</label>""",
    """${sep}<label class="block cs-st"><div class="cap mb-0.5">Case status</div><div class="flex items-center gap-2"><select onchange="cdSet('${c.id}','cstatus',this.value)" title="${esc(c.cstatus||'Case status')}" class="${IN} !w-auto cs-sel"><option value="">Select status…</option>${stOf(c).map(k=>`<option ${c.cstatus===k?'selected':''}>${k}</option>`).join('')}${c.cstatus&&!stOf(c).includes(c.cstatus)?`<option selected>${esc(c.cstatus)}</option>`:''}</select>${c.csr?'<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 nw">CSR only</span>':''}</div></label>""")
# the row stays on one line from tablet width up; the status box takes the room that is left (long statuses are cut with …)
css = "<style id=\"cs-bar-css\">@media (min-width:640px){.cs-bar{flex-wrap:nowrap}.cs-bar>*{flex-shrink:0}.cs-bar>.cs-st{flex:1 1 150px;min-width:0}.cs-bar>.cs-st .cs-sel{max-width:100%;width:auto;min-width:150px;text-overflow:ellipsis}.cs-bar>div:nth-of-type(1){flex-shrink:1;min-width:0}}</style>"
i = s.find("</head>"); s = s[:i] + css + s[i:]
open(p, "w", encoding="utf-8").write(s)
print("patched", p, len(s))
