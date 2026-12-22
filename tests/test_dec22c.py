"""Dec 22 (c): the shared data is kept in memory on the server. Saves need fewer database calls, every page hears about them at
once, a refresh downloads only what changed, and a transfer that arrives late never replaces a newer one."""
import json
import os
import random
import sys
import threading
import time
import types
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import test_mongo_cache as fk  # noqa: E402  installs the fake pymongo
app = fk.app


# ------------------------------------------------------------------ a pretend MongoDB that takes time and keeps to the rules
class Coll:
    def __init__(self, db):
        self.db, self.d, self.lock = db, {}, threading.RLock()

    def _wait(self, half=False):
        self.db.calls += not half                        # one call: there and (half) back
        if self.db.delay:
            time.sleep(self.db.delay * (0.3 + random.random()))

    @staticmethod
    def _ok(d, q):
        for k, x in (q or {}).items():
            if isinstance(x, dict) and "$in" in x:
                if d.get(k) not in x["$in"]:
                    return False
            elif isinstance(x, dict) and "$gte" in x:
                if not (d.get(k) is not None and d[k] >= x["$gte"]):
                    return False
            elif isinstance(x, dict) and "$eq" in x:
                if d.get(k) != x["$eq"]:
                    return False
            elif d.get(k) != x:
                return False
        return True

    def with_options(self, **k):
        return self

    def find(self, q=None, proj=None):
        self._wait()
        with self.lock:
            rows = [json.loads(json.dumps(v)) for v in self.d.values() if self._ok(v, q)]
        out = fk.Cursor(rows)
        self._wait(True)                                 # reading takes a while: saves can finish in the meantime
        return out

    def find_one(self, q, proj=None):
        self._wait()
        with self.lock:
            v = next((x for x in ([self.d[q["_id"]]] if q.get("_id") in self.d else []) if self._ok(x, q)), None)
            return json.loads(json.dumps(v)) if v else None

    def replace_one(self, q, doc, upsert=False):
        self._wait()
        with self.lock:
            v = self.d.get(q["_id"])
            if (v is None and not upsert) or (v is not None and not self._ok(v, q)):
                return types.SimpleNamespace(matched_count=0)
            self.d[q["_id"]] = json.loads(json.dumps(dict(doc, _id=q["_id"])))
            n = 0 if v is None else 1
        self._wait(True)
        return types.SimpleNamespace(matched_count=n)

    def update_one(self, q, u, upsert=False):
        with self.lock:
            v = self.d.get(q["_id"])
            if v is None:
                return types.SimpleNamespace(matched_count=0)
            v.update(json.loads(json.dumps(u.get("$set", {}))))
            for k, p in u.get("$push", {}).items():
                if not self.db.lose_log:
                    v[k] = (v.get(k, []) + list(p["$each"]))[p.get("$slice", -10**9):]
            return types.SimpleNamespace(matched_count=1)

    def find_one_and_update(self, q, u, upsert=False, return_document=None, projection=None):
        self._wait()
        with self.lock:
            v = self.d.get(q["_id"])
            if v is None and upsert:
                v = self.d[q["_id"]] = {"_id": q["_id"]}
            if v is None or not self._ok(v, q):
                return None
            for k, x in u.get("$set", {}).items():
                v[k] = json.loads(json.dumps(x))
            for k, x in u.get("$inc", {}).items():
                v[k] = v.get(k, 0) + x
            out = json.loads(json.dumps(v))
        self._wait(True)
        return out

    def delete_one(self, q):
        self._wait()
        with self.lock:
            return types.SimpleNamespace(deleted_count=1 if self.d.pop(q["_id"], None) else 0)

    def create_index(self, *a, **k):
        pass


class Db:
    def __init__(self, delay=0.0):
        self.c, self.delay, self.calls, self.lose_log = {}, delay, 0, False

    def __getitem__(self, n):
        return self.c.setdefault(n, Coll(self))

    def list_collection_names(self):
        self.calls += 1
        return list(self.c)


