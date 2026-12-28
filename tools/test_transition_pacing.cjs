// Exercise the production helpers, including cancellation, on the pinned Three r128.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('../public/assets/js/three-r128.js');
function section(name, a, b) {
  const src = fs.readFileSync(path.join(__dirname,'../public/assets/js/mmo_'+name+'.js'),'utf8');
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i>=0 && j>i, a);
  return src.slice(i,j);
}

async function shaderTests(){
  for (const mode of ['normal','unsupported','cancelled','stalled','lost','failed']) {
    let now=0, polls=0, deletes=0;
    const gl = {
      getExtension:()=>mode==='unsupported' ? null : {COMPLETION_STATUS_KHR: 23},
      isContextLost:()=>mode==='lost',
      getProgramParameter(p,k) {
        assert.equal(k,23);
        assert.equal(p,'new');
        polls++;
        return mode!=='stalled' && now>=30;
      },
      fenceSync:mode==='unsupported' ? undefined : ()=>({}),
      TIMEOUT_EXPIRED:1, flush(){}, deleteSync(){deletes++;},
      clientWaitSync(sync,flags,timeout){
        assert.equal(timeout,0);
        if(mode==='failed')return 2;
        return mode==='stalled'||now<65 ? 1 : 0;
      }
    };
    const game = vm.runInNewContext(`({
      ${section('cove','async cvAwaitLinks(', "// r128's PMREM")}
      ${section('loadveil','async lvDrainUploads(', 'lvWarm(skipBeach')}
    })`, {performance:{now:()=>now},wait:async ms=>{now+=ms;assert.ok(now<150)}});
    game.renderer = {getContext:()=>gl,info:{programs:[
      {program:'unrelated',cacheKey:'old'},{program:'new',cacheKey:'next'}
    ]}};
    if(mode==='normal'){
      // An intermediate batch can yield to the next submission while one
      // link is pending. The subsequent final barrier must still wait for it.
      await game.cvAwaitLinks(new Set(['next']),async()=>{now+=10},()=>true,50,1);
      assert.equal(now,0);
      assert.equal(polls,1);
      game.renderer.info.programs.push({program:'new',cacheKey:'other'});
      await game.cvAwaitLinks(new Set(['next','other']),async()=>{
        if(!now)assert.equal(polls,1,'must yield before probing the new batch');
        now+=10;
      },()=>true,50,1);
      assert.equal(now,30);
      const ready=new Set();
      const barrier=()=>game.cvAwaitLinks(new Set(['next']),async()=>{now+=10},()=>true,50,0,ready);
      await barrier();
      const complete=polls;
      await barrier();
      assert.equal(polls,complete,'do not keep polling completed programs');
      now=0;
    }
    await game.cvAwaitLinks(new Set(['next']),async()=>{now+=10;assert.ok(now<=50)},
      ()=>mode!=='cancelled',50);
    if(mode==='stalled')assert.equal(now,50);
    if(mode==='normal')assert.equal(now,30);
    if(['unsupported','lost','cancelled'].includes(mode))assert.equal(polls,0);
    await game.lvDrainUploads(45);
    assert.equal(deletes,['unsupported','lost'].includes(mode)?0:1);
  }
}

function actorTests(){
  const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
  const track=vm.runInNewContext('('+html.slice(html.indexOf('function actorRigUpdates('),
    html.indexOf('function cloneSkinnedModel('))+')',{THREE});
  const scene=new THREE.Scene(), actor=new THREE.Group(), rig=new THREE.Group(), bone=new THREE.Bone();
  scene.add(actor); actor.add(rig); rig.add(bone);
  track(scene)(rig);
  const x=()=>bone.matrixWorld.elements[12];
  actor.position.x=2; scene.updateMatrixWorld();
  assert.equal(x(),2);
  actor.visible=false; actor.position.x=5; scene.updateMatrixWorld();
  assert.equal(x(),2);
  assert.equal(bone.getWorldPosition(new THREE.Vector3()).x,5);
  actor.position.x=7; scene.updateMatrixWorld(true);
  assert.equal(x(),7);
  actor.position.x=9; scene.updateMatrixWorld();
  assert.equal(x(),7);
  actor.visible=true; scene.updateMatrixWorld();
  assert.equal(x(),9);
}

function cullingTests(){
  const build = () => vm.runInNewContext(`
    const W={chunk:16}, SHADOW_KEEP=56;
    const _pm=new THREE.Matrix4(), _frustum=new THREE.Frustum();
    ${section('grounding','function treeLevel(', '// The visible ground')}
    ({${section('grounding','cullPropChunks() {',"// ---- characters' contact shadows")}})
  `, {THREE});
  const g=build(), full=build();
  const camera=new THREE.PerspectiveCamera(65,16/9,.1,500);
  const props=()=>Object.fromEntries(['rock','grass','flower'].map(key=>{
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),32);
    mesh.setColorAt(0,new THREE.Color());
    return [key,mesh];
  }));
  const list=Array.from({length:20},(_,i)=>{
    const center=new THREE.Vector3(Math.sin(i*.32)*120,0,Math.cos(i*.32)*120);
    if(i===0)center.set(0,0,2);
    const type=i===0?'flower':i%2?'grass':'rock';
    return {mid:new THREE.Vector2(center.x,center.z),
      box:new THREE.Box3().setFromCenterAndSize(center,new THREE.Vector3(10,8,10)),
      blocks:{[type]:{n:1,m:new THREE.Matrix4().setPosition(center).elements,c:[i,1,1]}}};
  });
  for(const game of [g,full]) Object.assign(game,{player:{pos:new THREE.Vector3()},camera,propInst:props(),_propChunks:list});
  for(let frame=0;frame<240;frame++) {
    camera.rotation.y=frame*.036;
    g.cullPropChunks();
    full._propVisSig=null;
    full.cullPropChunks();
    for(const [key,a] of Object.entries(g.propInst)){
      const b=full.propInst[key];
      assert.equal(a.count,b.count);
      for(const k of ['instanceMatrix','instanceColor']) {
        const len=a.count*a[k].itemSize;
        assert.deepEqual(a[k].array.subarray(0,len),b[k].array.subarray(0,len));
      }
    }
  }
  assert.equal(g.propInst.flower.instanceMatrix.version,1);
  assert.equal(full.propInst.flower.instanceMatrix.version,240);
  // Same nearby chunk, entirely behind the camera. Preserve shadow casters
  // and props which can start casting again after a quality switch.
  const b=list[0];
  b.box.setFromCenterAndSize(new THREE.Vector3(0,0,20),new THREE.Vector3(10,8,10));
  b.mid.y=20;
  b.blocks.bush=b.blocks.env_mushroom0=b.blocks.flower;
  g.propInst.bush=props().flower;
  g.propInst.env_mushroom0=props().flower;
  g.propInst.bush.castShadow=true;
  g.propInst.env_mushroom0.userData.envShadow=true;
  g._propChunks=[b];
  camera.rotation.y=0;
  g.cullPropChunks();
  assert.equal(g.propInst.flower.count,0);
  assert.equal(g.propInst.bush.count,1);
  assert.equal(g.propInst.env_mushroom0.count,1);
  camera.rotation.y=Math.PI;
  g.cullPropChunks();
  assert.equal(g.propInst.flower.count,1);
  camera.rotation.y=0;
  g.cullPropChunks();
  assert.equal(g.propInst.flower.count,0);
}

