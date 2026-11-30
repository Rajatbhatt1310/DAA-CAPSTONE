from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

from _common import send_json, clamp
from src.pipeline import get_dataset, run_pipeline


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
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