def seed(db, n):
    """Data the size of a real one (used by the live tests)."""
    now, pad = app.now_ms(), "x" * 900
    def put(c, i, **d):
        db[c].d[i] = dict(d, _id=i, _updated=now)
    for i in range(n):
        own = ("Ana One", "Ben Two", "Cy Three", "Dan Four")[i % 4]
        put("cases", "SEED%d" % i, ts=now - i * 36e5, owner=own, hp=False, arubaNo="", attNo="", closed=i > 60, orders=[], revisit=None, x=pad, recv=now - i * 36e5,
            station="", items=[{"id": "i%d" % k, "text": "Follow up with the vendor about the order", "done": True} for k in range(6)], ownh=[{"n": own, "at": now - i * 36e5}])
        for k in range(4):
            put("act", "h%d_%d" % (i, k), ts=now - i * 9e5 - k, action="Note", by=own, details="Called the site and left a message for the manager", case="SEED%d" % i)
    for i in range(n):
        put("att", "t%d" % i, ts=now - i * 6e6, n="Agent %d" % (i % 20), d="2026-12-01", sch="21:00-06:00", st=now, en=now, late=0, by="sign-in", **{"in": now})
    for c in ("cases", "act", "att"):
        db["_meta"].d[c] = {"_id": c, "v": 10, "log": []}


def server(db):
    """A server process on this database."""
    s = app.MongoStore("mongodb://localhost:27017", "t")
    s.db, s.meta, s.c_assets = db, db["_meta"], db["_assets"]
    return s


class Page:
    """What web/shim.js does with the answers."""

    def __init__(self, bridge, cid):
        self.b, self.cid, self.tick, self.rid, self.boot = bridge, cid, 0, 0, {}

    def send(self, reqs=(), ack=(), sync=False, full=False):
        self.tick += 1
        m = {"cid": self.cid, "tick": self.tick, "reqs": list(reqs), "ack": list(ack), "sv": 1,
             "have": {} if full else {c: b["version"] for c, b in self.boot.items() if not b.get("partial")}}
        if sync:
            m["sync"] = 1
        m = json.loads(json.dumps(m))
        self.b.handle(m)
        r = json.loads(json.dumps(self.b.reply(app.slim(m))))
        if r.get("sync"):
            nb = dict(r["boot"])
            for c, d in r["delta"].items():
                assert self.boot[c]["version"] == d["from"]
                nb[c] = self.boot[c]
            self.boot = nb
        for c, d in (r.get("fresh") or {}).items():
            self.boot[c] = d
        for c, d in (r.get("delta") or {}).items():
            b = self.boot[c]
            if b["version"] == d["from"]:
                for i, x in d["docs"].items():
                    b["docs"].pop(i, None)
                    if x is not None:
                        b["docs"][i] = x
                b["version"] = d["version"]
        for c, l in (r.get("own") or {}).items():
            for i, x in l.items():
                self.boot[c]["docs"].pop(i, None)
                if x is not None:
                    self.boot[c]["docs"][i] = x
        return r

    def save(self, op, c, i, data=None, **k):
        self.rid += 1
        r = self.send([{"id": self.rid, "op": op, "a": dict({"c": c, "id": i, "data": data}, **k)}])
        self.send(ack=[self.rid])
        return r["res"][str(self.rid)]

    def doc(self, c, i):
        return self.boot[c]["docs"].get(i)


def plain(coll):
    return {i: {k: v for k, v in d.items() if k not in ("_id", "_updated")} for i, d in coll.d.items()}


def until(fn, secs=6.0):
    end = time.time() + secs
    while time.time() < end:
        if fn():
            return True
        time.sleep(0.05)
    return bool(fn())


