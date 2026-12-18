// Run from the project root with node tools/test_meadow_watch.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm=require('node:vm');
class Game {openingState(){return this.mmoState.opening}}
class V {constructor(x,y,z){Object.assign(this,{x,y,z})} clone(){return new V(this.x,this.y,this.z)}}
const context=vm.createContext({ChronoRiftCoOpGame:Game,window:{},document:{body:{classList:{contains:()=>false}},getElementById:()=>null,createElement:()=>({})},location:{search:''},THREE:{Vector3:V},setTimeout:()=>0,performance,URLSearchParams});
for(const name of ['meadows','whisperwood','resume']) vm.runInContext(fs.readFileSync('public/assets/js/mmo_'+name+'.js','utf8'),context);
function setup(ww,save={s:'done'}){
 const g=new Game();
 g.mmoState={opening:{stage:7,mq:save},ww,waypoints:new Set(['town'])};
 g.waypoints=[{id:'wp_meadows',name:'Meadow Watch'}];
 const gate=new V(50,0,450), post=new V(60,0,495), path=[gate,post];
 g._mq={road:{post,gate,path,perStep:1,dust:{geometry:{setDrawRange(){}},traverse(){}}}};
 g.player={pos:gate.clone(),level:6}; g.monsters=[]; g.xp=0; g.currentZone='meadows';
 g.mqMob=(id,def,x,z)=>{const mob={id,hp:1,pos:new V(x,0,z)};g.monsters.push(mob);return mob};
 g.mqGlow=()=>g._mq.glow=[{position:new V(0,0,0)}];
 g.gainXP=n=>g.xp+=n;g.saveMMOState=()=>{g.save=JSON.stringify(g.mmoState.opening.mq)};
 return g;
}
for (const s of ['hounds','oak','webs','well','matri','grim','fight','done']) {
 let g=setup({s});assert.equal(g.mqWatchPending(),false);assert.equal(g.wwState()?.s,s==='done'?undefined:s);
}
assert.equal(setup({s:'skip'}).mqWatchPending(),true);
const interrupted=setup();
interrupted.isAnyModalOpen=true;
interrupted.mqRoadGuide();
assert.equal(interrupted.monsters.length,0);
interrupted.isAnyModalOpen=false;
interrupted.mqRoadGuide();
assert.equal(interrupted.monsters.length,2);
const direct=setup();
direct.player.pos=direct._mq.road.post.clone();
direct.mqRoadGuide();
assert.equal(direct.monsters.length,2,'entering from a waypoint triggers the guards');
const stale=setup(null,{s:'done',watch:'ambush',guardKills:2});
stale.mqRoadGuide();
assert.equal(stale.openingState().mq.watch,'journal');
let meet=setup({s:'meet'});assert.equal(meet.mqWatchPending(),true);assert.equal(meet.wwState(),null);
let g=setup();g.mqRoadGuide();g.mqRoadGuide();assert.equal(g.monsters.length,2);
let mob=g.monsters[0];mob.dead=true;g.onMobDied(mob);g.onMobDied(mob);g.onMobDied({fromNetwork:true,_watchGuard:true});assert.equal(JSON.parse(g.save).guardKills,1);
g=setup(undefined,JSON.parse(g.save));g.mqRoadGuide();assert.equal(g.monsters.length,1);
g.monsters=[];g.mqRoadGuide();assert.equal(g.monsters.length,1);assert.equal(g.openingState().mq.guardKills,1);
mob=g.monsters[0];mob.dead=true;g.onMobDied(mob);assert.equal(JSON.parse(g.save).watch,'journal');
g=setup({s:'meet'},JSON.parse(g.save));g.mqRoadGuide();assert.equal(g.monsters.length,0);
const road=g._mq.road;g._watchDesk={x:road.post.x+11,z:road.post.z};
g.player.pos=road.post.clone();g.mqRoadGuide();
assert.equal(g.xp,0,'entering the center should not skip the book');
assert.equal(road.target.x,g._watchDesk.x);
g.player.pos=road.book.clone();g.mqRoadGuide();g.mqWatchFinale(road);
assert.equal(g.mmoState.resumeWp,'wp_meadows');
assert.ok(g.mmoState.waypoints.has('wp_meadows'));
assert.equal(g.wwState().s,'meet');assert.equal(g.xp,450);assert.equal(g.mqWatchPending(),false);assert.equal(g._mq.road,null);assert.equal(JSON.parse(g.save).watch,'done');
console.log('PASS forest saves, reload at 1/2, replacement after despawn, duplicate and network kills, journal reload and one-time completion');

const manifest=JSON.parse(fs.readFileSync('public/assets/audio/voice/manifest.json'));
const story=fs.readFileSync('public/assets/js/mmo_meadows.js','utf8');
for(const key of ['mq_lyra_after','mw_road','mw_trail','mw_guard','mw_gate','mw_ledger','mw_sylwen']){
 const clip=manifest[key];
 assert.ok(clip && clip.dur>1 && clip.dur<12 && fs.existsSync('public/'+clip.file),key);
 assert.ok(story.includes(clip.text),'caption should match '+key);
}
console.log('PASS Meadow Watch waypoint entry, desk guidance and voice assets');
