import json
import os
import sys
import threading
import functools
import http.server
import socketserver

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
PORT = 8781


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    socketserver.ThreadingTCPServer.daemon_threads = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def shot(pg, name):
    pg.screenshot(path=os.path.join(SHOTS, name + ".png"))
    print("shot", name)


def main():
    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 720, "height": 1280})
        pg = ctx.new_page()
        logs = []
        pg.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
        pg.on("requestfailed", lambda r: logs.append(f"[reqfail] {r.url[-70:]} {r.failure}"))
        pg.goto(f"http://127.0.0.1:{PORT}/index.html")
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        pg.evaluate("localStorage.clear()")
        pg.reload()
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=30000)
        pg.wait_for_timeout(800)
        pg.fill("#nameInput", "刘秋宇")
        shot(pg, "s01_title")

        # 1. start game -> opening CG
        pg.click("#btnStart")
        pg.wait_for_function("Shell.cgActive === true", timeout=8000)
        pg.wait_for_timeout(1300)
        shot(pg, "s02_cg1")
        for i in range(6):
            pg.keyboard.press("Space")
            pg.wait_for_timeout(1100)
            if i == 3:
                shot(pg, "s02_cg4")
        pg.wait_for_function("APP.state === 'lobby' && Shell.cgActive === false", timeout=8000)
        pg.wait_for_timeout(700)
        print("lobby:", json.dumps(pg.evaluate("({name: document.getElementById('lobbyName').textContent, lv: document.getElementById('lobbyLv').textContent, power: document.getElementById('powerTag').textContent, gold: Shell.S.gold, seenCg: Shell.S.seenCg})")))
        shot(pg, "s03_lobby")

        # 2. sign + pages
        pg.click(".sideEntry div:nth-child(2)")
        pg.wait_for_timeout(500)
        print("after sign gold:", pg.evaluate("Shell.S.gold"), "toast:", pg.evaluate("document.getElementById('toast').textContent"))
        pg.click('#navbar div[data-go="team"]')
        pg.wait_for_timeout(700)
        shot(pg, "s04_team")
        print("team:", pg.evaluate("({team: Shell.S.team.length, owned: Object.keys(Shell.S.owned).length, note: document.querySelector('#benchList').innerText.slice(0,26)})"))
        pg.click("#scr-team .ptop .mini")
        pg.wait_for_timeout(500)
        pg.click('#navbar div[data-go="grow"]')
        pg.wait_for_timeout(700)
        shot(pg, "s05_grow")
        pg.click("#scr-grow .ptop .mini")
        pg.wait_for_timeout(500)
        pg.click('#navbar div[data-go="gacha"]')
        pg.wait_for_timeout(700)
        shot(pg, "s06_gacha")
        pg.click("#btnDraw")
        pg.wait_for_timeout(3900)
        pg.wait_for_selector("#overlay:not(.hidden) .panel", timeout=5000)
        pg.wait_for_timeout(400)
        shot(pg, "s07_gacha_result")
        print("gacha result:", pg.evaluate("({freeUsed: Shell.S.freeUsed, fate: Shell.S.fate, title: document.querySelector('#overlay .psub') ? document.querySelector('#overlay .psub').textContent : ''})"))
        pg.click("#overlay .pbtns button")
        pg.wait_for_timeout(300)
        pg.click("#scr-gacha .ptop .mini")
        pg.wait_for_timeout(500)
        pg.click('#navbar div[data-go="me"]')
        pg.wait_for_timeout(700)
        shot(pg, "s08_me")
        pg.click('#scr-me .ptop .mini')
        pg.wait_for_timeout(500)
        pg.click('#navbar div[data-go="stages"]')
        pg.wait_for_timeout(700)
        shot(pg, "s09_stages")
        print("stage count:", pg.evaluate("document.querySelectorAll('#stageList .stage').length"))

        # 3. legacy battle 3-1
        pg.click('#stageList .stage[data-i="0"]')
        pg.wait_for_function("LegacyBattle.state.active === true", timeout=8000)
        pg.wait_for_timeout(1800)
        shot(pg, "s10_legacy_start")
        for i in range(80):
            ov = pg.evaluate("!document.getElementById('overlay').classList.contains('hidden')")
            if ov:
                break
            cmd = pg.evaluate("!document.getElementById('cmds').classList.contains('hidden') && !!LegacyBattle.state.resolve")
            if cmd:
                if i < 2:
                    pg.click('#cmds button[data-act="refill"]')
                    pg.wait_for_timeout(400)
                    pg.click('#subMenu button')
                    pg.wait_for_timeout(800)
                    print("refill -> field allies:", pg.evaluate("LegacyBattle.state.allies.filter(u=>u.alive).length"), "reserve:", pg.evaluate("LegacyBattle.state.reserve.length"))
                elif i % 7 == 6:
                    pg.click('#cmds button[data-act="defend"]')
                else:
                    pg.click('#cmds button[data-act="attack"]')
            pg.wait_for_timeout(450)
        pg.wait_for_timeout(900)
        print("legacy battle over:", pg.evaluate("({over: LegacyBattle.state.over, round: LegacyBattle.state.round, cleared: Shell.S.cleared.slice(0,3), overlay: !document.getElementById('overlay').classList.contains('hidden')})"))
        shot(pg, "s11_legacy_result")
        pg.click("#lbBackMap")
        pg.wait_for_timeout(700)
        print("after back:", pg.evaluate("({state: APP.state, cleared: Shell.S.cleared.slice(0,3), gold: Shell.S.gold, g2: document.querySelector('#stageList .stage[data-i=\"1\"]').className})"))
        shot(pg, "s12_stages_after")

        # 4. unlock & enter finale from lobby stages
        pg.evaluate("Shell.S.cleared = [true,true,true,true,true,true,false]; Shell.save(); Shell.open('stages');")
        pg.wait_for_timeout(500)
        pg.click("#stageList .stage.final")
        pg.wait_for_timeout(900)
        pg.click("#narSkip")
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.wait_for_timeout(300)
        pg.click(".blessCard")
        pg.wait_for_function("B.running && B.awaitCmd", timeout=20000)
        pg.wait_for_timeout(600)
        print("finale from lobby:", pg.evaluate("({state: APP.state, mode: B.mode, active: B.active && B.active.name, sh: document.getElementById('shRoot').classList.contains('hidden')})"))
        shot(pg, "s13_finale")
        pg.evaluate("setAuto(true); setFast(true);")
        pg.wait_for_function("UI.modalKind === 'result'", timeout=240000)
        pg.wait_for_timeout(1200)
        shot(pg, "s14_result")
        print("finale result:", pg.evaluate("({win: B.result.win, rank: B.result.rank, cleared6: Shell.S.cleared[6], gold: Shell.S.gold, fate: Shell.S.fate, hasLobby: !!document.getElementById('rsLobby')})"))
        pg.click("#rsLobby")
        pg.wait_for_function("APP.state === 'lobby'", timeout=8000)
        pg.wait_for_timeout(900)
        shot(pg, "s15_lobby_after")
        print("lobby after:", pg.evaluate("({state: APP.state, power: document.getElementById('powerTag').textContent, gold: Shell.S.gold, audio: AUDIO.mode, battleLayerGain: AUDIO.layers && AUDIO.layers.length ? +AUDIO.layers[0].gain.gain.value.toFixed(2) : -1})"))

        # back to title from lobby (via me page) then button states
        pg.click('#navbar div[data-go="me"]')
        pg.wait_for_timeout(400)
        pg.evaluate("Shell.backToTitle()")
        pg.wait_for_timeout(700)
        print("back to title:", pg.evaluate("({state: APP.state, titleOn: !document.getElementById('title').classList.contains('off'), sh: document.getElementById('shRoot').classList.contains('hidden')})"))
        shot(pg, "s16_title_again")

        if logs:
            print("---- LOGS ----")
            for l in logs[:30]:
                print(l)
        else:
            print("no console logs")
        b.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()