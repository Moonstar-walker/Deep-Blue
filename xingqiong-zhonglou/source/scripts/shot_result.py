import os
import functools
import threading
import http.server
import socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
PORT = 8771


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 720, "height": 1280})
        pg.goto(f"http://127.0.0.1:{PORT}/index.html")
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        pg.evaluate("UI.showResult({win:true, rank:'SSS', difficulty:'normal', auto:false, time:196, maxRank:'SSS', maxCombo:650, hitsTaken:11, rounds:18, breaks:6, dealt:332480, adUsed:false})")
        pg.wait_for_timeout(1000)
        pg.screenshot(path=os.path.join(SHOTS, "result_full.png"))
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()