function signalTests(){
  const game = vm.runInNewContext(`
    const V=(...a)=>new THREE.Vector3(...a), groundY=()=>0, isTouch=()=>false;
    ${section('meadows','function disposeObj(o)', 'const addMat')}
    ${section('meadows','function signalThreads(', '// One cloud per event')}
    ({${section('meadows','mqGlow(at, returning=false) {','mqRiseTick(dt) {')}
      ${section('meadows','mqClearFx(kind) {','mqRoadGuide() {')}
      signalThreads})
  `,{THREE});
  const threads=game.signalThreads(false,false), proxies=new THREE.Group();
  game._mqSignal={threads,proxies};
  proxies.add(threads);
  game.scene=new THREE.Scene();
  game._mq={};
  const point=new THREE.Vector3(1,0,7);
  let disposed=0;
  threads.geometry.addEventListener('dispose',()=>disposed++);
  game.mqGlow(point);
  threads.material.uniforms.age.value=6;
  game.mqClearFx('glow');
  assert.equal(threads.parent,proxies);
  game.mqGlow(point,true);
  assert.equal(threads.parent,game.scene);
  assert.equal(threads.material.uniforms.returning.value,1);
  assert.equal(threads.material.uniforms.age.value,0);
  assert.equal(disposed,0);
  game._mqSignal=null;
  game.mqClearFx('glow');
  assert.equal(disposed,1);
}

function roadTests(){
  const {makeRoad,roadMaterial} = vm.runInNewContext(`
    const isTouch=()=>false,groundY=()=>1,V=(...a)=>new THREE.Vector3(...a);
    ${section('meadows','function roadMaterial() {','Object.assign(GP, {')}
    ({makeRoad,roadMaterial})
  `,{THREE});
  const game = {scene:new THREE.Scene(),mqSites:()=>({ring:new THREE.Vector3(26,0,71)}),
    worldGen:{zoneById:{meadows:{center:[30,200]}},segments:[{bx:30,bz:200}]}};
  const prepared = game._mqRoadMaterial = roadMaterial();
  assert.equal(game.scene.children.length,0);
  const first=makeRoad(game);
  assert.equal(first.dust.material,prepared);
  assert.equal(first.age,prepared.uniforms.age);
  assert.equal(game._mqRoadMaterial,null);
  const fresh=makeRoad(game);
  assert.notEqual(fresh.dust.material,prepared);
  assert.equal(first.dust.geometry.attributes.flow.count,fresh.dust.geometry.attributes.flow.count);
  assert.equal(first.dust.geometry.attributes.flow.itemSize,4);
  assert.deepEqual(first.path,fresh.path);
  assert.equal(first.dust.material.vertexShader,fresh.dust.material.vertexShader);
  assert.equal(first.dust.material.fragmentShader,fresh.dust.material.fragmentShader);
}

function glyphTests(){
  let allocations=0, refresh;
  const ink={scale(){},strokeText(){},fillText(){}};
  const document={fonts:{addEventListener(name,cb){refresh=cb;}},
    createElement(){allocations++;return {getContext:()=>ink};}};
  const game=vm.runInNewContext(`({
    ${section('world','drawMapGlyph(ctx,glyph,','openWorldMap(travelMode')}
  })`,{document,W:{half:5000}});
  const seen=[];
  const noop=()=>{};
  const ctx=new Proxy({
    createRadialGradient:()=>({addColorStop:noop}),
    drawImage(tile,x,y){if(tile.width===64)seen.push({tile,x,y});}
  },{get:(o,k)=>o[k]||noop});
  const p={x:0,z:0};
  Object.assign(game,{player:{pos:p,yaw:0},aiAllies:[],remotePeers:new Map(),monsters:[],
    worldMapCanvas:{width:2000},worldMapRes:2000,worldToMap:()=>[1000,1000],
    drawQuestMarkers:draw=>draw(0,4,'#fff',5,'!')});
  game.drawMinimap(ctx);
  p.x=2;
  game.drawMinimap(ctx);
  assert.equal(allocations,2);
  assert.equal(seen[0].tile,seen[2].tile);
  assert.notEqual(seen[0].x,seen[2].x);
  refresh();
  game.drawMinimap(ctx);
  assert.equal(allocations,4,'refresh the cache when fonts load');
  for(let i=0;i<55;i++){
    game.drawQuestMarkers=draw=>draw(0,4,'#fff',5,String(i));
    game.drawMinimap(ctx);
  }
  assert.ok(game._mapGlyphs.size<=48);
}

