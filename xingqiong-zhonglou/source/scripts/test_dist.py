import json
import os
import time
import threading
import http.server
import socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
DIST = os.path.join(ROOT, "dist", "index.html")
PORT = 8769


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    url = "file:///" + DIST.replace("\\", "/")
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
        pg = b.new_page(viewport={"width": 720, "height": 1280})
        logs = []
        reqs = []
        pg.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        pg.on("request", lambda r: reqs.append(r.url) if not r.url.startswith("data:") and not r.url.startswith("file:") else None)
        pg.goto(url)
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(SHOTS, "dist_title.png"))
        pg.click("#btnDemo")
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(SHOTS, "dist_narr.png"))
        pg.click("#narSkip")
        pg.wait_for_timeout(3600)
        print("bossIntro img loaded:", pg.evaluate("(()=>{const i=document.querySelector('#bossIntro img'); return i.complete && i.naturalWidth>0})()"))
        pg.wait_for_function("B.running && B.awaitCmd || B.auto", timeout=20000)
        pg.wait_for_timeout(2500)
        st = pg.evaluate("({auto:B.auto, running:B.running, phase:B.phase, buf:Object.keys(AUDIO.buffers).length, ctx: AUDIO.ctx && AUDIO.ctx.state, layers:AUDIO.layers.length, imgs:Object.keys(IMG).length})")
        print("dist state:", json.dumps(st))
        pg.screenshot(path=os.path.join(SHOTS, "dist_battle.png"))
        if logs:
            print("---- LOGS ----")
            for l in logs[:40]:
                print(l)
        else:
            print("no console logs")
        print("external requests:", reqs[:10])
        b.close()


if __name__ == "__main__":
    main()