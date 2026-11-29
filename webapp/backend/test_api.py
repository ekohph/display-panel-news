import json
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from backend.main import APP_ROOT, create_app


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.path = self.root / "atlas.json"
        self.data = json.loads((APP_ROOT / "src/generated/atlas.json").read_text(encoding="utf-8"))
        self.write_data()
        self.client = TestClient(create_app(self.path, self.root / "dist"))
        self.addCleanup(self.client.close)

    def write_data(self):
        self.path.write_text(json.dumps(self.data), encoding="utf-8")

    def test_index_contract_and_reload(self):
        result = self.client.get("/api/news-explorer/atlas")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.headers["cache-control"], "no-store")
        self.assertGreater(len(self.data["articles"]), 0)
        self.assertEqual(len(result.json()["articles"]), len(self.data["articles"]))
        self.assertEqual(result.json()["month"], self.data["month"])
        self.assertIn("sourceLabels", result.json()["articles"][0])
        self.assertNotIn("edges", result.json())  # Legacy TF-IDF edges are not UI edges.
        self.data["articles"] = self.data["articles"][:1]
        self.write_data()
        self.assertEqual(len(self.client.get("/api/news-explorer/atlas").json()["articles"]), 1)
        self.assertEqual(self.client.get("/api/news-explorer/health").json()["articles"], 1)

    def test_unavailable_or_invalid_index(self):
        for invalid in ("not json", '{"articles": []}'):
            self.path.write_text(invalid, encoding="utf-8")
            with self.assertLogs("backend.main", level="ERROR"):
                self.assertEqual(self.client.get("/api/news-explorer/atlas").status_code, 503)
        self.path.unlink()
        with self.assertLogs("backend.main", level="ERROR"):
            self.assertEqual(self.client.get("/api/news-explorer/health").status_code, 503)

    def test_host_router_and_static_page(self):
        from fastapi import FastAPI
        from backend.main import create_router
        host = FastAPI()
        host.include_router(create_router(self.path))
        with TestClient(host) as client:
            self.assertEqual(client.get("/api/news-explorer/atlas").status_code, 200)
        dist = self.root / "dist"
        dist.mkdir()
        (dist / "index.html").write_text("<h1>Explorer</h1>", encoding="utf-8")
        with TestClient(create_app(self.path, dist)) as client:
            self.assertIn("Explorer", client.get("/news-explorer/").text)
            self.assertEqual(client.get("/api/missing").status_code, 404)
            self.assertEqual(client.get("/news-explorer/missing.js").status_code, 404)


if __name__ == "__main__":
    unittest.main()
