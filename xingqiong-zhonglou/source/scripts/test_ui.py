import json
import os
import sys
import time
import threading
import functools
import http.server
import socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
PORT = 8766
os.makedirs(SHOTS, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def shot(pg, name, wait_ms=0):
    if wait_ms:
        pg.wait_for_timeout(wait_ms)
    pg.screenshot(path=os.path.join(SHOTS, name + ".png"))
    print("shot", name)


def snap(pg):
    return pg.evaluate("""() => ({
        mode: B.mode, phase: B.phase, round: B.round, hp: Math.round(B.boss ? B.boss.hp : -1),
        cutin: !!CutIn.active, banner: !UI.el.banner.classList.contains('hidden'),
        ending: !UI.el.ending.classList.contains('hidden'),
        modal: !UI.el.modalLayer.classList.contains('hidden'),
        guard: !UI.el.guardPrompt.classList.contains('hidden'),
        fly: B.boss ? B.boss.fly : 0, auto: B.auto, headless: B.headless,
        over: B.over, running: B.running
    })""")


def main():
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 720, "height": 1280}, device_scale_factor=1)
        logs = []
        pg.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        pg.goto(url)
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        pg.wait_for_timeout(1500)
        shot(pg, "01_title")

        pg.click("#btnHelp")
        pg.wait_for_timeout(350)
        shot(pg, "02_help")
        pg.click("#helpOk")

        pg.click("#btnFinale")
        pg.wait_for_timeout(900)
        shot(pg, "03_narration")
        pg.click("#narSkip")
        pg.wait_for_timeout(1400)
        shot(pg, "04_boss_intro")
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.wait_for_timeout(500)
        shot(pg, "04b_technique")
        pg.click(".blessCard")
        pg.wait_for_function("B.running && B.awaitCmd", timeout=20000)
        pg.wait_for_timeout(900)
        shot(pg, "05_battle_ready")

        # manual skill
        pg.click("#btnSkill")
        pg.wait_for_timeout(700)
        shot(pg, "06_skill_fx")
        pg.wait_for_timeout(1600)

        # auto + fast
        pg.click("#btnAuto")
        pg.click("#btnFast")
        seen = {"banner": 0, "guard": 0, "ending": 0, "result": 0, "phase3": 0, "cutin": 0}
        t0 = time.time()
        last_auto_shot = 0
        while time.time() - t0 < 260:
            s = snap(pg)
            if s["modal"] and s["mode"] == "result":
                shot(pg, "12_result")
                break
            if s["ending"] and not seen["ending"]:
                seen["ending"] = 1
                shot(pg, "11_ending")
            if s["cutin"] and not seen["cutin"]:
                seen["cutin"] = 1
                shot(pg, "07_cutin")
            if s["banner"] and s["phase"] == 2 and s["fly"] > 0.5 and not seen["banner"]:
                seen["banner"] = 1
                shot(pg, "08_phase2_ascend")
            if s["phase"] == 3 and s["fly"] > 0.8 and not seen["phase3"]:
                seen["phase3"] = 1
                shot(pg, "09_last_spell")
            if s["guard"] and not seen["guard"]:
                seen["guard"] = 1
                shot(pg, "10_guard")
            if time.time() - last_auto_shot > 12 and not s["ending"] and not s["modal"]:
                last_auto_shot = time.time()
                shot(pg, "auto_%d" % int(time.time() - t0))
            pg.wait_for_timeout(140)
        print("final snap:", json.dumps(snap(pg)))
        print("elapsed real:", round(time.time() - t0, 1))
        if logs:
            print("---- LOGS ----")
            for l in logs[:80]:
                print(l)
        else:
            print("no console logs")
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()