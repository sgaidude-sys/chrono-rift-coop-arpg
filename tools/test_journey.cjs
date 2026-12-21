// Run with node tools/test_journey.cjs. Exercise real quest definitions without WebGL or a save file.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const MMO = require('../public/assets/js/mmo_data.js');
const voices = require('../public/assets/audio/voice/manifest.json');
class Game {}
const context = vm.createContext({
  window: { MMO, addEventListener() {} }, MMO, ChronoRiftCoOpGame:Game,
  THREE:{}, document:{ createElement:()=>({}), head:{ appendChild() {} } },
  location:{search:''}, console, URLSearchParams, setTimeout(){}, setInterval(){}
});
for (const id of ['rpg','storylive','lyrasig','journey']) {
  const file = 'public/assets/js/mmo_'+id+'.js';
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
}
function hero(level = 50) {
  const g = new Game();
  Object.assign(g, {
    player:{level,gold:0,shards:0}, loadMMOState(){},injectRpgHud(){},
    updateHUDAndMinimap(){},saveMMOState(){},updateStoryTrackerUI(){},journeyVoice(){},storySetDome(){},
    lyraSigRender(){},dpCheckpoint:()=>1, storySpeak(){},wwHoldsSite:q=>q.zone==='whisperwood' && q.site===0,
  });
  g.initMMORpg();
  g.mmoState.opening = {stage:7,mq:{s:'done',watch:'done'}};
  g.mmoState.ww = {s:'done'};
  g.journeyLoad();
  return g;
}
// Story spawns, natural respawns and co-op camp reconstruction must all
// agree on combat data. Display names must never change contract IDs.
const world=fs.readFileSync('public/assets/js/mmo_world.js','utf8');
const camps=vm.runInNewContext('({'+world.slice(world.indexOf('spawnCampMob(c, slotIdx, gen) {'),world.indexOf('addDisplayName(type) {'))+'})',{
  M:MMO,W:MMO.WORLD,mulberry32:()=>()=>.5,dist2:()=>0
});
function reconstruct(zone,save,kind='boss'){
  const camp={zone:0,id:0,x:0,z:0,count:1,kind,boss:zone.boss};
  const state={slots:[{}]};
  const peer={...camps,mmoState:save,player:{pos:{x:0,z:0}},monsters:[],remotePeers:new Set([1]),
    worldGen:{zones:[zone],camps:[camp]},getCampState:()=>state,createWorldMob:(id,spec)=>({id,...spec})};
  return peer.getMobById('c0s0g3');
}
const aliasNames=new Set();
for(const [i,zone] of MMO.ZONES.entries()){
  const story=zone.boss;
  const h=hero();
  const quest=h.questDefs.find(q=>q.zone===zone.id&&q.kind==='boss');
  const first=MMO.fieldBoss(zone,h.mmoState);
  assert.equal(first.name,quest.fieldTarget);
  assert.equal(story.name,quest.target);
  if(i<2){
    assert.notEqual(first.name,story.name);
    assert.ok(quest.text.includes(first.name)&&quest.text.includes(story.name.split(' ').pop()));
    h.episodeCredit(zone.id,'boss',story.name);
    const ep=i===0?h.mmoState.opening.mq:h.mmoState.ww;
    assert.ok(ep.credit[quest.id]);
    assert.ok(h.journeyBoard(zone.id).includes(first.name));
  }else{
    assert.equal(first,story);
    h.journeyVictory({bossDef:story});
  }
  const restored=JSON.parse(JSON.stringify(h.mmoState));
  const repeat=MMO.fieldBoss(zone,restored);
  assert.notEqual(repeat.name,story.name);
  assert.equal(repeat.model,story.model);
  assert.equal(repeat.type,story.type);
  assert.equal(repeat.phases,story.phases);
  assert.equal(repeat.storyName,story.name);
  assert.equal(repeat.voice,null);
  assert.equal(MMO.fieldBoss(zone,{}).name,first.name);
  const freshPeer=reconstruct(zone,{}), veteranPeer=reconstruct(zone,restored);
  assert.equal(freshPeer.name,first.name);
  assert.equal(veteranPeer.name,repeat.name);
  assert.equal(veteranPeer.id,freshPeer.id);
  assert.equal(veteranPeer.type,freshPeer.type);
  assert.equal(reconstruct(zone,restored,'worldboss').bossDef,story);
  aliasNames.add(repeat.name);
  const mob={name:repeat.name,bossDef:repeat,isBoss:true};
  h.mmoState.quests[quest.id]={s:'active',n:0};
  let hits=0;
  h.advanceQuest=q=>{assert.equal(q.id,quest.id);hits++;h.mmoState.quests[q.id].s='ready';};
  h.questOnKill(mob);h.questOnKill(mob);
  assert.equal(hits,1);
  h.journeyVictory(mob);
  assert.equal(mob._chapterCleared,undefined);
  assert.equal(zone.boss.name,quest.target);
}
assert.equal(aliasNames.size,8);
console.log('PASS distinct field identities, story credit, hero-local rematches and duplicate kills in all eight regions');
const g = hero();
assert.equal(g.questDefs.length,103);
for (const q of g.questDefs) {
  const ep = context.window.CR_STORY_DATA[q.zone];
  const entry = q.kind === 'travel' ? ep.travel : ep.quests[Number(q.id.split('_')[1])-1].slice(1);
  assert.equal(q.title,entry[0],q.id);
  assert.equal(q.text,entry[1],q.id);
  if(q.kind==='collect') assert.ok(MMO.ZONES.find(z=>z.id===q.zone).mobs.some(m=>m.type===q.target));
}
const early = hero(6);
early.mmoState.ww.s = 'meet';
assert.equal(early.journeyPlan().id,'story:forest');
early.mmoState.ww.s = 'oak';
assert.equal(early.journeyPlan().id,'whisperwood_1');
early.player.level=8;
assert.equal(early.journeyPlan().id,'story:forest');
const st=g.mmoState;
for (const z of MMO.ZONES.slice(2)) {
  const clip = voices['arc_'+z.id];
  if(z.id!=='citadel') {
    assert.equal(clip.text,context.window.CR_STORY_DATA[z.id].bossLine);
    assert.ok(fs.existsSync('public/'+clip.file));
  }
  for(let i=0;i<9;i++) {
    const q=g.questById[g.journeyPlan().id];
    assert.equal(q.zone,z.id);
    assert.equal(q.tier,Math.floor(i/2));
    assert.equal(g.questStatus(q),'available');
    st.quests[q.id]={s:'active',n:0};
    assert.equal(g.journeyPlan().id,q.id);
    if(q.kind==='boss') g.journeyVictory({bossDef:z.boss});
    st.quests[q.id].s='ready';
    if(z.id!=='citadel'||q.kind!=='boss')assert.equal(g.journeyPlan().id,q.id);
    st.quests[q.id].s='done';
  }
  assert.ok(st.chapterWins[z.id]);
}
assert.equal(g.journeyPlan().action,'Choose');
for (const pick of ['anchor','shatter','revive']) {
  const game=hero();
  game.mmoState=JSON.parse(JSON.stringify(st));
  delete game.mmoState.chapterWins;
  delete game.mmoState.endingPending;
  game.journeyLoad();
  game.storyApplyEnding('invalid');
  game.lyraRevive(true);
  assert.equal(game.journeyPlan().action,'Choose');
  game.mmoState.lyraFrags=Object.fromEntries(MMO.ZONES.slice(0,7).map(z=>[z.id,true]));
  if (pick==='revive') game.lyraRevive(true);
  else game.storyApplyEnding(pick);
  game.journeyVictory({bossDef:MMO.ZONES.at(-1).boss});
  game.lyraRevive(true);
  game.storyApplyEnding('anchor');
  assert.equal(game.mmoState.endingChoice,pick);
  assert.equal(game.player.gold,250);
  assert.equal(game.player.shards,15);
  assert.equal(game.journeyPlan().action,'Enter');
  game.player.level=49;
  assert.notEqual(game.journeyPlan().action,'Enter');
  game._dp={};
  assert.equal(game.journeyPlan(),null);
}
console.log('PASS 103 contracts, Whisperwood level gates, six regions, legacy saves, three single-award endings and level-50 handoff');

