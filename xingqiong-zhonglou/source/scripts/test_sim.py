import json
import os
import subprocess
import sys
import time
import threading
import functools
import http.server
import socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8765


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd


def main():
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"
    diff = sys.argv[1] if len(sys.argv) > 1 else "normal"
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 8
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 720, "height": 1280})
        logs = []
        pg.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        pg.goto(url)
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        res = pg.evaluate(f"Game.runSims('{diff}', {n}, 1000)")
        for i, r in enumerate(res):
            print(i, json.dumps(r, ensure_ascii=False))
        if logs:
            print("---- LOGS ----")
            for l in logs[:60]:
                print(l)
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()