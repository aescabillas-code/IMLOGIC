"""Dec 22 (c): the page shows its version (Settings, under the title) so it is easy to see which page a screen runs."""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'web/im_logic.html'
s = open(P, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)
VER = 'Dec 22 (c)'
rep('<p class="text-teal-50 text-xs sm:text-sm font-medium">Schedule, stations &amp; SLA, templates, alerts and reports</p>',
    '<p class="text-teal-50 text-xs sm:text-sm font-medium">Schedule, stations &amp; SLA, templates, alerts and reports · <span id="ivm-ver" title="Page version: if this is not the latest update, reboot the app (Streamlit: Manage app → Reboot app)">Version ' + VER + '</span></p>')
open(P, 'w', encoding='utf-8').write(s); print('ok')