async function veilTests(){
  for(const mode of ['gate','zone','model failure','GPU failure','MSAA','draw failure']){
    let now=0, warnings=0;
    const hits=[], fences=[];
    const noop=()=>{};
    const v={classList:{contains:()=>false,add:noop,remove:noop},querySelector:()=>({})};
    const game=vm.runInNewContext(`({${section('loadveil','loadVeil(title, sub, work, opts) {','lvZoneName(id) {')}})`,{
      el:()=>v, document:{body:v},window:{},P:{cur:0},pPhase:noop,pReset:noop,pEnd:noop,
      performance:{now:()=>now},console:{warn:()=>warnings++},frames:async()=>{},wait:async()=>{},
      smooth:async()=>{hits.push('visible:'+game._lvOffscreen);}
    });
    const gate=mode!=='zone';
    const town=mode==='MSAA' || mode==='draw failure';
    let disposed=0;
    if(town){
      game.fxOn=true;
      const live=new THREE.WebGLMultisampleRenderTarget(1920,1080,{type:THREE.HalfFloatType});
      live.samples=2;
      game.composer={readBuffer:live};
      game.renderer={shadowMap:{enabled:true,needsUpdate:false}};
      game.lvTownDraws=()=>[target=>{
        assert.notEqual(target,live);
        target.addEventListener('dispose',()=>disposed++);
        assert.equal(target.width,16);
        assert.equal(target.height,16);
        assert.equal(target.samples,live.samples);
        assert.equal(target.texture.type,live.texture.type);
        assert.equal(live.width,1920);
        if(mode==='draw failure')throw Error('interrupted');
      }];
    }
    game.lvPreloadZone=async()=>{
      hits.push('preload:'+!!game._lvOffscreen);
      if(mode==='model failure')throw Error('model unavailable');
    };
    game.lvWarm=(skip,draws)=>{
      if(draws&&skip)for(let i=0;i<3;i++)draws.push(()=>hits.push('draw:'+game._lvOffscreen));
      return 0;
    };
    game.lvDrainUploads=async limit=>{
      if(mode==='GPU failure')throw Error('context lost');
      fences.push(limit);now+=limit;
    };
    await game.loadVeil('test','',()=>hits.push('start:'+!!game._lvOffscreen),{zone:'meadows',skipBeach:gate});
    assert.equal(game._lv,null);
    assert.equal(game._lvOffscreen,false);
    assert.equal(warnings,mode.includes('failure')?1:0);
    assert.deepEqual(hits.slice(0,2),['start:'+gate,'preload:'+gate]);
    if(!warnings)assert.equal(hits.at(-1),'visible:false');
    if(mode==='gate'){
      assert.deepEqual(fences,[100,100,250]);
      assert.equal(hits.filter(h=>h==='draw:true').length,3);
    }
    if(mode==='zone')assert.deepEqual(fences,[]);
    if(town){
      assert.equal(disposed,1);
      assert.equal(game.renderer.shadowMap.needsUpdate,true);
    }
  }
}

async function startupTests(){
  const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
  const methods=html.slice(html.indexOf('const worldInitGroups ='),html.indexOf('constructor(bootWorld, renderer'));
  const Game=vm.runInNewContext(methods+'} ChronoRiftCoOpGame',{window:{}});
  const P=Game.prototype, order=[];
  P.initMMOWorld=function(){order.push('base');};
  for(const name of ['terrain','foliage','combat']){
    Game.splitWorldInit(name);
    const previous=P.initMMOWorld;
    P.initMMOWorld=function(){previous.call(this);order.push(name);};
  }
  P.initGameSystems=function(){this.initMMOWorld();order.push('rpg');};
  P.bastionStages=function*(){order.push('walls');yield 'walls';order.push('road');};
  P.startBootAccount=()=>order.push('account');
  P.refreshBootAccount=()=>order.push('read');
  const g=new Game(), frames=[];
  await g.prepareGameSystems(async()=>frames.push(order.at(-1)));
  assert.deepEqual(order,['read','base','terrain','foliage','combat','rpg','walls','road','account']);
  assert.deepEqual(frames,['base','terrain','foliage','rpg','walls','road']);
  assert.equal(g._stagingWorld,false);
  await assert.rejects(g.prepareGameSystems(async()=>{throw Error('cancelled');}),/cancelled/);
  assert.equal(g._stagingWorld,false);
  order.length=0;
  new Game().initGameSystems();
  assert.deepEqual(order,['base','terrain','foliage','combat','rpg']);

  const CW=require('../public/assets/js/world_core.js');
  const world=await CW.WorldGen.prepare(async()=>{});
  assert.deepEqual(world,new CW.WorldGen(),'world layout, grid, camps and RNG order');
  const targets=vm.runInNewContext(section('rpg','function hasQuestSpawn','// fair helpers')+
    '({'+section('rpg','getQuestObjective(qOrId) {','watchObjective() {')+'})');
  Object.assign(targets,{player:{pos:{x:11,z:89}},questStatus:()=> 'active',questProgressText:()=>''});
  for(const type of ['meadow_slime','field_rat','sporecap','missing']){
    const q={kind:'kill',target:type,zone:'meadows'};
    targets.worldGen={...world,campsByMob:null};
    const scanned=targets.getQuestObjective(q);
    targets.worldGen={...world,get camps(){throw Error('unexpected full quest scan');}};
    assert.deepEqual(targets.getQuestObjective(q),scanned);
  }
  let elapsed=0, builds=0, paints=0;
  const props=vm.runInNewContext('({'+section('grounding','updatePropStreaming(force = false) {','refreshPropChunk(cx, cz,')+'})',
    {W:{chunk:32},performance:{now:()=>elapsed}});
  Object.assign(props,{player:{pos:{x:-1,z:1}},propInst:{},_chunkCache:new Map(),_propChunkKey:'',
    buildPropChunkBlock(cx,cz,far){elapsed++;builds++;return {cx,cz,far,total:1};},
    cullPropChunks(){assert.equal(this._propChunks.length,169);}});
  await props.preparePropRows(async()=>{paints++;assert.equal(props._propChunkKey,'');});
  assert.ok(paints>1);
  props.updatePropStreaming();
  assert.equal(builds,169);
  const live=props._propChunks;
  props.updatePropStreaming(true);
  assert.equal(builds,338);
  assert.deepEqual(props._propChunks,live);
  props.player.pos.z+=32;
  props.updatePropStreaming();
  assert.equal(props._propChunkKey,'-1,1');
  assert.ok(builds>338 && builds<507);
}