class Transfers(unittest.TestCase):
    def setUp(self):
        self.db = Db()
        for i in range(30):
            self.db["cases"].d["c%d" % i] = {"_id": "c%d" % i, "ts": i, "owner": "Ana", "ownh": [], "_updated": 1}
        self.db["_meta"].d["cases"] = {"_id": "cases", "v": 30, "log": []}
        self.s = server(self.db)
        self.b = app.Bridge(self.s)
        self.a, self.c = Page(self.b, "a"), Page(self.b, "c")
        self.a.send(sync=True)
        self.c.send(sync=True)

    def test_the_saver_and_the_others_see_a_transfer_with_their_next_answer(self):
        self.a.save("patch", "cases", "c1", {"owner": "Ben"})
        self.assertEqual(self.a.doc("cases", "c1")["owner"], "Ben")
        self.c.send()
        self.assertEqual(self.c.doc("cases", "c1")["owner"], "Ben")
        self.assertEqual(self.db["cases"].d["c1"]["owner"], "Ben")

    def test_a_transfer_takes_two_database_calls_and_an_answer_none(self):
        self.a.save("patch", "cases", "c1", {"owner": "Ben", "ownh": [{"n": "Ben", "at": 1}], "__base": {"ownh": []}})
        n = self.db.calls
        self.a.rid += 2
        self.a.send([{"id": self.a.rid - 1, "op": "patch", "a": {"c": "cases", "id": "c1", "data": {
            "owner": "Cy", "ownh": [{"n": "Ben", "at": 1}, {"n": "Cy", "at": 2}], "__base": {"ownh": [{"n": "Ben", "at": 1}]}}}}])
        self.assertEqual(self.db.calls - n, 2)                       # the document and its change number
        self.assertEqual(self.a.doc("cases", "c1")["owner"], "Cy")
        n = self.db.calls
        for _ in range(20):
            self.c.send()
        Page(self.b, "new").send(sync=True)                          # opening the app as well
        self.assertEqual(self.db.calls - n, 0)

    def test_two_transfers_in_a_row_in_one_message_end_with_the_last(self):
        for n in range(15):
            self.a.rid += 3
            i = "c%d" % n
            self.a.send([{"id": self.a.rid - 2, "op": "patch", "a": {"c": "cases", "id": i, "data": {"owner": "Ben"}}},
                         {"id": self.a.rid - 1, "op": "put", "a": {"c": "act", "id": "h%d" % n, "data": {"ts": n}}},
                         {"id": self.a.rid, "op": "patch", "a": {"c": "cases", "id": i, "data": {"owner": "Cy"}}}])
            self.assertEqual(self.a.doc("cases", i)["owner"], "Cy")
            self.assertEqual(self.db["cases"].d[i]["owner"], "Cy")

    def test_a_change_number_nobody_knows_does_not_hold_back_the_news(self):
        self.db["_meta"].d["cases"]["v"] += 1                        # e.g. a counter raised twice after a dropped connection
        self.a.save("patch", "cases", "c2", {"owner": "Ben"})
        self.assertEqual(self.a.doc("cases", "c2")["owner"], "Ben")  # the saver at once, whatever happens to the numbers

        def seen():
            self.c.send()
            return self.c.doc("cases", "c2")["owner"] == "Ben"
        self.assertTrue(until(seen, 1.5))
        self.assertEqual(self.c.boot["cases"]["version"], 32)

    def test_a_late_transfer_never_replaces_a_newer_one(self):
        t = app.now_ms()
        self.a.save("patch", "cases", "c3", {"owner": "Cy", "xfer": {"to": "Cy", "at": t}})
        r = self.c.save("patch", "cases", "c3", {"owner": "Ben", "xfer": {"to": "Ben", "at": t - 9000}, "sev": "2"}, at=t - 9000)
        self.assertEqual(r["ok"]["kept"], "Cy")
        self.assertEqual(self.db["cases"].d["c3"]["owner"], "Cy")
        self.assertEqual(self.db["cases"].d["c3"]["sev"], "2")       # the rest of that change is saved
        self.assertEqual(self.c.doc("cases", "c3")["owner"], "Cy")
        r = self.c.save("patch", "cases", "c3", {"owner": "Dan", "xfer": {"to": "Dan", "at": t + 5}}, at=t - 8000)
        self.assertNotIn("kept", r["ok"])                            # late, but the newest: it counts
        self.assertEqual(self.db["cases"].d["c3"]["owner"], "Dan")

    def test_a_late_transfer_of_a_closed_case_is_left_out(self):
        self.a.save("patch", "cases", "c4", {"closed": True})
        self.c.save("patch", "cases", "c4", {"owner": "Ben", "xfer": {"to": "Ben", "at": app.now_ms()}}, at=app.now_ms() - 6000)
        self.assertEqual(self.db["cases"].d["c4"]["owner"], "Ana")

    def test_a_merge_on_an_old_copy_is_redone_on_the_new_one(self):
        self.s.get("cases", "c5")
        self.db["cases"].d["c5"].update(items=[{"id": "x", "t": 1}], _updated=77)     # another server process saved it just now
        self.a.save("patch", "cases", "c5", {"items": [{"id": "y", "t": 2}], "__base": {"items": []}})
        self.assertEqual(sorted(i["id"] for i in self.db["cases"].d["c5"]["items"]), ["x", "y"])

    def test_a_document_that_is_gone_is_an_error_not_a_loop(self):
        self.assertEqual(self.a.save("patch", "cases", "nope", {"owner": "B", "ownh": [], "__base": {"ownh": []}})["err"]["code"], "not_found")
        del self.db["cases"].d["c6"]
        self.assertEqual(self.a.save("patch", "cases", "c6", {"ownh": [1], "__base": {"ownh": []}})["err"]["code"], "not_found")

    def test_an_edit_made_directly_in_the_database_is_found_by_the_quiet_check(self):
        self.db["cases"].d["c7"].update(owner="Direct", _updated=99)
        del self.db["cases"].d["c8"]
        self.s._audit()
        self.c.send()
        self.assertEqual(self.c.doc("cases", "c7")["owner"], "Direct")
        self.assertIsNone(self.c.doc("cases", "c8"))


