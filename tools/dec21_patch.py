# Dec 21: white screen / slow opening after Dec 19 (c).
# 1. Websocket compression is switched off again (Streamlit's default). Some proxies and browsers fail on a compressed
#    websocket; Streamlit then never connects and the page stays white (its "connecting" sign is hidden by the app's style).
# 2. The compressed first copy of the data has a safety limit: if the browser has not unpacked it within 4 s (or cannot),
#    the app goes on without it and reads the data the normal way. Nothing waits for it forever.
# 3. The server compresses faster (gzip level 1: about 3x faster, nearly the same size for this kind of data).
import sys
root = sys.argv[1]
def patch(path, pairs):
    s = open(path, encoding="utf-8").read()
    for a, b in pairs:
        c = s.count(a)
        if c != 1: raise SystemExit("anchor %d in %s: %s" % (c, path, a[:100]))
        s = s.replace(a, b)
    open(path, "w", encoding="utf-8").write(s)
patch(root + "/.streamlit/config.toml", [
    ("# Dec 19 (c): faster opening and updates: messages between the browser and the server are compressed (the first one carries\n# a copy of all the data). Browsers have supported this for years.\nenableWebsocketCompression = true\n",
     "# Dec 21: websocket compression stays OFF (Streamlit's default). With it on (Dec 19 c), some networks/browsers could not\n# connect at all: a white page. The big first copy of the data is compressed by the app itself instead (streamlit_app.py).\nenableWebsocketCompression = false\n"),
])
patch(root + "/streamlit_app.py", [
    ("            z = base64.b64encode(gzip.compress(raw.encode(\"utf-8\"), 6)).decode(\"ascii\")\n",
     "            z = base64.b64encode(gzip.compress(raw.encode(\"utf-8\"), 1)).decode(\"ascii\")   # Dec 21: level 1, ~3x faster\n"),
])
patch(root + "/web/shim.js", [
    ("    var go = function () { var q = ZQ; ZQ = null; onRender(ev); q.forEach(function (e) { zin(e); if (!ZQ) onRender(e); }); };\n"
     "    try { if (typeof DecompressionStream !== 'function') throw 0; unz(z).then(function (o) { r.boot = o; }, function () {}).then(go); } catch (e) { go(); }\n",
     "    var done = false, go = function () { if (done) return; done = true; var q = ZQ || []; ZQ = null; try { onRender(ev); } catch (e) {} q.forEach(function (e) { try { zin(e); if (!ZQ) onRender(e); } catch (x) {} }); };\n"
     "    /* Dec 21: never wait more than 4 s for the unpacking; without it the app reads the data the normal way */\n"
     "    setTimeout(go, 4000);\n"
     "    try { if (typeof DecompressionStream !== 'function') throw 0; unz(z).then(function (o) { if (!done) r.boot = o; }, function () {}).then(go, go); } catch (e) { go(); }\n"),
])
print("ok")
