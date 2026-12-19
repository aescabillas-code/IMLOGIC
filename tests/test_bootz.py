"""Dec 19 (c): the first answer's copy of the data travels gzip-compressed when it is big, plain when it is small."""
import base64, gzip, json, os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import streamlit_app as app


class BootZip(unittest.TestCase):
    def test_small_copy_is_sent_as_before(self):
        st = app.MemStore(); st.put("cases", "1", {"id": "1", "ts": 1})
        r = app.Bridge(st).reply(None)
        self.assertIn("boot", r); self.assertNotIn("bootz", r)

    def test_big_copy_is_compressed_and_identical(self):
        st = app.MemStore()
        for i in range(600):
            st.put("cases", str(i), {"id": str(i), "ts": i, "log": [{"details": "note %d %s" % (k, "x" * 60)} for k in range(10)]})
        b = app.Bridge(st); r = b.reply(None)
        self.assertNotIn("boot", r); self.assertIn("bootz", r)
        back = json.loads(gzip.decompress(base64.b64decode(r["bootz"])).decode("utf-8"))
        self.assertEqual(back, app.json_safe(st.snapshot()))
        self.assertLess(len(r["bootz"]), len(json.dumps(st.snapshot())) / 5)


if __name__ == "__main__":
    unittest.main()
