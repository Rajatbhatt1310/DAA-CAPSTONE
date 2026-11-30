import json
import os
import sys
import traceback
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

# make `src` and `data` importable no matter where Vercel starts the function
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)


def send_json(h, obj, status=200, cache="no-store"):
    body = json.dumps(obj).encode()
    h.send_response(status)
    h.send_header("Content-Type", "application/json")
    h.send_header("Content-Length", str(len(body)))
    h.send_header("Cache-Control", cache)
    h.end_headers()
    h.wfile.write(body)


def clamp(q, key, default, lo, hi):
    try:
        return max(lo, min(hi, int(q.get(key, [default])[0])))
    except (TypeError, ValueError):
        return default


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            from src.pipeline import get_dataset, run_pipeline
            q = parse_qs(urlparse(self.path).query)
            kind = q.get("dataset", ["sample"])[0]
            n = clamp(q, "n", 12, 4, 30)
            seed = clamp(q, "seed", 7, 0, 99999)
            cap = clamp(q, "capacity", 40, 5, 150)
            parcels, graph = get_dataset(kind, n, seed)
            res = run_pipeline(parcels, graph, cap)
            res["city"] = graph.to_dict()
            res["dataset"] = kind
            send_json(self, res)
        except Exception as exc:  # report the real error to the browser instead of a blank 500
            send_json(self, {"error": repr(exc), "trace": traceback.format_exc()[-1500:],
                              "root": ROOT, "files": sorted(os.listdir(ROOT))}, 500)
