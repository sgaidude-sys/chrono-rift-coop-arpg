// Dive Burn uses the real boss timeline and the game's pinned Three.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../public/assets/js/three-r128.js');
const source = fs.readFileSync(path.join(__dirname,'../public/assets/js/mmo_bossfx.js'),'utf8');

function play(search, warn, len, speed) {
  class Game {
    vfxSparks() {}
    vfxLight() {}
    inCove() { return true; }
  }
  vm.runInNewContext(source, { ChronoRiftCoOpGame:Game, window:{THREE}, THREE,
    location:{search}, URLSearchParams, setTimeout(){}, console:{warn(...args){assert.fail(args.join(' '));}} });
  const game = new Game();
  game.scene = new THREE.Scene();
  game.initBossFx();
  const pool = game._bfx;
  const mesh = pool.fires[0].m, burn = mesh.material.uniforms;
  const scorch = pool.scorches[0].m.material.uniforms;
  const geo = mesh.geometry;
  const roots = geo.attributes.aRoot;
  assert.equal(pool.fires[1].m.geometry,geo);
  assert.equal(geo.attributes.position.count, roots.count);
  assert.ok(geo.index.array.every(i=>i<roots.count));
  const anchors = new Set();
  for (let i=0;i<roots.count;i++) if (roots.getZ(i)>=0 && roots.getZ(i)<1) anchors.add(roots.getX(i));
  assert.ok(Math.min(...anchors)<-.2 && Math.max(...anchors)>.2);
  assert.ok(geo.index.count/3 <= (search ? 1800 : 6600));
  const from = new THREE.Vector3(12,0,16), dir = new THREE.Vector3(.6,0,-.8);
  let prior = 0, passes = 0, time = 0;
  const match = (a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
  game.bfxDiveBurn(from,dir,{warn,len,width:7,speed,onPass(start,end){
    passes++;
    match(start,prior);
    match(end,1-Math.pow(1-(time-warn/speed)/(.9/speed),1.6));
    match(burn.uFront.value,end);
    match(scorch.uFront.value,end);
    prior=end;
  }});
  for (let step=0; time<10; step++) {
    const dt = [.016,.011,.038,.02,.013][step%5];
    time+=dt;
    game.updateGiantFx(dt);
    if (time<warn/speed) {
      assert.equal(mesh.visible,false);
      assert.equal(pool.scorches[0].m.visible,false);
      assert.equal(passes,0);
      assert.ok(pool.warns[0].m.visible);
    }
    if (time>warn/speed && time<(warn+.9)/speed) {
      assert.ok(mesh.visible);
      assert.equal(mesh.scale.x,7);
      assert.equal(mesh.scale.z,len);
      assert.equal(mesh.geometry,geo);
      match(burn.uFront.value,prior);
    }
  }
  assert.ok(passes>10 && prior>.98);
  assert.equal(pool.moves.length,0);
  assert.ok([...pool.warns,...pool.fires,...pool.scorches].every(x=>!x.m.visible));
  game.bfxDiveBurn(from,dir,{warn:.4,len:30});
  game.updateGiantFx(.42);
  assert.equal(mesh.geometry,geo);
  assert.ok(burn.uFront.value>0 && burn.uFront.value<.05);
  match(burn.uFront.value,scorch.uFront.value);
  return geo.index.count/3;
}

const desktop = play('',1.4,50,1);
const low = play('?fx=low',1.5,34,1.2);
assert.ok(low<desktop);
console.log('PASS Dive Burn warning, hit timing, fire and ash alignment, pooling and expiry', {desktop,low});
