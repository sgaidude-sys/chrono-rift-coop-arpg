// Deterministic CPU-side stress checks. This advances the real r128 mixers
// and effect lifetimes without waiting on wall time or opening a WebGL context.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../public/assets/js/three-r128.js');
const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8').replaceAll('\r\n','\n');
function between(a,b,src=html) {
  const start = src.indexOf(a), end = src.indexOf(b, start);
  assert.ok(start >= 0 && start < end, a);
  return src.slice(start,end);
}
const Game = vm.runInNewContext(`(class {
  ${between('bindAnimationsToEntity(entity, prepared) {','attachWeaponsToEntity(entity) {')}
  ${between('recycleCombatMesh(mesh, pool) {','spawnShockwaveRing(pos,')}
  ${between('makeShockPillarMaterial(cBase, cEm) {','createGhostShaderMat(colorHex,')}
  getEntityIdleAnim(){return 'Idle_Loop'}
  tick(dt) {
    for(let i=this.vfxSprites.length-1;i>=0;i--){
      ${between('const v = this.vfxSprites[i];\n          v.elapsed += dt;', '} else if (v.isSlash) {')}
      ${between('} else if (v.isPillar) {','} else if (v.isAfterimage) {')}
      }
    }
  }
})`, {THREE});

const g = new Game();
const actor = g.player = {glbNode:new THREE.Group(), grounded:true};
const mixer = new THREE.AnimationMixer(actor.glbNode);
const actions = {};
for(const name of ['Idle_Loop','Sword_Regular_A','Sword_Regular_B','Hit_Chest','Death01']){
  const track = new THREE.NumberKeyframeTrack('.position[x]',[0,.1,.2],[0,1,0]);
  const action = mixer.clipAction(new THREE.AnimationClip(name,.2,[track]));
  if(name!=='Idle_Loop'){
    action.setLoop(THREE.LoopOnce,1);
    action.clampWhenFinished=true;
  }
  actions[name]=action;
}
g.bindAnimationsToEntity(actor,{mixer,actions});
g.playEntityAnim(actor,'Sword_Regular_A');
g.updateEntityPose(actor,.18);
g.playEntityAnim(actor,'Sword_Regular_B');
g.updateEntityPose(actor,.03);
assert.equal(actor.activeAction,actions.Sword_Regular_B,'stale finish event interrupted next attack');
g.playEntityAnim(actor,'Sword_Regular_A');
g.updateEntityPose(actor,.08);
assert.ok(actions.Sword_Regular_A.isRunning(),'reactivated clip got retired');

g.scene = new THREE.Scene();
g.camera = new THREE.PerspectiveCamera();
g._v3 = new THREE.Vector3();
g._pillarGeo = new THREE.BoxGeometry();
g.vfxTextures = {impact:new THREE.Texture(), charged:new THREE.Texture()};
g.vfxSprites = [];
const pos = new THREE.Vector3(2,0,3);
const pools = () => [g._freeBillboards,g._freeRunes,g._freePillars];
let highWater = 0;
for(let frame=0;frame<60*1800;frame++){
  if(frame%12===0){
    const toggle = frame%24===0, key = toggle?'impact':'charged';
    const color = toggle?0xff601e:0x48abff;
    g.playEntityAnim(actor,toggle?'Sword_Regular_A':'Sword_Regular_B',true);
    for(const flat of [false,true]){
      g.spawnVFXFlipbook(key,pos,3,.28,color,flat,{depthTest:toggle});
      const m=g.vfxSprites.at(-1).mesh;
      assert.equal(m.material.uniforms.uMap.value,g.vfxTextures[key]);
      assert.equal(m.material.uniforms.uColor.value.getHex(),color);
      assert.equal(m.material.uniforms.uOpacity.value,1);
      assert.equal(m.material.depthTest,flat||toggle);
      if(flat) assert.equal(m.rotation.z,0);
    }
    if(frame%120===0)g.spawnShockPillars(pos,6);
  }
  if(frame%19===0)g.playEntityAnim(actor,'Hit_Chest',true);
  g.updateEntityPose(actor,1/60);
  g.tick(1/60);
  assert.ok(Number.isFinite(actor.glbNode.position.x));
  highWater=Math.max(highWater,mixer.stats.actions.inUse);
}
for(let i=0;i<90;i++)g.updateEntityPose(actor,1/60);
g.tick(2);
assert.equal(mixer.stats.actions.inUse,1);
assert.equal(actor.activeAction,actions.Idle_Loop);
assert.equal(actor._fadingClips.length,0);
assert.equal(g.scene.children.length,0);
assert.deepEqual(pools().map(a=>a.length),[2,2,6]);
for(const pool of pools())for(const m of pool)assert.ok(!m.material.uniforms.uMap?.value);
g.spawnShockPillars(pos,28);
assert.equal(g.scene.children.length,28,'must preserve every active effect');
let disposed = 0;
for(const mesh of g.scene.children)mesh.material.addEventListener('dispose',()=>disposed++);
g.tick(2);
assert.equal(g._freePillars.length,16);
assert.equal(disposed,12);
console.log('PASS 108000 simulated frames, 18000 flipbooks, 900 pillar bursts, peak mixer actions',highWater);

