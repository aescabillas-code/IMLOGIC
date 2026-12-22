"""IVM•LOGIC (Incident & Vendor Management • Live Operations, Governance, Incidents & Calendar): Streamlit + MongoDB (Atlas) in a single Python file.

Built on the PET Station engine (PAT) with the multi-station SLA behaviour of OVR-VW.

The HTML app (web/im_logic.html) runs inside a bidirectional Streamlit component. Everything entered in it is
sent to this process, written to MongoDB, and pushed to every other open screen. There is no separate API server.

    pip install -r requirements.txt
    cp .env.example .env            # set MONGODB_PASSWORD
    streamlit run streamlit_app.py

Environment (or .env, or Streamlit secrets):
  MONGO_URI / MONGODB_URI        connection string, e.g. mongodb+srv://user:<db_password>@cluster.mongodb.net/
  MONGODB_PASSWORD               replaces <db_password> in the URI (URL-encoded for you)
  MONGO_DB / MONGODB_DB          database name (default "im_logic")
  PET_APP_PASSWORD               optional password asked before the app is shown

If MongoDB drops out the app keeps running and reconnects by itself; the browser keeps unsaved changes and resends them.
Only a configuration problem (wrong password, bad URI) falls back to memory only (nothing is saved).
"""
import base64
import collections
import copy
import hmac
import datetime
import im_pet_bridge as bridge
import json
import os
import pathlib
import re
import tempfile
import threading
import time
import uuid
import zlib
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote_plus

ROOT = pathlib.Path(__file__).resolve().parent
SECRET_KEYS = ("MONGO_URI", "MONGODB_URI", "MONGODB_PASSWORD", "MONGO_PASSWORD", "MONGO_DB", "MONGODB_DB", "PET_APP_PASSWORD",
               "PET_MONGODB_URI", "PET_MONGODB_PASSWORD", "PET_MONGODB_DB")
BOOT_LIMIT = 3000                       # documents per collection sent with the first render
BOOT_TOP = {"act": 1000, "cases": 1000}  # growing collections: only the newest N (by ts) go with the first render — what the page shows
VERS_TTL = 2.0                          # seconds the change counters are served from memory before MongoDB is asked again
READ_CACHE_MAX = 200                    # cached read results (each is dropped as soon as its collection changes)
READ_CACHE_DOCS = 3000                  # results bigger than this are never cached (a month of history for a report)
PUSH_MAX_DOCS = 1500                    # a changed collection up to this size is sent along with the change signal
PUSH_MAX_BYTES = 1_500_000              # ... and only if it is this small as JSON (big answers made slow connections drop)
PUSH_TOTAL_BYTES = 3_000_000            # all collections sent along with one answer together
NO_MIRROR = {"att"}                     # read by the page only with a date filter: not part of the plain first render
# Dec 22 (c): the server keeps the shared data in memory (see _Mirror) and the page keeps its own copy, attendance included
MIRROR_MAX = 12000                      # documents of one collection kept in memory; a bigger one is read from MongoDB as before
MIRROR_SPARE = 300                      # growing collections: this many more than the page shows, so a delete leaves no hole
ATT_DAYS = 130                          # days of attendance a page holds (it looks back 100)
AUDIT_EVERY = 600.0                     # seconds between two quiet checks of the memory copy against MongoDB
DOWN_GRACE = 8.0                        # seconds MongoDB may be unreachable before the page is told (short hiccups stay silent)
CHANGE_LOG_DB = 400                     # Dec 8: recent changes also kept in MongoDB (see MongoStore._log_db)
CHANGE_LOG = 2000                       # recent changes remembered per collection: browsers get only the changed documents
MAX_ASSET_CHARS = 14_000_000            # ~10 MB file as a base64 data URL (a MongoDB document holds 16 MB)
# Connection resilience: a dropped or briefly unreachable MongoDB connection is retried quietly instead of failing.
RETRY_BUDGET = 6.0                      # seconds one database call keeps retrying a dropped connection before reporting it
PROBE_GAP = 2.0                         # while MongoDB is unreachable, at most one reconnect attempt per this many seconds
KEEPALIVE_EVERY = 25.0                  # seconds between the background pings that keep the connection warm and detect outages
TRANSIENT_NAMES = {"AutoReconnect", "NetworkTimeout", "ConnectionFailure", "ServerSelectionTimeoutError", "NotPrimaryError",
                   "NotMasterError", "WaitQueueTimeoutError", "ExecutionTimeout", "WTimeoutError", "ConnectionResetError",
                   "ConnectionRefusedError", "BrokenPipeError", "TimeoutError", "socket.timeout"}
TRANSIENT_CODES = {6, 7, 89, 91, 189, 262, 9001, 10107, 11600, 11602, 13435, 13436, 50, 64}


def is_transient(ex: BaseException) -> bool:
    """True for errors that mean "the connection dropped / the server is switching over": safe to retry."""
    if any(c.__name__ in TRANSIENT_NAMES for c in type(ex).__mro__):
        return True
    try:
        if ex.has_error_label("RetryableWriteError") or ex.has_error_label("TransientTransactionError"):  # type: ignore[attr-defined]
            return True
    except Exception:  # noqa: BLE001
        pass
    code = getattr(ex, "code", None)
    return isinstance(code, int) and code in TRANSIENT_CODES


class DbDown(Exception):
    """MongoDB is unreachable right now; the browser keeps the change and sends it again."""

COLL_RE = re.compile(r"^[A-Za-z0-9_\-]{1,100}$")
DOCID_RE = re.compile(r"^[A-Za-z0-9_.\-~:@+]{1,200}$")
FIELD_RE = re.compile(r"^[A-Za-z0-9_.]{1,100}$")


# Pseudonym -> real account name. The app and the database only ever hold pseudonyms; the real names come from
# Streamlit secrets (ACCOUNT_REAL_NAMES, a table or a JSON string) or the environment, and are handed to the browser
# only for the accounts in a report that is being extracted.
REAL_NAMES: Dict[str, str] = {}


def _acct_key(v: Any) -> str:
    return re.sub(r"\s+", " ", str(v or "")).strip().lower()


def load_real_names(raw: Any) -> Dict[str, str]:
    """Accept a mapping, a JSON object string, or lines of `pseudonym = real name` / `pseudonym,real name`."""
    import json

    if raw is None or raw == "":
        return {}
    if isinstance(raw, str):
        txt = raw.strip()
        try:
            raw = json.loads(txt)
        except ValueError:
            raw = {}
            for line in txt.splitlines():
                m = re.split(r"\s*[=,\t]\s*", line.strip(), maxsplit=1)
                if len(m) == 2 and m[0] and m[1]:
                    raw[m[0]] = m[1]
    try:
        items = dict(raw).items()
    except (TypeError, ValueError):
        return {}
    return {_acct_key(k): str(v).strip() for k, v in items if _acct_key(k) and str(v).strip()}


def real_names_for(names: Any) -> Dict[str, Any]:
    names = [str(n) for n in names][:2000] if isinstance(names, list) else []
    out, missing = {}, []
    for n in names:
        r = REAL_NAMES.get(_acct_key(n))
        if r:
            out[n] = r
        else:
            missing.append(n)
    return {"configured": bool(REAL_NAMES), "map": out, "missing": missing}


# Downloadable templates live in the repo (templates/). The Template button reads the file from here every time,
# so replacing the file on GitHub and redeploying is all that is needed to change the template.
TEMPLATE_FILES = {"shift": "IM_Shift_Schedule_Template.xlsx"}


def read_template(name: Any) -> Dict[str, Any]:
    fn = TEMPLATE_FILES.get(str(name or "shift"))
    if not fn:
        return {"missing": True}
    p = pathlib.Path(__file__).resolve().parent / "templates" / fn
    try:
        return {"name": fn, "b64": base64.b64encode(p.read_bytes()).decode("ascii")}
    except OSError:
        return {"missing": True}


def now_ms() -> int:
    return int(time.time() * 1000)


# ============================================================================= configuration
def load_env_file() -> None:
    """Read ROOT/.env (KEY=VALUE lines) without overriding variables that are already set."""
    try:
        from dotenv import load_dotenv
        load_dotenv(ROOT / ".env")
        return
    except ImportError:
        pass
    f = ROOT / ".env"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.split("#", 1)[0].strip() if not line.lstrip().startswith("#") else ""
            if "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def mongo_settings() -> Tuple[str, str, Optional[str]]:
    """Return (uri, database, problem). `<db_password>` in the URI is filled from MONGODB_PASSWORD."""
    def env(*names: str) -> str:
        for n in names:
            v = os.environ.get(n, "").strip()
            if v:
                return v
        return ""

    uri = env("MONGO_URI", "MONGODB_URI") or "mongodb://localhost:27017"
    db = env("MONGO_DB", "MONGODB_DB") or "im_logic"
    problem = None
    if "<db_password>" in uri:
        pw = env("MONGODB_PASSWORD", "MONGO_PASSWORD")
        if pw:
            uri = uri.replace("<db_password>", quote_plus(pw))
        else:
            problem = "MONGODB_PASSWORD is not set: the connection string still contains <db_password>."
    return uri, db, problem


# ============================================================================= storage
WHERE_OPS = {"==", ">=", "<=", ">", "<"}


def _where(raw: Any) -> Optional[List[Tuple[str, str, Any]]]:
    """Simple filters from the browser: [[field, op, value], ...] with == >= <= > < (e.g. one case's history)."""
    if not raw:
        return None
    out = []
    for w in raw if isinstance(raw, list) else []:
        if not isinstance(w, (list, tuple)) or len(w) != 3 or w[1] not in WHERE_OPS or not FIELD_RE.match(str(w[0])):
            raise ApiError("invalid_argument", "Invalid filter")
        if not isinstance(w[2], (str, int, float, bool)) and w[2] is not None:
            raise ApiError("invalid_argument", "Invalid filter value")
        out.append((str(w[0]), w[1], w[2]))
    return out[:5] or None


def _match(d: Dict[str, Any], where: Optional[List[Any]]) -> bool:
    for f, op, v in where or []:
        x = d.get(f)
        try:
            if op == "==" and x != v or op == ">=" and not (x is not None and x >= v) or op == "<=" and not (x is not None and x <= v) \
                    or op == ">" and not (x is not None and x > v) or op == "<" and not (x is not None and x < v):
                return False
        except TypeError:
            return False
    return True


def _ts(d: Any) -> float:
    v = d.get("ts") if isinstance(d, dict) else None
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else float("-inf")


def page_copy(c: str, version: int, docs: Dict[str, Any], whole: bool = True) -> Dict[str, Any]:
    """Dec 22 (c): what a page gets of one collection, in the shape it keeps it (see BOOT in web/shim.js)."""
    out: Dict[str, Any] = {"version": int(version)}
    top = BOOT_TOP.get(c)
    if c in NO_MIRROR:
        lim = now_ms() - ATT_DAYS * 86400000
        out["docs"] = {i: d for i, d in docs.items() if _ts(d) >= lim}
        out["floor"] = {"f": "ts", "v": lim}
    elif top and (len(docs) > top or not whole):
        out["docs"] = dict(sorted(docs.items(), key=lambda kv: _ts(kv[1]), reverse=True)[:top])
        out["top"] = {"ob": "ts", "n": top}
    elif len(docs) > BOOT_LIMIT:
        out["docs"], out["partial"] = {}, True      # too big for a page: it asks the server for the lists it shows
    else:
        out["docs"] = dict(docs)
    return out


class Stale(Exception):
    """Dec 22 (c): the document was changed by another server process since this one last saw it: read it again and redo."""


class _Mirror:
    """One collection in memory: `docs` (as saved, without `_updated`), `upd` (their save times). `whole`: every document of
    the collection is here; otherwise every document newer than `floor` (plus older ones that were changed lately)."""

    __slots__ = ("docs", "upd", "whole", "floor", "n")

    def __init__(self, rows: List[Dict[str, Any]], whole: bool) -> None:
        self.docs: Dict[str, Any] = {}
        self.upd: Dict[str, Any] = {}
        self.whole, self.n = whole, 0
        for d in rows:
            self.set(d["_id"], d)
        self.floor = float("-inf") if whole or not rows else _ts(rows[-1])

    def set(self, i: str, d: Optional[Dict[str, Any]]) -> None:
        self.n += 1
        if d is None:
            self.docs.pop(i, None)
            self.upd.pop(i, None)
        else:
            self.docs[i] = {k: v for k, v in d.items() if k not in ("_id", "_updated")}
            self.upd[i] = d.get("_updated")


