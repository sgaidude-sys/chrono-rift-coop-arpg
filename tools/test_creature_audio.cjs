// Exercise the combat preview's voice gate with the live audio mixin.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
let now = 1000;
class Engine {}
class Game {
  constructor() { this.audio = new Engine(); }
  handleMonsterDeath(mob) { mob.dead = true; }
}
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/assets/js/mmo_audio.js'), 'utf8'), {
  ChronoAudioEngine: Engine, ChronoRiftCoOpGame: Game, window: { MMO: {} }, performance: { now: () => now }
});
const imp = () => ({ typeKey: 'inferno_imp', pos: { x: 0, z: 0 } });
for (const preview of [false, true]) {
  const game = new Game(), calls = [], first = imp();
  if (preview) game.audio._combatMix = {};
  game.audio.playClipAt = key => calls.push(key);
  game.audio.playMonsterDeath = () => {};
  game.mobVoice(first, 'hurt');
  now += 42;
  game.handleMonsterDeath(first);
  for (let i = 0; i < 10; i++) game.handleMonsterDeath(imp());
  const expected = ['cr_demon_hurt_0'];
  if (preview) expected.push('cr_demon_death_0');
  assert.deepEqual(calls, expected);
  now += 220;
  game.handleMonsterDeath(imp());
  assert.deepEqual(calls, [...expected, 'cr_demon_death_0']);
}

async function checkCap() {
  const a = new Engine(), sources = [];
  a._combatMix = {};
  a.hasVoice = () => true;
  a._spatialOut = () => ({});
  a.loadBuffer = () => Promise.resolve({});
  a.ctx = { currentTime: 1, createBufferSource: () => ({
    playbackRate: {}, connect() {}, start() { sources.push(this); }
  }) };
  const request = () => a.playClipAt('cr_demon_death_0', null);
  for (let i = 0; i < 5; i++) request();
  await Promise.resolve();
  assert.equal(sources.length, 3);
  sources[0].onended();
  request();
  a.muted = true;
  await Promise.resolve();
  assert.equal(sources.length, 3);
  assert.equal(a._clipActive, 2);
  console.log('PASS default and preview death priority, pack cooldown, concurrent decode cap and mute');
}
checkCap().catch(err => { console.error(err); process.exitCode = 1; });