const cove = fs.readFileSync(path.join(__dirname,'../public/assets/js/mmo_cove.js'),'utf8');
for (const mode of ['ready','unsupported','cancel','timeout','lost']) {
  let t=0, checked=0, uniforms=0, attributes=0, released=0;
  const schedule=[];
  const game=vm.runInNewContext('({' + between('cvStageTown() {','cvGatePosition(p) {',cove) + '})',{
    Q:new Set(), THREE, window:{}, performance:{now:()=>t}, requestAnimationFrame:f=>schedule.push(f),
    console:{warn(...args){assert.fail(args.join(' '));}}
  });
  game.scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  game._cove = {on:true,hidden:[mesh],saved:{}};
  const program = {cacheKey:'town',program:{},
    getUniforms(){assert.ok(t>=120);uniforms++;}, getAttributes(){attributes++;}};
  game.renderer = {
    toneMapping:7,
    getContext:()=>({
      getExtension:()=> mode==='unsupported'?null:{COMPLETION_STATUS_KHR:123},
      isContextLost:()=>mode==='lost',
      getProgramParameter(p,key){checked++;assert.equal(p,program.program);assert.equal(key,123);
        return mode!=='timeout' && t>=120;}
    }),
    info:{programs:[program,{cacheKey:'other',program:{}}]},
    prelink(s,cam,batch,held){held.set('town',()=>released++);}
  };
  game.cvStageTown();
  const pass=game._cove.stage;
  while(schedule.length){
    t+=16;
    assert.ok(t<2600,'unbounded shader polling');
    schedule.shift()();
    assert.equal(game.renderer.toneMapping,7);
    if(mode==='cancel')pass.release();
  }
  if(mode==='ready'||mode==='timeout') assert.ok(checked>1);
  else assert.equal(checked,0);
  assert.equal(uniforms,mode==='ready'?1:0);
  assert.equal(attributes,uniforms);
  pass.release(); pass.release();
  assert.equal(released,1);
}
console.log('PASS shader readiness, fallback, cancellation, timeout, context loss and reference release');

// Several unresolved links should slow the queue without stopping the gate.
// One geometry shared by multiple materials must only upload once.
// Fewer cores, fewer links side by side.
for (const [cores,room] of [[16,3],[4,1]]) {
  let now=0, uploads=0, released=0;
  const frames=[], links=[];
  const game=vm.runInNewContext('({' + between('cvStageTown() {','cvGatePosition(p) {',cove) + '})',{
    Q:new Set(), THREE, window:{navigator:{hardwareConcurrency:cores}}, performance:{now:()=>now}, requestAnimationFrame:f=>frames.push(f),
    console:{warn(...args){assert.fail(args.join(' '));}}
  });
  game.scene = new THREE.Scene();
  const geo=new THREE.SphereGeometry(1,48,32);
  const hidden=Array.from({length:6},()=>new THREE.Mesh(geo,new THREE.MeshStandardMaterial()));
  game.scene.add(...hidden);
  game._cove={on:true,hidden,saved:{}};
  game.renderer={
    toneMapping:7, info:{programs:[]},
    getContext:()=>({getExtension:()=>({COMPLETION_STATUS_KHR:123}),isContextLost:()=>false,getProgramParameter:()=>false}),
    prelink(s,cam,batch,held){
      assert.equal(batch.length,1);
      links.push(now);
      const cacheKey=batch[0].material.uuid;
      this.info.programs.push({cacheKey,program:{}});
      held.set(cacheKey,()=>released++);
    },
    stageGeometry(o){assert.equal(o.geometry,geo);uploads++;}
  };
  game.cvStageTown();
  while(frames.length){
    now+=16;
    assert.ok(now<3000,'driver never reported ready');
    frames.shift()();
    assert.equal(game.renderer.toneMapping,7);
  }
  assert.equal(links.length,6);
  assert.ok(links[room]-links[room-1]>16);
  assert.equal(uploads,1);
  game._cove.stage.release();
  assert.equal(released,6);
}
console.log('PASS bounded town links, stalled driver recovery and shared geometry upload');