class Opening(unittest.TestCase):
    def setUp(self):
        self.db = Db()
        now = app.now_ms()
        for i in range(app.BOOT_TOP["cases"] + 900):
            self.db["cases"].d["c%d" % i] = {"_id": "c%d" % i, "ts": now - i * 1000, "owner": "Ana", "_updated": 1}
        for i in range(200):
            self.db["att"].d["t%d" % i] = {"_id": "t%d" % i, "ts": now - i * 864e5, "in": 5, "_updated": 1}
        for i in range(app.BOOT_LIMIT + 5):
            self.db["acks"].d["k%d" % i] = {"_id": "k%d" % i, "ts": i, "_updated": 1}
        self.db["ann"].d["n"] = {"_id": "n", "ts": 1, "_updated": 1}
        for c in ("cases", "att", "acks", "ann"):
            self.db["_meta"].d[c] = {"_id": c, "v": 10, "log": []}
        self.s = server(self.db)
        self.b = app.Bridge(self.s)

    def test_a_first_visit_gets_everything_the_page_keeps(self):
        self.assertEqual(self.b.reply(None, lazy=True)["lazy"], 1)
        self.assertNotIn("boot", self.b.reply(None, lazy=True))
        p = Page(self.b, "a")
        r = p.send(sync=True)
        self.assertEqual(len(p.boot["cases"]["docs"]), app.BOOT_TOP["cases"])
        self.assertIn("c0", p.boot["cases"]["docs"])
        self.assertEqual(p.boot["cases"]["top"], {"ob": "ts", "n": app.BOOT_TOP["cases"]})
        self.assertEqual(len(p.boot["att"]["docs"]), app.ATT_DAYS)
        self.assertGreater(p.boot["att"]["floor"]["v"], 0)
        self.assertEqual(p.boot["acks"], {"version": 10, "docs": {}, "partial": True})
        self.assertEqual(r["vers"], {"cases": 10, "att": 10, "acks": 10, "ann": 10})

    def test_a_refresh_downloads_only_what_changed(self):
        p, q = Page(self.b, "a"), Page(self.b, "b")
        n0 = len(json.dumps(p.send(sync=True)))
        q.send(sync=True)
        q.save("patch", "cases", "c5", {"owner": "Ben"})
        q.save("put", "att", "t0", {"ts": app.now_ms(), "in": 1})
        p2 = Page(self.b, "a2")
        p2.boot = p.boot
        r = p2.send(sync=True)
        self.assertEqual(list(r["delta"]["cases"]["docs"]), ["c5"])
        self.assertEqual(list(r["delta"]["att"]["docs"]), ["t0"])
        self.assertEqual(r["delta"]["ann"]["docs"], {})
        self.assertEqual(list(r["boot"]), ["acks"])
        self.assertLess(len(json.dumps(r)) * 50, n0)
        self.assertEqual(p2.doc("cases", "c5")["owner"], "Ben")

    def test_a_change_waiting_from_before_the_refresh_is_in_the_first_answer(self):
        p = Page(self.b, "a")
        p.send(sync=True)
        p2 = Page(self.b, "a2")
        p2.boot, p2.rid = p.boot, 1
        r = p2.send([{"id": 1, "op": "patch", "a": {"c": "cases", "id": "c1", "data": {"owner": "Ben", "xfer": {"at": app.now_ms()}}, "at": app.now_ms() - 9000}}], sync=True)
        self.assertIn("ok", r["res"]["1"])
        self.assertEqual(p2.doc("cases", "c1")["owner"], "Ben")

    def test_a_copy_that_is_too_old_is_replaced(self):
        p = Page(self.b, "a")
        p.send(sync=True)
        p.boot["ann"]["version"] = 3                                # changes 4 to 10 are in no log
        p.boot["ann"]["docs"] = {"old": {"ts": 0}}
        p.send(sync=True)
        self.assertEqual(list(p.boot["ann"]["docs"]), ["n"])

    def test_a_log_in_reaches_every_page_as_one_record(self):
        p, q = Page(self.b, "a"), Page(self.b, "b")
        p.send(sync=True)
        q.send(sync=True)
        t = app.now_ms()
        p.save("put", "avail", "ana", {"n": "Ana", "inAt": t, "att": {"id": "ana1", "doc": {"in": t, "ts": t, "n": "Ana"}}})
        r = q.send()
        self.assertEqual(list(r["delta"]["att"]["docs"]), ["ana1"])
        self.assertEqual(q.doc("att", "ana1")["in"], t)
        old = {"cid": "old", "tick": 1, "reqs": [], "ack": [], "have": {"att": 10}}     # a page of an older version
        self.b.handle(old)
        self.assertNotIn("att", self.b.reply(old).get("delta", {}))

    def test_deletes_leave_no_hole_in_the_newest_cases(self):
        self.s.boot_one("cases")
        for i in range(app.MIRROR_SPARE + 20):
            self.s.delete("cases", "c%d" % i)
        ids = set(self.s.boot_one("cases")["docs"])
        a = app.MIRROR_SPARE + 20
        self.assertEqual(ids, {"c%d" % i for i in range(a, a + app.BOOT_TOP["cases"])})

    def test_lists_from_memory_are_the_lists_of_the_database(self):
        ask = lambda **a: [(x["id"], x["data"]) for x in app.execute(self.s, "list", a)["items"]]  # noqa: E731
        n = self.db.calls
        now = app.now_ms()
        self.assertEqual([i for i, _ in ask(c="cases", ob="ts", dir="desc", lim=5)], ["c0", "c1", "c2", "c3", "c4"])
        self.assertEqual(len(ask(c="att", w=[["ts", ">=", now - 100.5 * 864e5]], lim=20000)), 101)
        self.assertEqual(len(ask(c="acks", lim=1000)), 1000)
        self.assertLessEqual(self.db.calls - n, 1 + 3)
        self.assertEqual(ask(c="cases", w=[["owner", "==", "nobody"]]), [])                        # older cases too: asked in the database
        self.assertEqual(app.execute(self.s, "get", {"c": "cases", "id": "c1899"})["data"]["owner"], "Ana")