class MemStore:
    """Process-local store (lost on restart). Used only when MongoDB cannot be reached."""

    kind = "memory"

    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.docs: Dict[str, Dict[str, Dict[str, Any]]] = {}
        self.ver: Dict[str, int] = {}
        self.assets: Dict[str, Dict[str, Any]] = {}
        self.changes: Dict[str, Any] = {}        # collection -> deque of (version, document id): what each change touched

    def _log_change(self, c: str, v: int, i: Optional[str]) -> None:
        dq = self.changes.get(c)
        if dq is None:
            dq = self.changes[c] = collections.deque(maxlen=CHANGE_LOG)
        dq.append((int(v), i))

    def changed_since(self, c: str, v: int, cur: int) -> Optional[List[str]]:
        """Ids of the documents changed after version v up to cur, or None if that is not fully known (send it all)."""
        if cur <= v:
            return []
        dq = self.changes.get(c)
        if not dq:
            return None
        with self.lock:
            items = [x for x in list(dq) if v < x[0] <= cur]
        got = {x[0] for x in items}
        if any(n not in got for n in range(v + 1, cur + 1)) or any(x[1] is None for x in items):
            return None
        return list(dict.fromkeys(x[1] for x in items if x[1]))

    def describe(self) -> str:
        return "in-memory (NOT persistent)"

    def live(self) -> Dict[str, int]:
        """The change counters without ever waiting for the database (see MongoStore.live)."""
        return self.versions()

    def names(self) -> List[str]:
        with self.lock:
            return [c for c in self.docs if not c.startswith("_")]

    def boot_one(self, c: str) -> Dict[str, Any]:
        """One collection the way a page keeps it: all of it, or the newest N (`top`), or since a date (`floor`)."""
        with self.lock:
            return page_copy(c, self.version(c), {i: {k: v for k, v in d.items() if k != "_updated"} for i, d in self.docs.get(c, {}).items()})

    def versions(self) -> Dict[str, int]:
        with self.lock:
            return dict(self.ver)

    def version(self, c: str) -> int:
        return self.ver.get(c, 0)

    def _bump(self, c: str, i: Optional[str] = None) -> None:
        self.ver[c] = self.ver.get(c, 0) + 1
        self._log_change(c, self.ver[c], i)

    def get(self, c: str, i: str) -> Optional[Dict[str, Any]]:
        with self.lock:
            d = self.docs.get(c, {}).get(i)
            return copy.deepcopy(d) if d is not None else None

    def put(self, c: str, i: str, doc: Dict[str, Any]) -> None:
        with self.lock:
            self.docs.setdefault(c, {})[i] = dict(doc, _updated=now_ms())
            self._bump(c, i)

    def patch(self, c: str, i: str, fields: Dict[str, Any]) -> bool:
        with self.lock:
            d = self.docs.get(c, {}).get(i)
            if d is None:
                return False
            for k, v in fields.items():          # dotted keys are paths, like MongoDB $set
                t = d
                keys = k.split(".")
                for p in keys[:-1]:
                    if not isinstance(t.get(p), dict):
                        t[p] = {}
                    t = t[p]
                t[keys[-1]] = v
            d["_updated"] = now_ms()
            self._bump(c, i)
            return True

    def delete(self, c: str, i: str) -> None:
        with self.lock:
            if self.docs.get(c, {}).pop(i, None) is not None:
                self._bump(c, i)

    def list(self, c: str, order_by: Optional[str], desc: bool, limit: int, where: Optional[List[Any]] = None) -> List[Tuple[str, Dict[str, Any]]]:
        with self.lock:
            rows = [(i, copy.deepcopy(d)) for i, d in self.docs.get(c, {}).items() if _match(d, where)]
        if order_by:
            def key(r):
                v = r[1].get(order_by)
                return (v is None, v if isinstance(v, (int, float)) else str(v))
            try:
                rows.sort(key=key, reverse=desc)
            except TypeError:
                rows.sort(key=lambda r: str(r[1].get(order_by)), reverse=desc)
        return rows[:limit] if limit else rows

    def asset_put(self, name: str, ctype: str, data: str) -> Dict[str, Any]:
        with self.lock:
            aid = uuid.uuid4().hex
            self.assets[aid] = {"name": name, "type": ctype, "data": data}
            return {"id": aid, "filename": name, "contentType": ctype, "sizeBytes": len(data)}

    def asset_get(self, aid: str) -> Optional[Dict[str, Any]]:
        a = self.assets.get(aid)
        return dict(a, id=aid) if a else None

    def asset_del(self, aid: str) -> None:
        with self.lock:
            self.assets.pop(aid, None)

    def asset_list(self) -> List[Dict[str, Any]]:
        return [{"id": k, "filename": v["name"], "contentType": v["type"], "sizeBytes": len(v["data"])} for k, v in self.assets.items()]

    def counts(self) -> Dict[str, int]:
        return {c: len(d) for c, d in self.docs.items()}

    def snapshot(self) -> Dict[str, Any]:
        """Everything saved so far, sent with the first page render so the dashboard fills instantly."""
        with self.lock:
            out = {}
            for c, docs in self.docs.items():
                if c.startswith("_") or c in NO_MIRROR:     # same as MongoStore: attendance is always read from the server
                    continue
                items = list(docs.items())
                top = BOOT_TOP.get(c)
                if top and len(items) > top:
                    items = sorted(items, key=lambda kv: (kv[1].get("ts") or 0) if isinstance(kv[1].get("ts"), (int, float)) else 0, reverse=True)[:top]
                elif len(items) > BOOT_LIMIT:
                    items = items[:BOOT_LIMIT]
                out[c] = {"version": self.version(c), "docs": {i: {k: v for k, v in d.items() if k != "_updated"} for i, d in items}}
                if top and len(docs) > top:
                    out[c]["top"] = {"ob": "ts", "n": top}
                elif len(docs) > BOOT_LIMIT:
                    out[c]["partial"] = True
            return out

    def snapshot_one(self, c: str) -> Dict[str, Any]:
        """One collection, in the same shape as snapshot(): sent to browsers that hold an older version of it."""
        with self.lock:
            docs = self.docs.get(c, {})
            return {"version": self.version(c), "docs": {i: {k: v for k, v in d.items() if k != "_updated"} for i, d in docs.items()}}


