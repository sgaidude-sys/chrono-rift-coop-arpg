"""Check the deployed web layout on localhost after building web and CrazyGames preview."""
import re
import sys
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


def check_moss_route(page):
    # Advance only navigation, player physics and quest ticks in the disposable profile.
    # Use the built map, streamed outpost walls, interaction radius and real quest buttons.
    page.wait_for_function("()=>game.questDefs?.length && game.worldGen?.segments?.length")
    page.evaluate("""() => {
        const g = game, p = g.player, w = g.worldGen;
        g.mmoState.opening.mq.watch = 'done';
        g.mmoState.ww = {s:'done'};
        const sites = g.wwSites();
        const travel = g.questDefs.find(q => q.kind === 'travel' && q.target === 'catacombs');
        const gate = g.journeyPlan().id;
        const moss = g.interactables.find(i => i.id === 'qg_catacombs');
        function check(ok, reason) {
            if (!ok) throw Error(reason + ' at ' + [p.pos.x, p.pos.z]);
        }
        function go(id, start) {
            g.closeModals(true);
            if (start) p.pos.copy(start);
            g.currentZone = w.zoneIdAt(p.pos.x, p.pos.z);
            g.ensureNearbyOutposts(true);
            const dest = g.getQuestObjective(id);
            if (start) check(dest.action === 'npc' && dest.zoneId === 'catacombs' &&
                dest.x === moss.pos.x && dest.z === moss.pos.z, 'Wrong Moss objective');
            g.journeyGo('Go', id);
            check(g._autoRun?.target.questId === id, 'Go did not start');
            for (let i = 0; i < 12000 && g._autoRun; ++i) {
                g.updateAutoRun(1/30);
                g.updatePlayer(1/30);
                if (i % 15 === 0) {
                    g.currentZone = w.zoneIdAt(p.pos.x, p.pos.z);
                    g.updateQuestExplore();
                }
                if (i % 180 === 0) g.ensureNearbyOutposts(true);
            }
            check(!g._autoRun && g.activeInteractable === moss, 'Did not reach Moss for ' + id);
            if (id === travel.id) check(g.questStatus(travel) === 'ready', 'Arrival did not credit travel');
            g.triggerInteract();
            check(document.querySelector('#mmo-quest-title').textContent === 'Gravekeeper Moss',
                'Wrong quest board');
        }
        function choose(id, label) {
            const button = document.querySelector('#mmo-quest-body [data-quest="'+id+'"] .jq-action');
            check(button?.textContent === label, 'Missing ' + label + ' for ' + id);
            button.click();
        }
        go(gate, p.pos.clone()); // Town, two passes
        go(gate, sites.well);    // Episode II without an optional travel quest
        g.mmoState.quests[travel.id] = {s:'active', n:0};
        go(travel.id, sites.vault);
        choose(travel.id, 'Turn in');
        check(g.questStatus(travel) === 'done', 'Travel turn-in failed');
        choose(gate, 'Accept');
        check(g.getQuestObjective(gate)?.action === 'explore', 'No Ossuary Gate objective');
        go(gate); // Explore the gate and follow the refreshed objective back to Moss.
        choose(gate, 'Turn in');
        check(g.questState(gate)?.s === 'done' && g.journeyPlan().id !== gate, 'Stalled after gate');
    }""")
    print("PASS Episode III auto-run to Gravekeeper Moss, travel, Ossuary Gate and turn-in")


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
    print("PASS saved Ranger, level, XP, quest progress, default Combat V2 and all 11 films")
    if "--campaign" in sys.argv:
        page.wait_for_function("()=>game.questDefs?.length && game.worldGen?.segments?.length")
        script = Path(__file__).with_name("test_campaign_routes.js").read_text(encoding="utf8")
        print("PASS campaign", page.evaluate(script))
    else:
        check_moss_route(page)
    assert not errors, errors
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
