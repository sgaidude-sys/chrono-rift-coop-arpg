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
