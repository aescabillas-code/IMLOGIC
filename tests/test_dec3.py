"""Dec 3: log-in saved with the sign-in, tasks merged when two screens save at once, page build reload."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import streamlit_app as app  # noqa: E402


class SignInCarriesLogin(unittest.TestCase):
    def test_login_saved_with_the_sign_in(self):
        st = app.MemStore()
        doc = {"n": "Karen Sabile", "d": "2026-12-03", "st": 1000, "en": 9000, "in": 1500, "late": 0, "ts": 1500, "by": "sign-in"}
        app.execute(st, "put", {"c": "avail", "id": "Karen_Sabile", "data": {"n": "Karen Sabile", "inAt": 1500, "att": {"id": "Karen_Sabile_2026-12-03", "doc": doc}}})
        self.assertEqual(st.get("att", "Karen_Sabile_2026-12-03")["in"], 1500)
        self.assertNotIn("att", st.get("avail", "Karen_Sabile"))           # not kept on the sign-in document
        # signing in again later never moves the log-in
        app.execute(st, "put", {"c": "avail", "id": "Karen_Sabile", "data": {"n": "Karen Sabile", "inAt": 5000, "att": {"id": "Karen_Sabile_2026-12-03", "doc": dict(doc, **{"in": 5000, "late": 66})}}})
        self.assertEqual(st.get("att", "Karen_Sabile_2026-12-03")["in"], 1500)
        self.assertEqual(st.get("avail", "Karen_Sabile")["ins"], [1500, 5000])

    def test_bad_att_payload_is_ignored(self):
        st = app.MemStore()
        app.execute(st, "put", {"c": "avail", "id": "x", "data": {"n": "x", "inAt": 1, "att": {"id": 5}}})
        self.assertEqual(st.get("avail", "x")["inAt"], 1)


class TaskMerge(unittest.TestCase):
    def test_subtasks_from_both_screens_are_kept(self):
        st = app.MemStore()
        base = {"id": "ADM-1", "kind": "admin", "name": "T", "subs": [{"id": "a", "t": "one", "done": False, "ts": 1}], "rm": [], "log": [{"a": "created", "ts": 1, "by": "x"}]}
        app.execute(st, "put", {"c": "tasks", "id": "ADM-1", "data": base})
        # screen 1 ticks "one"; screen 2 (old copy) adds "two"
        s1 = dict(base, subs=[{"id": "a", "t": "one", "done": True, "ts": 5}], log=[{"a": "done", "ts": 5, "by": "x"}] + base["log"])
        s2 = dict(base, subs=base["subs"] + [{"id": "b", "t": "two", "done": False, "ts": 4}], log=[{"a": "added", "ts": 4, "by": "y"}] + base["log"])
        app.execute(st, "put", {"c": "tasks", "id": "ADM-1", "data": s1})
        app.execute(st, "put", {"c": "tasks", "id": "ADM-1", "data": s2})
        d = st.get("tasks", "ADM-1")
        subs = {x["id"]: x for x in d["subs"]}
        self.assertTrue(subs["a"]["done"])          # the newer tick is kept
        self.assertIn("b", subs)                    # the added subtask is kept
        self.assertEqual({e["a"] for e in d["log"]}, {"created", "done", "added"})

    def test_removed_subtask_stays_removed(self):
        st = app.MemStore()
        base = {"id": "ADM-2", "subs": [{"id": "a", "ts": 1}, {"id": "b", "ts": 1}], "rm": []}
        app.execute(st, "put", {"c": "tasks", "id": "ADM-2", "data": base})
        app.execute(st, "put", {"c": "tasks", "id": "ADM-2", "data": dict(base, subs=[{"id": "b", "ts": 1}], rm=["a"])})
        app.execute(st, "put", {"c": "tasks", "id": "ADM-2", "data": base})   # an old copy still has "a"
        self.assertEqual([x["id"] for x in st.get("tasks", "ADM-2")["subs"]], ["b"])


    def test_project_milestones_from_both_screens_are_kept(self):
        """Dec 4: a calendar project's milestones merge like its tasks (added on either screen kept, newest tick kept)."""
        st = app.MemStore()
        base = {"id": "p1", "title": "Rollout", "ms": [{"id": "m1", "t": "Kick-off", "d": "2026-12-05", "done": False, "ts": 1}], "subs": [], "rm": []}
        app.execute(st, "put", {"c": "cal", "id": "p1", "data": base})
        app.execute(st, "put", {"c": "cal", "id": "p1", "data": dict(base, ms=[{"id": "m1", "t": "Kick-off", "d": "2026-12-05", "done": True, "ts": 5}])})
        app.execute(st, "put", {"c": "cal", "id": "p1", "data": dict(base, ms=base["ms"] + [{"id": "m2", "t": "Go-live", "d": "2026-12-20", "ts": 4}])})
        ms = {x["id"]: x for x in st.get("cal", "p1")["ms"]}
        self.assertTrue(ms["m1"]["done"])
        self.assertIn("m2", ms)


