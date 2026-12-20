// The film can be removed without changing the Cove, quest or ink chapter saves.
(function(){
  'use strict';
  const C=window.CR_CINE;
  if(!C || typeof ChronoRiftCoOpGame==='undefined')return;
  const G=ChronoRiftCoOpGame.prototype;
  const Q=new URLSearchParams(location.search);
  const log=(event,value)=>window.CR_CINE_EVENT?.(event,value);
  const preview=['sprev','story_prev','mq','ww'].some(k=>Q.has(k));
  const intro='last_time';

  // Run only under the existing beach loading veil. Its promise is never
  // awaited by the game. The image is an in-engine Rift frame, no extra GL.
  const fresh=G.acctEnterFreshInPlace;
  if(fresh)G.acctEnterFreshInPlace=function(c){
    this._cineNew=!!(c&&!c.prologue&&!String(c.id).startsWith('prev_')&&!preview&&Q.get('cove')!=='0');
    return fresh.apply(this,arguments);
  };
  G.cineColdOpen=function(){
    // The portal picker auto-enters via CR_PICKED. Web guests use
    // acctEnterFreshInPlace. Both routes reach the same Cove veil.
    const picked=!!(window.CR_PICKED && window.CR_PICK_CLS && !preview && !this._coldChecked);
    if((!this._cineNew&&!picked)||!C.has(intro))return;
    this._coldChecked=true;
    this._cineNew=false;
    let arm=Q.get('cold');
    try{
      if(!arm && localStorage.getItem('cr_memory_first'))return;
      arm=arm|| (Math.random()<.5?'on':'off');
      if(!Q.has('cold'))localStorage.setItem('cr_memory_first',arm);
    }catch{arm=arm||'off';}
    log('cold',arm==='on'?2:1);
    if(arm!=='on')return;
    const box=document.createElement('div');
    box.id='cr-cold';
    box.style.cssText='position:fixed;inset:0;overflow:hidden;background:#030409;z-index:2147483000;color:#f6e9ce';
    box.innerHTML='<img alt="" style="width:100%;height:100%;object-fit:cover" src="assets/cine/pilot/rift.webp"><i style="position:absolute;inset:0;background:white;opacity:0"></i><div style="position:absolute;bottom:13%;width:100%;text-align:center;font:italic 24px Georgia,serif;text-shadow:0 2px 5px black">…Who are you?</div><button style="position:absolute;right:3vw;top:4vh;padding:10px 18px;background:#080916bb;color:#ffeac6;border:1px solid #ae9059;letter-spacing:.18em">SKIP</button>';
    document.body.appendChild(box);
    const [img,flash,sub,btn]=box.children;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    img.animate([{opacity:0},{opacity:1,offset:.22},{opacity:.35,transform:reduced?'none':'scale(1.14)'}],{duration:6600,fill:'both'});
    if(!reduced)flash.animate([{opacity:0},{opacity:.58,offset:.24},{opacity:0}],{duration:730,delay:950});
    sub.animate([{opacity:0},{opacity:1,offset:.21},{opacity:1,offset:.8},{opacity:0}],{duration:4500,delay:1050,fill:'both'});
    const voice=new Audio('assets/cine/pilot/cp_lyra_who.mp3');
    const speak=setTimeout(()=>{
      if(this.audio?.masterGain && this.audio.ctx?.state==='running'){
        try{
          const node=this.audio.ctx.createMediaElementSource(voice);
          node.connect(this.audio.masterGain);voice.play().catch(()=>{});
        }catch{}
      }
    },1050);
    const key=e=>{if(e.key==='Escape'){e.stopImmediatePropagation();stop();}};
    const stop=()=>{
      clearTimeout(timer);clearTimeout(speak);
      window.removeEventListener('keydown',key,true);voice.pause();box.remove();
    };
    const timer=setTimeout(stop,6600);
    btn.onclick=stop;window.addEventListener('keydown',key,true);
    return stop;
  };

  // Protect only the local viewer. A room host must still simulate other players.
  const hurt=G.damagePlayer;
  G.damagePlayer=function(){if(!this._cineView)return hurt.apply(this,arguments);};
  const skip=G.skipCutscene;
  G.skipCutscene=function(){if(!this._cineView)return skip?.apply(this,arguments);};
  const state=G.buildPlayerStatePayload;
  if(state)G.buildPlayerStatePayload=function(){
    const p=state.apply(this,arguments);
    if(p&&this._cineView)p.memory=true;
    return p;
  };
  const remote=G.handleRemotePlayerState;
  if(remote)G.handleRemotePlayerState=function(p){
    const result=remote.apply(this,arguments);
    const peer=this.remotePeers?.get(p?.id);
    if(peer&&!!peer._cineView!==!!p.memory){
      peer._cineView=!!p.memory;
      this.drawPeerNameplateCanvas?.(peer.nameplateSprite,p.memory?'Watching a memory':peer.name);
    }
    return result;
  };

  G.cineSafe=function(finale=false){
    const p=this.player;
    if(!p||p.dead||p.hp<=0||this._lv||this._cineView||C.running||this.cutsceneActive||
       this.isAnyModalOpen||this._dp||this._cvS||(this._epShot&&!(finale&&(this._mq?.finale||this._ww?.finale)))||this._ink)return false;
    const safeZone=this.isInTownSafeZone?.(p.pos);
    return !(this.monsters||[]).some(m=>{
      if(m.dead||m.hp<=0||!m.pos)return false;
      const d=Math.hypot(p.pos.x-m.pos.x,p.pos.z-m.pos.z);
      if(m.isBoss)return d<24;
      if(m.aggroTimer>0||m.windupTimer>0||m.attackAnimTimer>0)return d<22;
      return !safeZone&&d<15.5;
    });
  };
  G.watchMemory=async function(id,replay=false){
    if(!C.has(id)||!this.cineSafe(!replay))return;
    const p=this.player,st=this.mmoState,def=C.get(id);
    const field=id==='those_before'?'_ww':'_mq', owner=this[field],zone=this.currentZone;
    const valid=()=>this.player===p&&this.mmoState===st&&!p.dead&&this.currentZone===zone&&
      (replay||this[field]===owner);
    const old=this.cutsceneActive;
    let h;
    try{
      this.stopAutoRun?.();this.mouseDownLeft=false;
      if(this.keys)for(const k of Object.keys(this.keys))this.keys[k]=false;
      this._cineView=id;this.cutsceneActive=true;
      this.broadcastPlayerState?.();
      if(!replay&&id===intro)log('film',1);
      h=await C.play(id,{cls:p.classId,game:this,replay,valid});
      if(!h||!valid())return;
      if(!replay&&id===intro){
        log('seconds',Math.round(h.elapsed));
        log('film',h.failed?2:h.skipped?3:4);
      }
      if(!h.failed){
        this.chronClaim?.(def.chapter);
        if(!replay)def.onEnd?.(this,h);
      }
      return h;
    }catch(e){console.warn('[cine] memory unavailable',e);}
    finally{
      this._cineView=null;
      if(this.player===p)this.cutsceneActive=old;
      h?.release();
      this.broadcastPlayerState?.();
    }
  };
  G.mqRemember=async function(E){
    if(!C.has(intro)||!this.chronState)return;
    const ch=this.chronState();
    if(ch.u.includes(intro))return;
    ch.u.push(intro);ch.n=1;
    this.mqSave();this.chronDot?.();
    if(!this.cineSafe(true)||this.currentZone!=='meadows')return;
    return this.watchMemory(intro);
  };
})();