// Check lost-signal dialogue and quick returns through waypoints.
{
  const g=hero(), lines=[], notices=[], tasks=[];
  g.storySpeak=(_,line,o)=>lines.push([line,o.who]);
  for (const note of ['hide','confront']) {
    g.mmoState.storyChoices={note};
    g.storyDiscovery({zone:'catacombs',site:1});
  }
  assert.notEqual(lines[0][0],lines[1][0]);
  for (const [text] of lines) assert.match(text,/LADY SERAPH/);
  Game.prototype.journeyVoice.call(g,'infernal','test');
  assert.match(lines.at(-1)[1],/recording/);
  const old=context.setTimeout;
  context.setTimeout=fn=>tasks.push(fn);
  g.showLootToast=t=>notices.push(t);
  g.isInWorld=true;
  g.lyraSigAdvance(g.currentZone='infernal');
  assert.equal(g.lyraSigValue(),0);
  g.currentZone='meadows';
  assert.equal(g.storyLyraIntegrity(),0);
  assert.equal(g.storyLyraIntegrity('meadows'),1);
  let passes=0;
  const root={id:1,traverse(){passes++;}};
  g.storyEnsureUI=()=>{};
  g._slState={};
  for(let i=0;i<60;i++)g.storyApplyLyraDecay({meshRoot:root},0);
  assert.equal(passes,1);
  g.storyApplyLyraDecay({meshRoot:{...root,id:2}},0);
  assert.equal(passes,2);
  g.lyraSigAdvance(g.currentZone='citadel');
  tasks.forEach(fn=>fn());
  context.setTimeout=old;
  assert.equal(notices.length,1);
  assert.match(notices[0],/echo/);
  assert.match(lines.at(-1)[1],/echo/);
}
console.log('PASS tomb discovery branches, relic recording, stale signal and Citadel echo');

// Old Snowbeard's return route cuts between two clumps of trees. Tiny
// approach changes used to strand the hero in an isolated grid cell.
{
  const file = 'public/assets/js/mmo_autopath.js';
  context.performance = performance;
  vm.runInContext(fs.readFileSync(file,'utf8'), context, {filename:file});
  const g = hero(32);
  g.worldGen = require('../public/assets/js/world_core.js').sharedWorld();
  const [x, z] = g.worldGen.zoneById.frostpeak.outpost;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    g.player.pos = {x:1450 + i/10, z:-1531 + j/10};
    g.crPathReset();
    assert.ok(g.crPathNext(x-3, z+2, .05, true), JSON.stringify(g.player.pos));
  }
}
console.log('PASS 121 Frostpeak path starts near the Old Snowbeard return route');
