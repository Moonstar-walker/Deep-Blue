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
PORT = 8767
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
        pg.wait_for_timeout(600)
        pg.click("#btnFinale")
        pg.wait_for_timeout(500)
        pg.click("#narSkip")
        pg.wait_for_timeout(3300)
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.wait_for_timeout(400)
        shot(pg, "19_technique")
        pg.click(".blessCard")
        pg.wait_for_function("B.running && B.awaitCmd", timeout=20000)
        pg.wait_for_timeout(500)

        # --- basic attack -> next turn
        print("active:", pg.evaluate("B.active && B.active.name"))
        pg.click("#btnBasic")
        pg.wait_for_function("B.awaitCmd && !B.busy", timeout=8000)
        pg.wait_for_timeout(500)
        print("after basic, active:", pg.evaluate("B.active && B.active.name"), "sp", pg.evaluate("B.sp"), "round", pg.evaluate("B.round"))

        # --- force ult ready on active, click party card -> cut-in
        pg.evaluate("B.active.energy = B.active.energyMax; UI.sync()")
        idx = pg.evaluate("B.allies.indexOf(B.active)")
        pg.wait_for_timeout(200)
        pg.locator("#partyRow .pc").nth(idx).click()
        pg.wait_for_function("!!CutIn.active", timeout=3000)
        pg.wait_for_timeout(430)
        shot(pg, "20_cutin_mid")
        pg.wait_for_function("!CutIn.active && B.awaitCmd && !B.busy", timeout=8000)
        pg.wait_for_timeout(300)
        print("after ult: awaitCmd", pg.evaluate("B.awaitCmd"), "ults", pg.evaluate("B.ultsUsed"))

        # --- target cycle
        before = pg.evaluate("B.targetUid")
        pg.click("#btnTarget")
        after = pg.evaluate("B.targetUid")
        print("target cycle", before, "->", after)

        # --- pause / resume
        pg.click("#btnPause")
        pg.wait_for_timeout(400)
        shot(pg, "21_pause")
        print("paused:", pg.evaluate("B.paused"), "modalKind:", pg.evaluate("UI.modalKind"))
        pg.click("#pmResume")
        pg.wait_for_timeout(300)
        print("paused after resume:", pg.evaluate("B.paused"))

        # --- force phase2 transition: set pending=2 and finish command
        pg.evaluate("B.boss.hp = Math.ceil(B.boss.maxHp*0.6); B.pending = 2;")
        pg.click("#btnBasic")
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.wait_for_timeout(600)
        shot(pg, "22_blessing")
        pg.click(".blessCard")
        pg.wait_for_function("B.phase === 2 && B.awaitCmd && !B.busy", timeout=15000)
        pg.wait_for_timeout(700)
        shot(pg, "23_phase2_after")
        print("phase2 reached; bless:", pg.evaluate("B.blessings"))

        # --- force last spell
        pg.evaluate("B.boss.hp = Math.ceil(B.boss.maxHp*0.25); B.pending = 3;")
        pg.click("#btnBasic")
        t0 = time.time()
        guard_shot = 0
        ls_shot = 0
        while time.time() - t0 < 70:
            st = pg.evaluate("({g: !!B.guardActive, cmd: B.awaitCmd && !B.busy, fat: B.boss.fatigued, over: B.over, phase3: B.phase})")
            if st["g"]:
                if not guard_shot:
                    guard_shot = 1
                    pg.screenshot(path=os.path.join(SHOTS, "24_guard_prompt.png"))
                    print("shot 24_guard_prompt")
                pg.keyboard.press("Space")
                pg.wait_for_timeout(120)
            elif st["cmd"]:
                if st["phase3"] and not ls_shot:
                    ls_shot = 1
                    pg.screenshot(path=os.path.join(SHOTS, "25_lastspell_window.png"))
                    print("shot 25_lastspell_window")
                pg.click("#btnBasic")
                pg.wait_for_timeout(200)
            elif st["fat"]:
                break
            time.sleep(0.08)
        print("after last spell loop:", pg.evaluate("({fat: B.boss.fatigued, over: B.over, round: B.round, hp: Math.round(B.boss.hp), adUsed: B.adUsed})"))
        pg.wait_for_timeout(900)
        shot(pg, "26_fatigued")

        # --- kill
        pg.wait_for_function("B.awaitCmd && !B.busy", timeout=15000)
        pg.evaluate("B.boss.hp = 1; B.boss.def = 0;")
        pg.click("#btnBasic")
        pg.wait_for_function("!UI.el.ending.classList.contains('hidden')", timeout=15000)
        pg.wait_for_timeout(1200)
        shot(pg, "27_ending")
        pg.click("#ending")
        pg.click("#ending")
        pg.click("#ending")
        pg.wait_for_function("B.mode === 'result' && UI.modalKind === 'result'", timeout=15000)
        pg.wait_for_timeout(900)
        shot(pg, "28_result")

        # --- R restart
        pg.keyboard.press("r")
        pg.wait_for_function("UI.modalKind === 'bless' || (B.mode === 'battle' && B.awaitCmd && !B.busy)", timeout=15000)
        pg.wait_for_timeout(500)
        if pg.evaluate("UI.modalKind === 'bless'"):
            pg.click(".blessCard")
        pg.wait_for_function("B.mode === 'battle' && B.awaitCmd && !B.busy && B.round === 1", timeout=15000)
        pg.wait_for_timeout(600)
        print("restart ok, active:", pg.evaluate("B.active && B.active.name"), "difficulty", pg.evaluate("B.difficulty"))
        shot(pg, "29_restart")

        # --- to title via pause
        pg.click("#btnPause")
        pg.wait_for_timeout(300)
        pg.click("#pmTitle")
        pg.wait_for_timeout(600)
        print("toTitle state:", pg.evaluate("({app: APP.state, mode: B.mode, title: !UI.el.title.classList.contains('off')})"))
        shot(pg, "30_back_title")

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