function campTests(){
  const M=require('../public/assets/js/mmo_data.js');
  const distance=(x,z,b,c)=>(x-b)**2+(z-c)**2;
  const world=vm.runInNewContext('({'+section('world','createWorldMob(id, spec, x, z, camp) {',
    'applyMobModel(m) {')+'})',{THREE,M,dist2:distance});
  const pending=[];
  const spec={type:'meadow_slime',name:'Slime',level:2};
  const key=M.MOB_TYPES[spec.type].model;
  let count=0;
  Object.assign(world,{scene:new THREE.Scene(),player:{pos:new THREE.Vector3()},monsters:[],
    modelCache:{[key]:{}},createMobNameplate:()=>new THREE.Object3D(),
    createArticulatedFallback:()=>new THREE.Group(),
    ensureMobModel(k,cb){if(this.modelCache[k])cb(true);else pending.push(cb);},
    applyMobModel(m){assert.ok(!m.glbNode);m.glbNode=new THREE.Group();count++;}
  });
  const spawn=(x,extra={},camp={})=>world.createWorldMob('mob'+world.monsters.length,
    {...spec,...extra},x,0,camp);
  const far=[spawn(99),spawn(101),spawn(103)];
  assert.equal(count,0);
  assert.ok(far.every(m=>!m.meshRoot.visible && m._pendingCampVisual && !m.nameplateSprite));
  const story=spawn(100,{},null), elite=spawn(90,{elite:true}), boss=spawn(102,{bossDef:{}});
  assert.ok([story,elite,boss].every(m=>m.glbNode && m.nameplateSprite));
  const nearby=spawn(50);
  assert.ok(nearby.glbNode && nearby.meshRoot.visible && !nearby.nameplateSprite.visible);
  assert.ok(spawn(30).nameplateSprite.visible);
  const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
  const i=html.indexOf('const toLocalX = px - m.pos.x;',html.indexOf('let preparedCamp = false;'));
  assert.ok(i>=0);
  const tick=vm.runInNewContext('(function(px,mobs){const pz=0;let preparedCamp=false;for(const m of mobs){'+
    html.slice(i,html.indexOf('if (!isHostSim)',i))+'}})');
  tick.call(world,0,far);
  assert.equal(count,5);
  tick.call(world,30,far);
  assert.equal(count,6,'one prefetch while still out of view');
  tick.call(world,95,far);
  assert.equal(count,8,'teleport bypasses the prefetch budget');
  assert.ok(far.every(m=>m.glbNode && m.nameplateSprite && !m._pendingCampVisual));
  delete world.modelCache[key];
  const downloading=spawn(96);
  tick.call(world,94,[downloading]);
  assert.ok(downloading.nameplateSprite && !downloading.glbNode);
  assert.ok(!downloading.meshRoot.visible && world._streamMobs.has(downloading));
  world.modelCache[key]={};
  pending.shift()(true);
  assert.deepEqual(Array.from(world._mobUpgrades),[downloading]);
}

async function patrolTests(){
  const CW=require('../public/assets/js/world_core.js');
  const MMO=require('../public/assets/js/mmo_data.js');
  let yields=0;
  const window={ChronoWorld:CW,MMO,scheduler:{yield:async()=>{yields++;}}};
  class Game {
    initMMOWorld(){}
  }
  const source=fs.readFileSync(path.join(__dirname,'../public/assets/js/mmo_hunt.js'),'utf8');
  vm.runInNewContext(source,{window,ChronoRiftCoOpGame:Game});
  const game=new Game();
  const wg=game.worldGen=await window.CR_HUNT.prepareWorld();
  const bosses=wg.camps.filter(c=>['boss','worldboss'].includes(c.kind)&&!c.boss?.isFinal);
  assert.ok(bosses.length>0);
  assert.equal(yields,bosses.length+1);
  // Compare every waypoint and timing to a synchronous build, then ensure
  // taking a prepared route never samples the terrain again.
  const expected=bosses.map(c=>window.CR_HUNT.buildRoute(wg,c));
  assert.ok(bosses.every(c=>!c.route));
  wg.terrainSlope=()=>assert.fail('unexpected route rebuild');
  game.updateRoamCamps=()=>{};
  game.initMMOWorld();
  assert.deepEqual(bosses.map(c=>c.route),expected);
  assert.ok(!wg.camps.some(c=>c.boss?.isFinal&&c.route));
}

function ringTests(){
  // The living roots: one mesh, one cap batch and one spore cloud, rewritten in place for the second leg.
  const grad={addColorStop(){}}, ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:/Gradient/.test(k)?()=>grad:()=>{},set:(t,k,v)=>(t[k]=v,true)});
  const win={}, box={THREE,window:win,document:{createElement:()=>({getContext:()=>ctx})},Math,Float32Array,Uint16Array,Object};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/assets/js/mmo_fungi.js'),'utf8'),box);
  const game=vm.runInNewContext(`
    ${section('meadows','function disposeObj(o)', 'const addMat')}
    const V=(...a)=>new THREE.Vector3(...a), groundY=()=>0;
    ({${section('meadows','mqRoots(from, to) {','// ---- 4. Old Mossbelly')}
      ${section('meadows','mqClearFx(kind) {','mqRoadGuide() {')}
    })`,{THREE,window:win});
  game.mqClear=()=>true;
  const point=x=>new THREE.Vector3(x,0,0);
  game.mqSites=()=>({ring:point(90)});
  game.player={pos:point(1)};
  const uni=()=>({value:new THREE.Vector4()});
  game.grassU={uTrailA:uni(),uTrailB:uni(),uTrailBow:{value:0}};
  game.scene=new THREE.Scene();
  game.mqRoots(point(0),point(39));
  const group=game._mq.roots[0], [roots,caps,motes]=group.children, buffer=roots.geometry.attributes.position.array;
  assert.ok(caps.count>10 && roots.geometry.drawRange.count>1000 && motes.geometry.drawRange.count>10);
  assert.ok(roots.geometry.drawRange.count<=roots.geometry.index.count && caps.count<=caps.instanceMatrix.count);
  for(let i=0;i<buffer.length;i+=97) assert.ok(Number.isFinite(buffer[i]));
  assert.equal(game.grassU.uTrailB.value.x,39);
  // standing on it: no arrow. Off it for a while: the arrow comes back.
  game._opBeacon={g:{visible:true}};
  game.mqLead(.1); assert.ok(game._mqOnTrail && !game._opBeacon.g.visible);
  game.player.pos.z=40; for(let i=0;i<20;i++) game.mqLead(.1);
  assert.ok(!game._mqOnTrail && game._opBeacon.g.visible);
  group.userData.age.value=5;
  const version=caps.instanceMatrix.version;
  game.mqRoots(point(0),point(90));
  assert.equal(game._mq.roots[0],group);
  assert.equal(roots.geometry.attributes.position.array,buffer);
  assert.equal(group.userData.age.value,0);
  assert.ok(caps.instanceMatrix.version>version && caps.count>0);
  assert.equal(game.grassU.uTrailB.value.x,90);
  // even a very long way stays inside the fixed buffers
  game.mqRoots(point(0),point(400));
  assert.ok(roots.geometry.drawRange.count<=roots.geometry.index.count && caps.count<=caps.instanceMatrix.count);
  let disposed=0;
  caps.geometry.addEventListener('dispose',()=>disposed++);
  game.mqRoots(point(1),point(1));
  assert.equal(disposed,1);
  assert.equal(game.scene.children.length,0);
  assert.equal(game.grassU.uTrailB.value.x,0);
}