class ManyAtOnce(unittest.TestCase):
    """Two server processes on one slow database, many people saving the same few documents at the same time, some documents
    deleted and added again: in the end every page shows exactly what is in the database."""

    def run_it(self, lose_log, seed):
        random.seed(seed)
        db = Db(0.003)
        db.lose_log = lose_log
        for c in ("cases", "ann"):
            for i in range(12):
                db[c].d["d%d" % i] = {"_id": "d%d" % i, "ts": i, "n": 0, "l": [], "items": [], "_updated": 1}
            db["_meta"].d[c] = {"_id": c, "v": 12, "log": []}
        ttl, app.VERS_TTL = app.VERS_TTL, 0.1
        errs, added = [], []
        try:
            servers = [app.Bridge(server(db)) for _ in range(2)]
            pages = [Page(servers[k % 2], "p%d" % k) for k in range(8)]
            stop = time.time() + 2.5

            def person(p, r):
                try:
                    p.send(sync=True)
                    while time.time() < stop:
                        c, i, x = r.choice(("cases", "cases", "ann")), "d%d" % r.randrange(12), r.random()
                        if x < 0.45:
                            v = r.random()
                            p.save("patch", c, i, {"n": v})
                        elif x < 0.7:
                            k = "%s-%d" % (p.cid, len(added))
                            cur = (p.doc("cases", i) or {}).get("items") or []
                            if "ok" in p.save("patch", "cases", i, {"items": cur + [{"id": k}], "__base": {"items": cur}}):
                                added.append((i, k))
                        elif x < 0.75 and c == "ann":
                            p.save("delete", c, i)
                        elif x < 0.85 and c == "ann":
                            p.save("put", c, i, {"ts": 1, "n": r.random()})
                        else:
                            p.send()
                        if x > 0.97:                                   # refreshes, with the copy it had
                            q = Page(p.b, p.cid + "r")
                            q.boot = p.boot
                            q.send(sync=True)
                            p.boot, p.cid, p.tick, p.rid = q.boot, q.cid, q.tick, 0
                except Exception as ex:  # noqa: BLE001
                    errs.append(repr(ex))
            ts = [threading.Thread(target=person, args=(p, random.Random(seed * 100 + n))) for n, p in enumerate(pages)]
            [t.start() for t in ts]
            [t.join() for t in ts]
            self.assertEqual(errs, [])

            def same():
                for p in pages:
                    p.send()
                return all(p.boot[c]["docs"] == plain(db[c]) for p in pages for c in ("cases", "ann"))
            if not until(same, 8):
                for p in pages:
                    for c in ("cases", "ann"):
                        want = plain(db[c])
                        diff = {i for i in set(want) | set(p.boot[c]["docs"]) if want.get(i) != p.boot[c]["docs"].get(i)}
                        self.assertEqual(diff, set(), "%s %s v%s of %s" % (p.cid, c, p.boot[c]["version"], db["_meta"].d[c]["v"]))
            for i, k in added:                                         # nobody's list entry was lost
                self.assertIn(k, [x["id"] for x in db["cases"].d[i]["items"]])
        finally:
            app.VERS_TTL = ttl
        return len(added)

    def test_every_page_ends_with_what_is_saved(self):
        for seed in range(3):
            self.assertGreater(self.run_it(False, seed), 10)

    def test_also_when_the_change_log_in_the_database_is_missing(self):
        for seed in range(3, 5):
            self.run_it(True, seed)


if __name__ == "__main__":
    unittest.main()