class MongoStore(MemStore):
    """MongoDB / Atlas store. One MongoDB collection per app collection, plus `_meta` (change counters) and `_assets`."""

    kind = "mongodb"

    def __init__(self, uri: str, dbname: str) -> None:
        from pymongo import MongoClient

        # Connection hardening: automatic retry of reads/writes after a dropped connection, idle sockets recycled before
        # Atlas closes them, bounded timeouts so nothing hangs, a small always-open pool so the first call never waits.
        opts: Dict[str, Any] = {}
        defaults = {"serverSelectionTimeoutMS": 5000, "connectTimeoutMS": 8000, "socketTimeoutMS": 30000,
                    "maxIdleTimeMS": 60000, "retryWrites": True, "retryReads": True, "maxPoolSize": 50, "minPoolSize": 1,
                    "heartbeatFrequencyMS": 10000, "waitQueueTimeoutMS": 20000, "appname": "pet-station"}
        low = uri.lower()
        for k, v in defaults.items():                # options written in the connection string win
            if k.lower() + "=" not in low:
                opts[k] = v
        if uri.startswith("mongodb+srv://") or "mongodb.net" in uri:
            try:                                  # Atlas needs TLS; certifi avoids CERTIFICATE_VERIFY_FAILED on some machines
                import certifi
                opts["tlsCAFile"] = certifi.where()
            except ImportError:
                pass
        self.lock = threading.RLock()
        self.uri, self.dbname = uri, dbname
        self.client = MongoClient(uri, **opts)
        self.down_since: Optional[float] = None   # set while MongoDB is unreachable; cleared by the first success
        self.last_error: Optional[str] = None
        self._probe_at = 0.0
        self.recovered = 0                        # number of times the connection came back by itself
        self.db = self.client[dbname]
        self.meta, self.c_assets = self.db["_meta"], self.db["_assets"]
        self._indexed: set = set()
        # Speed: the change counters and the last read of each collection are kept in memory, so the quiet check every
        # browser makes about once a second and a re-read of unchanged data never wait for MongoDB. Every write made
        # through this app updates the counters at once; they are also re-read from MongoDB every VERS_TTL seconds.
        self._vers: Optional[Dict[str, int]] = None
        self._vers_at = 0.0
        self._reads: Dict[Any, Tuple[int, Any]] = {}
        self._snap: Optional[Tuple[Any, Any]] = None
        self.changes: Dict[str, Any] = {}        # collection -> recent (version, document id) changes made through this app
        self._logread: Dict[str, int] = {}       # collection -> version for which the change log in MongoDB was last read
        self._colls: Optional[Tuple[float, List[str]]] = None
        # Dec 22 (c): the shared data itself in memory. Every save made through this app updates it at once, so answers, page
        # loads and merges need no database reads; changes by another server process are read once, for everybody.
        self._m: Dict[str, _Mirror] = {}
        self._mbig: Dict[str, float] = {}        # collections too big for memory -> when that was found
        self._mload: Dict[str, Any] = {}         # collection -> lock: read into memory once, not once per page
        self._rec: Dict[str, List[Dict[str, Any]]] = {}   # saves finishing while a collection is being read
        self._boots: Dict[str, Tuple[Any, Any]] = {}
        self._known: Dict[str, set] = {}         # change numbers known here but not announced yet (a number before them is missing)
        self._batch: Dict[str, Any] = {}         # collection -> saves waiting for their change number (fetched together)
        self._bmx: Dict[str, Any] = {}           # collection -> lock: one fetch of change numbers at a time
        self._catching: set = set()
        self._refr = threading.Lock()
        self._refreshing = False
        self._tls = threading.local()
        self._audit_at = time.monotonic()
        self._bgpool = None
        self._first_ping()
        self._keepalive = threading.Thread(target=self._keepalive_loop, name="pet-mongo-keepalive", daemon=True)
        self._keepalive.start()

    # ---------------------------------------------------------------- connection resilience
    def _first_ping(self) -> None:
        """Check the connection at start. A wrong password raises (nothing to retry); a network problem does not:
        the store starts in "reconnecting" mode and recovers by itself as soon as MongoDB answers."""
        for delay in (0.0, 0.5, 1.5):
            if delay:
                time.sleep(delay)
            try:
                self.client.admin.command("ping")
                self._ok()
                return
            except Exception as ex:  # noqa: BLE001
                if not is_transient(ex):
                    raise
                self._fail(ex)

    def _ok(self) -> None:
        since = self.down_since
        if since is not None:
            self.recovered += 1
            with self.lock:                        # data may have changed while we could not see it: re-read everything
                self._vers_at = 0.0
                self._reads.clear()
                self._snap = None
                if time.monotonic() - since > 5:   # not after every short hiccup: the memory copy is still right then
                    self._m.clear()
                    self._boots.clear()
        self.down_since, self.last_error = None, None

    def _fail(self, ex: BaseException) -> None:
        if self.down_since is None:
            self.down_since = time.monotonic()
        self.last_error = f"{ex.__class__.__name__}: {str(ex)[:160]}"

    def _run(self, fn):
        """Run one database call. A dropped connection is retried with a short back-off (all writes here are
        idempotent: replace/$set/delete by id). While MongoDB is down, calls fail fast (one probe every PROBE_GAP s)
        so the page never stalls; the browser keeps unsaved changes and sends them again."""
        now = time.monotonic()
        if self.down_since is not None:
            if now - self._probe_at < PROBE_GAP:
                raise DbDown(self.last_error or "MongoDB unreachable")
            self._probe_at = now
            budget = 0.0                           # a single attempt while down
        else:
            budget = RETRY_BUDGET
        t0, delay = now, 0.15
        while True:
            try:
                out = fn()
                self._ok()
                return out
            except Exception as ex:  # noqa: BLE001
                if not is_transient(ex):
                    raise
                self._fail(ex)
                if time.monotonic() - t0 + delay > budget:
                    self._probe_at = time.monotonic()
                    raise DbDown(self.last_error or "MongoDB unreachable") from ex
                time.sleep(delay)
                delay = min(delay * 2, 1.5)

    def _keepalive_loop(self) -> None:
        while True:
            time.sleep(KEEPALIVE_EVERY if self.down_since is None else PROBE_GAP)
            try:
                self.client.admin.command("ping")
                self._ok()
            except Exception as ex:  # noqa: BLE001
                if is_transient(ex):
                    self._fail(ex)

    def is_down(self) -> bool:
        """True once MongoDB has been unreachable for longer than DOWN_GRACE (a short hiccup is retried quietly)."""
        ds = self.down_since
        return ds is not None and time.monotonic() - ds > DOWN_GRACE

    def problem(self) -> Optional[str]:
        if not self.is_down():
            return None
        return ("MongoDB is not answering right now — reconnecting automatically. Changes are kept in the browser and "
                f"saved as soon as the connection is back. ({self.last_error or ''})")

    def describe(self) -> str:
        host = self.uri.split("@")[-1].split("?")[0].rstrip("/")
        return f"MongoDB · {host} · db '{self.dbname}'"

    # ---------------------------------------------------------------- change counters
    def _bg(self, fn, *a) -> None:
        with self.lock:
            if self._bgpool is None:
                from concurrent.futures import ThreadPoolExecutor
                self._bgpool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="pet-bg")

        def job():
            try:
                fn(*a)
            except Exception:  # noqa: BLE001  the next round tries again
                pass
        self._bgpool.submit(job)

    def live(self) -> Dict[str, int]:
        """Dec 22 (c): the change counters as known now. Never waits for MongoDB: every save made through this app updates
        them at once, and they are compared with MongoDB in the background every VERS_TTL seconds. (Before, one answer in
        a while had to wait for that, and with it every request behind it.)"""
        with self.lock:
            if self._vers is not None:
                now = time.monotonic()
                if now - self._vers_at >= VERS_TTL and not self._refreshing:
                    self._refreshing = True
                    self._bg(self._refresh)
                if now - self._audit_at > AUDIT_EVERY:
                    self._audit_at = now
                    self._bg(self._audit)
                return dict(self._vers)
        return self.versions()

    def versions(self) -> Dict[str, int]:
        with self.lock:
            if self._vers is not None and time.monotonic() - self._vers_at < VERS_TTL + 1:
                old = time.monotonic() - self._vers_at >= VERS_TTL
            else:
                old = None
        if old is not None:
            return self.live() if old else dict(self._vers or {})
        try:
            self._refresh()
        except DbDown:
            with self.lock:                        # keep serving the last known counters: nothing on screen flickers
                if self._vers is None:
                    raise
        with self.lock:
            return dict(self._vers or {})

    def version(self, c: str) -> int:
        return int(self.versions().get(c, 0))

    def _refresh(self) -> None:
        """Compare the change counters with MongoDB. What another server process changed is read first, then announced."""
        try:
            with self._refr:
                with self.lock:
                    if self._vers is not None and time.monotonic() - self._vers_at < VERS_TTL:
                        return                       # somebody else just did it
                try:
                    fresh = self._run(lambda: {r["_id"]: int(r.get("v") or 0) for r in self.meta.find({}, {"v": 1})})   # never the change logs
                except DbDown:
                    with self.lock:
                        if self._vers is not None:
                            self._vers_at = time.monotonic() - VERS_TTL + PROBE_GAP
                    raise
                with self.lock:
                    self._vers_at = time.monotonic()
                    if self._vers is None:
                        self._vers = fresh
                        for k in list(self._known):
                            self._advance(k)
                        return
                    behind = [(k, v) for k, v in fresh.items() if v > self._vers.get(k, 0)]
                for k, v in behind:
                    self._catch_up(k, v)
        finally:
            with self.lock:
                self._refreshing = False

    def _advance(self, c: str) -> bool:
        """(with self.lock) Announce every change number up to the first missing one. True: one is missing."""
        if self._vers is None:
            return False
        have, known = self._vers.get(c, 0), self._known.setdefault(c, set())
        while have + 1 in known:
            have += 1
        known.difference_update([n for n in known if n <= have])
        self._vers[c] = have
        return bool(known)

    def _bmutex(self, c: str) -> Any:
        with self.lock:
            return self._bmx.setdefault(c, threading.Lock())

    def _bump(self, c: str, i: Optional[str] = None) -> None:
        """Count a change and announce which document it was. Dec 22 (c): saves that finish at the same moment get their
        numbers together (one database call), so numbers never come back out of order and no change has to wait for
        another one before the screens hear about it."""
        with self.lock:
            b = self._batch.get(c)
            first = b is None
            if b is None:
                b = self._batch[c] = {"ids": [], "done": threading.Event(), "err": None}
            b["ids"].append(i)
        if not first:
            if not b["done"].wait(60) or b["err"] is not None:
                raise b["err"] or DbDown("no answer from MongoDB")
            return
        from pymongo import ReturnDocument
        gap, nv, ids = False, 0, []
        try:
            with self._bmutex(c):
                with self.lock:
                    ids = b["ids"]
                    self._batch.pop(c, None)               # later saves wait for the next call
                res = self._run(lambda: self.meta.find_one_and_update({"_id": c}, {"$inc": {"v": len(ids)}}, upsert=True, projection={"v": 1},
                                                                      return_document=ReturnDocument.AFTER))
                with self.lock:
                    nv = int(res["v"]) if res and "v" in res else (self._vers or {}).get(c, 0) + len(ids)
                    known = self._known.setdefault(c, set())
                    for n, x in enumerate(ids):
                        self._log_change(c, nv - len(ids) + 1 + n, x)
                        known.add(nv - len(ids) + 1 + n)
                    gap = self._advance(c)
                    if self._colls is not None and c not in self._colls[1]:
                        self._colls = (self._colls[0], self._colls[1] + [c])
                    for k in [k for k in self._reads if k[1] == c]:
                        self._reads.pop(k, None)
                    self._snap = None
        except BaseException as ex:
            with self.lock:
                if self._batch.get(c) is b:
                    self._batch.pop(c, None)
            b["err"] = ex if isinstance(ex, Exception) else DbDown("stopped")
            raise
        finally:
            b["done"].set()
        self._log_db(c, nv, ids)
        if gap:                                            # a change of another server process came in between: read it now
            self._bg(self._catch_up, c, nv)

    def _catch_up(self, c: str, v: int) -> None:
        """Changes up to number v that were not made here: find out which documents, read them once, then announce them."""
        with self.lock:
            if c in self._catching:
                return                                     # being done; whatever is missing after it is found by the next round
            self._catching.add(c)
        try:
            with self._bmutex(c):                          # our own saves with a number up to v are known after this
                pass
            with self.lock:
                self._advance(c)
                have = (self._vers or {}).get(c, 0)
                known = self._known.get(c) or set()
                miss = [n for n in range(have + 1, v + 1) if n not in known] if v - have <= CHANGE_LOG else None
            if miss is not None and not miss:
                return
            got: Dict[int, str] = {}
            if miss is not None and v - have <= CHANGE_LOG_DB:
                got = {n: i for n, i in self._db_log(c) if i}
            if miss is not None and all(n in got for n in miss):
                self._reread(c, list(dict.fromkeys(got[n] for n in miss)))
            else:
                ids = self._resync(c)                      # not in the log: compare the whole collection, once for everybody
                if miss is not None and ids is not None and len(ids) <= 500:
                    got = {n: "" for n in miss}
                    with self.lock:
                        for x in ids:
                            self._log_change(c, miss[-1], x)
                else:
                    got = {}                               # unknown: the pages get the collection again
            with self.lock:
                if miss is None:
                    self._known.pop(c, None)
                    if self._vers is not None:
                        self._vers[c] = max(v, self._vers.get(c, 0))
                else:
                    for n in miss:
                        if n in got:
                            self._log_change(c, n, got[n])
                        self._known.setdefault(c, set()).add(n)
                    self._advance(c)
                for k in [k for k in self._reads if k[1] == c]:
                    self._reads.pop(k, None)
                self._snap = None
        finally:
            with self.lock:
                self._catching.discard(c)

    # ---------------------------------------------------------------- the shared data in memory
    def _apply(self, c: str, i: str, d: Optional[Dict[str, Any]]) -> None:
        """A document as saved just now (None: deleted)."""
        with self.lock:
            for rec in self._rec.get(c) or []:
                rec[i] = d
            m = self._m.get(c)
            if m is None:
                return
            m.set(i, d)
            top = BOOT_TOP.get(c)
            if top and len(m.docs) > top + 5 * MIRROR_SPARE:         # growing collections: only the newest stay in memory
                rows = sorted(m.docs, key=lambda k: _ts(m.docs[k]), reverse=True)
                m.floor = max(m.floor, _ts(m.docs[rows[top + MIRROR_SPARE]]))
                m.whole = False
                for k in rows[top + MIRROR_SPARE:]:
                    m.docs.pop(k, None)
                    m.upd.pop(k, None)

    def _recording(self, c: str) -> Dict[str, Any]:
        with self.lock:
            rec: Dict[str, Any] = {}
            self._rec.setdefault(c, []).append(rec)
            return rec

    def _stop(self, c: str, rec: Dict[str, Any]) -> None:
        self._rec[c] = [x for x in self._rec.get(c) or [] if x is not rec]

    def _read_all(self, c: str) -> Tuple[List[Dict[str, Any]], bool]:
        top = BOOT_TOP.get(c)
        if top:
            lim = top + MIRROR_SPARE
            if (c, "ts") not in self._indexed:
                from pymongo import DESCENDING
                self.db[c].create_index([("ts", DESCENDING)])
                self._indexed.add((c, "ts"))
            rows = [json_safe(d) for d in self.db[c].find({}).sort("ts", -1).limit(lim)]
            return rows, len(rows) < lim
        return [json_safe(d) for d in self.db[c].find({}).limit(MIRROR_MAX + 1)], True

    def _mirror(self, c: str) -> Optional[_Mirror]:
        """The collection in memory, read once when it is first needed. None: too big, ask MongoDB."""
        m = self._m.get(c)
        if m is not None:
            return m
        if self._mbig.get(c, 0) > time.monotonic():
            return None
        with self.lock:
            lk = self._mload.setdefault(c, threading.Lock())
        with lk:
            m = self._m.get(c)
            if m is not None or self._mbig.get(c, 0) > time.monotonic():
                return m
            self.versions()                                  # counters first: a newer document only causes one extra update
            rec = self._recording(c)
            try:
                rows, whole = self._run(lambda: self._read_all(c))
                with self.lock:
                    if len(rows) > MIRROR_MAX:
                        self._mbig[c] = time.monotonic() + 600
                        return None
                    m = _Mirror(rows, whole)
                    for i, d in rec.items():
                        m.set(i, d)
                    self._m[c] = m
                    return m
            finally:
                with self.lock:
                    self._stop(c, rec)

    def _reread(self, c: str, ids: List[str]) -> None:
        if c not in self._m or not ids:
            return
        rec = self._recording(c)
        try:
            want = set(ids)
            rows = {d["_id"]: json_safe(d) for d in self._run(lambda: list(self.db[c].find({"_id": {"$in": ids}}))) if d["_id"] in want}
            with self.lock:
                done = set(rec)
                self._stop(c, rec)
                for i in ids:
                    if i not in done:                        # saved here in the meantime: ours is the newer one
                        self._apply(c, i, rows.get(i))
        finally:
            with self.lock:
                self._stop(c, rec)

    def _resync(self, c: str) -> Optional[List[str]]:
        """Read the collection again and return the ids that are different from the copy in memory (None: no copy)."""
        if c not in self._m:
            return None
        rec = self._recording(c)
        try:
            rows, whole = self._run(lambda: self._read_all(c))
            with self.lock:
                old = self._m.get(c)
                if old is None or len(rows) > MIRROR_MAX:
                    self._m.pop(c, None)
                    return None
                new = _Mirror(rows, whole)
                diff = [i for i, d in new.docs.items() if i not in old.docs or old.upd.get(i) != new.upd.get(i) or (new.upd.get(i) is None and old.docs[i] != d)]
                diff += [i for i, d in old.docs.items() if i not in new.docs and (whole or _ts(d) > new.floor)]
                for i, d in rec.items():
                    new.set(i, d)
                new.n += old.n + 1
                self._m[c] = new
                return [i for i in diff if i not in rec]
        finally:
            with self.lock:
                self._stop(c, rec)

    def _audit(self) -> None:
        """Every few minutes the memory copy is compared with MongoDB (ids and save times only). A difference (a document edited
        directly in Atlas, a save whose confirmation got lost) is read again and announced to every page."""
        for c in list(self._m):
            m = self._m.get(c)
            if m is None:
                continue
            rec = self._recording(c)
            try:
                top = BOOT_TOP.get(c)

                def read(c=c, top=top):
                    cur = self.db[c].find({}, {"_updated": 1, "ts": 1}) if top else self.db[c].find({}, {"_updated": 1})
                    return list(cur.sort("ts", -1).limit(top) if top else cur)
                got = {d["_id"]: d for d in self._run(read)}
                low = min((_ts(d) for d in got.values()), default=float("-inf")) if top else None
                with self.lock:
                    bad = [i for i, d in got.items() if i not in rec and (i not in m.docs or m.upd.get(i) != d.get("_updated"))]
                    if low is None:
                        bad += [i for i in m.docs if i not in got and i not in rec]
                    else:
                        bad += [i for i, d in m.docs.items() if i not in got and i not in rec and (_ts(d) > low or len(got) < top)]
            finally:
                with self.lock:
                    self._stop(c, rec)
            if bad and self._m.get(c) is m:
                before = {i: m.docs.get(i) for i in bad}
                self._reread(c, bad)
                for i in bad[:200]:
                    if m.docs.get(i) != before[i]:
                        self._bump(c, i)

    def warm(self) -> None:
        """Read everything into memory at start, in the background: the first page does not have to wait for it."""
        def job():
            names = self.names()
            for n in names:
                self._bg(self._mirror, n)
        threading.Thread(target=lambda: self._quiet(job), name="pet-warm", daemon=True).start()

    @staticmethod
    def _quiet(fn) -> None:
        try:
            fn()
        except Exception:  # noqa: BLE001  the first page reads it then
            pass

    def _db_log(self, c: str) -> List[Tuple[int, Optional[str]]]:
        r = self._run(lambda: self.meta.find_one({"_id": c}, {"v": 1, "log": {"$slice": -CHANGE_LOG_DB}}))
        log, got = r.get("log") if isinstance(r, dict) else None, []
        for e in log if isinstance(log, list) else []:
            if isinstance(e, (list, tuple)) and len(e) == 2:
                try:
                    got.append((int(e[0]), str(e[1]) if e[1] else None))
                except (TypeError, ValueError):
                    pass
        return got

    # Dec 8: the change log is also kept in MongoDB, next to each change counter (`_meta.<collection>.log`, the last
    # CHANGE_LOG_DB [version, document id] pairs). After a server restart, or for a change saved by another server process,
    # the open pages still get only the changed documents instead of the whole collection again (a whole collection
    # replaced the data under the screen and redrew it). Best effort: the save never waits for it and never fails by it.
    def _log_db(self, c: str, v: int, i: Any) -> None:
        try:
            from pymongo import WriteConcern
            coll = self.meta.with_options(write_concern=WriteConcern(w=0))
        except Exception:  # noqa: BLE001
            coll = self.meta
        ids = list(i) if isinstance(i, list) else [i]
        rows = [[int(v) - len(ids) + 1 + n, str(x or "")] for n, x in enumerate(ids)]
        try:
            coll.update_one({"_id": c}, {"$push": {"log": {"$each": rows, "$slice": -CHANGE_LOG_DB}}})
        except Exception:  # noqa: BLE001
            pass

    def changed_since(self, c: str, v: int, cur: int) -> Optional[List[str]]:
        ids = MemStore.changed_since(self, c, v, cur)
        if ids is not None or cur <= v or v <= 0 or cur - v > CHANGE_LOG_DB:
            return ids
        with self.lock:
            if self._logread.get(c) == cur:        # already read for this version: it does not cover it
                return None
            self._logread[c] = cur
        try:
            got = self._db_log(c)
        except Exception:  # noqa: BLE001
            return None
        if not got:
            return None
        with self.lock:
            old = list(self.changes.get(c) or [])
            have = {x[0] for x in old}
            old += [x for x in got if x[0] not in have]
            self.changes[c] = collections.deque(sorted(old, key=lambda x: x[0]), maxlen=CHANGE_LOG)
        return MemStore.changed_since(self, c, v, cur)

    def _cached(self, key, load):
        """Result of `load()` for one collection, reused until that collection's change counter moves."""
        v = self.version(key[1])
        with self.lock:
            hit = self._reads.get(key)
            if hit is not None and hit[0] == v:
                return hit[1]
        val = self._run(load)
        # Nov 18 (18:35): memory. Results of an older version used to stay in memory until 400 had piled up, and very
        # large results (a whole week of history for a report: up to 20,000 entries each) were kept too. Several people
        # opening reports could fill the app's memory, and Streamlit Cloud then restarts the app: every open page
        # reloads, shows its older kept copy and closes the case being worked on, until the app is back minutes later.
        try:
            n = len(val) if isinstance(val, (list, dict)) else 0
        except Exception:  # noqa: BLE001
            n = 0
        with self.lock:
            stale = [k for k, h in self._reads.items() if k[1] == key[1] and h[0] != v]
            for k in stale:                                      # older copies of this collection are dropped at once
                self._reads.pop(k, None)
            if len(self._reads) >= READ_CACHE_MAX:
                self._reads.clear()
            if n <= READ_CACHE_DOCS and int((self._vers or {}).get(key[1], 0)) == v:   # small and not changed while reading
                self._reads[key] = (v, val)
        return val

    def get(self, c, i):
        m = self._mirror(c)
        if m is not None:
            with self.lock:
                d, u = m.docs.get(i), m.upd.get(i)
            if d is not None:
                return dict(d, _updated=u) if u is not None else dict(d)
            if m.whole:
                return None

        def load():
            d = self.db[c].find_one({"_id": i})
            return {k: v for k, v in d.items() if k != "_id"} if d else None
        d = self._cached(("get", c, i), load)
        return dict(d) if d is not None else None

    # Dec 22 (c): a save that merges starts from the copy in memory and tells MongoDB which copy that was (its `_updated`).
    # If another server process saved the document in between, MongoDB does not apply it, and the save is redone from a
    # fresh read (Stale, see execute). Normally that is one database call instead of three.
    def get_fresh(self, c, i, fields=None):
        self._tls.tag = None
        if not getattr(self._tls, "fresh", False):
            m = self._mirror(c)
            if m is not None:
                with self.lock:
                    d, u = m.docs.get(i), m.upd.get(i)
                if d is not None and u is not None:
                    self._tls.tag = (c, i, u)
                    return dict(d, _updated=u)
        d = self._run(lambda: self.db[c].find_one({"_id": i}))
        if d:
            d = json_safe(d)
            self._apply(c, i, d)                             # (the caller holds the lock of this document)
            if d.get("_updated") is not None:
                self._tls.tag = (c, i, d["_updated"])
        return {k: v for k, v in d.items() if k != "_id"} if d else None

    def _q(self, c: str, i: str) -> Dict[str, Any]:
        t, self._tls.tag = getattr(self._tls, "tag", None), None
        return {"_id": i, "_updated": t[2]} if t and t[0] == c and t[1] == i else {"_id": i}

    def put(self, c, i, doc):
        with _doc_lock(c, i):
            q, body = self._q(c, i), dict(doc, _updated=now_ms())
            r = self._run(lambda: self.db[c].replace_one(q, body, upsert=len(q) == 1))
            if len(q) > 1 and getattr(r, "matched_count", 1) == 0:
                raise Stale()
            self._apply(c, i, dict(body, _id=i))
        self._bump(c, i)

    def patch(self, c, i, fields):
        from pymongo import ReturnDocument
        with _doc_lock(c, i):
            q = self._q(c, i)
            d = self._run(lambda: self.db[c].find_one_and_update(q, {"$set": dict(fields, _updated=now_ms())},
                                                                 return_document=ReturnDocument.AFTER))
            if d is None:
                if len(q) > 1:
                    raise Stale()
                return False
            self._apply(c, i, json_safe(d))
        self._bump(c, i)
        return True

    def delete(self, c, i):
        with _doc_lock(c, i):
            self._q(c, i)
            n = self._run(lambda: self.db[c].delete_one({"_id": i})).deleted_count
            self._apply(c, i, None)
        if n:
            self._bump(c, i)

    def _mlist(self, c, order_by, desc, limit, where) -> Optional[List[Tuple[str, Dict[str, Any]]]]:
        """The same list from memory, or None when memory does not hold all of it."""
        m = self._mirror(c)
        if m is None:
            return None
        with self.lock:
            rows = list(m.docs.items())
            whole, floor = m.whole, m.floor
        if not whole:
            lo = max([float(v) for f, op, v in where or [] if f == "ts" and op in (">=", ">", "==") and isinstance(v, (int, float))], default=None)
            if lo is None or lo <= floor:
                if where or order_by != "ts" or not desc or not limit:
                    return None
                rows = [r for r in rows if _ts(r[1]) > floor]
                if len(rows) < limit:
                    return None
        if where:
            rows = [r for r in rows if _match(r[1], where)]
        if order_by:
            def key(r):                                      # the order MongoDB uses: nothing, numbers, text, the rest
                v = r[1].get(order_by)
                return (0, 0) if v is None else (1, v) if isinstance(v, (int, float)) and not isinstance(v, bool) else (2, v) if isinstance(v, str) else (3, str(v))
            rows.sort(key=key, reverse=bool(desc))
        return rows[:limit] if limit else rows

    def list(self, c, order_by, desc, limit, where=None):
        rows = self._mlist(c, order_by, desc, limit, where)
        if rows is not None:
            return rows
        from pymongo import ASCENDING, DESCENDING
        q: Dict[str, Any] = {}
        for f, op, v in where or []:
            q.setdefault(f, {})["$" + {"==": "eq", ">=": "gte", "<=": "lte", ">": "gt", "<": "lt"}[op]] = v

        def load():
            for f, _, _ in where or []:
                if (c, f) not in self._indexed:          # e.g. the case history: one index on "case" keeps it instant
                    self.db[c].create_index(f)
                    self._indexed.add((c, f))
            cur = self.db[c].find(q)
            if order_by:
                if (c, order_by) not in self._indexed:
                    self.db[c].create_index([(order_by, DESCENDING)])
                    self._indexed.add((c, order_by))
                cur = cur.sort(order_by, DESCENDING if desc else ASCENDING)
            if limit:
                cur = cur.limit(limit)
            return [(d["_id"], {k: v for k, v in d.items() if k != "_id"}) for d in cur]
        return [*self._cached(("list", c, order_by, bool(desc), int(limit or 0), repr(where or None)), load)]

    def asset_put(self, name, ctype, data):
        aid = uuid.uuid4().hex
        self._run(lambda: self.c_assets.replace_one({"_id": aid}, {"_id": aid, "name": name, "type": ctype, "data": data,
                                                                   "_ts": now_ms()}, upsert=True))
        return {"id": aid, "filename": name, "contentType": ctype, "sizeBytes": len(data)}

    def asset_get(self, aid):
        d = self._run(lambda: self.c_assets.find_one({"_id": aid}))
        return {"id": aid, "name": d["name"], "type": d["type"], "data": d["data"]} if d else None

    def asset_del(self, aid):
        self._run(lambda: self.c_assets.delete_one({"_id": aid}))

    def asset_list(self):
        return self._run(lambda: [{"id": d["_id"], "filename": d.get("name"), "contentType": d.get("type"),
                                   "sizeBytes": d.get("size", 0)} for d in self.c_assets.find({}, {"name": 1, "type": 1})])

    def counts(self):
        return self._run(lambda: {c: self.db[c].estimated_document_count() for c in self.db.list_collection_names()
                                  if not c.startswith("_")})

    def names(self) -> List[str]:
        """The app's collections: those with a change counter (every save has one) and those found in the database."""
        with self.lock:
            now = time.monotonic()
            colls = list(self._colls[1]) if self._colls is not None else None
            if colls is not None and now - self._colls[0] >= 60:
                self._colls = (now, colls)                  # looked up again in the background
                self._bg(self._names, True)
        out = colls if colls is not None else self._names()
        return [n for n in dict.fromkeys(out + list(self.live())) if not n.startswith("_")]

    def boot_one(self, c: str) -> Dict[str, Any]:
        """One collection the way a page keeps it, from memory (made once per change, whoever asks)."""
        v = int(self.live().get(c, 0))
        m = self._mirror(c)
        if m is None:
            return {"version": v, "docs": {}, "partial": True}
        with self.lock:
            key = (v, m.n, now_ms() // 3600000 if c in NO_MIRROR else 0)
            hit = self._boots.get(c)
            if hit is not None and hit[0] == key and hit[2] is m:
                return hit[1]
            docs = dict(m.docs) if m.whole else {i: d for i, d in m.docs.items() if _ts(d) > m.floor}
            if BOOT_TOP.get(c) and not m.whole and len(docs) < BOOT_TOP[c]:
                self._m.pop(c, None)                        # many were deleted: read the newest N again
                docs = None
        if docs is None:
            return self.boot_one(c)
        out = page_copy(c, v, docs, m.whole)
        with self.lock:
            self._boots[c] = (key, out, m)
        return out

    def load(self, names: List[str]) -> None:
        """Read what is not in memory yet, several collections at the same time."""
        todo = [n for n in names if n not in self._m and self._mbig.get(n, 0) <= time.monotonic()]
        if len(todo) < 2:
            for n in todo:
                self._mirror(n)
            return
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=min(8, len(todo))) as ex:
            list(ex.map(self._mirror, todo))

    def snapshot_one(self, c: str) -> Dict[str, Any]:
        if c not in NO_MIRROR:
            one = self.boot_one(c)
            if not one.get("partial"):
                return one
        v = self.version(c)

        def load():
            docs = {d["_id"]: {k: x for k, x in d.items() if k not in ("_id", "_updated")} for d in self.db[c].find({}).limit(PUSH_MAX_DOCS + 1)}
            return docs
        docs = self._cached(("snap", c), load)
        return {"version": v, "docs": dict(docs)}

    def _names(self, again: bool = False) -> List[str]:
        """The database's collections, re-read at most once a minute (a write through this app adds a new one at once)."""
        with self.lock:
            if not again and self._colls is not None and time.monotonic() - self._colls[0] < 60:
                return list(self._colls[1])
        names = self._run(lambda: self.db.list_collection_names())
        with self.lock:
            self._colls = (time.monotonic(), list(names))
        return list(names)

    def snapshot(self):
        vers = self.versions()                      # versions first: a newer document only causes one extra refresh
        key = tuple(sorted(vers.items()))
        with self.lock:
            if self._snap is not None and self._snap[0] == key:
                return self._snap[1]                # nothing changed since the last page load: no database round trips
        names = [n for n in self.names() if n not in NO_MIRROR]
        self.load(names)                            # all from memory; what is missing there is read at the same time
        out = {}
        for n in names:
            one = self.boot_one(n)
            if one.get("partial"):                  # too big to keep: a first part, and the browser asks the server for lists
                def load(n=n):
                    return {d["_id"]: {k: v for k, v in d.items() if k not in ("_id", "_updated")} for d in self.db[n].find({}).limit(BOOT_LIMIT)}
                one = dict(one, docs=dict(self._cached(("boot", n), load)))
            out[n] = one
        with self.lock:
            if tuple(sorted((self._vers or {}).items())) == key:
                self._snap = (key, out)
        return out


