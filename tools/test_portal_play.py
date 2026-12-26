"""Cold-load the actual portal folder with a mocked SDK, in four isolated guests.
Run python -B tools/test_portal_play.py. All nonlocal requests are intercepted.
Initial byte estimates use local Resource Timing through first playable state.
Each file counts once: intercepting requests turns the browser cache off, so repeats here are not repeats for a player.
"""
import sys
from test_beach_opening import Handler, ThreadingHTTPServer, partial, Thread, sync_playwright, Path
root=Path('dist/chrono-rift-crazygames').resolve()
class Server(ThreadingHTTPServer):
    request_queue_size=96
    def handle_error(self,req,addr):
        if not isinstance(sys.exc_info()[1],ConnectionError):super().handle_error(req,addr)
class Nested(Handler):
    def do_GET(self):
        if self.path.startswith('/play/'):
            self.path=self.path[5:]
            super().do_GET()
        else:self.send_error(404)
sdk="""(() => {
  const saved = {}, events = window.__events = [];
  const mark = (event) => {
    const g = window.game;
    events.push([event, Math.round(performance.now()), g?.player?.classId, g?._cvS?.step, !!g?.cutsceneActive, !!g?.isAnyModalOpen]);
    if (event === 'gameplayStart' && !window.__firstPlay) window.__firstPlay = performance.now();
  };
  window.__data = saved;
  window.CrazyGames={SDK:{
    environment:'crazygames', init:async()=>mark('init'),
    data: {getItem:k=>saved[k]??null,setItem:(k,v)=>{saved[k]=String(v)},removeItem:k=>{delete saved[k]}},
    game:{settings:{muteAudio:false},addSettingsChangeListener:cb=>{(window.__ls??=[]).push(cb); window.__changeSettings=s=>__ls.forEach(fn=>fn(s))},
       loadingStart:()=>mark('loadingStart'),loadingStop:()=>mark('loadingStop'),
       gameplayStart:()=>mark('gameplayStart'),gameplayStop:()=>mark('gameplayStop'), happytime:()=>mark('happytime')},
    ad:{hasAdblock:async()=>false,requestAd:()=>mark('UNEXPECTED AD')}
  }};
})();"""
with Server(("127.0.0.1",0),partial(Nested,directory=str(root))) as srv:
    Thread(target=srv.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{srv.server_port}/play/?notrack&here=0&room=TEST-COVE"
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chromium',headless=True,args=['--enable-gpu'])
        for hero,width,height,method in [('vanguard',800,450,'key'),('arcanist',1216,684,'mouse'),('berserker',907,510,'all'),('ranger',1080,607,'touch')]:
            p=b.new_page(viewport={'width':width,'height':height},has_touch=method=='touch',is_mobile=method=='touch')
            p.add_init_script("performance.setResourceTimingBufferSize(5000)")
            errors=[]
            def intercept(route):
                if route.request.url=='https://sdk.crazygames.com/crazygames-sdk-v3.js':
                    route.fulfill(body=sdk,content_type='text/javascript')
                elif route.request.url.startswith('https://chrono-rift-signal.sgaidude.workers.dev/'):
                    route.fulfill(body='{}',content_type='application/json',headers={'Access-Control-Allow-Origin':'*'})
                else:
                    errors.append('unexpected '+route.request.url.split('?')[0]);route.abort()
            p.route("https://**",intercept)
            p.route_web_socket("**/*",lambda socket:socket.close())
            p.on("pageerror",lambda e:errors.append(str(e)[:180]))
            p.on("response",lambda r:errors.append([r.status,r.url.split("?")[0]]) if r.status>=400 else None)
            try:
                p.goto(url,wait_until='domcontentloaded',timeout=60000)
                p.wait_for_selector("body.cr-pick-ready #cr-pick",timeout=65000)
                p.wait_for_timeout(480)
                assert p.evaluate("""() => [...document.querySelectorAll('#cr-pick .k')].every(e=>parseFloat(getComputedStyle(e).fontSize)>=11 && (getComputedStyle(e).display!=='none')===!matchMedia('(pointer:coarse)').matches)"""),'key hint mismatch'
                assert p.evaluate("""()=>!!window.CR_BASIC && !!window.CR_OFFLINE && !!window.CR_BREAK && window.CR_CG?.ready && !window.CR_PICK_CLS &&
                    !window.__firstPlay && !!window.CR_CINE?.has('last_time') && !!window.CR_FILM_FACES &&
                    [...document.querySelectorAll('#cr-pick button')].length===4 && [...document.querySelectorAll('#cr-pick button')].every(e=>{
                        const b=e.getBoundingClientRect(); return b.left>=0 && b.right<=innerWidth && b.top>=0 && b.bottom<innerHeight && e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)) && parseFloat(getComputedStyle(e.querySelector('.r')).fontSize)>=11;
                    })"""), 'picker'
                pick=p.locator('#cr-pick [data-c="'+hero+'"]')
                if method=='all':
                    for k in ['vanguard','ranger','arcanist','berserker']:
                        p.locator('#cr-pick [data-c="'+k+'"]').hover()
                        p.wait_for_timeout(350)
                if method=='touch':pick.tap()
                elif method=='key':p.keyboard.press('1')
                else:pick.click()
                p.wait_for_function("()=>window.__firstPlay && game._cvS?.step==='tut' && !game.player._cvWake",timeout=90000)
                stats=p.evaluate("""()=>{const entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].filter(e=>e.startTime<=__firstPlay && new URL(e.name).protocol==='http:');
                return {hero:game.player.classId, model:entries.filter(e=>e.name.includes('heroes/hero_'+game.player.classId+'.glb')).length, firstMB:Math.round([...new Map(entries.map(e=>[e.name,e.encodedBodySize])).values()].reduce((t,n)=>t+n,0)/10000)/100, startMs:Math.round(__firstPlay), ready:game.inCove() && !game.cutsceneActive && typeof game.blBasicSwing==='function', gameplay:__events.map(e=>e[0]), cove:entries.filter(e=>e.name.includes('cove.crpk')).length}}""")
                print(hero,method,stats,flush=True)
                assert stats['hero']==hero and stats['ready'] and stats['model']==1 and stats['cove']==1 and 0<stats['firstMB']<35
                assert stats['gameplay']==['init','loadingStart','loadingStop','gameplayStart']
                p.evaluate("""()=>{__changeSettings({muteAudio:true});game.openModal('inventory-modal');}""")
                p.wait_for_function("()=>CR_CG.muted && __events.at(-1)[0]==='gameplayStop'",timeout=8000)
                p.evaluate("""()=>{__changeSettings({muteAudio:false});game.closeModals(true);game.saveMMOState(true)}""")
                p.wait_for_function("()=>!CR_CG.muted && __events.at(-1)[0]==='gameplayStart'",timeout=8000)
                assert p.evaluate("()=>!!__data[game.mmoKey(game.player.classId)] && !document.querySelector('[data-a=fs]') && !__events.some(e=>e[0]==='UNEXPECTED AD')")
                assert not errors,errors[:6]
                if hero == 'vanguard':
                    # Cross immediately instead of giving the town the length of the boss fight.
                    p.wait_for_function("()=>game._worldArtReleased",timeout=15000)
                    p.evaluate("()=>game.cvBeat(3)")
                    p.wait_for_function("()=>!!game._cvS.beat.mobs[0].glbNode")
                    p.evaluate("()=>{game.cvPortalHome();game._cvS._enterAshenvale()}")
                    p.wait_for_function("()=>!game._lv&&!game.inCove()&&!game._assetHold",timeout=65000)
                    assert p.evaluate("""()=>!!game.player.glbNode && !game.worldArtWaiting() &&
                        !!game._townDecorDone && CR_WORLD_MAPS.remaining===0 && !game._envm.remaining &&
                        game.townNPCs.every(n=>!n.modelKey || n.glbNode)""")
                    assert not errors, errors[:6]
                print('PASS',hero,flush=True)
            finally:
                p.close()
        b.close()
    srv.shutdown()
