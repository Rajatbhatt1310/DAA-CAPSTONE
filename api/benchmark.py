from http.server import BaseHTTPRequestHandler

from _common import send_json
from src.benchmark import run_benchmark


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        send_json(self, run_benchmark(), cache="no-store")
