from http.server import BaseHTTPRequestHandler

from _common import send_json
from src.verify import run_checks


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        send_json(self, run_checks(), cache="public, max-age=300")