function markerTests(){
  const g=vm.runInNewContext(`({${section('rpg','getWorldMapQuestMarkers(view) {','// Shared by hunt')}})`,{M:{QUEST_GIVERS:{}}});
  const tracked={id:'travel'};
  let lookups=0;
  Object.assign(g,{
    player:{level:7},worldGen:{zones:[{id:'meadows'},{id:'forest',outpost:[500,100]}]},
    questDefs:[{id:'travel',kind:'travel',zone:'forest',target:'meadows',title:'Return'},
      {id:'local',kind:'boss',zone:'forest'},{id:'far',zone:'forest',minLevel:1}],
    getTrackedObjective(){lookups++;return tracked;},getTownSideQuests:()=>[],
    questStatus:q=>q.id==='travel'?'ready':'available',
    questState:id=>id==='local'?{s:'active'}:null,
    getQuestObjective:()=>({x:10,z:5})
  });
  const all=g.getWorldMapQuestMarkers();
  assert.equal(all.length,3);
  const nearby=g.getWorldMapQuestMarkers({x:0,z:0,reach:99,tracked});
  assert.equal(lookups,1);
  assert.deepEqual(nearby,all.filter(m=>m.x<100));
  assert.equal(nearby[0].glyph,'?');
  assert.equal(nearby[1].glyph,'☠');
}

function waterTests(){
  const window={ChronoWorld:{getWaterDepth(){assert.fail('created a second world');}}};
  const game=vm.runInNewContext(`({
    ${section('combatfx','updateElements(dt) {','// 3) Weapon trails')}
  })`,{window,performance});
  const seen=[];
  Object.assign(game,{
    _arcs:[],_elemTick:0,player:{pos:{x:0,z:0}},
    monsters:[0,1,2,70].map(x=>({pos:{x,z:0}})),
    worldGen:{level:.15,waterDepth(x){return this.level+x;}},
    setMobAura:(m,el)=>seen.push([m.pos.x,el])
  });
  game.updateElements(.1);
  assert.equal(seen.length,0);
  game.updateElements(.45);
  assert.deepEqual(seen,[[1,'hydro'],[2,'hydro']]);
  game.worldGen=null;
  window.ChronoWorld.getWaterDepth=x=>x===0?1:0;
  game.updateElements(.6);
  assert.deepEqual(seen.at(-1),[0,'hydro']);
}

function rewardQueueTests(){
  let clock=20000, pump, built=0, attached=0, opened, click;
  const game={_mq:{shot:{}},_cardTab:'track',openJourney:tab=>opened=tab};
  const ctx=vm.createContext({
    window:{game},performance:{now:()=>clock},
    setInterval:fn=>{pump=fn;return 1;},clearInterval:()=>{},setTimeout:()=>{},
    document:{
      querySelector:()=>null,querySelectorAll:()=>[],
      createElement:()=>{built++;return {
        addEventListener(name,fn){if(name==='click')click=fn;},remove(){}
      };},body:{appendChild:()=>attached++}
    }
  });
  vm.runInContext(section('quiet','const CARD_SEL =','// the player')+
    section('sets','function card(g, html, ms)', 'const _c ='),ctx);
  ctx.card(game,'Level 5',7000);
  assert.equal(ctx.window.crCardQ.size(),1);
  game._cardTab='sets';
  game._mq={finale:true};clock+=15000;pump();
  assert.equal(built,0);
  game._mq={};clock+=6100;pump();pump();
  assert.equal(built,1);
  assert.equal(attached,1);
  click({target:{closest:()=>({dataset:{a:'j'}})}});
  assert.equal(opened,'track');
  assert.equal(ctx.window.crCardQ.size(),0);
}

function coveFlightTests(){
  const flight=vm.runInNewContext(section('cove','function buildGulls() {','function buildSky(')+
    ';({buildGulls,flyGulls})',{THREE,COVE_X:9000,COVE_Z:0});
  const mesh=flight.buildGulls(), pos=mesh.geometry.attributes.position;
  const coords=pos.array;
  assert.ok(Math.max(...mesh.geometry.index.array)<pos.count);
  flight.flyGulls(mesh,0);
  const start=pos.getX(0);
  for(let f=1;f<660;f++){
    flight.flyGulls(mesh,f/60);
    assert.ok(mesh.visible && coords.every(Number.isFinite));
  }
  assert.equal(pos.array,coords);
  assert.ok(pos.getX(0)<start-30 && pos.getZ(0)>70);
  flight.flyGulls(mesh,11);
  assert.equal(mesh.visible,false);
  flight.flyGulls(mesh,0);
  assert.equal(mesh.visible,true);
  assert.equal(pos.getX(0),start);
}

function castBarTests(){
  let now=2000, paints=0;
  const labels={}, classes=new Set();
  const wrap={style:{},classList:{add:(...keys)=>keys.forEach(k=>classes.add(k)),
    remove:(...keys)=>keys.forEach(k=>classes.delete(k)),contains:k=>classes.has(k),
    toggle:(k,on)=>on?classes.add(k):classes.delete(k)},
    querySelector:key=>labels[key]||=( {style:{},get textContent(){return this.value;},
      set textContent(t){this.value=t;paints++;}})};
  const game=vm.runInNewContext('({'+section('world','setCastLabel(el, text) {','// ---- legacy hooks replaced')+'})',{
    document:{getElementById:id=>id==='boss-cast'?wrap:null,querySelector:()=>null},
    performance:{now:()=>now}
  });
  game._bossCast={name:'Spore Volley',hint:'Move',mob:{},start:1000,dur:2,interruptible:true};
  game.updateBossCastBar();
  assert.equal(labels['.bc-fill'].style.transform,'scaleX(0.5)');
  assert.equal(labels['.bc-time'].textContent,'1.0s');
  assert.equal(paints,3);
  const refs=game._castUI;
  now+=16;game.updateBossCastBar();
  assert.equal(game._castUI,refs);
  assert.equal(paints,3);
  now+=350;game.updateBossCastBar();
  assert.ok(classes.has('urgent'));
  assert.equal(paints,4);
  game._bossCast.interruptedAt=now;
  game.updateBossCastBar();
  assert.ok(classes.has('interrupted'));
  now+=700;game.updateBossCastBar();
  assert.equal(game._bossCast,null);
  assert.equal(wrap.style.opacity,'0');
}

