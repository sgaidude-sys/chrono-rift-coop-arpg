// node tools/cine_pilot/test_campaign.cjs ranger [film ids...]
// Run after node tools/build_offline.js --crazygames --preview. This isolated
// profile simulates story events in town to keep the frame trace comparable.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const [cls='ranger',...ids]=process.argv.slice(2);
const mode='skip';
const root=path.resolve(__dirname,'../../dist/chrono-rift-crazygames-preview');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
async function run(){
  assert.ok(fs.existsSync(path.join(root,'index.html')),'Build the CrazyGames preview first');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-webgl','--autoplay-policy=no-user-gesture-required']});
  try{
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const origin='http://127.0.0.1:'+server.address().port;
    const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'});
    await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    await page.routeWebSocket(/.*/,ws=>ws.close());
    const issues=[],downloads=[];
    page.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))issues.push('HTTP '+r.status()+' '+r.url().split(origin)[1]);});
    page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))issues.push(m.text().slice(0,130))});
    page.on('console',m=>{if(/\[(cine|whisperwood|meadows)\]/.test(m.text()))console.log(m.text());});
    page.on('pageerror',e=>issues.push(e.message));
    page.on('request',r=>{if(r.url().includes('/assets/cine/'))downloads.push(r.url().split('/assets/cine/')[1]);});
    await page.goto(origin+'/index.html?notrack=1&here=0&room=TEST-COVE&cold=on'+(mode==='off'?'&cine=0':''),{waitUntil:'domcontentloaded'});
    await page.waitForSelector('body.cr-pick-ready #cr-pick',{timeout:50000});
    await page.locator('#cr-pick [data-c="'+cls+'"]').click();
    await page.waitForFunction(()=>game.player?._cvWake?.t0>0,null,{timeout:60000});
    assert.deepEqual(await page.evaluate(()=>[game.player.classId,!!game.inCove(),!!document.querySelector('#cr-cold,#cr-cine')]),[cls,true,false]);
    assert.ok(downloads.every(x=>['pilot/rift.webp','pilot/cp_lyra_who.mp3'].includes(x)));
    assert.equal(downloads.includes('pilot/rift.webp'),mode!=='off');
    await page.evaluate(async()=>{
      const g=game;
      await g.cvStreamTown?.();
      g.coveLeave();g._cvS=null;g.cutsceneActive=false;g.player._cvWake=null;g.player.dead=false;
      g.mmoState.opening={stage:7,mq:{s:'done',watch:{s:'done'}}};
      g.mmoState.ww={s:'done'};
      g.player.level=50;g.player.hp=g.player.maxHp;g._mq=null;g._ww=null;
      const ending=g.cineEnding;
      window.endingTrace=[];
      g.cineEnding=function(id,...args){
        const state={id,ready:g.cineSafe(),modal:g.isAnyModalOpen,blocked:document.hidden||document.querySelector('#cr-story-ending.on,#cr-dp-inv,#cr-daily.on,#cr-story-choice.on')?.id};
        state.started=ending.call(this,id,...args);endingTrace.push(state);
        if(!state.started)console.log('[cine] deferred ending '+JSON.stringify(state));
        return state.started;
      };
      const real=g.journeyVoice;
      window.voices=[];
      g.journeyVoice=function(key,line){voices.push(key);return real.call(this,key,line)};
      window.spans=[];window.slow=[];
      if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
        new PerformanceObserver(list=>{for(const e of list.getEntries()){
          if(e.duration>65)slow.push([Math.round(e.startTime),Math.round(e.duration),e.scripts.filter(s=>s.duration>24).map(s=>[s.sourceFunctionName,s.sourceCharPosition,Math.round(s.duration)])]);
        }}).observe({type:'long-animation-frame'});
      }
      for(const k of ['updateMMOWorld','renderFrame','updatePlayer','updateMonsters','updateHUDAndMinimap','applyDayNight','updateEffects','updateWorld','updateCamera','updateCombat']){
        const orig=g[k];if(!orig)continue;
        g[k]=function(...args){
          const t=performance.now();try{return orig.apply(this,args)}
          finally{const d=performance.now()-t;if(d>45&&window.recent)console.log('[cine] slow world '+k+' '+Math.round(d)+' ms at '+Math.round(t-window.recent));}
        };
      }
      let last=performance.now();
      function frame(t){
        if(window.recent)spans.push([t-recent,t-last,g._cineView||'world']);
        last=t;requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      window.simZone='meadows';
      Object.defineProperty(g,'currentZone',{configurable:true,get:()=>simZone,set:()=>{}});
    });
    await page.waitForTimeout(Number(process.env.CR_SETTLE)||12000);
    const films={lady_seraph:'catacombs',the_oath:'badlands',the_signal:'frostpeak',take_my_light:'breach',into_the_storm:'infernal',architect:'citadel',anchor:null,revive:null,shatter:null};
    for(const id of ids.length?ids:Object.keys(films)){
      const zone=films[id];
      const state=await page.evaluate(({id,zone})=>{
        const g=game,st=g.mmoState;
        // Normal travel awarded the class relic on entering the Breach,
        // well before the player reaches its boss.
        if(zone==='breach')st.storyRelic=true;
        window.slow=[];window.simZone=zone||'citadel';window.spans=[];window.recent=performance.now();
        const ch=CR_CINE.get(id).chapter,c=g.chronState();
        c.u=c.u.filter(k=>k!==ch);c.c=c.c.filter(k=>k!==ch);
        const gold=g.player.gold;
        if(zone){
          const def=MMO.ZONES.find(q=>q.id===zone).boss;
          const mob={bossDef:def,isBoss:true,name:def.name,dead:false,maxHp:300,hp:300,pos:g.player.pos.clone(),bossState:{engaged:false}};
          mob.pos.x+=34;
          if(id==='architect'){
            g.cineApproach(mob,performance.now());
          }else{
            g.cineEncounter(zone,mob);
            mob.dead=true;mob.hp=0;
            g.journeyVictory(mob);
            g.onBossDefeated(mob,false);
          }
        }else{
          // Reproduce a level-cap invitation already on screen.
          if(id==='anchor')g.dpEntryCard('invite');
          st.endingPending=true;delete st.endingChoice;
          g.storyOpenEndingChoice();
          const box=document.querySelector('#cr-story-ending');
          if(id==='anchor'&&getComputedStyle(document.querySelector('#cr-dp-inv')).visibility!=='hidden')
            throw Error('Depths invitation obscures the ending decision');
          if(id==='revive'){
            if(!box.querySelector('.lyra').disabled)throw Error('revive already available');
            g.lyraRevive(true);
            if(st.endingChoice)throw Error('missing fragment gate');
            for(const z of MMO.ZONES.slice(0,-1))g.lyraFrags()[z.id]=true;
            g.storyOpenEndingChoice();
            box.querySelector('.lyra').click();
          }else box.querySelector('[data-end="'+id+'"]').click();
        }
        return {id,ch,gold};
      },{id,zone});
      try{
        await page.waitForFunction(id=>game._cineView===id&&document.querySelector('#cr-cine canvas')&&game.audio?.worldGain?.gain.value<.05,id,{timeout:21000});
      }catch(e){
        console.error(id,issues,await page.evaluate(()=>({zone:game.currentZone,endingTrace,voices,safe:game.cineSafe(),active:game._cineView,modal:game.isAnyModalOpen,lock:game.cutsceneActive,inWorld:game.isInWorld,lv:!!game._lv,epShot:game._epShot?.id,unlocked:game.chronState().u,ending:game.mmoState.endingChoice,near:game.monsters.filter(m=>!m.dead&&m.pos.distanceTo(game.player.pos)<25).map(m=>m.name)})));
        throw e;
      }
      await page.waitForTimeout(1350);
      if(process.env.CR_FULL_FILM!==id)await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!game._cineView&&!document.getElementById('cr-cine'),null,{timeout:65000});
      const r=await page.evaluate(({id,ch,gold})=>{
        const g=game,c=g.chronState(),before=g.player.gold;
        if(id==='anchor'){
          const later=document.querySelector('#cr-dp-inv[data-automatic] [data-a="close"]');
          if(!later||getComputedStyle(later).visibility!=='visible')throw Error('Dungeon invite lost during the ending');
          later.click();
        }
        g.chronClaim(ch);
        const dates=spans.filter(a=>a[2]===id);
        const first=dates[0]?.[0],end=dates.at(-1)?.[0];
        const stats=ar=>{const a=ar.map(f=>f[1]).sort((x,y)=>x-y);return [a[Math.floor(a.length*.95)],a.at(-1)].map(Math.round)};
        return {route:g.chronMovie(ch),slow:slow.slice(-4).map(([t,...info])=>[Math.round(t-recent-first),...info]),paid:c.c.filter(q=>q===ch).length,once:g.player.gold===before,gold:before-gold,stuck:!!(g.cutsceneActive||g._cineView||!g.isInWorld),sound:g.audio.worldGain.gain.value>.94,voices,
          entry:stats(dates.filter(f=>f[0]<first+1550)),play:stats(dates.filter(f=>f[0]>=first+1550)),exit:stats(spans.filter(f=>f[0]>end)),long:spans.filter(f=>f[1]>=80).map(f=>[Math.round(f[0]-first),Math.round(f[1])]).slice(-6)};
      },state);
      console.log(id,JSON.stringify(r));
      assert.equal(r.route,id);assert.equal(r.paid,1);assert.ok(r.once&&r.sound&&!r.stuck);
      assert.deepEqual(r.voices,[]);assert.deepEqual(issues,[]);
    }
    const replay=await page.evaluate(()=>{
      const g=game;
      g.openChronicles();
      const visible=Array.from(document.querySelectorAll('#chronicles-modal [data-ch]')).map(b=>[b.dataset.ch,b.disabled]);
      g.closeModals();
      return visible;
    });
    if(!ids.length){
      for(const ch of ['ch2','ch_badlands','ch_frost','ch3','ch_infernal','ch4','ch5'])assert.ok(replay.some(r=>r[0]===ch&&!r[1]));
    }
    if(process.env.CR_FAILURES){
      // A new save and a different boss. A missing rig must leave the
      // story clear and the unclaimed chapter available for replay.
      await page.route('**/npc_scholar.glb*',r=>r.abort());
      await page.evaluate(()=>{
        const g=game,st=g.mmoState;window.simZone='badlands';
        delete st.chapterWins.badlands;
        const c=g.chronState();c.c=c.c.filter(x=>x!=='ch_badlands');c.u=c.u.filter(x=>x!=='ch_badlands');
        const def=MMO.ZONES.find(z=>z.id==='badlands').boss;
        const mob={bossDef:def,name:def.name,isBoss:true,dead:true,hp:0,pos:g.player.pos.clone()};
        g.journeyVictory(mob);g.onBossDefeated(mob,false);
      });
      await page.waitForFunction(()=>voices.includes('badlands'),null,{timeout:20000});
      const state=await page.evaluate(()=>[!!game.mmoState.chapterWins.badlands,game.chronUnlocked('ch_badlands'),game.chronState().c.includes('ch_badlands'),!!(game.cutsceneActive||game._cineView)]);
      assert.deepEqual(state,[true,true,false,false]);
      console.log('PASS missing-rig fallback');
    }
    console.log('PASS',cls);
  }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