def make_store() -> Tuple[MemStore, Optional[str]]:
    """Return (store, error). A network problem does not fall back to memory any more: MongoStore starts in
    "reconnecting" mode and recovers by itself. Only a configuration problem (wrong password, bad connection string,
    pymongo missing) falls back to MemStore."""
    uri, dbname, problem = mongo_settings()
    if problem:
        return MemStore(), problem + " Data will NOT be saved."
    try:
        store = MongoStore(uri, dbname)
        store.warm()
        return store, None
    except Exception as ex:  # noqa: BLE001
        msg = f"{ex.__class__.__name__}: {str(ex)}"
        for secret in {os.environ.get("MONGODB_PASSWORD", ""), os.environ.get("MONGO_PASSWORD", "")} - {""}:
            msg = msg.replace(secret, "***").replace(quote_plus(secret), "***")
        return MemStore(), (f"MongoDB not reachable ({msg[:200]}). Check the password and that your IP address is allowed in "
                            "Atlas > Network Access. Data will NOT be saved.")


# ============================================================================= PET Station lookup (read only)
# IVM•LOGIC can search the PET Station database (the PAT app) for a case and copy its information into an IVM•LOGIC case.
# PET_MONGODB_URI (default: the same connection string as IVM•LOGIC), PET_MONGODB_PASSWORD (fills <db_password>; default
# MONGODB_PASSWORD) and PET_MONGODB_DB (default "pet_station"). Only the "cases" collection is read; nothing is written.
PET_FIELDS = ("caseType", "hp", "arubaNo", "attNo", "sfdc", "ritm", "sev", "cstatus", "model", "lift", "cable", "mw", "mwUp",
              "account", "store", "pOrd", "pDel", "ceArr", "csr", "recv", "orders", "revisit", "owner", "closed", "closedAt",
              "sla", "ts")
PET_ITEM_FIELDS = ("id", "text", "done", "rem", "req", "by", "at", "doneBy", "doneAt", "editedBy", "editedAt")
_PET: Dict[str, Any] = {"coll": None, "err": None, "at": 0.0, "db": ""}
_PET_LOCK = threading.Lock()


def pet_settings() -> Tuple[Optional[str], str, Optional[str]]:
    db = os.environ.get("PET_MONGODB_DB", "").strip() or "pet_station"
    uri = os.environ.get("PET_MONGODB_URI", "").strip()
    if not uri:
        uri, _, problem = mongo_settings()
        return (None, db, problem) if problem else (uri, db, None)
    if "<db_password>" in uri:
        pw = os.environ.get("PET_MONGODB_PASSWORD", "").strip() or os.environ.get("MONGODB_PASSWORD", "").strip()
        if not pw:
            return None, db, "PET_MONGODB_PASSWORD is not set"
        uri = uri.replace("<db_password>", quote_plus(pw))
    return uri, db, None


def pet_collection():
    fake = os.environ.get("PET_FAKE_FILE")   # tests only: PET cases kept in a shared file
    if fake:
        return bridge.FakeDB(fake)["cases"]
    with _PET_LOCK:
        if _PET["coll"] is not None:
            return _PET["coll"]
        if _PET["err"] and time.time() - _PET["at"] < 30:
            raise ApiError("failed_precondition", _PET["err"])
        uri, db, problem = pet_settings()
        if problem:
            _PET.update(err="PET database not configured: " + problem, at=time.time())
            raise ApiError("failed_precondition", _PET["err"])
        try:
            from pymongo import MongoClient
            opts: Dict[str, Any] = {"serverSelectionTimeoutMS": 4000, "connectTimeoutMS": 5000, "socketTimeoutMS": 15000,
                                    "appname": "im-logic-pet-lookup"}
            if uri.startswith("mongodb+srv://") or "mongodb.net" in uri:
                try:
                    import certifi
                    opts["tlsCAFile"] = certifi.where()
                except ImportError:
                    pass
            _PET.update(coll=MongoClient(uri, **opts)[db]["cases"], err=None, db=db)
            return _PET["coll"]
        except Exception as ex:  # noqa: BLE001
            _PET.update(err=f"PET database not reachable ({ex.__class__.__name__})", at=time.time())
            raise ApiError("failed_precondition", _PET["err"])


