// Run after node tools/build_offline.js --crazygames --preview.
// Each execution uses a throwaway profile, isolated room and local bundle.
// Node tools/cine_pilot/test_flow.cjs [skip|end|off|fail] [ranger|...] [last_time|those_before]
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const [mode='skip',cls='ranger',film='last_time']=process.argv.slice(2);
assert.ok(['last_time','those_before'].includes(film));
const vault=film==='those_before',chapter=vault?'ch_whisper':'last_time';
assert.ok(['skip','end','off','fail'].includes(mode));
assert.ok(['vanguard','arcanist','ranger','berserker'].includes(cls));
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
    // The film rig can fall back to the original. This case simulates both missing.
    if(mode==='fail')await page.route(/\/npc_ranger(?:_faces)?\.glb(?:\?|$)/,r=>r.abort());
    // Exercise real quest callbacks without playing through combat.
    await page.evaluate(async vault=>{
      const g=game;await g.cvStreamTown?.();
      g.coveLeave();g._cvS=null;g.cutsceneActive=false;g.player._cvWake=null;g.player.dead=false;
      if(vault){
        g.player.level=12;
        g.mmoState.opening={stage:7,mq:{s:'done',watch:{s:'done'}}};
        g.mmoState.ww={s:'grim'};g.mmoState.storyChoices={note:'hide'};
        g._ww={init:true};g._mq=null;
        g.currentZone='whisperwood';
        const v=g.wwSites().vault;
        g.player.pos.copy(v);g.player.pos.z+=4;g.player.pos.y=g.terrainVisualHeight(v.x,v.z+4);g.player.hp=g.player.maxHp;
        const road=g.wwRoadAhead;
        g.wwRoadAhead=function(at){road.call(this,at);window.wwRoad=!!this._ww.shot;};
        g.wwGrim(true);
        return;
      }
      g.mmoState.opening={stage:7,mq:{s:'ring'}};g.currentZone='meadows';g._mq={init:true};g._mqZoneT=0;
      g.player.pos.copy(g.mqSites().ring);g.player.pos.z+=4;g.player.pos.y=0;g.player.hp=g.player.maxHp;
      g.mqRing(true);
    },vault);
    await page.waitForFunction(v=>v?!game._ww.shot&&game._ww.grim?.stunTimer<=0:!game._mq.shot&&game._mq.ring?.boss?.stunTimer<=0,vault,{timeout:32000});
    await page.waitForTimeout(2000);
    await page.evaluate(v=>{
      const g=game,m=v?g._ww.grim:g._mq.ring.boss;
      window.gaps={};window.hitches=[];window.phase='death';window.voices=[];
      const old=window.CR_OP_UI.voiced;
      window.CR_OP_UI.voiced=function(g,key,...args){voices.push(key);return old.call(this,g,key,...args);};
      requestAnimationFrame(now=>{
        let last=now,entered;
        function frame(t){
          if(g._cineView&&!entered){entered=t;phase='start';}
          if(entered&&phase==='start'&&t-entered>1500)phase='film';
          if(entered&&!g._cineView)phase='return';
          if(v?window.wwRoad:g._mq?.road)phase='road';
          (gaps[phase]??=[]).push(t-last);
          if(t-last>40)hitches.push([phase,Math.round(t-now),Math.round(t-last),voices.at(-1)]);
          last=t;
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        g.player.hp=g.player.maxHp;m.dead=true;m.hp=0;g.onMobDied(m);
      });
    },vault);
    const play=mode==='end'||mode==='skip';
    if(play){
      try{await page.waitForSelector('#cr-cine canvas',{timeout:26000});}
      catch(e){
        console.error(issues.slice(0,2),downloads.slice(-5),await page.evaluate(()=>({
          zone:game.currentZone,player:game.player.hp,phase:game.mmoState.ww?.s,voices:window.voices,
          safe:game.cineSafe(true),active:game._cineView,modal:game.isAnyModalOpen,
          cinematic:game.cutsceneActive,shot:game._epShot,
          nearby:game.monsters.filter(m=>m.hp>0&&!m.dead&&m.pos.distanceTo(game.player.pos)<25).map(m=>[m.name,Math.round(m.pos.distanceTo(game.player.pos))])
        })));
        throw e;
      }
      assert.equal(await page.evaluate(()=>game._cineView),film);
      await page.waitForTimeout(4100);
      // Catch a fall-back to Vanguard in the bundled version as well.
      const lines=downloads.map(x=>x.split('?')[0]).filter(x=>/_(win|forget)\.mp3$/.test(x));
      if(vault)assert.ok(downloads.includes('moonwell/'+cls+'.mp3'));
      else assert.deepEqual([...new Set(lines)].sort(),['pilot/cp_'+cls+'_forget.mp3','pilot/cp_'+cls+'_win.mp3']);
      assert.ok(await page.evaluate(()=>!!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#cr-cine')),'Film is hidden under the game');
      assert.ok(await page.evaluate(()=>game.audio?.worldGain?.gain.value<.05),'World audio still playing');
      if(mode==='skip')await page.keyboard.press('Escape');
    }
    await page.waitForFunction(v=>v?window.wwRoad:!!game._mq?.road,vault,{timeout:109000});
    await page.waitForTimeout(1600);
    const result=await page.evaluate(({vault,chapter})=>{
      const c=game.chronState();
      const frames=Object.fromEntries(Object.entries(gaps).map(([phase,list])=>{
        list.sort((a,b)=>a-b);
        return [phase,[Math.round(list[Math.floor(.95*list.length)]),Math.round(list.at(-1))]];
      }));
      return {hitches,restored:game.audio.ctx?.state==="running"&&game.audio.worldGain?.gain.value>.95,note:game.mmoState.storyChoices?.note,stage:vault?game.mmoState.ww.s:game.mmoState.opening.mq.s,locked:!!(game.cutsceneActive||game._cineView||document.querySelector('#cr-cine')),
        unlocked:c.u.includes(chapter),paid:c.c.filter(x=>x===chapter).length,voices,frames};
    },{vault,chapter});
    console.log(mode,cls,'frame times [p95, max] in ms',JSON.stringify(result));
    assert.deepEqual(issues,[]);
    assert.equal(result.locked,false);
    assert.equal(result.restored,true);
    assert.equal(result.stage,'done');
    assert.equal(result.unlocked,vault||mode!=='off');
    assert.equal(result.paid,play?1:0);
    if(vault){
      assert.equal(result.note,'hide');
      assert.equal(result.voices.includes('ww_lyra_cloak'),!play);
      assert.ok(result.voices.includes('ww_lyra_moss'));
    }else assert.equal(result.voices.includes('mw_tears'),mode==='end');
  }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