class BuildReload(unittest.TestCase):
    def test_page_knows_its_build_and_key_follows_it(self):
        d = app.build_frontend()
        page = open(os.path.join(d, "index.html"), encoding="utf-8").read()
        self.assertTrue(app.BUILD and len(app.BUILD) == 12)
        self.assertIn('window.__BUILD="%s"' % app.BUILD, page)
        self.assertEqual(app._ckey(), "pet_station")

    def test_frame_key_does_not_change_when_streamlit_runs_the_file_again(self):
        """Dec 3 (c): a full re-run set BUILD back to blank; the frame key changed and Streamlit rebuilt the frame (white screen)."""
        app.build_frontend()
        k1 = app._ckey()
        app.BUILD = ""                      # what a full re-run of the file does to the global
        self.assertEqual(app._ckey(), k1)
        d, b = app._frontend()
        self.assertTrue(b and len(b) == 12)
        page = open(os.path.join(d, "index.html"), encoding="utf-8").read()
        self.assertIn("<style>html,body{background:#f4f7f9}</style>", page[:200])


if __name__ == "__main__":
    unittest.main()


class ResentSaveAppliedOnce(unittest.TestCase):
    def test_a_save_sent_again_after_its_answer_was_acknowledged_is_not_applied_twice(self):
        st = app.MemStore()
        br = app.Bridge(st)
        br.handle({"cid": "c1", "tick": 1, "reqs": [{"id": 7, "op": "put", "a": {"c": "cases", "id": "X", "data": {"v": 1}}}]})
        self.assertIn("7", br.reply({"cid": "c1", "tick": 1})["res"])
        br.handle({"cid": "c2", "tick": 1, "reqs": [{"id": 1, "op": "put", "a": {"c": "cases", "id": "X", "data": {"v": 2}}}]})
        br.handle({"cid": "c1", "tick": 2, "ack": [7], "reqs": []})
        # the browser's copy of request 7, sent again before it saw the answer, arrives late
        br.handle({"cid": "c1", "tick": 3, "reqs": [{"id": 7, "op": "put", "a": {"c": "cases", "id": "X", "data": {"v": 1}}}]})
        self.assertEqual(st.get("cases", "X")["v"], 2)          # the newer save from the other screen is not overwritten
        self.assertNotIn("7", br.reply({"cid": "c1", "tick": 3})["res"])

    def test_a_save_that_never_arrived_is_applied_when_sent_again(self):
        st = app.MemStore()
        br = app.Bridge(st)
        br.handle({"cid": "c1", "tick": 5, "reqs": []})                       # tick 4 (with the save) was replaced
        br.handle({"cid": "c1", "tick": 6, "reqs": [{"id": 3, "op": "put", "a": {"c": "tasks", "id": "T", "data": {"subs": []}}}]})
        self.assertIsNotNone(st.get("tasks", "T"))


class RecurringCompletionsMerge(unittest.TestCase):
    def test_completions_from_two_screens_are_kept_once_per_period_and_reopen_sticks(self):
        st = app.MemStore()
        base = {"id": "ADM-R", "kind": "admin", "du": "r", "rf": "d", "subs": [], "occ": [{"p": "2026-12-01", "at": 10, "by": "a"}]}
        app.execute(st, "put", {"c": "tasks", "id": "ADM-R", "data": base})
        s1 = dict(base, occ=base["occ"] + [{"p": "2026-12-02", "at": 20, "by": "a"}])
        s2 = dict(base, occ=base["occ"] + [{"p": "2026-12-02", "at": 25, "by": "b"}, {"p": "2026-12-03", "at": 30, "by": "b"}])
        app.execute(st, "put", {"c": "tasks", "id": "ADM-R", "data": s1})
        app.execute(st, "put", {"c": "tasks", "id": "ADM-R", "data": s2})
        occ = st.get("tasks", "ADM-R")["occ"]
        self.assertEqual([o["p"] for o in occ], ["2026-12-01", "2026-12-02", "2026-12-03"])
        self.assertEqual([o["at"] for o in occ if o["p"] == "2026-12-02"], [20])     # the first completion of the day is kept
        # reopened on one screen, an older copy still has it
        reo = dict(base, occ=[o for o in occ if o["p"] != "2026-12-03"], orm=["2026-12-03@30"])
        app.execute(st, "put", {"c": "tasks", "id": "ADM-R", "data": reo})
        app.execute(st, "put", {"c": "tasks", "id": "ADM-R", "data": dict(base, occ=occ)})
        self.assertNotIn("2026-12-03", [o["p"] for o in st.get("tasks", "ADM-R")["occ"]])
