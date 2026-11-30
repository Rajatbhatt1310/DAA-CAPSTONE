"""Courier Planner web app (standard library only).

Run:  python app.py            -> http://127.0.0.1:8000
      python app.py 9000       -> custom port
"""
import json
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

from src.benchmark import run_benchmark
from src.pipeline import get_dataset, run_pipeline
from src.verify import run_checks

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "public")


def _int(q, key, default, lo, hi):
    try:
        return max(lo, min(hi, int(q.get(key, [default])[0])))
    except (TypeError, ValueError):
        return default


class Handler(BaseHTTPRequestHandler):
    def _json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        q = parse_qs(url.query)
        if url.path == "/api/run":
            kind = q.get("dataset", ["sample"])[0]
            n = _int(q, "n", 12, 4, 30)
            seed = _int(q, "seed", 7, 0, 99999)
            cap = _int(q, "capacity", 40, 5, 150)
            parcels, graph = get_dataset(kind, n, seed)
            res = run_pipeline(parcels, graph, cap)
            res["city"] = graph.to_dict()
            res["dataset"] = kind
            return self._json(res)
        if url.path == "/api/benchmark":
            return self._json(run_benchmark())
        if url.path == "/api/verify":
            return self._json(run_checks())
        if url.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        self._static(url.path)

    def _static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        full = os.path.normpath(os.path.join(WEB, rel))
        if not full.startswith(WEB + os.sep) or not os.path.isfile(full):
            self.send_error(404)
            return
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        with open(full, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if ctype.startswith("text") or "javascript" in ctype else ""))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", 8000))
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Courier Planner running at http://127.0.0.1:{port}  (Ctrl+C to stop)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")


if __name__ == "__main__":
    main()
