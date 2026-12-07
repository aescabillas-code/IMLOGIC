"""Dec 8: PAT shift schedule names (pet_staff) and the change log kept in MongoDB (deltas after a restart)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import test_mongo_cache as fk  # noqa: E402  installs the fake pymongo
import streamlit_app as app  # noqa: E402


class FakeCfg:
    def __init__(self, doc):
        self.doc = doc

    def __getitem__(self, name):
        assert name == "config"
        return self

    def find_one(self, q, proj=None):
        assert q == {"_id": "staff"}
        return self.doc


class PatStaff(unittest.TestCase):
    def test_names_in_schedule_order_without_blanks_or_repeats(self):
        db = FakeCfg({"_id": "staff", "list": [{"name": "Ana  Cruz", "role": "PET"}, {"name": ""}, {"name": "Ben Lim"},
                                               {"name": "Ana Cruz"}, "junk", {"role": "x"}]})
        self.assertEqual(app.pet_staff(db)["names"], ["Ana Cruz", "Ben Lim"])

    def test_no_schedule_gives_an_empty_list(self):
        self.assertEqual(app.pet_staff(FakeCfg(None))["names"], [])

    def test_operation_is_known_and_reports_when_pat_is_not_configured(self):
        app._PAT_STAFF.update(at=0.0, out=None)
        old = {k: os.environ.pop(k, None) for k in ("PET_FAKE_FILE", "BRIDGE_FAKE_FILE", "PET_MONGODB_URI", "MONGODB_URI")}
        try:
            app._PET.update(coll=None, err=None, at=0.0)
            with self.assertRaises(app.ApiError) as cm:
                app.execute(app.MemStore(), "pet_staff", {})
            self.assertEqual(cm.exception.code, "failed_precondition")
        finally:
            for k, v in old.items():
                if v is not None:
                    os.environ[k] = v

    def test_last_list_is_kept_when_pat_is_briefly_unreachable(self):
        app._PAT_STAFF.update(at=0.0, out={"names": ["Ana"], "at": 1})
        old = {k: os.environ.pop(k, None) for k in ("PET_FAKE_FILE", "BRIDGE_FAKE_FILE", "PET_MONGODB_URI", "MONGODB_URI")}
        try:
            app._PET.update(coll=None, err=None, at=0.0)
            self.assertEqual(app.execute(app.MemStore(), "pet_staff", {})["names"], ["Ana"])
        finally:
            app._PAT_STAFF.update(at=0.0, out=None)
            for k, v in old.items():
                if v is not None:
                    os.environ[k] = v


class ChangeLogInDb(unittest.TestCase):
    def setUp(self):
        self.s = app.MongoStore("mongodb://localhost:27017", "t")

    def restart(self):
        """A new server process on the same database: nothing in memory."""
        n = app.MongoStore("mongodb://localhost:27017", "t")
        n.db, n.meta = self.s.db, self.s.meta
        return n

    def test_after_a_restart_only_the_changed_documents_are_sent(self):
        for i in range(5):
            app.execute(self.s, "put", {"c": "cases", "id": f"c{i}", "data": {"ts": i}})
        v_browser = self.s.versions()["cases"]
        s2 = self.restart()
        app.execute(s2, "patch", {"c": "cases", "id": "c2", "data": {"x": 1}})
        s3 = self.restart()                                   # yet another process answers the browser
        cur = s3.versions()["cases"]
        self.assertEqual(s3.changed_since("cases", v_browser, cur), ["c2"])
        r = app.Bridge(s3).reply({"cid": "b1", "tick": 1})
        self.assertEqual(r.get("fresh"), None)
        b = app.Bridge(s3)
        b.handle({"cid": "b1", "tick": 1, "have": {"cases": v_browser}})
        r = b.reply({"cid": "b1", "tick": 1})
        self.assertNotIn("fresh", r)
        self.assertEqual(list(r["delta"]["cases"]["docs"]), ["c2"])

    def test_counters_are_read_without_the_logs(self):
        for i in range(3):
            app.execute(self.s, "put", {"c": "ann", "id": f"a{i}", "data": {"ts": i}})
        self.assertEqual(len(self.s.meta.d["ann"]["log"]), 3)
        self.assertEqual(self.s.meta.d["ann"]["log"][-1], [self.s.meta.d["ann"]["v"], "a2"])

    def test_log_is_bounded(self):
        for i in range(app.CHANGE_LOG_DB + 30):
            self.s._log_db("big", i + 1, f"d{i}")
        self.assertEqual(len(self.s.meta.d.get("big", {}).get("log", [])), 0)   # no counter doc: nothing to attach to
        app.execute(self.s, "put", {"c": "big", "id": "x", "data": {}})
        for i in range(app.CHANGE_LOG_DB + 30):
            self.s._log_db("big", i + 2, f"d{i}")
        self.assertEqual(len(self.s.meta.d["big"]["log"]), app.CHANGE_LOG_DB)

    def test_a_gap_in_the_log_still_sends_the_whole_collection(self):
        app.execute(self.s, "put", {"c": "cal", "id": "a", "data": {"ts": 1}})
        v = self.s.versions()["cal"]
        self.s.meta.d["cal"]["v"] += 1                       # a change with no log entry (an older server)
        app.execute(self.s, "put", {"c": "cal", "id": "b", "data": {"ts": 2}})
        s2 = self.restart()
        self.assertIsNone(s2.changed_since("cal", v, s2.versions()["cal"]))


if __name__ == "__main__":
    unittest.main()