function dragonTests() {
  const game=vm.runInNewContext('({'+section('bossopen','opClearTether(B) {','// face a point')+'})',
    {THREE,V:(...coords)=>new THREE.Vector3(...coords)});
  game.scene=new THREE.Scene();
  game.player={pos:new THREE.Vector3(10,0,0)};
  game.aiAllies=[{pos:new THREE.Vector3(4,0,-2)}];
  const B={st:0};
  game.opUpdateTether(B,.016);
  const outer=B.tether.outer, core=B.tether.core;
  const positions=outer.geometry.attributes.position;
  let disposed=0;
  for(const o of [outer,core])for(const item of [o.material,o.geometry])
    item.addEventListener('dispose',()=>disposed++);
  for(let n=0;n<120;n++){
    B.st+=.016;
    game.player.pos.set(4+Math.sin(n*.1)*7,0,-2);
    game.opUpdateTether(B,.016);
    assert.equal(B.tether.outer,outer);
    assert.equal(B.tether.core,core);
    assert.equal(game.scene.children.length,1);
    assert.equal(outer.geometry.attributes.position,positions);
    assert.ok(positions.array.every(Number.isFinite));
  }
  assert.equal(disposed,0);
  assert.ok(positions.version>=120);
  B.climaxFired=true;
  game.opUpdateTether(B,.016);
  game.opClearTether(B);
  assert.equal(game.scene.children.length,0);
  assert.equal(disposed,4);
  const plume=vm.runInNewContext('('+section('storylive','function breathPlume() {','const BREATH_LOBE_V')+')()',{THREE});
  assert.ok(plume.index.array.every(i=>i<plume.attributes.position.count));
  assert.equal(plume.attributes.position.count,plume.attributes.uv.count);
  assert.equal(new Set(Array.from(plume.attributes.uv.array).filter((_,i)=>i%2===0)).size,48);
  plume.dispose();
  // Check the animated socket on both actual rigs. Head_3 is a horn.
  for (const file of ['ignaroth.glb','ignaroth_lite.glb']) {
    const glb=fs.readFileSync(path.join(__dirname,'../public/assets/models/bosses/giants',file));
    const end=20+glb.readUInt32LE(12);
    const {nodes,skins,accessors,bufferViews}=JSON.parse(glb.toString('utf8',20,end));
    const skin=skins[0], head=nodes.findIndex(n=>/head_2$/i.test(n.name));
    const joint=skin.joints.indexOf(head);
    assert.ok(joint>=0 && nodes[head].children.some(i=>/head_3$/i.test(nodes[i].name)));
    const acc=accessors[skin.inverseBindMatrices], view=bufferViews[acc.bufferView];
    const at=end+8+(view.byteOffset||0)+(acc.byteOffset||0)+joint*(view.byteStride||64);
    const inverse=new THREE.Matrix4().fromArray(Array.from({length:16},(_,i)=>glb.readFloatLE(at+4*i)));
    const skull=new THREE.Bone(),horn=new THREE.Bone();
    skull.name='tripoHead_2'; horn.name='tripoHead_3'; skull.add(horn);
    skull.matrixAutoUpdate=false; skull.matrix.copy(inverse).invert();
    const B={tmpJaw:new THREE.Vector3()}, w={glbNode:skull,meshRoot:skull};
    const run=vm.runInNewContext('(function(){'+
      section('storylive','if (!B.jawScanned && w.glbNode)', 'const domeTh =')+
      section('storylive','let sx, sy, sz;\n          if (B.jawBone', 'const jawTh =')+
      '}})',{B,w});
    run();
    assert.equal(B.jawBone,skull);
    assert.ok(B.tmpJaw.distanceTo(new THREE.Vector3(0,.355,.35))<.0001,file+' muzzle');
  }
  console.log('PASS 120 tether frames, finisher cleanup and 48-lobe plume geometry');
}

function townDrawTests(){
  const game=vm.runInNewContext('({'+section('loadveil','lvTownDraws() {','lvWarm(skipBeach')+'})',{THREE});
  const scene=game.scene=new THREE.Scene(), camera=game.camera=new THREE.PerspectiveCamera();
  const visible=[new THREE.Points(),...Array.from({length:4},()=>new THREE.Mesh())];
  const hidden=new THREE.Mesh(), light=new THREE.DirectionalLight();
  hidden.layers.set(1);
  visible[1].layers.enable(2);
  scene.add(...visible,hidden,light);
  const before=scene.children.map(o=>o.layers.mask), seen=[];
  const screen={}, buffer={scissor:new THREE.Vector4(10,20,1920,1080),scissorTest:false};
  let target=screen;
  game.fxOn=true;
  game.composer={readBuffer:buffer};
  const r=game.renderer={
    getContext:()=>({fenceSync(){}}),properties:{get:m=>({currentProgram:m})},
    getRenderTarget:()=>target,setRenderTarget:t=>target=t,toneMapping:THREE.ACESFilmicToneMapping,
    render(){
      assert.equal(target,buffer);
      assert.deepEqual(buffer.scissor.toArray(),[0,0,8,8]);
      assert.equal(buffer.scissorTest,true);
      assert.equal(r.toneMapping,THREE.NoToneMapping);
      assert.ok(camera.layers.test(light.layers));
      assert.ok(!camera.layers.test(hidden.layers));
      for(const o of visible)if(camera.layers.test(o.layers))seen.push(o);
    }
  };
  const check=()=>{
    assert.equal(target,screen);
    assert.deepEqual(buffer.scissor.toArray(),[10,20,1920,1080]);
    assert.equal(buffer.scissorTest,false);
    assert.equal(r.toneMapping,THREE.ACESFilmicToneMapping);
    assert.deepEqual(scene.children.map(o=>o.layers.mask),before);
  };
  const passes=game.lvTownDraws();
  assert.equal(passes.length,3);
  for(const draw of passes){draw();check();}
  assert.equal(seen.length,visible.length);
  assert.ok(visible.every(o=>seen.includes(o)));
  r.render=()=>{throw Error('interrupted');};
  assert.throws(passes[1],/interrupted/); check();
  // the lowest setting needs the small first draws most: without them the first full one stopped for 0.8-2.5 s
  game._ultraLow=true;
  assert.equal(game.lvTownDraws().length,3);
  game._ultraLow=false; r.getContext=()=>({});
  assert.equal(game.lvTownDraws().length,0);
}

