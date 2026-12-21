import json
import os
import time
import threading
import functools
import http.server
import socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8768


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
        pg = b.new_page(viewport={"width": 720, "height": 1280})
        logs = []
        pg.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        pg.goto(url)
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        # first gesture arms audio
        pg.click("#btnHelp")
        pg.wait_for_timeout(600)
        pg.click("#helpOk")
        pg.wait_for_timeout(1500)
        print("after gesture:", json.dumps(pg.evaluate("({ctx: AUDIO.ctx && AUDIO.ctx.state, mode: AUDIO.mode, title: !!AUDIO.titleSrc, bufs: Object.keys(AUDIO.buffers), ready: AUDIO.ready})")))
        pg.click("#btnStart")
        pg.wait_for_timeout(800)
        pg.click("#narSkip")
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.click(".blessCard")
        pg.wait_for_function("B.running && B.awaitCmd", timeout=20000)
        pg.wait_for_timeout(1200)
        print("battle audio:", json.dumps(pg.evaluate("({ctx: AUDIO.ctx.state, layers: AUDIO.layers.length, mode: AUDIO.mode, gains: AUDIO.layers.map(l=>+l.gain.gain.value.toFixed(2)), title: !!AUDIO.titleSrc})")))
        pg.evaluate("AUDIO.setPhase(2)")
        pg.wait_for_timeout(900)
        print("phase2 gains:", pg.evaluate("AUDIO.layers.map(l=>+l.gain.gain.value.toFixed(2))"))
        pg.evaluate("AUDIO.setPhase(3)")
        pg.wait_for_timeout(900)
        print("phase3 gains:", pg.evaluate("AUDIO.layers.map(l=>+l.gain.gain.value.toFixed(2))"))
        # fps sample
        fps = pg.evaluate("""() => new Promise(res => { let n=0; const t0=performance.now(); function f(){ n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else res(Math.round(n/2)); } requestAnimationFrame(f); })""")
        print("fps approx:", fps)
        # volume/mute
        pg.click("#btnMute")
        pg.wait_for_timeout(300)
        print("muted:", pg.evaluate("({m: AUDIO.muted, gain: AUDIO.master.gain.value})"))
        pg.click("#btnMute")
        pg.wait_for_timeout(300)
        print("unmuted:", pg.evaluate("({m: AUDIO.muted, gain: +AUDIO.master.gain.value.toFixed(2)})"))
        if logs:
            print("---- LOGS ----")
            for l in logs[:40]:
                print(l)
        else:
            print("no console logs")
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()