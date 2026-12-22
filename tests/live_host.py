"""Live test host: serves the built component page and runs the real Bridge (in-memory store) like Streamlit would."""
import json, os, sys, time, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = sys.argv[1]; sys.path.insert(0, ROOT)
import streamlit_app as app
store = app.MemStore()
if os.environ.get("MONGO_MS"):                       # Dec 22 (c): the real MongoStore on a pretend MongoDB that many ms away
    sys.path.insert(0, os.path.join(ROOT, "tests"))
    import test_dec22c as t22
    DB = t22.Db(float(os.environ["MONGO_MS"]) / 1000)
    if os.environ.get("SEED"):
        t22.seed(DB, int(os.environ["SEED"]))
    store = t22.server(DB); store.warm()
bridge = app.Bridge(store); prev, last = {}, {}
EARLY = os.environ.get("PET_EARLY", "1") != "0"; DELAY = float(os.environ.get("DELAY", "0.05")); L = threading.Lock(); SL = {}
PAGE = open(os.path.join(app.build_frontend(), "index.html"), encoding="utf-8").read()
HOST = """<!doctype html><html><body style="margin:0"><iframe id="f" src="/app" style="border:0;width:100vw;height:100vh"></iframe><script>
const sid='s'+Math.random().toString(36).slice(2),f=document.getElementById('f');let latest,seen,running=false,cut=false;window.RUNS=0;window.CUTS=0;
const post=(p,b)=>fetch(p,{method:'POST',body:JSON.stringify(b)}).then(r=>r.json());
async function loop(){if(running)return;running=true;for(;;){const value=latest;seen=value;cut=false;window.RUNS++;
 const pre=await post('/pre',{sid,value});if(cut){window.CUTS++;continue}
 f.contentWindow.postMessage({type:'streamlit:render',args:{reply:pre.reply}},'*');
 const po=await post('/post',{sid,value});if(po.rerun||latest!==seen)continue;break}running=false}
addEventListener('message',e=>{const m=e.data;if(!m||!m.isStreamlitMessage)return;if(m.type==='streamlit:componentReady')loop();else if(m.type==='streamlit:setComponentValue'){latest=m.value;if(running)cut=true;loop()}});
</script></body></html>"""
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, body, ct):
        b = body.encode("utf-8"); self.send_response(200); self.send_header("Content-Type", ct); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith("/doc/"):            # tests: a document as it is in the database
            _, _, c, i = self.path.split("/", 3)
            d = DB[c].d.get(i) if os.environ.get("MONGO_MS") else store.get(c, i)
            return self._send(json.dumps(d, default=str), "application/json")
        self._send(PAGE if self.path.startswith("/app") else HOST, "text/html; charset=utf-8")
    def do_POST(self):
        global PAGE
        if self.path == "/newbuild":                 # tests: the app is updated while pages are open
            old, app.BUILD = app.BUILD, "new" + app.BUILD[3:]
            PAGE = PAGE.replace('window.__BUILD="%s"' % old, 'window.__BUILD="%s"' % app.BUILD)
            return self._send(json.dumps({"build": app.BUILD}), "application/json")
        m = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); sid, value = m["sid"], m.get("value")
        time.sleep(DELAY)
        with (L if not os.environ.get("MONGO_MS") else SL.setdefault(sid, threading.Lock())):      # one at a time per person, like Streamlit
            if self.path == "/pre":
                pv = prev.get(sid)
                if EARLY and isinstance(value, dict) and not (pv is not None and value.get("tick") == pv.get("tick") and value.get("cid") == pv.get("cid")):
                    bridge.handle(value); prev[sid] = value
                last[sid] = bridge.reply(prev.get(sid), lazy=True); last[sid]["build"] = app.BUILD; out = {"reply": last[sid]}
            else:
                prev[sid], rerun = app.absorb(bridge, prev.get(sid), value, last.get(sid) or {}); out = {"rerun": rerun}
        self._send(json.dumps(out), "application/json")
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[2])), H).serve_forever()