function potionTests(){
  let now=0;
  const game=vm.runInNewContext(section('riftvfx','function makePotionMend()', 'function makeWarpVortexMat(')+
    ';({'+section('riftvfx','playPotionMend() {','_ensureRiftState() {')+'})',{THREE,performance:{now:()=>now}});
  game.scene=new THREE.Scene();
  game.player={pos:new THREE.Vector3(2,0,3)};
  game.terrainVisualHeight=()=>1.5;
  assert.ok(game.playPotionMend());
  const mesh=game._potionMend;
  game.player.pos.x=4;
  now=575;game.tickPotionMend();
  assert.deepEqual(mesh.position.toArray(),[4,1.5,3]);
  assert.equal(mesh.material.uniforms.life.value,.5);
  now=1150;game.tickPotionMend();
  assert.equal(mesh.parent,null);
  game.playPotionMend();
  assert.equal(game._potionMend,mesh);
  game._lv={};game.tickPotionMend();
  assert.equal(mesh.parent,null);
  assert.equal(game._mendOwner,null);
}

function arrivalTests(){
  const game=vm.runInNewContext('({'+section('meadows','mqFaceRoad() {','mqArrive() {')+'})',{M:{WORLD:{townRadius:46}}});
  const p=game.player={pos:new THREE.Vector3(0,0,6.5)};
  game.cameraPitch=.7;
  game.cameraZoom=20;
  game.mqArrive=()=>{};
  game.mqFaceRoad();
  assert.ok(Math.abs(Math.cos(game.cameraYaw-p.yaw)+1)<1e-6);
  assert.ok(Math.cos(p.yaw)>.95);
  const yaw=game.cameraYaw;
  for(const input of ['idle','move','orbit','wheel','attack']){
    let end=0;
    game.cameraYaw=yaw;game.cameraZoom=20;game.mouseDownLeft=false;
    const E={shot:{t:0,blend:1,max:2.65,yaw,pitch0:.7,zoom0:20,x:0,z:6.5}};
    game.mqEndShot=()=>{end++;};
    p.pos.x=input==='move'?1:0;
    if(input==='orbit')game.cameraYaw+=.1;
    if(input==='wheel')game.cameraZoom++;
    if(input==='attack')game.mouseDownLeft=true;
    const current=[game.cameraYaw,game.cameraZoom,game.cameraPitch];
    let i=0;
    while(!end&&i++<180){
      const old=E.shot.blend;
      game.mqEntryTick(E,p,1/60);
      assert.ok(E.shot.blend<=old);
    }
    assert.equal(end,1);
    assert.equal(E.shot.blend,0);
    assert.ok(input==='idle'?i>=158:i<=41);
    assert.deepEqual([game.cameraYaw,game.cameraZoom,game.cameraPitch],current);
  }
}

async function rosterTests(){
  // A relational selector for this hidden menu caused Chrome to re-style
  // the full document whenever the combat HUD changed.
  const css=fs.readFileSync(path.join(__dirname,'../public/assets/entry.css'),'utf8');
  assert.doesNotMatch(css,/\.pane:has\(\.chars\)/);
  const classes=new Set();
  const pane={classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},querySelector:()=>null};
  const game=vm.runInNewContext(`({
    ${section('account','acctShowLogin(view, note) {','acctMsg(text,')}
    ${section('account','async acctShowChars(note) {','// the hero saved on this device')}
  })`,{document:{body:{classList:{remove(){}}}},window:{},ls:{get(){}},MAX_CHARS:6,
      CLASSES:{vanguard:{}},ago:()=>'',esc:s=>s});
  Object.assign(game,{_acct:{pane,mode:'guest'},player:{classId:'vanguard'},acctLegacySave:()=>null,
    acctLoadChars:async()=>[{name:'Ash',cls:'vanguard'}]});
  await game.acctShowChars();
  assert.ok(classes.has('has-roster'));
  assert.match(pane.innerHTML,/class="chars"/);
  game.acctShowLogin();
  assert.ok(!classes.has('has-roster'));
}

function plateTests(){
  const game=vm.runInNewContext(`({
    ${section('world','conColor(level) {','createMobNameplate(m) {')}
    ${section('world','drawMobNameplate(m, sp = m.nameplateSprite) {','// ---- per-frame mob visuals')}
  })`);
  game.player={level:4};
  let paints=0;
  const ctx={clearRect(){paints++;},measureText:()=>({width:60}),fillRect(){},strokeText(){},fillText(){}};
  const enemy={name:'Rift Rat',level:4,hp:20,maxHp:20,nameplateSprite:{userData:{ctx,canvas:{},tex:{}}}};
  game.drawMobNameplate(enemy);
  game.player.level=5;
  game.drawMobNameplate(enemy);
  assert.equal(paints,1,'no canvas upload for identical threats');
  game.player.level=7;
  game.drawMobNameplate(enemy);
  assert.equal(paints,2,'level changes the underline');
  enemy.hp=10;
  game.drawMobNameplate(enemy);
  assert.equal(paints,3,'damage still redraws the bar');
}

function mossTests(){
  const st={stage:5,v2:true,mq:{s:'moss'}}, events=[];
  const game=vm.runInNewContext(`({
    ${section('prologue','setOpBeacon(target) {','// 5. The Rift-Touched Alpha')}
    ${section('prologue','finishAlpha() {','// starting-zone quests finish')}
    ${section('meadows','mqHandoff() {','mqRingBanner(fresh) {')}
    rewardsTick(dt){
      ${section('rewards','this._rwTrk = (this._rwTrk === undefined', '  });')}
  })`,{window:{},mark(){},LY:[],say(){},banner(){throw Error('Ring banner would overwrite this');}});
  const front=new THREE.Vector3(22,0,61), pos=new THREE.Vector3(11,0,89);
  const beacon={target:pos.clone(),g:new THREE.Group()};
  Object.assign(game,{openingState:()=>st,mqState:()=>st,_rwTrk:1,_deathSave:{},_opBeacon:beacon,
    mmoState:{opening:st},player:{pos,level:4},_opAlpha:{pos},mqSites:()=>({ringFront:front}),
    mqRoots(){},mqRingBanner:()=>events.push('ring'),mqSave:()=>events.push('save'),
    generateItem:o=>o,pickupItem:it=>events.push(it.rarity),opAutoEquip:()=>events.push('equip'),
    questDefs:[{zone:'meadows',kind:'kill',minLevel:1}],questStatus:()=> 'available',
    activateQuest:()=>events.push('quest'),updateStoryTrackerUI:()=>events.push('tracker')});
  game.finishAlpha();
  game.finishAlpha();
  assert.deepEqual(events,['epic','equip','save','quest','ring']);
  assert.equal(st.stage,7);
  assert.equal(st.mq.s,'ring');
  assert.equal(game._opBeacon,beacon);
  assert.ok(beacon.target.equals(front));
  assert.equal(game._deathSave.ringTracker,true);
  game._deathSave=null;
  game.rewardsTick(.13);
  assert.equal(events.at(-1),'tracker');
}

