"""Exercise the actual packaged picker, beach input lock and first combat controls.
Run after node tools/build_offline.js --crazygames --preview.
Requires Python Playwright with Chromium installed. Only serves the preview on localhost.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_hud(page):
    """Exercise the desktop HUD in the throwaway Playwright save."""
    page.wait_for_function("()=>document.querySelector('#ui-vitals .mpn')?.textContent.includes('/')")
    assert not page.locator('#cr-mp-pill.live').is_visible()
    # Keep the skill art composited through the flyby, with no invisible
    # click targets. Combat must be usable on the first frame back.
    assert page.evaluate("""()=>{
        const saved = document.body.dataset.coveShot;
        const bar = document.getElementById('hud-bottom');
        const slot = document.getElementById('slot-1');
        try {
            window.CR_COVE_FRAME('arrive');
            if (!bar.inert || Number(getComputedStyle(bar).opacity) > .01 ||
                getComputedStyle(slot).pointerEvents !== 'none') return false;
            window.CR_COVE_FRAME('fight');
            return !bar.inert && Number(getComputedStyle(bar).opacity) > .9 &&
                getComputedStyle(slot).pointerEvents !== 'none' &&
                getComputedStyle(slot).visibility === 'visible';
        } finally {
            window.CR_COVE_FRAME(saved);
        }
    }"""), 'Skill bar input did not follow the cinematic'
    # The old gate would sit inside a rock at this melee finisher position.
    assert page.evaluate("""()=>{
        const pos = new THREE.Vector3(9037.30949, 0, -26.58997);
        const end = game.cvGatePosition({pos, yaw:-2.67552});
        if (Math.abs(pos.distanceTo(end) - 4.5) > .001) return false;
        for (let i=1; i<=9; i++) {
            const {x,z} = pos.clone().lerp(end,i/9);
            if (game.worldGen.blockedAt(x,z) || game._cove.blockers.some(
                ([a,b,r])=>Math.hypot(x-a,z-b) < r+.55)) return false;
        }
        return true;
    }"""), 'Gate approach intersects the cliff'
    page.evaluate("""()=>{
        const g = game, state = g.mmoState;
        const item = g.generateItem({ilvl:3, slot:'weapon', rarity:'epic', cls:g.player.classId});
        const equipped = state.equip.weapon;
        item.affixes = {crit:5, power:4};
        equipped.affixes = {crit:7, vit:8};
        state.bag.unshift(item);
        g.openModal('inventory-modal');
    }""")
    cell = page.locator('#inventory-modal .mmo-bag-item').first
    cell.focus(timeout=3000)
    tip = page.locator('#mmo-item-tip')
    assert tip.is_visible()
    assert 'Compared with' in tip.inner_text()
    assert '-2%' in tip.locator('.loss').all_text_contents()
    assert '-8' in tip.locator('.loss').all_text_contents()
    assert '+4%' in tip.locator('.gain').all_text_contents()
    box = tip.bounding_box()
    viewport = page.viewport_size
    assert 0 <= box['x'] <= viewport['width'] - box['width']
    assert 0 <= box['y'] <= viewport['height'] - box['height']
    page.keyboard.press('Tab')
    assert not tip.is_visible()
    page.evaluate('game.closeModals()')
    # Force an isolated notice burst without simulating rewards or killing a boss.
    assert page.evaluate("""()=>{
        const g = game, feed = g._soc.feed;
        g._cvS.deferLoot = true;
        const n = feed.childElementCount;
        for (let i=0; i<5; i++) g.feedEntry('Item ' + i);
        if (feed.childElementCount !== n) return false;
        g._cvS.deferLoot = false;
        g.flushEpisodeNotices();
        return !g._episodeNotices && feed.childElementCount === n+1;
    }""")
    page.wait_for_timeout(1850)
    assert page.locator('#loot-feed .lf').count() == 2


def test_pick(browser, url, hero, mobile):
    page = browser.new_page(viewport={"width": 1152, "height": 648},
                            has_touch=mobile, is_mobile=mobile)
    errors = []
    packs = []
    page.on("request", lambda req: packs.append(req.url)
            if req.url.split("?")[0].endswith("/cove.crpk") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:300])
            if m.type == "error" or "[cove]" in m.text else None)
    try:
        page.goto(url + "?notrack=1", wait_until="domcontentloaded")
        page.wait_for_selector("body.cr-pick-ready #cr-pick", timeout=45000)
        card = page.locator('#cr-pick [data-c="' + hero + '"]')
        if not mobile:
            card.hover()
        page.wait_for_timeout(5500)
        assert page.evaluate("!window.CR_PICK_CLS"), "Hero chosen without input"
        assert len(packs) == (0 if mobile else 1), ("Cove fetch before choice", packs)
        if mobile:
            card.tap()
        else:
            page.keyboard.press("3")
        page.wait_for_function("()=>window.game?.player?._cvWake?.t0 > 0", timeout=60000)
        assert page.evaluate("game.player.classId") == hero
        assert len(packs) == 1, ("Cove pack should download exactly once", packs)
        page.evaluate("""()=>{
          window.badPose = false;
          window.rose = false;
          const p = game.player, start = p.pos.clone();
          function check() {
            if (!p._cvWake) return;
            if (p._cvWake.up) rose = true;
            if (!game.cutsceneActive || !['Death01','LayToIdle'].includes(p.animState)
                || game._roll || game._blocking || game.mouseDownLeft || game._touchAttack
                || p.attackTimer > 0 || game._combat?.buffer || p.pos.distanceTo(start) > .01)
              badPose = true;
            requestAnimationFrame(check);
          }
          check();
        }""")
        page.mouse.move(575, 324)
        page.mouse.down()
        page.evaluate("""()=>{
          const slot = document.getElementById('slot-1');
          slot.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true,pointerType:'touch',pointerId:33}));
          slot.click();
          for (let n=1; n<=5; n++) game.useSkill(n);
          game.usePotion(); game.dodgeRoll(); game.startBlock(); game.jump();
        }""")
        if not mobile:
            for key in ["j", "Shift", "Alt", "2", "r", "c", "Space", "Escape"]:
                page.keyboard.press(key)
        page.wait_for_function("()=>game.player._cvWake?.up", timeout=15000)
        page.evaluate("game.useSkill(1)")
        page.wait_for_function("()=>!game.player._cvWake && game._cvS?.step==='tut'", timeout=12000)
        page.wait_for_timeout(250)
        assert page.evaluate("""rose && !badPose && !game.cutsceneActive && !game.mouseDownLeft
            && !game._touchAttack && game.player.attackTimer<=0 && !game.player.cooldowns[1]""")
        page.mouse.up()
        page.evaluate("""document.getElementById('slot-1').dispatchEvent(new PointerEvent(
            'pointerup',{bubbles:true,pointerType:'touch',pointerId:33}))""")
        page.wait_for_timeout(650)
        if mobile:
            page.locator("#slot-1").tap(force=True, timeout=2000)
        else:
            page.mouse.click(575, 324)
        page.wait_for_function("()=>game.player.attackTimer>0 || game.player.cooldowns[1]>0", timeout=1800)
        page.wait_for_timeout(700)
        page.evaluate("game.dodgeRoll()")
        page.wait_for_function("()=>!!game._roll", timeout=1000)
        page.wait_for_timeout(800)
        if not mobile:
            check_hud(page)
            # The desktop chip anchor is now event driven. Exercise both a
            # resize and the return to a short embedded game viewport.
            for width, height in [(1366, 768), (1152, 648)]:
                page.set_viewport_size({"width": width, "height": height})
                page.wait_for_function("""()=>{
                    const anchor = document.getElementById('slot-1').getBoundingClientRect();
                    const hints = document.getElementById('dir-moves');
                    const bar = document.getElementById('skill-bar').getBoundingClientRect();   // the hints stand above the whole hotbar
                    return anchor.width > 0 && Math.abs(hints._l-anchor.left) <= 1 &&
                        Math.abs(hints._b-(innerHeight-Math.min(anchor.top,bar.top)+6)) <= 1;
                }""", timeout=3500)
        assert not errors, errors
        print("PASS", hero, page.evaluate("window.CR_BUILD"), "touch" if mobile else "keyboard/mouse")
    finally:
        page.close()


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "dist/chrono-rift-crazygames-preview"
    assert (root / "index.html").is_file(), "Build the preview first"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root))) as server:
        server.request_queue_size = 96
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chromium", headless=True, args=["--enable-gpu"])
            url = f"http://127.0.0.1:{server.server_port}/"
            test_pick(browser, url, "arcanist", False)
            test_pick(browser, url, "ranger", True)
            browser.close()
        server.shutdown()
