# Dec 19 (c): faster opening. The first answer carries a copy of the data (the "boot" snapshot); with many cases this is
# several MB of JSON sent uncompressed over Streamlit's connection. It now travels gzip-compressed (about 10x smaller) and the
# browser unpacks it (DecompressionStream). Small snapshots, and browsers without DecompressionStream, work exactly as before.
import sys
root = sys.argv[1]
def patch(path, pairs):
    s = open(path, encoding="utf-8").read()
    for a, b in pairs:
        c = s.count(a)
        if c != 1: raise SystemExit("anchor %d in %s: %s" % (c, path, a[:100]))
        s = s.replace(a, b)
    open(path, "w", encoding="utf-8").write(s)
patch(root + "/streamlit_app.py", [
    ("import base64\n", "import base64\nimport gzip\n"),
    ("        self._sizes: Dict[Tuple[str, int], int] = {}     # (collection, version) -> JSON size of the whole collection\n",
     "        self._sizes: Dict[Tuple[str, int], int] = {}     # (collection, version) -> JSON size of the whole collection\n"
     "        self._bootz: Optional[Tuple[Any, str]] = None    # Dec 19 (c): (snapshot object, its gzip+base64 form), reused while unchanged\n"),
    ("            return {**base, \"synced\": False, \"res\": {}, \"boot\": boot}\n",
     "            z = self.boot_zip(boot)\n"
     "            if z:\n"
     "                return {**base, \"synced\": False, \"res\": {}, \"bootz\": z}\n"
     "            return {**base, \"synced\": False, \"res\": {}, \"boot\": boot}\n"),
    ("    def reply(self, msg: Optional[Dict[str, Any]]) -> Dict[str, Any]:\n",
     "    def boot_zip(self, boot: Any) -> Optional[str]:\n"
     "        \"\"\"Dec 19 (c): the first answer's copy of the data, gzip-compressed and base64-encoded (None: send it as before).\n"
     "        Only for a big copy (over 200 KB of JSON); the same snapshot object is compressed once.\"\"\"\n"
     "        if not boot:\n"
     "            return None\n"
     "        try:\n"
     "            with self.lock:\n"
     "                if self._bootz is not None and self._bootz[0] is boot:\n"
     "                    return self._bootz[1]\n"
     "            raw = json.dumps(json_safe(boot), separators=(\",\", \":\"), allow_nan=False)\n"
     "            if len(raw) < 200_000:\n"
     "                return None\n"
     "            z = base64.b64encode(gzip.compress(raw.encode(\"utf-8\"), 6)).decode(\"ascii\")\n"
     "            with self.lock:\n"
     "                self._bootz = (boot, z)\n"
     "            return z\n"
     "        except Exception:  # noqa: BLE001  anything odd: the copy goes as before\n"
     "            return None\n\n"
     "    def reply(self, msg: Optional[Dict[str, Any]]) -> Dict[str, Any]:\n"),
])
patch(root + "/web/shim.js", [
    ("  window.addEventListener('message', function (ev) {\n    var d = ev.data;\n    if (!d || d.type !== 'streamlit:render') return;\n",
     "  /* Dec 19 (c): a big first copy of the data comes gzip-compressed (reply.bootz). It is unpacked before the answer is used;\n"
     "   * answers arriving meanwhile wait and follow in order. If it cannot be unpacked, the app reads the data the normal way. */\n"
     "  var ZQ = null;\n"
     "  function unz(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);\n"
     "    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (t) { return JSON.parse(t); }); }\n"
     "  window.addEventListener('message', function zin(ev) {\n"
     "    var d = ev.data; if (!d || d.type !== 'streamlit:render') return;\n"
     "    if (ZQ) { ZQ.push(ev); ev.__zq = 1; return; }\n"
     "    var r = (d.args || {}).reply || {};\n"
     "    if (!r.bootz) return;\n"
     "    var z = r.bootz; delete r.bootz; ZQ = [];\n"
     "    var go = function () { var q = ZQ; ZQ = null; onRender(ev); q.forEach(function (e) { zin(e); if (!ZQ) onRender(e); }); };\n"
     "    try { if (typeof DecompressionStream !== 'function') throw 0; unz(z).then(function (o) { r.boot = o; }, function () {}).then(go); } catch (e) { go(); }\n"
     "    ev.__zq = 1;\n"
     "  }, true);\n"
     "  window.addEventListener('message', function (ev) { if (!ev.__zq) onRender(ev); });\n"
     "  function onRender(ev) {\n    var d = ev.data;\n    if (!d || d.type !== 'streamlit:render') return;\n"),
    ("    if (Object.keys(PEND).some(function (k) { return !PEND[k].sent; })) kick();\n  });\n",
     "    if (Object.keys(PEND).some(function (k) { return !PEND[k].sent; })) kick();\n  }\n"),
])
# websocket compression for every message (Streamlit setting, off by default)
cfg = root + "/.streamlit/config.toml"; s = open(cfg, encoding="utf-8").read()
a = "disconnectedSessionTTL = 7200\n"
if s.count(a) != 1: raise SystemExit("config anchor")
s = s.replace(a, a + "# Dec 19 (c): faster opening and updates: messages between the browser and the server are compressed (the first one carries\n# a copy of all the data). Browsers have supported this for years.\nenableWebsocketCompression = true\n")
open(cfg, "w", encoding="utf-8").write(s)
print("ok")
