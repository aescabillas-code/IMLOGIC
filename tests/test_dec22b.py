"""Dec 22 (b): saves side by side, automatic moves never undo a transfer by hand, the schedule / status / IM POC keep the newest
change, a new version reaches every page."""
import os
import sys
import threading
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import streamlit_app as app  # noqa: E402


def ex(st, op, **a):
    return app.execute(st, op, a)


class SlowStore(app.MemStore):
    """A database that needs 50 ms per call."""
    def put(self, c, i, d):
        time.sleep(.05)
        super().put(c, i, d)

    def patch(self, c, i, f):
        time.sleep(.05)
        return super().patch(c, i, f)


class SideBySide(unittest.TestCase):
    def test_saves_of_many_people_do_not_wait_for_each_other(self):
        br = app.Bridge(SlowStore())
        t0 = time.time()
        ts = [threading.Thread(target=br.handle, args=({"cid": "u%d" % n, "tick": 1, "reqs": [
            {"id": 1, "op": "put", "a": {"c": "cases", "id": "C%d" % n, "data": {"n": n}}}]},)) for n in range(40)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertLess(time.time() - t0, 1.0)                # one after another: more than 2 seconds
        self.assertEqual(len(br.store.docs["cases"]), 40)

    def test_a_slow_pet_database_does_not_hold_up_a_save(self):
        old, app.pet_sync = app.pet_sync, lambda *a, **k: (time.sleep(2.5), {"items": []})[1]
        try:
            br = app.Bridge(app.MemStore())
            t0 = time.time()
            br.handle({"cid": "a", "tick": 1, "reqs": [{"id": 1, "op": "pet_sync", "a": {"ids": []}}]})
            self.assertLess(time.time() - t0, 1.6)
            self.assertNotIn("1", br.reply({"cid": "a", "tick": 1})["res"])
            t0 = time.time()
            br.handle({"cid": "a", "tick": 2, "reqs": [{"id": 1, "op": "pet_sync", "a": {"ids": []}}, {"id": 2, "op": "put", "a": {"c": "cases", "id": "X", "data": {}}}]})
            self.assertLess(time.time() - t0, .3)
            self.assertIn("2", br.reply({"cid": "a", "tick": 2})["res"])
            time.sleep(2)
            self.assertIn("1", br.reply({"cid": "a", "tick": 2})["res"])      # the late answer follows
        finally:
            app.pet_sync = old

    def test_items_added_by_many_people_at_once_are_all_kept(self):
        st = app.MemStore()
        st.put("cases", "C", {"items": []})
        ts = [threading.Thread(target=ex, args=(st, "patch"), kwargs={"c": "cases", "id": "C", "data": {
            "items": [{"id": "i%d" % n}], "__base": {"items": []}}}) for n in range(60)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertEqual(len(st.get("cases", "C")["items"]), 60)


class OwnerGuard(unittest.TestCase):
    def setUp(self):
        self.st = app.MemStore()
        self.st.put("cases", "C", {"owner": "Gone Gary", "sev": "", "credit": {"n": "Gone Gary", "manAt": 100}})

    def auto(self, **own):
        return ex(self.st, "patch", c="cases", id="C", data={"owner": "Queue", "qho": {"from": "Gone Gary"}, "sev": "Sev 2", "__own": own})

    def test_automatic_move_applies_when_nothing_changed(self):
        self.assertNotIn("kept", self.auto(**{"from": "Gone  gary", "manAt": 100}))
        self.assertEqual(self.st.get("cases", "C")["owner"], "Queue")

    def test_a_transfer_by_hand_in_the_meantime_stays(self):
        ex(self.st, "patch", c="cases", id="C", data={"owner": "Jhe Beringuel", "credit": {"n": "Gone Gary", "manAt": 200, "manTo": "Jhe Beringuel"}})
        self.assertEqual(self.auto(**{"from": "Gone Gary", "manAt": 100})["kept"], "Jhe Beringuel")
        d = self.st.get("cases", "C")
        self.assertEqual((d["owner"], d.get("qho"), d["sev"], "__own" in d), ("Jhe Beringuel", None, "Sev 2", False))

    def test_the_same_owner_given_the_case_again_keeps_it(self):
        ex(self.st, "patch", c="cases", id="C", data={"credit": {"n": "Gone Gary", "manAt": 300, "manTo": "Gone Gary"}})
        self.assertEqual(self.auto(**{"from": "Gone Gary", "manAt": 100})["kept"], "Gone Gary")


class Settings(unittest.TestCase):
    def setUp(self):
        self.st = app.MemStore()

    def put(self, i, data, base=None):
        return ex(self.st, "put", c="config", id=i, data=data, base=base)

    def test_im_poc_the_latest_choice_wins_also_when_it_arrives_late(self):
        n = app.now_ms()
        self.put("cod", {"cur": {"n": "B"}, "ts": n - 1000})
        r = self.put("cod", {"cur": {"n": "A"}, "ts": n - 5000})
        self.assertEqual((r["kept"]["cur"]["n"], self.st.get("config", "cod")["cur"]["n"]), ("B", "B"))

    def test_im_poc_saved_by_a_computer_with_a_wrong_clock_never_blocks_the_next_change(self):
        self.st.put("config", "cod", {"cur": {"n": "Old"}, "ts": app.now_ms() + 8 * 3600000})     # as saved before this version
        self.assertNotIn("kept", self.put("cod", {"cur": {"n": "New"}, "ts": app.now_ms()}))
        self.assertEqual(self.st.get("config", "cod")["cur"]["n"], "New")

    def test_only_one_screen_gets_the_lease(self):
        self.assertNotIn("kept", self.put("eoslease", {"id": "a", "until": app.now_ms() + 20000}))
        self.assertEqual(self.put("eoslease", {"id": "b", "until": app.now_ms() + 20000})["kept"]["id"], "a")
        self.assertNotIn("kept", self.put("eoslease", {"id": "a", "until": 0}))

    def staff(self):
        return self.st.get("config", "staff")

    def test_a_status_change_never_touches_the_schedule(self):
        n = app.now_ms()
        self.put("staff", {"list": [{"name": "Jhe", "msch": {"d1": "21:00-06:00"}, "status": "available"}, {"name": "June", "status": "available"}], "ts": n})
        r = ex(self.st, "status", list=[{"name": "jhe", "status": "unavailable", "reason": "Break", "stTs": n}])
        p = self.staff()["list"][0]
        self.assertEqual((r["n"], p["status"], p["reason"], p["msch"]), (1, "unavailable", "Break", {"d1": "21:00-06:00"}))
        ex(self.st, "status", list=[{"name": "Jhe", "status": "available", "stTs": n - 9000}])       # older: ignored
        self.assertEqual(self.staff()["list"][0]["status"], "unavailable")
        self.staff_future()

    def staff_future(self):
        d = self.staff()
        d["list"][0]["stTs"] = app.now_ms() + 7200000            # left by a computer two hours ahead
        self.st.put("config", "staff", d)
        ex(self.st, "status", list=[{"name": "Jhe", "status": "available", "stTs": app.now_ms()}])
        self.assertEqual(self.staff()["list"][0]["status"], "available")

    def test_a_screen_that_is_behind_cannot_put_back_an_older_schedule(self):
        old = [{"name": "Jane", "msch": {"d1": "06:00-15:00", "d2": "OFF"}}, {"name": "Leaves"}, {"name": "June", "role": "x"}]
        now = [{"name": "Jane", "msch": {"d1": "21:00-06:00", "d2": "OFF"}}, {"name": "Leaves"}, {"name": "June", "role": "x"}, {"name": "John Linnel"}]
        self.put("staff", {"list": now, "ts": app.now_ms()})
        mine = [{"name": "Jane", "msch": {"d1": "06:00-15:00", "d2": "PTO"}}, {"name": "June", "role": "y"}]       # changed d2 and a role, removed one
        self.put("staff", {"list": mine, "ts": app.now_ms()}, base=old)
        d = {p["name"]: p for p in self.staff()["list"]}
        self.assertEqual(d["Jane"]["msch"], {"d1": "21:00-06:00", "d2": "PTO"})
        self.assertEqual((sorted(d), d["June"]["role"]), (["Jane", "John Linnel", "June"], "y"))


class FakeSt:
    def __init__(self):
        self.session_state = {}

    @staticmethod
    def cache_resource(**k):
        return lambda f: f

    def rerun(self, **k):
        raise RuntimeError("rerun")


class NewVersion(unittest.TestCase):
    def setUp(self):
        self.st, self.br, self.keys = FakeSt(), app.Bridge(app.MemStore()), []
        app.live_frontend(self.st)

    def run_once(self, value):
        key = app._ckey(self.st)
        if value is not None:
            self.st.session_state[key] = value

        def comp(reply, key, default):
            self.keys.append((key, "lazy" in reply, reply.get("build")))     # lazy (Dec 22 c): a page that just opened
            return self.st.session_state.get(key)
        app._bridge_run(self.st, comp, self.br)

    def go(self, value):
        try:
            self.run_once(value)
        except RuntimeError:
            pass

    def test_a_page_from_before_gets_a_new_frame_once_and_its_save_is_kept(self):
        self.go({"cid": "old", "tick": 1, "reqs": [{"id": 1, "op": "put", "a": {"c": "cases", "id": "K", "data": {"v": 1}}}]})
        self.assertEqual(self.st.session_state["frame_key"], "pet_station_" + app.BUILD)
        self.assertEqual(self.keys[-1][:2], ("pet_station_" + app.BUILD, True))
        self.assertEqual(self.br.store.get("cases", "K")["v"], 1)
        for t in range(1, 4):                                  # still an old page (a browser that kept it): never again
            self.go({"cid": "old2", "tick": t, "reqs": []})
        self.assertEqual(len({k[0] for k in self.keys}), 1)

    def test_a_current_page_keeps_its_frame(self):
        for t in range(1, 6):
            self.go({"cid": "c", "tick": t, "reqs": [], "b": app.BUILD})
        self.assertEqual({k[0] for k in self.keys}, {"pet_station"})

    def test_a_page_that_can_refresh_itself_gets_90_seconds(self):
        self.go({"cid": "c", "tick": 1, "reqs": [], "b": "previousbuild"})
        self.assertEqual(self.keys[-1][0], "pet_station")
        self.st.session_state["stale_at"][1] -= 100
        self.go({"cid": "c", "tick": 2, "reqs": [], "b": "previousbuild"})
        self.assertEqual(self.keys[-1][0], "pet_station_" + app.BUILD)

    def test_an_unchanged_page_needs_one_run_per_question(self):
        self.go({"cid": "c", "tick": 1, "reqs": [], "b": app.BUILD})
        n = len(self.keys)
        self.run_once({"cid": "c", "tick": 2, "reqs": [], "b": app.BUILD})       # raises when it asks for another run
        self.assertEqual(len(self.keys), n + 1)


if __name__ == "__main__":
    unittest.main()
