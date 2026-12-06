"""Dec 6 (g): replies are always JSON-safe (no failed run → no white screen), and the first answer reads changed
collections in parallel with the list of collections kept for a minute (faster opening)."""
import datetime
import json
import os
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import test_mongo_cache as fk  # noqa: E402  (installs the fake pymongo)

app = fk.app


class JsonSafe(unittest.TestCase):
    def test_normal_reply_is_untouched(self):
        r = {"now": 1, "res": {"1": {"ok": {"items": [{"id": "a", "data": {"x": 1.5, "t": "y"}}]}}}}
        self.assertIs(app.json_safe(r), r)

    def test_database_values_become_plain(self):
        class Oid:
            def __str__(self):
                return "65f0c0ffee"
        r = {"res": {"1": {"ok": {"data": {"at": datetime.datetime(2026, 12, 6, 1, 0, 0), "id": Oid(), "bad": float("nan"), "inf": float("inf"), "n": [1, (2, 3)]}}}}}
        out = app.json_safe(r)
        txt = json.dumps(out, allow_nan=False)        # would raise if anything were left
        d = out["res"]["1"]["ok"]["data"]
        self.assertEqual(d["at"], int(datetime.datetime(2026, 12, 6, 1, tzinfo=datetime.timezone.utc).timestamp() * 1000))
        self.assertEqual(d["id"], "65f0c0ffee")
        self.assertIsNone(d["bad"])
        self.assertIsNone(d["inf"])
        self.assertEqual(d["n"], [1, [2, 3]])
        self.assertIn("65f0c0ffee", txt)


class SlowColl(fk.Coll):
    def find(self, q=None, proj=None):
        time.sleep(0.2)                                   # one database round trip
        return super().find(q, proj)


class ParallelBoot(unittest.TestCase):
    def setUp(self):
        self.s = app.MongoStore("mongodb://localhost:27017", "boot")
        for c in ("cases", "cal", "tasks", "ot", "config", "seat"):
            self.s.db.c[c] = SlowColl()
            for i in range(3):
                app.execute(self.s, "put", {"c": c, "id": f"{c}{i}", "data": {"ts": i, "v": c}})

    def test_changed_collections_are_read_at_the_same_time(self):
        t = time.time()
        snap = self.s.snapshot()
        took = time.time() - t
        self.assertEqual(sorted(snap), ["cal", "cases", "config", "ot", "seat", "tasks"])
        self.assertTrue(all(len(v["docs"]) == 3 for v in snap.values()))
        self.assertLess(took, 0.8, f"6 collections x 0.2 s read one after another would take 1.2 s; took {took:.2f} s")

    def test_unchanged_collections_come_from_memory_and_a_change_is_seen(self):
        self.s.snapshot()
        t = time.time()
        self.s.snapshot()
        self.assertLess(time.time() - t, 0.1)
        app.execute(self.s, "put", {"c": "cal", "id": "new", "data": {"ts": 9}})
        snap = self.s.snapshot()
        self.assertIn("new", snap["cal"]["docs"])

    def test_collection_list_is_kept_and_a_new_collection_shows_at_once(self):
        fk.CALLS["n"] = 0
        self.s._names()
        self.s._names()
        app.execute(self.s, "put", {"c": "brandnew", "id": "x", "data": {"ts": 1}})
        self.assertIn("brandnew", self.s.snapshot())

    def test_attendance_is_not_sent_with_the_page_in_either_store(self):
        m = app.MemStore()
        app.execute(m, "put", {"c": "att", "id": "a1", "data": {"in": 1}})
        app.execute(m, "put", {"c": "cases", "id": "c1", "data": {"ts": 1}})
        self.assertEqual(sorted(m.snapshot()), ["cases"])


if __name__ == "__main__":
    unittest.main()
