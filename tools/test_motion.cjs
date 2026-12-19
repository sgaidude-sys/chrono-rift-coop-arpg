// Exercise the live motion/FX methods with the game's Three.js build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../public/assets/js/three-r128.js');
const source = file => fs.readFileSync(path.join(__dirname,'../public',file),'utf8');
function part(src, start, end) {
  const i = src.indexOf(start), j = src.indexOf(end,i);
  assert.ok(i >= 0 && j > i,start);
  return src.slice(i,j);
}
const html = source('index.html'), fx = source('assets/js/mmo_combatfx.js');
const travel = source('assets/js/mmo_travel.js');
let now = 100;
const {Game, WeaponTrail} = vm.runInNewContext(`
  ${part(html,'function cloneSkinnedModel(source)', '// ===')}
  ${part(fx,'const TRAIL_LIFE', '// Shrine shaders')}
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _inv = new THREE.Matrix4();
  const SWIM_IN = 1, SWIM_OUT = .7, depthAt = g => g.depth, wetWeapons = () => {};
  const mountPaletteFor = () => ({}), updateMountReins = () => {};
  class Game {
    ${part(html,'poseHeroMotion(p, dt,','playEntityAnim(entity, animName,')}
    ${part(html,'createGhostShaderMat(colorHex, skinned,','spawnPhalanxBannerZone(')}
  }
  Object.assign(Game.prototype,{
    ${part(fx,'beginSwingTrail(ent, slot) {','// 4) Waypoint shrines')}
    ${part(travel,'updateTravelEntity(ent, dt, local) {','// While riding, weapons')}
    travelGroundDecor(){}, swimPose(){}, splash(){}, near(){return false}, mountBob(){return 0},
    ridePose(){}, stowWeapons(){}, dismount(){this.player._mount=null}, travelToast(){}
  });
  ({Game, WeaponTrail})
`,{THREE,performance:{now:()=>now}});
const g = new Game();
const p = g.player = {classId:'vanguard',meshRoot:new THREE.Group(),glbNode:new THREE.Group(),
  pos:new THREE.Vector3(),vel:new THREE.Vector3(3,0,0),grounded:true,yaw:Math.PI-.01};
p.meshRoot.add(p.glbNode);
g.scene = new THREE.Scene();
g.scene.add(p.meshRoot);
g.aiAllies = [];
g.vfxSprites = [];
const tick = () => g.poseHeroMotion(p,1/60,true,0,0);
tick();
p.yaw = -Math.PI+.01;
tick();
assert.ok(Math.abs(p.meshRoot.rotation.y-p.yaw)<.02,'wrap at pi');
p.yaw = 0;
tick();
assert.ok(Math.abs(p.meshRoot.rotation.y)>.3 && p.yaw===0 && !p.pos.length());
p.attackTimer=.2;
tick();
assert.equal(p.meshRoot.rotation.y,0);
assert.equal(p.attackTimer,.2);
p.attackTimer=0;
g._blocking=true;
g._guardShieldImpact=.75;
tick();
const recoil = p.meshRoot.rotation.x;
assert.ok(recoil<0);
tick();
assert.equal(p.meshRoot.rotation.x,recoil,'guard recoil should never accumulate');
g._guardShieldImpact=0;
tick();
assert.equal(p.meshRoot.rotation.x,0);
g._blocking=false;
const bone = new THREE.Bone(), body = new THREE.SkinnedMesh(new THREE.BoxGeometry());
body.add(bone);
body.bind(new THREE.Skeleton([bone]));
p.glbNode.add(body);
const emit = () => g.spawnHeroAfterimage(p,p.pos,p.yaw,0x88bbff,.32);
const retire = () => {
  for (const v of g.vfxSprites) {g.scene.remove(v.mesh); g.releaseHeroSnapshot(v);}
  g.vfxSprites.length=0;
};
const rigs = new Set();
for(let n=0;n<100;n++) {
  for(let i=0;i<3;i++) {
    bone.position.x=n+i;
    emit();
    rigs.add(g.vfxSprites[i].mesh);
  }
  for(let i=0;i<3;i++) {
    const sk = g.vfxSprites[i].skeletons[0];
    assert.notEqual(sk.bones[0],bone);
    assert.equal(sk.bones[0].position.x,n+i);
  }
  retire();
}
assert.equal(rigs.size,3);
const holder = new THREE.Group();
holder.userData.isAttachedWeapon=true;
holder.rotation.z=.77;
holder.add(new THREE.Mesh(new THREE.BoxGeometry(.1,2,.1)));
bone.add(holder);
emit();
assert.ok(!rigs.has(g.vfxSprites[0].mesh),'equipment invalidation');
retire();
g.clearHeroSnapshots();
const tr = new WeaponTrail(g.scene);
g._trails=[tr];
const sample = (dt=16) => {now+=dt;g.updateWeaponTrails();};
g.beginSwingTrail(p,1);
sample();sample();
assert.equal(tr.count,2);
assert.ok(Math.abs(holder.userData.trailTip.length()-1)<1e-6);
g.beginSwingTrail(p,5);
sample();
assert.equal(tr.count,1);
sample(110);
assert.equal(tr.count,1);
p.meshRoot.position.x+=10;
sample();
assert.equal(tr.count,1);
sample(950);
assert.equal(tr.owner,null);
g.beginSwingTrail(p,5);
sample();
sample();
assert.equal(tr.count,2);
g._roll={};
sample();
assert.equal(p._swingUntil,0,'roll must cancel the trail');
g._roll=null;
g.beginSwingTrail(p,4);
assert.equal(p._swingUntil,0,'Vanguard guard must not emit a blade trail');
const ride = () => g.updateTravelEntity(p,1/60,true);
g.depth=0;
const mt = p._mount = {root:new THREE.Group(),id:'land',k:1,d:{seat:.8,seatZ:.25},alt:0};
mt.mixer = new THREE.AnimationMixer(mt.root);
const clip = name => mt.mixer.clipAction(new THREE.AnimationClip(name,1,[]));
mt.actions = {move:clip('move'),idle:clip('idle')};
mt.ready = true;
ride();
assert.ok(p.glbNode.rotation.x>0 && p.glbNode.position.z===.25);
assert.equal(mt.active,mt.actions.move);
p.vel.x=0;
ride();
assert.equal(mt.active,mt.actions.idle);
assert.ok(mt.pace>0 && mt.pace<1);
p.vel.x=3;
g.depth=2;
ride();
assert.ok(!p._mount && p._swim && p.glbNode.position.z<0);
for(let i=0;i<60;i++) ride();
g.depth=0;
ride();
assert.ok(!p._swim && p.glbNode.rotation.x>0);
for(let i=0;i<20;i++) ride();
assert.ok(!p.glbNode.rotation.x && !p.glbNode.rotation.z && !p.glbNode.position.z);
console.log('PASS aim, 300 ghost poses on 3 rigs, equipment swaps, trail bounds, swing resets and water transitions');
