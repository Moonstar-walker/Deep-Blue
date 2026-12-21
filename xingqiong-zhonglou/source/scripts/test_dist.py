import json
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
DIST = os.path.join(ROOT, "dist", "index.html")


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
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=40000)
        pg.evaluate("localStorage.clear()")
        pg.reload()
        pg.wait_for_function("window.UI && document.getElementById('loading').classList.contains('hidden')", timeout=40000)
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(SHOTS, "dist_title.png"))

        # start -> opening CG -> skip -> lobby
        pg.click("#btnStart")
        pg.wait_for_function("Shell.cgActive === true", timeout=8000)
        pg.wait_for_timeout(1200)
        pg.screenshot(path=os.path.join(SHOTS, "dist_cg.png"))
        pg.keyboard.press("Escape")
        pg.wait_for_function("APP.state === 'lobby' && Shell.cgActive === false", timeout=8000)
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(SHOTS, "dist_lobby.png"))
        print("dist lobby:", json.dumps(pg.evaluate("({state: APP.state, name: document.getElementById('lobbyName').textContent, heroLoaded: document.querySelector('.heroStage img').complete && document.querySelector('.heroStage img').naturalWidth>0, seenCg: Shell.S.seenCg, ctx: AUDIO.ctx && AUDIO.ctx.state, bufs: Object.keys(AUDIO.buffers).length})")))

        # growth page icon check
        pg.evaluate("Shell.open('grow')")
        pg.wait_for_timeout(700)
        print("dist grow icons:", pg.evaluate("(()=>{const a=[...document.querySelectorAll('#growBox .itcard img')]; return {n:a.length, ok:a.filter(i=>i.complete&&i.naturalWidth>0).length}})()"))
        pg.evaluate("Shell.open('stages')")
        pg.wait_for_timeout(400)

        # legacy battle 3-1 from stages
        pg.click('#stageList .stage[data-i="0"]')
        pg.wait_for_function("LegacyBattle.state.active === true", timeout=8000)
        pg.wait_for_timeout(1800)
        pg.screenshot(path=os.path.join(SHOTS, "dist_legacy.png"))
        print("dist legacy:", pg.evaluate("({state: APP.state, bgIsData: document.getElementById('field').style.backgroundImage.indexOf('data:image') >= 0, heroImg: !!document.querySelector('.unit img'), enemies: document.querySelectorAll('#campEnemy .unit').length})"))
        pg.click("#btnQuit")
        pg.wait_for_timeout(600)

        # finale quick start
        pg.evaluate("Shell.startFinale()")
        pg.wait_for_timeout(800)
        pg.click("#narSkip")
        pg.wait_for_timeout(3400)
        pg.wait_for_function("UI.modalKind === 'bless'", timeout=20000)
        pg.click(".blessCard")
        pg.wait_for_function("B.running && B.awaitCmd", timeout=20000)
        pg.wait_for_timeout(1200)
        pg.screenshot(path=os.path.join(SHOTS, "dist_battle.png"))
        print("dist finale:", json.dumps(pg.evaluate("({state: APP.state, buf: Object.keys(AUDIO.buffers).length, ctx: AUDIO.ctx && AUDIO.ctx.state, layers: AUDIO.layers.length, imgs: Object.keys(IMG).length, sh: document.getElementById('shRoot').classList.contains('hidden')})")))
        if logs:
            print("---- LOGS ----")
            for l in logs[:30]:
                print(l)
        else:
            print("no console logs")
        print("external requests:", reqs[:10])
        b.close()


if __name__ == "__main__":
    main()