function levelTests(){
  for(const mode of ['regular','moss','finale','changed hero','changed quest','level advanced']){
    const jobs=[], events=[];
    const game=vm.runInNewContext('({'+section('rpg','gainXP(amount, showText) {','rollRarity(bonus')+'})',{
      W:{levelCap:50},M:{xpToNext:()=>100},setTimeout:(fn,ms)=>jobs.push({fn,ms})
    });
    const record=event=>()=>events.push(event);
    Object.assign(game,{_deathSave:{ringTracker:mode==='moss'},_mq:{finale:mode!=='regular'&&mode!=='moss'},aiAllies:[],
      player:{level:4,xp:90,pos:{}},audio:{playLevelUp:record('sound'),playVoice:record('voice')},
      recalcPlayerStats:record('stats'),spawnVFXFlipbook:record('ring'),spawnFloatingText:record('text'),
      addChatMessage:record('chat'),saveHeroToSupabase:record('save'),updateStoryTrackerUI:record('tracker')});
    game.gainXP(125,false);
    assert.equal(game.player.level,6);
    assert.equal(game.player.xp,15);
    assert.ok(events.includes('save')&&events.includes('stats'));
    if(mode==='regular'||mode==='moss'){
      assert.equal(jobs.length,0);
      assert.ok(events.includes('ring'));
      assert.equal(events.includes('tracker'),mode==='regular');
      continue;
    }
    assert.deepEqual(events,['stats','sound','voice','chat','save']);
    assert.equal(jobs.length,1);
    assert.equal(jobs[0].ms,160);
    if(mode==='changed hero')game.player={};
    if(mode==='changed quest')game._mq={};
    if(mode==='level advanced')game.player.level++;
    jobs[0].fn();
    assert.deepEqual(events.slice(5), mode==='finale'?['ring','text','tracker']:mode==='level advanced'?['tracker']:[]);
  }
}

function finaleTests(){
  const run=(stale=false)=>{
    const queue=[],events=[];
    let clock=0,after;
    const record=name=>events.push([name,clock]);
    const ctx={
      window:{CR_HAPPY:()=>record('happy')},
      document:{createElement:()=>({})},
      setTimeout:(fn,ms)=>queue.push({fn,at:clock+ms}),
      afterTalk:fn=>{after=fn;},UI:()=>({}),LY:'Lyra',V:()=>({}),groundY:()=>0,
      banner:()=>record('reward'),caption:name=>record(name),
      say:()=>record('voice'),bars:()=>record('bars')
    };
    const game=vm.runInNewContext('({'+section('meadows','mqFinale(m) {','mqClearFx(kind) {')+'})',ctx);
    const state={mq:{s:'fung'}};
    Object.assign(game,{player:{name:'Hero',pos:new THREE.Vector3()},_mq:{},
      mqState:()=>state,mqSave:()=>record('save'),mqGlow(){},generateItem:()=>({}),
      pickupItem:()=>record('item'),mqEndShot(){this._mq.shot=null;},
      mqRoadAhead:()=>record('guide'),flushEpisodeNotices:()=>record('flush')});
    game.mqFinale();
    assert.equal(state.mq.s,'done');
    assert.deepEqual(events,[['save',0],['item',0]]);
    if(stale)game._mq={};
    ctx.setTimeout(after,6000);
    while(queue.length){
      queue.sort((a,b)=>a.at-b.at);
      const job=queue.shift();clock=job.at;job.fn();
    }
    if(stale)assert.equal(events.length,2);
    else {
      assert.deepEqual(events.map(e=>e[0]),['save','item','bars','voice','THE SPORES WHISPER','EPISODE I COMPLETE','reward','happy','guide','flush']);
      assert.equal(events.at(-2)[1],10800);
      assert.ok(!game._mq.finale);
    }
  };
  run();run(true);
}

shaderTests().then(startupTests).then(veilTests).then(patrolTests).then(rosterTests).then(()=>{
  campTests();
  ringTests();
  markerTests();
  waterTests();
  rewardQueueTests();
  coveFlightTests();
  castBarTests();
  dragonTests();
  townDrawTests();
  potionTests();
  arrivalTests();
  plateTests();
  mossTests();
  levelTests();
  finaleTests();
  actorTests();
  glyphTests();
  roadTests();
  cullingTests();
  signalTests();
  console.log('PASS hero roster state, Mossbelly rewards, Ring handoff and camp targeting, ambient, scripted and teleport model readiness, staged startup and prop equivalence, town MSAA cleanup, gull flight and replay, boss cast text and interrupts, town batches, potion cleanup, loading veil success and recovery, level-up pacing, deferred reward cards, Fairy Ring trail reuse, minimap and world markers, live water depth, boss patrol equivalence, finale rewards and stale callbacks, rig visibility and re-entry, shader overlap and fallbacks, shadow belt, 240 camera frames identical to full repacks, minimap, spore reuse, warm and fresh road equivalence');
}).catch(e=>{console.error(e);process.exitCode=1});

// The account wrapper is present while a guest is still choosing a hero.
{
  const context={window:{CR_ACCOUNT:{playing:null}},localStorage:{getItem:()=>null}};
  const saves=vm.runInNewContext('({'+section('talents','talentsRemoteOff() {','talentsMarkNoColumn() {')+'})',context);
  saves.heroSaveToken='hero_legacy';
  assert.equal(saves.talentsRemoteOff(),false);
  saves._newHeroToken=true;
  assert.equal(saves.talentsRemoteOff(),true);
  saves._newHeroToken=false;
  for (const token of ['char_123','g_123']){
    saves.heroSaveToken=token;
    assert.equal(saves.talentsRemoteOff(),true);
  }
  context.window.CR_ACCOUNT.playing={mode:'guest'};
  saves.heroSaveToken='hero_legacy';
  assert.equal(saves.talentsRemoteOff(),true);
}
