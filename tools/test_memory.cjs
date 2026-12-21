// Exercise the player/quest boundary without a renderer, account or network.
const {readFileSync}=require('node:fs');
const vm=require('node:vm'), assert=require('node:assert/strict');
const id='last_time';
class Game {
  constructor(){
    this.player={classId:'vanguard',pos:{x:1,z:2},hp:100,gold:0};
    this._mq={finale:true};
    this.mmoState={opening:{mq:{s:'done'}}};
    this.currentZone='meadows';
    this.remotePeers=new Map();
    this.sent=[];
    this.cutsceneActive=false;
  }
  damagePlayer(v){this.player.hp-=v;}
  buildPlayerStatePayload(){return {id:1};}
  broadcastPlayerState(){this.sent.push(this.buildPlayerStatePayload());}
  handleRemotePlayerState(p){if(!this.remotePeers.has(p.id))this.remotePeers.set(p.id,{name:'Partner'});}
  drawPeerNameplateCanvas(_,label){this.label=label;}
  chronDot(){}
  mqSave(){}
}
let plays=0,releases=0,failed=false;
const C={
  has:x=>x===id||x==='those_before',
  forChapter:x=>x===id?id:x==='ch_whisper'?'those_before':undefined,
  get:x=>({chapter:x==='those_before'?'ch_whisper':id}),
  async play(key,{game,cls}){
    assert.equal(cls,game.player.classId);
    assert.equal(key,game.mmoState.ww?'those_before':id);
    assert.ok(game.cutsceneActive);
    assert.equal(game.buildPlayerStatePayload().memory,true);
    game.damagePlayer(10);
    plays++;
    return {failed,skipped:!failed,elapsed:5,release(){releases++;}};
  }
};
const ctx={CR_CINE:C,ChronoRiftCoOpGame:Game,location:{search:'?notrack&here=0&room=TEST-COVE'},console,performance,URLSearchParams,document:{getElementById(){return null}}};
ctx.window=ctx;
for(const file of ['mmo_inkcine','mmo_cine_pilot'])vm.runInNewContext(readFileSync('public/assets/js/'+file+'.js','utf8'),ctx);
Game.prototype.chronDot=()=>{};
(async()=>{
  const a=new Game(),peer=new Game();
  a.player.classId='arcanist';
  a._epShot={};
  assert.ok(!a.cineSafe()&&a.cineSafe(true));
  await a.mqRemember(a._mq);
  assert.equal(a.player.gold,50);
  assert.equal(a.player.hp,100);
  assert.equal(a.cutsceneActive,false);
  assert.equal(a.sent.length,2);
  peer.handleRemotePlayerState(a.sent[0]);
  assert.equal(peer.label,'Watching a memory');
  assert.ok(peer.remotePeers.get(1)._cineView);
  peer.handleRemotePlayerState(a.sent[1]);
  assert.equal(peer.label,'Partner');
  assert.ok(!peer.remotePeers.get(1)._cineView);
  a.damagePlayer(5); assert.equal(a.player.hp,95);
  await a.mqRemember(a._mq);
  assert.equal(plays,1);
  a._epShot=null;
  await a.playCutscene(id,true);
  assert.equal(plays,2);
  assert.equal(a.player.gold,50);
  const b=new Game();
  b.player.classId='ranger';
  b.monsters=[{pos:{x:1,z:7},hp:30,windupTimer:1}];
  await b.mqRemember(b._mq);
  assert.equal(plays,2);
  assert.ok(b.chronUnlocked(id));
  b.monsters=[];
  failed=true;
  await b.playCutscene(id,true);
  assert.equal(b.player.gold,0);
  failed=false;
  await b.playCutscene(id,true);
  assert.equal(b.player.gold,50);
  assert.equal(b.mmoState.opening.mq.s,'done');
  const old=new Game();
  old._mq=null;
  assert.ok(old.chronUnlocked(id));
  assert.equal(plays,4);
  const v=new Game();
  v.currentZone='whisperwood';
  v.player.classId='berserker';
  v._mq=null;v._ww={finale:true};v._epShot=true;
  v.mmoState.ww={s:'fight'};
  assert.equal(v.chronMovie('ch_whisper'),undefined);
  v.mmoState.ww.s='done';
  assert.equal(v.chronMovie('ch_whisper'),'those_before');
  assert.ok(v.chronUnlocked('ch_whisper'));
  assert.ok(v.cineSafe(true)&&!v.cineSafe());
  v.monsters=[{pos:{x:1,z:3},hp:30}];
  await v.watchMemory('those_before');
  assert.equal(plays,4);
  v.monsters=[];failed=true;
  await v.watchMemory('those_before');
  assert.equal(v.player.gold,0);
  failed=false;v._epShot=false;v._ww.finale=false;
  await v.playCutscene('ch_whisper',true);
  await v.playCutscene('ch_whisper',true);
  assert.equal(v.player.gold,50);
  assert.equal(v.mmoState.ww.s,'done');
  assert.equal(plays,7);
  assert.equal(v.cutsceneActive,false);
  assert.equal(v.player.hp,100);
  assert.equal(releases,plays);
  console.log('PASS selected class, camera ownership, combat deferral, co-op status, damage lock, old saves, skip, retry and one-time rewards');
})().catch(e=>{console.error(e);process.exitCode=1;});