def pet_shape(doc: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {"id": str(doc.get("_id", doc.get("id", "")))}
    for k in PET_FIELDS:
        if k in doc:
            out[k] = doc[k]
    items = [i for i in (doc.get("items") or []) if isinstance(i, dict)]
    out["chk"] = [sum(1 for i in items if i.get("done")), len(items)]
    # the PET checklist with its reminder alarms (copied into the IM case as items marked "PET")
    out["items"] = [{k: i[k] for k in PET_ITEM_FIELDS if k in i} for i in items if i.get("id") and str(i.get("text") or "").strip()][:200]
    # maintenance window dates typed in PET but not saved there yet (PET keeps them as a draft until its button is used)
    mw, dft = doc.get("mw"), doc.get("dft")
    f = dft.get("f") if isinstance(dft, dict) else None
    if isinstance(f, dict) and f.get("mw-s") and not (isinstance(mw, dict) and (mw.get("s") or mw.get("start"))):
        out["mwDraft"] = {"s": str(f.get("mw-s")), "e": str(f.get("mw-e") or "")}
    return json.loads(json.dumps(_plain(out), default=str))


def _plain(v: Any) -> Any:
    """Database dates become epoch milliseconds (naive dates are UTC), other database number types become numbers."""
    if isinstance(v, dict):
        return {k: _plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_plain(x) for x in v]
    if isinstance(v, datetime.datetime):
        d = v if v.tzinfo else v.replace(tzinfo=datetime.timezone.utc)
        return int(d.timestamp() * 1000)
    if v is not None and not isinstance(v, (str, int, float, bool)):
        for conv in (int, float):
            try:
                n = conv(str(v)) if type(v).__name__ in ("Int64", "Decimal128", "Decimal") else None
                if n is not None:
                    return n
            except (TypeError, ValueError):
                pass
    return v


def pet_query(q: Any) -> Dict[str, Any]:
    q = str(q or "").strip()[:80]
    if len(q) < 3:
        raise ApiError("invalid_argument", "Type at least 3 characters of the case number")
    rx = {"$regex": re.escape(q), "$options": "i"}
    return {"$or": [{"_id": rx}, {"arubaNo": rx}, {"attNo": rx}, {"sfdc": rx}, {"ritm": rx}]}


def pet_lookup(q: Any, coll: Any = None) -> Dict[str, Any]:
    query = pet_query(q)
    coll = coll if coll is not None else pet_collection()
    try:
        docs = list(coll.find(query).sort("recv", -1).limit(25))
    except Exception as ex:  # noqa: BLE001
        with _PET_LOCK:
            _PET.update(coll=None, err=f"PET database not reachable ({ex.__class__.__name__})", at=time.time())
        raise ApiError("failed_precondition", _PET["err"])
    return {"items": [pet_shape(d) for d in docs], "db": _PET.get("db") or "pet_station"}


def pet_sync(ids: Any, since: Any, coll: Any = None) -> Dict[str, Any]:
    """Linked PET cases saved in PET since `since` (all of them when since is 0). Every IM screen asks every few seconds,
    so a change made in PET (maintenance window, CE arrival, status, checklist…) shows in IVM•LOGIC on its own."""
    ids = [str(i).strip()[:120] for i in (ids if isinstance(ids, list) else [])[:300] if str(i or "").strip()]
    if not ids:
        return {"items": [], "now": now_ms()}
    try:
        since = int(float(since or 0))
    except (TypeError, ValueError):
        since = 0
    q: Dict[str, Any] = {"_id": {"$in": ids}}
    if since > 0:
        q["_updated"] = {"$gt": since - 120000}   # 2 min overlap: the PET and IM servers' clocks may differ a little
    coll = coll if coll is not None else pet_collection()
    try:
        docs = list(coll.find(q).limit(300))
    except Exception as ex:  # noqa: BLE001
        with _PET_LOCK:
            _PET.update(coll=None, err=f"PET database not reachable ({ex.__class__.__name__})", at=time.time())
        raise ApiError("failed_precondition", _PET["err"])
    items = []
    for d in docs:
        x = pet_shape(d)
        x["upd"] = int(d.get("_updated") or 0) if str(d.get("_updated") or "0").isdigit() else 0
        items.append(x)
    return {"items": items, "now": now_ms()}


def pet_db() -> Any:
    """The PET database (bridge_links / bridge_msgs live there). BRIDGE_FAKE_FILE: a shared file store for tests."""
    fake = os.environ.get("BRIDGE_FAKE_FILE")
    if fake:
        return bridge.FakeDB(fake)
    return pet_collection().database


_PAT_STAFF: Dict[str, Any] = {"at": 0.0, "out": None}
PAT_STAFF_TTL = 60.0                    # seconds the PAT shift schedule names are reused before PAT is read again


def pet_staff(db: Any = None) -> Dict[str, Any]:
    """Dec 8: the names on the PAT (PET Station) shift schedule, for the PAT Case Owner list of a PET Audit. Read only
    (PAT keeps the schedule in config/staff, field `list`); only the names and roles are read, never the whole profiles."""
    now = time.time()
    hit = _PAT_STAFF.get("out")
    if db is None and hit is not None and now - _PAT_STAFF["at"] < PAT_STAFF_TTL:
        return hit
    try:
        cfg = (db if db is not None else pet_db())["config"]
        try:
            d = cfg.find_one({"_id": "staff"}, {"list.name": 1, "list.role": 1})
        except TypeError:                   # test stores without projections
            d = cfg.find_one({"_id": "staff"})
    except ApiError:
        if hit is not None:                 # PAT not reachable for a moment: keep the last list
            return hit
        raise
    except Exception as ex:  # noqa: BLE001
        if hit is not None:
            return hit
        raise ApiError("failed_precondition", f"PET database not reachable ({ex.__class__.__name__})")
    names: List[str] = []
    for p in (d or {}).get("list") or []:
        n = re.sub(r"\s+", " ", str((p or {}).get("name") or "")).strip()[:120] if isinstance(p, dict) else ""
        if n and n not in names:
            names.append(n)
    out = {"names": names, "at": now_ms()}
    if db is None:
        _PAT_STAFF.update(at=now, out=out)
    return out


def pet_get(i: Any, coll: Any = None) -> Dict[str, Any]:
    i = str(i or "").strip()[:120]
    if not i:
        raise ApiError("invalid_argument", "Missing PET case id")
    coll = coll if coll is not None else pet_collection()
    try:
        d = coll.find_one({"_id": i})
    except Exception as ex:  # noqa: BLE001
        raise ApiError("failed_precondition", f"PET database not reachable ({ex.__class__.__name__})")
    return {"item": pet_shape(d) if d else None}


# ============================================================================= request execution
class ApiError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code, self.message = code, message


def _coll(name: Any) -> str:
    if not isinstance(name, str) or not COLL_RE.match(name) or name.startswith("_"):
        raise ApiError("invalid_argument", "Invalid collection name")
    return name


def _id(doc_id: Any) -> str:
    if not isinstance(doc_id, str) or not DOCID_RE.match(doc_id):
        raise ApiError("invalid_argument", "Invalid document id")
    return doc_id


MERGE_FIELDS = ("items", "orders", "mwUp", "sh", "stH", "hist", "ownh", "credits")
# Dec 22 (b): a save that first reads what is stored (merging) locks only ITS document. Before, one lock was shared by every
# case and one more by every request of every person, so at the busiest hour each save waited for all the others.
_DOC_LOCKS = [threading.RLock() for _ in range(256)]
_ATT_LOCKS = [threading.RLock() for _ in range(64)]     # a set of their own: a sign-in holds its lock while it saves the log-in


def _doc_lock(c: str, i: str) -> Any:
    if c == "att":
        return _ATT_LOCKS[zlib.crc32(str(i).encode("utf-8")) % len(_ATT_LOCKS)]
    return _DOC_LOCKS[zlib.crc32(("%s/%s" % (c, i)).encode("utf-8")) % len(_DOC_LOCKS)]


def _mkey(x: Any) -> str:
    if isinstance(x, dict) and x.get("id") is not None:
        return "i:" + str(x["id"])
    return "j:" + json.dumps(x, sort_keys=True, separators=(",", ":"), default=str)


def arr_merge(base: Any, loc: Any, rem: Any) -> Any:
    """Three-way merge of a list saved by one screen: rem (what is saved now) + what that screen changed between base
    (the copy it started from) and loc (its copy now). Two screens adding checklist items at the same moment both keep
    their items; a delete or an edit made on one screen is kept as well."""
    if not isinstance(base, list) or not isinstance(loc, list):
        return loc
    out = [copy.deepcopy(x) for x in (rem if isinstance(rem, list) else [])]
    same = lambda a, b: json.dumps(a, sort_keys=True, default=str) == json.dumps(b, sort_keys=True, default=str)
    bmap = {_mkey(x): x for x in base}
    lkeys = {_mkey(x) for x in loc}

    def pos(k: str) -> int:
        for n, x in enumerate(out):
            if _mkey(x) == k:
                return n
        return -1
    for x in loc:
        k = _mkey(x)
        if k not in bmap:
            if pos(k) < 0:
                out.append(copy.deepcopy(x))
        elif not same(bmap[k], x):
            n = pos(k)
            if n >= 0:
                out[n] = copy.deepcopy(x)
            else:
                out.append(copy.deepcopy(x))
    for x in base:
        k = _mkey(x)
        if k not in lkeys:
            n = pos(k)
            if n >= 0:
                out.pop(n)
    return out


OWN_FIELDS = ("owner", "qho", "credit", "credits", "ownh", "xfer", "eos", "bal", "hop", "rr", "nw", "xreq")


def _man_at(d: Any) -> float:
    c = d.get("credit") if isinstance(d, dict) else None
    return _num(c.get("manAt")) if isinstance(c, dict) else 0.0


def late_guard(store: Any, c: str, i: str, fields: Dict[str, Any], made: Any) -> Optional[str]:
    """Dec 22 (c): a transfer that arrives late (more than 5 seconds after `made`, the server time it was made: the connection
    was down, or the page was refreshed before it was sent) is left out when the case was transferred again since. Returns the
    owner kept, or None."""
    x, late = fields.get("xfer"), _num(made) > 0 and now_ms() - _num(made) > 5000
    if not late or c != "cases" or "owner" not in fields or not isinstance(x, dict):
        return None
    cur = store.get_fresh(c, i, ["owner", "xfer", "closed"]) if hasattr(store, "get_fresh") else store.get(c, i)
    y = cur.get("xfer") if isinstance(cur, dict) else None
    newer = isinstance(y, dict) and _num(x.get("at")) < _num(y.get("at")) <= now_ms() + FUTURE_MS
    if not newer and not (isinstance(cur, dict) and cur.get("closed") and "closed" not in fields):
        return None
    for f in OWN_FIELDS:
        fields.pop(f, None)
    return str(cur.get("owner") or "")


def own_guard(store: Any, c: str, i: str, fields: Dict[str, Any], own: Any) -> Optional[str]:
    """Dec 22 (b): an automatic move (end of shift, new case waiting) says which owner it moved the case away from
    (`own.from`) and the time of the last transfer by hand it knew (`own.manAt`). If somebody transferred the case in the
    meantime, their transfer stays: the automatic move is left out. Returns the owner kept, or None."""
    if c != "cases" or not isinstance(own, dict) or "owner" not in fields:
        return None
    cur = store.get_fresh(c, i, ["owner", "credit"]) if hasattr(store, "get_fresh") else store.get(c, i)
    if not isinstance(cur, dict):
        return None
    if _pkey(cur.get("owner")) == _pkey(own.get("from")) and _man_at(cur) <= _num(own.get("manAt")):
        return None
    for f in OWN_FIELDS:
        fields.pop(f, None)
    return str(cur.get("owner") or "")


def merged_patch(store: Any, c: str, i: str, fields: Dict[str, Any], base: Any) -> bool:
    """Apply a patch; list fields named in base are merged with the saved list first (one save of a document at a time)."""
    base = {k: v for k, v in (base or {}).items() if k in MERGE_FIELDS and isinstance(v, list) and isinstance(fields.get(k), list)} if isinstance(base, dict) else {}
    if not base:
        return store.patch(c, i, fields)
    with _doc_lock(c, i):
        cur = store.get_fresh(c, i, list(base)) if hasattr(store, "get_fresh") else store.get(c, i)
        if cur is None:
            return False
        for k, b in base.items():
            fields[k] = arr_merge(b, fields[k], cur.get(k))
        return store.patch(c, i, fields)


def _body(data: Any) -> Dict[str, Any]:
    if not isinstance(data, dict):
        raise ApiError("invalid_argument", "Body must be an object")
    out = {k: v for k, v in data.items() if k not in ("_id", "_updated")}
    for k in out:
        if not k or k.startswith("$"):
            raise ApiError("invalid_argument", f"Invalid field name: {k!r}")
    return out


def _num(v: Any) -> float:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def att_keep_first(old: Any, new: Any) -> Any:
    """Attendance (Nov 24): one document per agent and shift; `in` is the log-in time. A later write (sign-in again after a
    reload, a second device, the end-of-shift "absent" mark from a screen that had not seen the log-in yet) never replaces
    an earlier log-in: the earliest log-in of the shift is kept, with its lateness."""
    if not isinstance(old, dict) or not isinstance(new, dict):
        return new
    oi, ni = _num(old.get("in")), _num(new.get("in"))
    if oi > 0 and (ni <= 0 or ni > oi):
        new = dict(new)
        new["in"] = old.get("in")
        if "late" in old:
            new["late"] = old.get("late")
        new.pop("absent", None)
        if old.get("by"):
            new["by"] = old.get("by")
    return new


SIGNIN_KEEP = 80                      # sign-in times kept per person (about a month of shifts with a few sign-ins each)
SIGNIN_DAYS = 40


def avail_keep_signins(old: Any, new: Any) -> Any:
    """Sign-ins (Nov 26): `avail/<person>` is written at every sign-in with `inAt` (that sign-in). It used to keep only the
    last one, so the first log-in of a shift was lost when an agent signed in again. The server now keeps every sign-in
    time in `ins` (newest last), so any screen can see the first sign-in of a shift."""
    if not isinstance(new, dict):
        return new
    ins = set()
    for src in (old if isinstance(old, dict) else {}, new):
        for t in (src.get("ins") or []) if isinstance(src.get("ins"), list) else []:
            if _num(t) > 0:
                ins.add(int(_num(t)))
        if _num(src.get("inAt")) > 0:
            ins.add(int(_num(src.get("inAt"))))
    if not ins:
        return new
    keep = sorted(ins)
    cut = keep[-1] - SIGNIN_DAYS * 864e5
    new = dict(new)
    new["ins"] = [t for t in keep if t >= cut][-SIGNIN_KEEP:]
    if _num(new.get("inAt")) < _num(old.get("inAt") if isinstance(old, dict) else 0):
        new["inAt"] = old.get("inAt")              # inAt stays the latest sign-in
    return new


def task_merge(old: Any, new: Any) -> Any:
    """Tasks (Dec 3): a PET Audit / Admin Task is saved as one document. When two screens save it at about the same time,
    subtasks added on either screen are kept (a removed subtask is listed in `rm`), a subtask ticked on either screen keeps
    its newest state (`ts`), and the history lines of both are kept."""
    if not isinstance(old, dict) or not isinstance(new, dict):
        return new
    new = dict(new)
    rm = set(str(x) for x in (old.get("rm") or []) if x) | set(str(x) for x in (new.get("rm") or []) if x)
    if rm:
        new["rm"] = sorted(rm)[-300:]
    # Dec 4: calendar projects keep their milestones (`ms`) the same way as the subtasks / tasks (`subs`)
    for fld in ("subs", "ms"):
        os_, ns = old.get(fld), new.get(fld)
        if not (isinstance(os_, list) or isinstance(ns, list)):
            continue
        om = {str(x.get("id")): x for x in (os_ or []) if isinstance(x, dict) and x.get("id")}
        out, seen = [], set()
        for x in ns or []:
            if not isinstance(x, dict) or not x.get("id"):
                continue
            k = str(x["id"])
            seen.add(k)
            if k in rm:
                continue
            o = om.get(k)
            out.append(o if o is not None and _num(o.get("ts")) > _num(x.get("ts")) else x)
        for k, o in om.items():
            if k not in seen and k not in rm:
                out.append(o)
        new[fld] = out
    # Dec 3 (b): completions of a recurring Admin Task (one per day / week / month) from both screens are kept;
    # a completion reopened on either screen (listed in `orm` as "period@time") stays removed
    oo, no = old.get("occ"), new.get("occ")
    if isinstance(oo, list) or isinstance(no, list):
        orm = set(str(x) for x in (old.get("orm") or []) if x) | set(str(x) for x in (new.get("orm") or []) if x)
        if orm:
            new["orm"] = sorted(orm)[-300:]
        byp: Dict[str, Any] = {}
        for x in list(no or []) + list(oo or []):
            if not isinstance(x, dict) or not x.get("p"):
                continue
            if "%s@%s" % (x.get("p"), x.get("at")) in orm:
                continue
            k = str(x["p"])
            if k not in byp or _num(x.get("at")) < _num(byp[k].get("at")):
                byp[k] = x
        new["occ"] = sorted(byp.values(), key=lambda e: _num(e.get("at")))[-500:]
    ol, nl = old.get("log"), new.get("log")
    if isinstance(ol, list) and isinstance(nl, list):
        keyf = lambda e: (e.get("ts"), e.get("by"), e.get("a"), e.get("d")) if isinstance(e, dict) else None
        have = {keyf(e) for e in nl}
        merged = nl + [e for e in ol if isinstance(e, dict) and keyf(e) not in have]
        merged.sort(key=lambda e: _num(e.get("ts")), reverse=True)
        new["log"] = merged[:200]
    return new


STATUS_FIELDS = ("status", "reason", "reasonNote", "reasonAt", "availAt", "eosAux", "stTs")


def _pkey(n: Any) -> str:
    return "".join(str(n or "").lower().split())


def staff_keep_status(old: Any, new: Any) -> Any:
    """Agent status (Nov 26): every agent's Available / Unavailable status is part of the one `config/staff` document, and
    each screen saves the whole document. Two agents changing their status at about the same time made the second save
    put back the first agent's old status. Each status change now carries its time (`stTs`); when the document is saved,
    a newer status already stored for a person is kept."""
    if not isinstance(old, dict) or not isinstance(new, dict):
        return new
    ol, nl = old.get("list"), new.get("list")
    if not isinstance(ol, list) or not isinstance(nl, list):
        return new
    lim = now_ms() + FUTURE_MS             # a time in the future (a computer with a wrong clock) counts as unknown
    stored = {_pkey(p.get("name")): p for p in ol if isinstance(p, dict) and p.get("name") and _num(p.get("stTs")) <= lim}
    out, changed = [], False
    for p in nl:
        o = stored.get(_pkey(p.get("name"))) if isinstance(p, dict) else None
        if o is not None and _num(o.get("stTs")) > _num(p.get("stTs")):
            q = dict(p)
            for f in STATUS_FIELDS:
                if f in o:
                    q[f] = o[f]
                else:
                    q.pop(f, None)
            out.append(q)
            changed = True
        else:
            out.append(p)
    if not changed:
        return new
    new = dict(new)
    new["list"] = out
    return new


FUTURE_MS = 60_000


def _same(a: Any, b: Any) -> bool:
    return json.dumps(a, sort_keys=True, default=str) == json.dumps(b, sort_keys=True, default=str)


def staff_merge(cur: Any, new: Any, base: Any) -> Any:
    """Dec 22 (b): the shift schedule is one document. A screen that saves it also sends the copy it started from (`base`);
    only what that screen changed is applied to what is saved now, person by person and day by day, so a screen that is
    behind can no longer put back an older schedule."""
    if not isinstance(cur, dict) or not isinstance(new, dict) or not isinstance(base, list) or not base:
        return new
    cl, nl = cur.get("list"), new.get("list")
    if not isinstance(cl, list) or not cl or not isinstance(nl, list):
        return new
    km = lambda l: {_pkey(p.get("name")): p for p in l if isinstance(p, dict) and p.get("name")}  # noqa: E731
    cm, bm, out, seen = km(cl), km(base), [], set()
    for n in nl:
        k = _pkey(n.get("name")) if isinstance(n, dict) else ""
        if not k or k in seen:
            continue
        seen.add(k)
        c, b = cm.get(k), bm.get(k)
        if c is None:
            if b is None or not _same(b, n):     # added here, or changed here after being removed elsewhere
                out.append(n)
            continue
        q = dict(c)
        for f in set(b or {}) | set(n):
            bv, nv = (b or {}).get(f), n.get(f)
            if b is not None and _same(bv, nv):
                continue
            if isinstance(nv, dict) and isinstance(bv, dict) and isinstance(c.get(f), dict):
                d = dict(c[f])                    # monthly schedule: day by day
                for x in set(bv) | set(nv):
                    if not _same(bv.get(x), nv.get(x)):
                        if x in nv:
                            d[x] = nv[x]
                        else:
                            d.pop(x, None)
                q[f] = d
            elif f in n:
                q[f] = nv
            else:
                q.pop(f, None)
        out.append(q)
    for k, c in cm.items():
        if k not in seen and k not in bm:         # added on another screen in the meantime
            out.append(c)
    res = dict(new)
    res["list"] = out
    if isinstance(cur.get("rgh"), dict) and isinstance(new.get("rgh"), dict):
        res["rgh"] = {**cur["rgh"], **new["rgh"]}
    return res


def staff_status(store: Any, items: Any) -> int:
    """Dec 22 (b): a status change (Available, aux, EOS, IM POC) sends only the people it is about; the server writes it onto
    the schedule as saved now. The newest change of a person wins; the schedule itself is never touched."""
    with _doc_lock("config", "staff"):
        cur = store.get_fresh("config", "staff") if hasattr(store, "get_fresh") else store.get("config", "staff")
        if not isinstance(cur, dict) or not isinstance(cur.get("list"), list):
            raise ApiError("not_found", "No shift schedule saved yet")
        now = now_ms()
        want = {_pkey(x.get("name")): x for x in (items if isinstance(items, list) else [])[:300] if isinstance(x, dict) and x.get("name")}
        out, n = [], 0
        for p in cur["list"]:
            x = want.get(_pkey(p.get("name"))) if isinstance(p, dict) else None
            old = _num(p.get("stTs")) if x is not None else 0
            if x is None or (old > min(_num(x.get("stTs")), now) and old <= now + FUTURE_MS):
                out.append(p)
                continue
            q = {k: v for k, v in p.items() if k not in STATUS_FIELDS}
            q.update({f: x[f] for f in STATUS_FIELDS if f in x})
            q["stTs"] = min(_num(x.get("stTs")) or now, now)
            n += not _same(p, q)
            out.append(q)
        if n:
            store.put("config", "staff", dict({k: v for k, v in cur.items() if k != "_updated"}, list=out, ts=now))
        return n


def config_put(store: Any, i: str, body: Dict[str, Any], base: Any) -> Dict[str, Any]:
    """Settings several screens write. Returns {} when saved, or {"kept": <what stays>} when a newer copy is already stored."""
    now = now_ms()
    if i not in ("eoslease", "cod", "staff"):
        store.put("config", i, body)
        return {}
    with _doc_lock("config", i):
        cur = store.get_fresh("config", i) if hasattr(store, "get_fresh") else store.get("config", i)
        cur = {k: v for k, v in cur.items() if k != "_updated"} if isinstance(cur, dict) else None
        if i == "eoslease" and cur and str(cur.get("id")) != str(body.get("id")) and now < _num(cur.get("until")) <= now + FUTURE_MS:
            return {"kept": cur}                  # one screen at a time runs the end-of-shift check
        if i == "eoslease":
            body = dict(body, until=now + 20000, ts=now)
        elif i == "cod":                          # IM POC on duty: the latest choice wins, also when it arrives late
            body = dict(body, ts=min(_num(body.get("ts")) or now, now))
            if cur and _num(body["ts"]) < _num(cur.get("ts")) <= now + FUTURE_MS:
                return {"kept": cur}
        elif i == "staff":
            sent = body
            body = staff_keep_status(cur, staff_merge(cur, body, base))
            if not _same(sent.get("list"), body.get("list")):     # not exactly what that screen has: it takes in the result
                body = dict(body, ts=max(now, int(_num(body.get("ts"))) + 1))
        store.put("config", i, body)
    return {}


def _put_merged(store: Any, c: str, i: str, body: Dict[str, Any]) -> Dict[str, Any]:
    if c == "att":
        body = att_keep_first(store.get(c, i), body)
    elif c == "avail":
        body = avail_keep_signins(store.get(c, i), body)
        att = body.pop("att", None) if isinstance(body, dict) else None
        if isinstance(att, dict) and isinstance(att.get("id"), str) and isinstance(att.get("doc"), dict):
            try:   # Dec 3: the log-in of the shift is saved by the server together with the sign-in (cannot get lost)
                aid = _id(att["id"])
                with _doc_lock("att", aid):
                    store.put("att", aid, att_keep_first(store.get("att", aid), _body(att["doc"])))
            except Exception:  # noqa: BLE001
                pass
    else:                                # Dec 3 (c): tasks, and calendar items with subtasks (ticked on two screens at once)
        body = task_merge(store.get(c, i), body)
    store.put(c, i, body)
    return {"id": i, "version": store.version(c)}


def execute(store: MemStore, op: str, a: Dict[str, Any]) -> Any:
    """Run one request from the browser. A save that finds a newer copy in MongoDB is done again on top of that copy."""
    tls = getattr(store, "_tls", None)
    try:
        for _ in range(4):
            try:
                return _execute(store, op, a)
            except Stale:
                tls.fresh = True
        raise ApiError("unavailable", "The document keeps changing")
    finally:
        if tls is not None:
            tls.fresh, tls.tag = False, None


def _execute(store: MemStore, op: str, a: Dict[str, Any]) -> Any:
    """Run one request from the browser. Same semantics as the original REST API."""
    a = a or {}
    if op == "versions":
        return store.versions()
    if op == "get":
        c, i = _coll(a.get("c")), _id(a.get("id"))
        v = store.version(c)
        d = store.get(c, i)
        if d is None:
            return {"version": v, "id": i, "exists": False, "data": None}
        d.pop("_updated", None)
        return {"version": v, "id": i, "exists": True, "data": d}
    if op == "list":
        c = _coll(a.get("c"))
        ob = a.get("ob") or None
        if ob and not FIELD_RE.match(str(ob)):
            raise ApiError("invalid_argument", "Invalid orderBy field")
        where = _where(a.get("w"))
        lim = max(0, min(int(a.get("lim") or 0), 20000 if where else 5000)) or (10000 if where else 1000)
        v = store.version(c)
        rows = store.list(c, ob, a.get("dir") == "desc", lim, where) if where else store.list(c, ob, a.get("dir") == "desc", lim)
        items = [{"id": i, "data": {k: x for k, x in d.items() if k != "_updated"}} for i, d in rows]
        return {"version": v, "count": len(items), "items": items}
    if op == "put":
        c, i = _coll(a.get("c")), _id(a.get("id"))
        body = _body(a.get("data"))
        if c == "config":
            return {"id": i, "version": store.version(c), **config_put(store, i, body, a.get("base"))}
        if c in ("att", "avail", "tasks", "cal"):   # read, merge, write: one at a time for the same document
            with _doc_lock(c, i):
                return _put_merged(store, c, i, body)
        store.put(c, i, body)
        return {"id": i, "version": store.version(c)}
    if op == "status":
        return {"n": staff_status(store, a.get("list")), "version": store.version("config")}
    if op == "patch":
        c, i = _coll(a.get("c")), _id(a.get("id"))
        data = dict(a.get("data") or {}) if isinstance(a.get("data"), dict) else a.get("data")
        base = data.pop("__base", None) if isinstance(data, dict) else None
        own = data.pop("__own", None) if isinstance(data, dict) else None
        body = _body(data)
        with _doc_lock(c, i):
            kept = own_guard(store, c, i, body, own)
            if kept is None:
                kept = late_guard(store, c, i, body, a.get("at"))
            if not merged_patch(store, c, i, body, base):
                raise ApiError("not_found", "Document not found")
        out = {"id": i, "version": store.version(c)}
        if kept is not None:
            out["kept"] = kept
        return out
    if op == "delete":
        c, i = _coll(a.get("c")), _id(a.get("id"))
        store.delete(c, i)
        return {"id": i}
    if op == "asset_put":
        data = a.get("data")
        if not isinstance(data, str) or not data:
            raise ApiError("invalid_argument", "Missing file data")
        if len(data) > MAX_ASSET_CHARS:
            raise ApiError("too_large", "File is larger than 10 MB")
        return store.asset_put(str(a.get("name") or "upload")[:200], str(a.get("type") or "application/octet-stream")[:100], data)
    if op == "asset_get":
        d = store.asset_get(str(a.get("id") or ""))
        if not d:
            raise ApiError("not_found", "Asset not found")
        return d
    if op == "asset_del":
        store.asset_del(str(a.get("id") or ""))
        return {"ok": True}
    if op == "asset_list":
        return {"assets": store.asset_list()}
    if op == "real_names":
        return real_names_for(a.get("names"))
    if op == "template":
        return read_template(a.get("name"))
    if op == "pet_lookup":
        return pet_lookup(a.get("q"))
    if op == "pet_get":
        return pet_get(a.get("id"))
    if op == "pet_sync":
        return pet_sync(a.get("ids"), a.get("since"))
    if op == "pet_staff":
        return pet_staff()
    if op.startswith("bridge_"):
        side = "IM"
        if os.environ.get("BRIDGE_TEST_SIDE") and a.get("side") in bridge.SIDES:   # tests only: post as the PET app
            side = a["side"]
        try:
            return bridge.execute(pet_db(), op, a, side)
        except bridge.BridgeError as ex:
            raise ApiError(ex.code, str(ex))
    raise ApiError("invalid_argument", f"Unknown operation: {op}")


# ============================================================================= browser <-> server protocol
SLOW_OPS = ("pet_", "bridge_")          # requests to the PET Station database
SLOW_WAIT = 1.0                         # seconds a message waits for them; later answers go out with the next reply


class Bridge:
    """Server side of the component protocol (see web/shim.js). Framework independent, so it can be tested."""

    def __init__(self, store: MemStore) -> None:
        self.store = store
        self.done: Dict[str, Dict[str, Any]] = {}       # cid -> {request id: result}, kept until the browser acknowledges
        self.seen: Dict[str, float] = {}
        self.have: Dict[str, Dict[str, int]] = {}       # cid -> {collection: version the browser holds}
        self.acked: Dict[str, Dict[str, float]] = {}    # cid -> {request id: when}: answered and acknowledged (Dec 3: a copy sent again is not applied twice)
        self.err: Optional[str] = None
        self.lock = threading.Lock()                     # only for the tables above, never held during database work
        self.cl: Dict[str, Any] = {}                     # cid -> lock: one message of the same browser at a time
        self.slow: Dict[str, set] = {}                   # cid -> request ids still being answered in the background
        self._pool = None
        self._wpool = None
        self.wrote: Dict[str, Dict[str, Any]] = {}       # cid -> {request id: (collection, document)}: what its saves were about
        self._sizes: Dict[Tuple[str, int], int] = {}     # (collection, version) -> JSON size of the whole collection

    def _size(self, c: str, one: Dict[str, Any]) -> int:
        key = (c, int(one.get("version") or 0))
        n = self._sizes.get(key)
        if n is None:
            try:                                   # an estimate from a sample (serialising every document each time was heavy)
                docs = one["docs"]
                vals = list(docs.values()) if isinstance(docs, dict) else list(docs)
                smp = vals[:: max(1, len(vals) // 40)][:40]
                n = int(len(json.dumps(smp, default=str)) * (len(vals) / max(1, len(smp)))) if vals else 2
            except Exception:  # noqa: BLE001
                n = PUSH_MAX_BYTES + 1
            if len(self._sizes) > 500:
                self._sizes.clear()
            self._sizes[key] = n
        return n

    def _one(self, r: Dict[str, Any]) -> Dict[str, Any]:
        try:
            res = {"ok": execute(self.store, str(r.get("op")), r.get("a") or {})}
            self.err = None
            return res
        except ApiError as ex:
            return {"err": {"code": ex.code, "message": ex.message}}
        except Exception as ex:  # noqa: BLE001  database errors: report to the browser, keep going
            self.err = f"{ex.__class__.__name__}: {str(ex)[:200]}"
            retry = isinstance(ex, DbDown) or is_transient(ex)
            return {"err": {"code": "unavailable", "message": "Database unavailable", "retry": retry}}

    def handle(self, msg: Dict[str, Any]) -> None:
        """Dec 22 (b): the requests of one browser are handled one after another, those of different browsers side by side.
        Before, one lock was held for everyone while the database worked: at the busiest hour every save waited behind all
        the others, later messages replaced unread ones, and a refresh in between lost the change."""
        cid = str(msg.get("cid") or "?")
        with self.lock:
            now = time.time()
            self.seen[cid] = now
            for old in [k for k, t in self.seen.items() if now - t > 900]:      # forget browsers that went away
                for t in (self.seen, self.done, self.have, self.acked, self.cl, self.slow, self.wrote):
                    t.pop(old, None)
            have = msg.get("have")
            if isinstance(have, dict):
                self.have[cid] = {str(k)[:80]: int(v) for k, v in list(have.items())[:60] if isinstance(v, (int, float))}
            mine = self.cl.setdefault(cid, threading.Lock())
        with mine:
            with self.lock:
                bucket = self.done.setdefault(cid, {})
                done = self.acked.setdefault(cid, {})
                slow = self.slow.setdefault(cid, set())
                wrote = self.wrote.setdefault(cid, {})
                for rid in msg.get("ack") or []:
                    wrote.pop(str(rid), None)
                    if bucket.pop(str(rid), None) is not None:
                        done[str(rid)] = now
                if len(done) > 3000:
                    for k in sorted(done, key=done.get)[:1000]:
                        done.pop(k, None)
                if len(bucket) > 400:              # Dec 7 (a): a browser that stops acknowledging cannot pile up answers in memory
                    for k in list(bucket)[:len(bucket) - 300]:
                        bucket.pop(k, None)
                todo = [r for r in (msg.get("reqs") or []) if isinstance(r, dict) and str(r.get("id")) not in bucket
                        and str(r.get("id")) not in done and str(r.get("id")) not in slow]
                for r in todo:
                    k = self._doc_of(r)
                    if k is not None:
                        wrote[str(r.get("id"))] = k
                if len(wrote) > 400:
                    for k in list(wrote)[:len(wrote) - 300]:
                        wrote.pop(k, None)
            todo = self._side_by_side(todo, bucket)
            waits = []
            for r in todo:
                rid = str(r.get("id"))
                if rid in bucket:
                    continue
                if str(r.get("op")).startswith(SLOW_OPS):
                    waits.append(self._later(cid, rid, r, bucket, slow))
                    continue
                res = self._one(r)
                with self.lock:
                    bucket[rid] = res
            end = time.monotonic() + SLOW_WAIT     # usually quick: then the answer still goes out with this very reply
            for f in waits:
                try:
                    f.result(timeout=max(0.0, end - time.monotonic()))
                except Exception:  # noqa: BLE001  still working: the answer follows with one of the next replies
                    pass

    @staticmethod
    def _doc_of(r: Dict[str, Any]) -> Optional[Tuple[str, str]]:
        """The document a save is about, None for anything else."""
        op, a = r.get("op"), r.get("a")
        if op == "status":
            return "config", "staff"
        if op in ("put", "patch", "delete") and isinstance(a, dict) and isinstance(a.get("c"), str) and isinstance(a.get("id"), str):
            return a["c"], a["id"]
        return None

    def _side_by_side(self, todo: List[Dict[str, Any]], bucket: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Dec 22 (c): a message with saves of different documents (a transfer is the case and its history line; a bulk upload
        is many) saves them at the same time; saves of the same document keep their order. Returns what is still to do."""
        if getattr(self.store, "kind", "") != "mongodb" or len(todo) < 2:
            return todo
        groups: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
        for r in todo:
            k = self._doc_of(r)
            if k is None:
                return todo                        # reads in between: one after another, as before
            groups.setdefault(k, []).append(r)
        if len(groups) < 2:
            return todo
        with self.lock:
            if self._wpool is None:
                from concurrent.futures import ThreadPoolExecutor
                self._wpool = ThreadPoolExecutor(max_workers=16, thread_name_prefix="pet-save")

        def job(rs):
            for r in rs:
                rid = str(r.get("id"))
                if rid in bucket:
                    continue
                res = self._one(r)
                with self.lock:
                    bucket[rid] = res
        rest = list(groups.values())
        fs = [self._wpool.submit(job, g) for g in rest[1:]]
        job(rest[0])
        for f in fs:
            f.result()
        return []

    def _later(self, cid: str, rid: str, r: Dict[str, Any], bucket: Dict[str, Any], slow: set) -> Any:
        """The PET Station database (another app's) can be slow: it is asked in the background and never holds up a save."""
        with self.lock:
            if self._pool is None:
                from concurrent.futures import ThreadPoolExecutor
                self._pool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="pet-slow")
            slow.add(rid)

        def job():
            res = self._one(r)
            with self.lock:
                bucket[rid] = res
                slow.discard(rid)
        return self._pool.submit(job)

    def reply(self, msg: Optional[Dict[str, Any]], lazy: bool = False) -> Dict[str, Any]:
        vers: Optional[Dict[str, int]]
        try:
            live = getattr(self.store, "live", None)
            vers = live() if callable(live) else self.store.versions()
        except Exception as ex:  # noqa: BLE001  None: the browser keeps the counters it has (no refresh storm)
            vers = None
            self.err = f"{ex.__class__.__name__}: {str(ex)[:200]}"
        isd = getattr(self.store, "is_down", None)
        down = bool(isd()) if callable(isd) else getattr(self.store, "down_since", None) is not None
        if not down and isinstance(self.err, str) and ("DbDown" in self.err or "AutoReconnect" in self.err):
            self.err = None                        # the connection is back: clear the old notice
        base = {"now": now_ms(), "ok": self.err is None and not down, "err": self.err, "store": self.store.kind,
                "vers": vers, "down": down}
        if not msg:
            if lazy:                               # Dec 22 (c): the page says what it holds (its copy of the last visit) and gets
                return {**base, "synced": False, "res": {}, "lazy": 1}       # only what is newer, see "sync" below
            boot = None
            try:
                boot = self.store.snapshot()
            except Exception as ex:  # noqa: BLE001  the browser then simply asks for data the normal way
                self.err = f"{ex.__class__.__name__}: {str(ex)[:200]}"
            return {**base, "synced": False, "res": {}, "boot": boot}
        cid = str(msg.get("cid") or "?")
        with self.lock:
            res = dict(self.done.get(cid, {}))
            have = dict(self.have.get(cid) or {})
            wrote = {k: v for k, v in (self.wrote.get(cid) or {}).items() if k in res}
        out = {**base, "synced": True, "res": res, "re": "%s:%s" % (cid, msg.get("tick"))}
        new = bool(msg.get("sv"))                  # a page of this version: it also keeps attendance
        if msg.get("sync"):
            try:
                return self._sync(out, have, vers)
            except Exception as ex:  # noqa: BLE001  the page asks again with its next message
                self.err = f"{ex.__class__.__name__}: {str(ex)[:200]}"
                return out
        # Speed: a collection that changed since the browser last read it is sent right here, so the browser does not
        # have to ask for it (one round trip less before another person's change shows up on screen).
        # Faster still: when the server knows exactly which documents changed since the browser's copy, only those are
        # sent ("delta": one case instead of the whole collection). Otherwise the whole collection, as before.
        fresh: Dict[str, Any] = {}
        delta: Dict[str, Any] = {}
        total = 0
        for c, v in (vers or {}).items():
            if c in have and int(have[c]) != int(v) and not str(c).startswith("_") and (new or c not in NO_MIRROR):
                hv, cv = int(have[c]), int(v)
                ids = None
                if 0 < hv < cv and hasattr(self.store, "changed_since"):
                    try:
                        ids = self.store.changed_since(c, hv, cv)
                    except Exception:  # noqa: BLE001
                        ids = None
                if ids is not None and len(ids) <= 200:
                    try:
                        docs = {}
                        for i in ids:
                            d = self.store.get(c, i)
                            docs[i] = {k: x for k, x in d.items() if k != "_updated"} if d is not None else None
                        delta[c] = {"from": hv, "version": cv, "docs": docs}
                        continue
                    except Exception:  # noqa: BLE001  fall back to the whole collection
                        pass
                try:
                    one = self.store.boot_one(c) if new and c in NO_MIRROR else self.store.snapshot_one(c)
                except Exception:  # noqa: BLE001  the browser then asks for it the normal way
                    continue
                if len(one["docs"]) <= PUSH_MAX_DOCS:
                    size = self._size(c, one)
                    if size <= PUSH_MAX_BYTES and total + size <= PUSH_TOTAL_BYTES:
                        fresh[c] = one
                        total += size
        if fresh:
            out["fresh"] = fresh
        if delta:
            out["delta"] = delta
        if new and wrote:                          # Dec 22 (c): every save is answered with the document as it is now, so the
            own: Dict[str, Any] = {}               # page that saved never goes back to an older copy while the news travels
            for c, i in set(wrote.values()):
                if c not in have or c in fresh or i in (delta.get(c) or {"docs": {}})["docs"]:
                    continue
                try:
                    d = self.store.get(c, i)
                except Exception:  # noqa: BLE001
                    continue
                own.setdefault(c, {})[i] = {k: x for k, x in d.items() if k != "_updated"} if d is not None else None
            if own:
                out["own"] = own
        return out

    def _sync(self, out: Dict[str, Any], have: Dict[str, int], vers: Optional[Dict[str, int]]) -> Dict[str, Any]:
        """Dec 22 (c): a page that just opened. For every collection: nothing if its copy is current, the documents changed
        since, or the whole collection. (Before, every refresh downloaded everything again, whatever the page had.)"""
        names = self.store.names()
        load = getattr(self.store, "load", None)
        if callable(load):
            load(names)
        boot: Dict[str, Any] = {}
        delta: Dict[str, Any] = {}
        for c in names:
            cv, hv = int((vers or {}).get(c, 0)), int(have.get(c, 0))
            if hv and hv == cv:
                delta[c] = {"from": hv, "version": cv, "docs": {}}
                continue
            one = self.store.boot_one(c)
            ids = None
            if 0 < hv < cv and not one.get("partial"):
                try:
                    ids = self.store.changed_since(c, hv, cv)
                except Exception:  # noqa: BLE001
                    ids = None
            if ids is not None and len(ids) <= max(50, len(one["docs"]) // 2):
                docs = {}
                for i in ids:
                    d = one["docs"].get(i)
                    if d is None:
                        d = self.store.get(c, i)
                        d = {k: x for k, x in d.items() if k != "_updated"} if d is not None else None
                    docs[i] = d
                delta[c] = {"from": hv, "version": cv, "docs": docs}
            else:
                boot[c] = dict(one, version=cv)
        out.update(sync=1, boot=boot, delta=delta)
        return out


def json_safe(v: Any) -> Any:
    """Dec 6 (g): every reply can be sent to the browser. A value Streamlit cannot turn into JSON (a database date or id, a
    NaN) made the run fail; Streamlit then put an error box where the app's frame was and rebuilt the frame on the next
    run: a white screen, a reload, and the answers in that reply never arrived. Normal replies pass through unchanged."""
    try:
        json.dumps(v, allow_nan=False)
        return v
    except (TypeError, ValueError):
        pass

    def fix(x: Any) -> Any:
        x = _plain(x)
        if isinstance(x, dict):
            return {str(k): fix(y) for k, y in x.items()}
        if isinstance(x, list):
            return [fix(y) for y in x]
        if isinstance(x, float) and (x != x or x in (float("inf"), float("-inf"))):
            return None
        if x is None or isinstance(x, (str, int, float, bool)):
            return x
        return str(x)
    return fix(v)


def slim(msg: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Dec 7 (a): what the session keeps of the browser's last message: who sent it, its number and what it holds. The
    requests themselves (which can carry pictures and whole documents) are already handled and are not kept in memory."""
    if not isinstance(msg, dict):
        return msg
    return {k: v for k, v in msg.items() if k in ("cid", "tick", "have", "ack", "sync", "sv")}


def absorb(bridge: Bridge, prev: Optional[Dict[str, Any]], value: Optional[Dict[str, Any]],
           reply: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], bool]:
    """Process the component value of one script run. Returns (new prev, rerun needed to deliver results)."""
    if value is None or (prev is not None and value.get("tick") == prev.get("tick") and value.get("cid") == prev.get("cid")):
        return prev, False
    bridge.handle(value)
    if value.get("reqs") or value.get("ack"):
        return slim(value), True               # answers to deliver: one more run (cheaper than building the reply twice)
    fresh = bridge.reply(value)
    strip = lambda r: {k: v for k, v in r.items() if k not in ("now", "re", "build")}  # noqa: E731
    return slim(value), strip(fresh) != strip(reply)


# ============================================================================= Streamlit UI
BUILD = ""                     # build of the page being served (set by build_frontend)


def _frontend(sig: Any = None) -> Tuple[str, str]:
    """(page directory, build) — built once per server process for each version of the page files (`sig`)."""
    d = build_frontend()
    return d, BUILD


_FE: Dict[str, Any] = {"sig": None, "out": None}


def live_frontend(st: Any) -> Tuple[str, str]:
    """Dec 22 (b): looks at the page files on every message (two quick file checks): after an update of the app the open
    pages hear about the new version without waiting for a restart of the server."""
    try:
        sig = tuple((f.stat().st_mtime_ns, f.stat().st_size) for f in (ROOT / "web" / "im_logic.html", ROOT / "web" / "shim.js"))
        if _FE["out"] is None or sig != _FE["sig"]:
            _FE["out"] = st.cache_resource(show_spinner=False)(_frontend)(sig)
            _FE["sig"] = sig
    except Exception:  # noqa: BLE001  files being replaced right now: keep the page we have, look again with the next message
        if _FE["out"] is None:
            raise
    return _FE["out"]


def build_frontend() -> str:
    """Write the component page (the app HTML with the shim injected) and return its directory."""
    html = (ROOT / "web" / "im_logic.html").read_text(encoding="utf-8")
    shim = (ROOT / "web" / "shim.js").read_text(encoding="utf-8")
    global BUILD
    BUILD = hmac.new(b"b", (html + shim).encode("utf-8"), "sha1").hexdigest()[:12]
    # Dec 3: the page knows its build; when the server runs a newer one, open pages reload themselves (see shim.js)
    # Dec 3 (c): the page paints the app's background colour at once (no white while it loads)
    page = html.replace("<head>", "<head><style>html,body{background:#f4f7f9}</style><script>window.__BUILD=" + json.dumps(BUILD) + ";</script><script>" + shim.replace("</script", "<\\/script") + "</script>", 1)
    d = pathlib.Path(tempfile.gettempdir()) / "im_logic_component"
    d.mkdir(parents=True, exist_ok=True)
    # Faster opening: the two built-in login pictures (about 0.75 MB of text inside the page) become separate image files
    # next to the page. The page itself is then less than half the size, the pictures download in parallel and the browser
    # keeps them in its cache; the phone picture is only fetched on a phone (lazy).
    def _pull(m):
        tag, mime, data = m.group(1), m.group(2), m.group(3)
        idm = re.search(r'id="([\w-]+)"', tag)
        name = (idm.group(1) if idm else "img") + "." + mime.split("/")[-1].split("+")[0]
        raw = base64.b64decode(data)
        fp = d / name
        if not fp.exists() or fp.read_bytes() != raw:
            fp.write_bytes(raw)
        ver = hmac.new(b"v", raw, "sha1").hexdigest()[:10]
        return f'{tag}loading="lazy" decoding="async" src="{name}?v={ver}"'
    page = re.sub(r'(<img id="landing-img(?:-m)?"[^>]*?)src="data:(image/[a-z+]+);base64,([A-Za-z0-9+/=]+)"', _pull, page)
    f = d / "index.html"
    if not f.exists() or f.read_text(encoding="utf-8") != page:
        tmp = d / ("index.%d.tmp" % threading.get_ident())
        tmp.write_text(page, encoding="utf-8")
        os.replace(tmp, f)                       # in one step: a page loading right now never gets half a file
    return str(d)


def main() -> None:
    import streamlit as st
    import streamlit.components.v1 as components

    st.set_page_config(page_title="IVM•LOGIC · Incident & Vendor Management", page_icon="🛰️", layout="wide", initial_sidebar_state="collapsed")
    st.markdown("""<style>
      #MainMenu, header[data-testid="stHeader"], footer {visibility: hidden; height: 0;}
      .block-container {padding: 0 !important; max-width: 100% !important;}
      iframe {border: 0;}
      /* Nov 19: while the page (re)loads, its frame shows the app's background colour, not a white flash */
      iframe, .stApp, [data-testid="stAppViewContainer"], .block-container {background: #f4f7f9 !important;}
      /* the page re-runs quietly in the background: never dim it or show the "running" indicator */
      [data-stale="true"], .stale-element, div[data-testid="stAppViewContainer"] * {transition: none !important;}
      [data-stale="true"], .stale-element {opacity: 1 !important;}
      [data-testid="stStatusWidget"], [data-testid="stToolbar"], [data-testid="stDecoration"] {display: none !important;}
    </style>""", unsafe_allow_html=True)

    load_env_file()
    try:                                  # Streamlit secrets (Community Cloud: App settings > Secrets) -> environment
        for k in SECRET_KEYS:
            if not os.environ.get(k) and k in st.secrets:
                os.environ[k] = str(st.secrets[k])
    except Exception:  # noqa: BLE001  no secrets file
        pass

    global REAL_NAMES
    try:
        raw_names = st.secrets["ACCOUNT_REAL_NAMES"] if "ACCOUNT_REAL_NAMES" in st.secrets else os.environ.get("ACCOUNT_REAL_NAMES", "")
    except Exception:  # noqa: BLE001
        raw_names = os.environ.get("ACCOUNT_REAL_NAMES", "")
    try:                                  # Dec 8: a bad value never stops the run before the app's frame is drawn
        REAL_NAMES = load_real_names(raw_names)
    except Exception:  # noqa: BLE001
        pass

    app_password = os.environ.get("PET_APP_PASSWORD", "")
    if app_password and not st.session_state.get("pet_ok"):
        st.markdown("### IVM•LOGIC · Incident & Vendor Management")
        pw = st.text_input("Password", type="password")
        if pw and hmac.compare_digest(pw, app_password):
            st.session_state["pet_ok"] = True
            st.rerun()
        elif pw:
            st.error("Incorrect password")
        st.stop()

    @st.cache_resource(show_spinner=False)             # no spinner above the app: it would move the app and reload it (white screen)
    def boot():
        # server code of Dec 22 (c): changing this line makes Streamlit start the new storage code after an update
        store, err = make_store()
        return store, Bridge(store), err

    store, bridge, store_err = boot()
    try:
        live_problem = store.problem() if hasattr(store, "problem") else None
    except Exception:  # noqa: BLE001
        live_problem = None

    # Steady page (Nov 17): Streamlit keeps the app's frame only while it stays at the same place on the page. A message that
    # appears above it (an error, a spinner) moves it, and Streamlit then rebuilds the frame: a white screen and anything
    # being typed is lost. The slot below is always there, so a message inside it never moves the app.
    slot = st.container()
    if store_err:
        slot.error(store_err)

    # Dec 3 (c): the build is read from the cached build on every run. Streamlit runs this whole file again now and then;
    # BUILD was then blank, the app's frame got another key and Streamlit rebuilt it: a white screen, then a reload.
    global BUILD
    fe = live_frontend(st)
    BUILD = fe[1]
    component = components.declare_component("pet_station", path=fe[0])

    # Speed: the browser talks to the server about once a second. Inside a fragment, each of those messages re-runs only
    # this small part of the page (not the whole script, sidebar and styles), so answers come back faster and nothing on the
    # page is redrawn. Older Streamlit versions without fragments simply run the whole script, exactly as before.
    frag = getattr(st, "fragment", None) or getattr(st, "experimental_fragment", None)
    if frag is not None:
        frag(lambda: _bridge_run(st, component, bridge))()
    else:
        _bridge_run(st, component, bridge)

    # Dec 8: the side panel (storage status) is drawn after the app's frame, and nothing that goes wrong in it can stop the
    # run: an error there used to end the run before the frame was drawn (white screen, then a reload of the whole app).
    try:
        with st.sidebar:
            st.subheader("Storage")
            (st.success if store.kind == "mongodb" and not live_problem else st.error)(store.describe())
            if live_problem:
                st.info(live_problem)
            if store_err:
                st.warning(store_err)
                if st.button("Retry connection"):
                    boot.clear()
                    st.rerun()
            if st.button("Show document counts"):        # not on every run: each count is a database round trip
                try:
                    st.caption(f"Documents: {store.counts()}")
                except Exception as ex:  # noqa: BLE001
                    st.caption(f"Could not count: {ex.__class__.__name__}")
    except Exception as ex:  # noqa: BLE001
        if "Rerun" in ex.__class__.__name__ or "Stop" in ex.__class__.__name__:
            raise


FORCE_AFTER = 90.0             # seconds an open page of an older version gets to refresh by itself (it shows a notice first)


def _ckey(st: Any = None) -> str:
    """The app's frame keeps the same key, so Streamlit never rebuilds it by itself (a rebuilt frame is a reload).
    Dec 22 (b): the only exception is a page of an older version, see _force_new."""
    try:
        return str((st.session_state.get("frame_key") if st is not None else None) or "pet_station")
    except Exception:  # noqa: BLE001
        return "pet_station"


def _force_new(st: Any, msg: Any) -> bool:
    """Dec 22 (b): everyone gets a new version. A page says which build it is (`b`). Pages of this version refresh themselves
    after a short notice; a page from before (no `b`), or one that did not refresh within FORCE_AFTER, gets a new frame,
    which loads the new version. Its changes are already saved here or wait in the browser and are sent by the new page.
    Once per build, so it can never go round in circles."""
    if not BUILD or not isinstance(msg, dict) or not msg.get("cid"):
        return False
    if str(msg.get("b") or "") == BUILD:
        if st.session_state.get("stale_at"):
            st.session_state["stale_at"] = None
        return False
    key = "pet_station_" + BUILD
    if _ckey(st) == key:
        return False
    if msg.get("b"):
        at = st.session_state.get("stale_at")
        if not (isinstance(at, (list, tuple)) and at[0] == BUILD):
            st.session_state["stale_at"] = [BUILD, time.time()]
            return False
        if time.time() - at[1] < FORCE_AFTER:
            return False
    st.session_state["frame_key"] = key
    st.session_state["stale_at"] = None
    return True


def _bridge_run(st, component, bridge: "Bridge") -> None:
    global BUILD
    try:
        BUILD = live_frontend(st)[1] or BUILD
    except Exception:  # noqa: BLE001
        pass
    prev = st.session_state.get("last_msg")
    # Speed: the message the browser just sent is already in the session state when this run starts. Handling it before
    # the page is drawn puts the answer into this same run (one run per request instead of two). If it is not there,
    # the lines below still handle it exactly as before.
    try:
        early = st.session_state.get(_ckey(st))
        if isinstance(early, dict) and early.get("cid") and early.get("tick") is not None:
            if not (prev is not None and early.get("tick") == prev.get("tick") and early.get("cid") == prev.get("cid")):
                bridge.handle(early)
                prev = slim(early)
                st.session_state["last_msg"] = prev
            if _force_new(st, early):
                prev = st.session_state["last_msg"] = None      # the new frame starts from the beginning
    except Exception:  # noqa: BLE001
        pass
    # Steady page (Nov 17): whatever goes wrong on the server, the app's frame is always drawn (an error here would replace
    # the frame with an error box, and the browser would reload the app when it comes back).
    try:
        reply = bridge.reply(prev, lazy=True)
    except Exception as ex:  # noqa: BLE001
        reply = {"now": now_ms(), "ok": False, "err": f"{ex.__class__.__name__}", "store": getattr(bridge.store, "kind", "?"),
                 "vers": None, "down": True, "synced": prev is not None, "res": {}}
    if isinstance(reply, dict):
        reply["build"] = BUILD
    reply = json_safe(reply)
    value = component(reply=reply, key=_ckey(st), default=None)
    try:
        prev, rerun = absorb(bridge, prev, value, reply)
    except Exception:  # noqa: BLE001
        rerun = False
    st.session_state["last_msg"] = prev
    if rerun:
        try:
            st.rerun(scope="fragment")         # only this part again (Streamlit 1.37+)
        except Exception as ex:  # noqa: BLE001  older Streamlit, or not inside a fragment: the whole page, as before
            if ex.__class__.__name__ in ("RerunException", "StopException") or "Rerun" in ex.__class__.__name__:
                raise
            st.rerun()


if __name__ == "__main__":
    main()
