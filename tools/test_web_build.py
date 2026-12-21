"""Check the deployed web layout on localhost after building web and CrazyGames preview."""
import re
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from test_beach_opening import Handler

DIST = Path(__file__).resolve().parents[1] / "dist"
WEB = DIST / "chrono-rift-web"
VENDOR = DIST / "chrono-rift-crazygames-preview/vendor"


def local_cdn(route):
    url = urlsplit(route.request.url)
    name = Path(url.path).name
    if url.hostname == "cdn.jsdelivr.net" and name.endswith(".js") and (VENDOR / name).is_file():
        route.fulfill(path=VENDOR / name)
    elif "supabase-js" in url.path:
        route.fulfill(body="/* Account services disabled for local smoke test */", content_type="text/javascript")
    else:
        route.abort()


def check(browser, url):
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors, files = [], []
    page.route("https://**", local_cdn)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: files.append(urlsplit(r.url).path) if r.ok and r.url.startswith(url) else None)
    page.route_web_socket("**/*", lambda ws: ws.close())
    page.goto(url + "?notrack&here=0&room=TEST-COVE", wait_until="domcontentloaded")
    page.locator("#cr-title .fe-go").click()
    page.wait_for_function("()=>window.game && !document.body.classList.contains('cr-title-on')")
    assert page.evaluate("()=>!!window.CR_STORY_DATA && typeof game.journeyVoice === 'function'")
    for stem in ["core_game", "game"]:
        assert sum(bool(re.fullmatch(rf"/assets/js/{stem}\.[a-f0-9]{{16}}\.js", f)) for f in files) == 1, stem
    # A fresh web hero used to bypass the veil and eagerly compile
    # the entire town before the prologue claimed the scene.
    page.evaluate('''() => {
        const r = game.renderer, draw = r.render;
        window.beforeCove = 0;
        r.render = function(scene,...args) {
            if (scene === game.scene && !game.inCove()) window.beforeCove++;
            return draw.call(this,scene,...args);
        };
    }''')
    page.locator('[data-a="guest"]').click()
    page.locator("#hero-name-input").fill("Ash")
    page.locator("#hero-modal .hs-go").click()
    page.wait_for_function("()=>!!game.player._cvWake?.t0", timeout=60000)
    assert page.evaluate("()=>game.inCove() && !window.beforeCove")
    assert not errors, errors
    print("PASS web guest to beach without town draws, journey and two hashed scripts")
    page.close()


def check_returning_hero(browser, url):
    # Disposable browser profile, no cloud writes or multiplayer connections.
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.route("https://**", local_cdn)
    page.route_web_socket("**/*", lambda ws: ws.close())
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script("""{
        if (!localStorage.getItem('cr_guest_chars')) {
            localStorage.setItem('cr_last_mode', 'guest');
            localStorage.setItem('cr_guest_chars', JSON.stringify([{
                id: 'returning', cls: 'ranger', name: 'Ash', level: 12, updated: Date.now(),
                save: {mmo: {v: 1, level: 12, xp: 41, opening: {stage: 7, mq: {s: 'done'}}}}
            }]));
        }
    }""")
    page.goto(url + "?notrack&here=0&room=TEST-COVE", wait_until="domcontentloaded")
    page.locator("#cr-title .fe-go").click()
    with page.expect_navigation(wait_until="domcontentloaded"):
        page.locator('#cr-acct [data-a="play"]').filter(has_text="Ash").click()
    page.wait_for_function("()=>window.game?.isInWorld && game.player?.level === 12", timeout=60000)
    assert page.evaluate("""() => game.roomCode === 'TEST-COVE' && !game.inCove()
        && game.heroSaveToken === 'g_returning' && game.player.classId === 'ranger'
        && game.player.xp === 41 && game.mmoState.opening.mq.s === 'done'
        && !new URLSearchParams(location.search).has('combat')
        && !!window.CR_BREAK && typeof game.blBasicSwing === 'function'
        && !document.querySelector('#cr-combat-status')
        && !!window.CR_FILM_FACES && !!window.CR_HEROFACE
        && CR_CINE.has('last_time') && CR_CINE.has('those_before')
        && CR_MEMORY_LIST.length === 9""")
    assert not errors, errors
    print("PASS saved Ranger, level, XP, quest progress, default Combat V2 and all 11 films")
    page.close()


if __name__ == "__main__":
    assert (WEB / "index.html").is_file() and (VENDOR / "GLTFLoader.js").is_file()
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(WEB))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chromium", headless=True, args=["--enable-gpu"])
            check_returning_hero(browser, f"http://127.0.0.1:{server.server_port}/")
            check(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
