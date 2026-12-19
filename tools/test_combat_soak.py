"""Repeat a controlled desktop effects workload in the local preview.

Run python tools/test_combat_soak.py [minutes] [--ghosts] after building --crazygames --preview.
Each sample covers 30 seconds on the beach. This isolates the mixer and particle
pools from quest changes. The separate campaign playthrough covers enemy AI.
"""
import argparse
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright
from test_beach_opening import Handler


def run(browser, url, minutes, ghosts=False):
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda line: errors.append(line.text[:200]) if line.type == "error" else None)
    page.goto(url + "?notrack=1", wait_until="domcontentloaded")
    page.locator('body.cr-pick-ready #cr-pick [data-c="vanguard"]').click(timeout=45000)
    page.wait_for_function("()=>window.game?._cvS?.step === 'tut' && !game.player._cvWake", timeout=90000)
    result = page.evaluate("""async ([minutes, ghosts]) => {
      const g = game, r = g.renderer, p = g.player;
      const samples = [], hitches = [], tasks = [], pos = p.pos.clone(), origin = p.pos.clone();
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries())
          tasks.push([Math.round(entry.startTime), +entry.duration.toFixed(1)]);
      });
      observer.observe({entryTypes:['longtask']});
      let slowRender = 0, slowUpdate = 0, slowBurst = 0;
      const render = g.renderFrame, update = g.updateMMOWorld;
      g.renderFrame = function(...args) {
        const t = performance.now(), v = render.apply(this,args);
        slowRender = Math.max(slowRender, performance.now()-t);
        return v;
      };
      g.updateMMOWorld = function(...args) {
        const t = performance.now(), v = update.apply(this,args);
        slowUpdate = Math.max(slowUpdate, performance.now()-t);
        return v;
      };
      let next=0, burst=0, afterimages=0;
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      let last = await frame(), lastWall = performance.now();
      const first = last;
      for (let n=0; n<minutes*2; n++) {
        const start = last, intervals = [];
        while (last-start < 30000) {
          const now = await frame();
          const wall = performance.now();
          if (now-last>33.34 || wall-lastWall>50) {
            hitches.push({at:Math.round(now),elapsed:Math.round(now-first),
              frame:+(now-last).toFixed(1),wall:+(wall-lastWall).toFixed(1),
              render:+slowRender.toFixed(1),update:+slowUpdate.toFixed(1),
              effect:+slowBurst.toFixed(1),visible:document.visibilityState});
          }
          slowRender = slowUpdate = slowBurst = 0;
          lastWall = wall;
          intervals.push(now-last);
          last = now;
          if (now<next) continue;
          next = now+300;
          const t = performance.now();
          pos.copy(p.pos);
          pos.x += 2.5*Math.sin(burst);
          pos.z += 2.5*Math.cos(burst);
          g.useSkill(1);
          g.spawnVFXFlipbook('impact',pos,2.8,.45,0xffad43);
          g.spawnVFXFlipbook('eldenring',pos,3,.55,0xeeb845,true);
          // A second, opt-in workload exercises concurrent roll snapshots
          // without moving the character out of the tutorial.
          if (ghosts && burst%4===0) {
            for (let i=0; i<3; i++) {
              g.spawnHeroAfterimage(p,pos,p.yaw,0xf3c86b,.32);
              pos.x+=.5;
              afterimages++;
            }
          }
          if (burst++%4===0) g.spawnShockPillars(pos);
          slowBurst = performance.now()-t;
        }
        intervals.sort((a,b)=>a-b);
        const count=intervals.length;
        samples.push({seconds:(n+1)*30, fps:+(1000*count/(last-start)).toFixed(1),
          p95:+intervals[Math.ceil(.95*count)-1].toFixed(1), max:+intervals.at(-1).toFixed(1),
          over50:intervals.filter(t=>t>50).length, programs:r.info.programs.length,
          textures:r.info.memory.textures, geometries:r.info.memory.geometries,
          heapMiB:performance.memory ? Math.round(performance.memory.usedJSHeapSize/1048576) : null,
          activeClips:p.mixer?.stats.actions.inUse, free:[g._freeBillboards,g._freeRunes,g._freePillars].map(pool=>pool?.length||0),
          quality:g.gfxQuality, width:r.domElement.width, height:r.domElement.height,
          distance:+p.pos.distanceTo(origin).toFixed(1), lesson:g._cvS?.beat?.n, freeGhosts:g._heroSnapshots?.free.length || 0});
      }
      g.renderFrame = render;
      g.updateMMOWorld = update;
      observer.disconnect();
      return {build:window.CR_BUILD,bursts:burst,afterimages,samples,hitches,tasks};
    }""", [minutes, ghosts])
    page.close()
    assert not errors, errors
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("minutes", nargs="?", type=int, default=3)
    parser.add_argument("--ghosts", action="store_true", help="include three concurrent hero poses per pillar burst")
    args = parser.parse_args()
    minutes = args.minutes
    if minutes < 1:
        parser.error("duration must be positive")
    dist = Path(__file__).resolve().parents[1] / "dist"
    root = dist / "chrono-rift-crazygames-preview"
    assert (root / "index.html").is_file(), "Build the preview first"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root))) as server:
        server.request_queue_size = 96
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel="chromium", headless=True, args=["--enable-gpu"])
                data = run(browser, f"http://127.0.0.1:{server.server_port}/", minutes, args.ghosts)
                browser.close()
        finally:
            server.shutdown()
    folder = dist / "phase7-checks"
    folder.mkdir(exist_ok=True)
    (folder / ("ghost-soak.json" if args.ghosts else "soak.json")).write_text(json.dumps(data, indent=2), encoding="utf8")
    print(data["build"], data["bursts"], "bursts", data["samples"][-1])
    assert all(max(s["free"]) <= 16 for s in data["samples"])
    if args.ghosts:
        assert data["afterimages"] and max(s["freeGhosts"] for s in data["samples"]) <= 3
