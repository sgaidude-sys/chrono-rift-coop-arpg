// Run with node tools/test_combat_presentation.cjs. Exercise the live mixins
// without touching a real save slot or starting WebGL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '../public/assets/js/mmo_' + name + '.js'), 'utf8');
const writes = [];
let now = 1000;
class Game {
  useSkill(pack) {
    for(const mob of pack)this.handleMonsterDeath(mob);
    return pack.length;
  }
  mmoKey(cls) { return 'hero-' + cls; }
  handleMonsterDeath(mob) {
    if (mob.dead) return;
    mob.dead = true;
    this.player.xp += 10;
    this.saveMMOState();
    assert.equal(this.player.xp, this.mmoState.xp);
    if (mob.child) this.handleMonsterDeath(mob.child);
    mob.onQuest?.();
    this.player.gold += 3;
    this.mmoState.kills++;
    this.saveMMOState();
    return 'awarded';
  }
}
const ctx = vm.createContext({
  ChronoRiftCoOpGame: Game, performance: {now: () => now},
  localStorage: {setItem: (key, value) => {
    assert.equal(key, 'hero-ranger');
    writes.push(JSON.parse(value));
  }}
});
function mixin(name, first, next) {
  const src = source(name), a = src.indexOf(first), b = src.indexOf(next, a);
  assert.ok(a >= 0 && b > a, name);
  Object.assign(Game.prototype, vm.runInContext('({' + src.slice(a,b) + '})', ctx));
}
mixin('rpg', 'saveMMOState(flush', 'loadMMOState(classId)');
vm.runInContext(source('feel'), ctx);
const g = new Game();
g.player = {classId:'ranger', xp:0, gold:0, level:2, potions:3, shards:1};
g.mmoState = {kills:0, waypoints:new Set(['town']), zonesSeen:new Set(['meadows'])};
const boss = {isBoss:true, child:{}, onQuest() {
  g.player.level++;
  g.mmoState.waypoints.add('outpost');
  for (let i = 0; i < 5; i++) g.saveMMOState();
  assert.equal(writes.length, 0);
}};
assert.equal(g.handleMonsterDeath(boss), 'awarded');
g.handleMonsterDeath(boss);
assert.deepEqual(writes, [{kills:2, waypoints:['town','outpost'], zonesSeen:['meadows'],
  level:3, xp:20, gold:6, shards:1, potions:3}]);
g.handleMonsterDeath({onQuest() {
  g.saveMMOState(true);
  assert.equal(writes.at(-1).xp, 30);
}});
assert.equal(writes.at(-1).gold, 9);
assert.throws(() => g.handleMonsterDeath({onQuest() { throw Error('interrupted'); }}), /interrupted/);
assert.equal(g._deathSave, null);
assert.equal(writes.at(-1).xp, 40);
g.player.potions--;
g.saveMMOState();
assert.equal(writes.at(-1).potions, 2);

// A pack killed synchronously by one skill should serialize only once.
g.mmoState.opening={stage:3};
let count=writes.length;
assert.equal(g.useSkill(Array.from({length:6},()=>({}))),6);
assert.equal(writes.length,count+1);
assert.equal(writes.at(-1).xp,100);
assert.equal(writes.at(-1).gold,g.player.gold);
g.useSkill([{onQuest(){g.saveMMOState(true);}},{}]);
assert.equal(writes.length,count+3);
assert.throws(()=>g.useSkill([{onQuest(){throw Error('skill interrupted');}}]),/skill interrupted/);
assert.equal(g._deathSave,null);
assert.equal(writes.at(-1).xp,g.player.xp);
g.mmoState.opening.stage=4;
count=writes.length;
const beforePack=g.player.xp;
g.useSkill([{},{}]);
assert.equal(writes.length,count+1);
assert.equal(writes.at(-1).xp,beforePack+20);
assert.equal(writes.at(-1).gold,g.player.gold);

// Simultaneous timestamps and a recycled pool slot used to move the
// wrong number. Positions must be final before the first paint.
mixin('combatfx', 'damageShadow(glow) {', 'updateDamagePopup(p, dt)');
g._pops = Array.from({length:3}, () => ({el:{style:{}}}));
g.updateDamagePopup = p => { p.firstHeight = p.wy; };
g._dmgCtx = {reaction:{label:'Burst',css:'#fff'}};
const hit = x => g.spawnFloatingText({x,y:0,z:0}, '45');
hit(1); hit(1); hit(8);
const [a,b,c] = g._pops;
assert.ok(a.el.innerHTML.includes('Burst'));
assert.equal(b.el.textContent,'45');
assert.ok(b.firstHeight > a.firstHeight);
assert.equal(c.firstHeight, a.firstHeight);
a.active = false;
hit(1);
assert.equal(a.firstHeight, b.firstHeight);
now += 600;
hit(1);
assert.ok(g._pops.some(p => p.born === now && p.firstHeight === c.firstHeight && p.el.innerHTML.includes('Burst')));
const THREE = require('../public/assets/js/three-r128.js');
Object.assign(ctx, {THREE, _p:new THREE.Vector3(), _s:new THREE.Vector3(),
  _q:new THREE.Quaternion(), _m:new THREE.Matrix4(), _c:new THREE.Color()});
mixin('polish', 'spawnDeathShatter(mob, color) {', 'colorizeAllWeapons() {');
g._shards = [];
g._freeShards = [];
g._shardWhite = new THREE.Color(0xffffff);
g._shardMesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 320);
g.spawnShockwaveRing = () => {};
const shatter = () => g.spawnDeathShatter({pos:new THREE.Vector3(1,0,2), isBoss:true}, 0xff8040);
shatter();
assert.equal(g._shards.length,36);
for (let i = 0; i < 10; i++) shatter();
g.updateShards(.05);
assert.equal(g._shardMesh.count,320);
assert.ok(g._shardMesh.instanceMatrix.array.every(Number.isFinite));
const original = new Set(g._shards);
assert.equal(original.size,320);
g.updateShards(2);
assert.equal(g._shardMesh.count,0);
shatter();
assert.ok(g._shards.every(s => original.has(s) && s.t === 0));
assert.equal(g._freeShards.length,284);

mixin('bossopen','opCamera(B, dt) {','opClearTether(B) {');
for (const fps of [30,60,144]) {
  const B = {state:'retreat',cam0:{zoom:16,pitch:.68,fov:44}};
  Object.assign(g,{cameraZoom:29,cameraPitch:.22,_camLookBlend:.62,_baseFov:48});
  for(let i=0;i<=fps;i++) {
    const prev = g.cameraZoom;
    B.st = (.59 + .41*i/fps)*3.4;
    g.opCamera(B,1/fps);
    assert.ok(g.cameraZoom <= prev && prev - g.cameraZoom < 1);
  }
  assert.equal(g.cameraZoom,16);
  assert.equal(g.cameraPitch,.68);
  assert.equal(g._camLookBlend,0);
  assert.equal(g._baseFov,44);
}
// Between the last windmill kill and Lyra finishing her line, the default
// town quest must never steal the objective from the glowing roots.
let afterSpeech;
Object.assign(ctx, {LY:'Lyra', say(){}, banner(){}, afterTalk(fn){afterSpeech=fn;},
  orig:{getMobileObjectiveTarget:()=>({label:'Warden Elric'})}});
mixin('meadows','mqMillDone() {','mqMossSpot() {');
mixin('meadows','getMobileObjectiveTarget() {','// ---- per frame');
const state = {mq:{s:'mill'}};
const spot = new THREE.Vector3(10.1,0,87.2);
let marker;
Object.assign(g, {
  _mq:{mill:{out:true}}, mqState:()=>state, mqSave(){}, mqSites:()=>({}),
  mqMossSpot:()=>spot, mqRoots(){}, setOpBeacon(at){marker=at;},
  startAlpha(){this._mq.moss = {m:{pos:new THREE.Vector3(10,0,86)}};}
});
g.mqMillDone();
assert.equal(marker, spot);
assert.deepEqual({...g.getMobileObjectiveTarget()},{x:10,z:87,label:'Glowing roots',action:'explore'});
afterSpeech();
assert.deepEqual({...g.getMobileObjectiveTarget()},{x:10,z:86,label:'Old Mossbelly',action:'combat'});
g._mq.moss.m.dead = true;
assert.equal(g.getMobileObjectiveTarget(),null);
console.log('Combat saves, floating text, pooled shards, retreat camera and windmill guidance passed');
