// Rebuild the local, MIT-licensed r128 distribution from the offline builder's
// pinned CDN download. Never apply this patch to another version of Three.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname,'vendor_cache/three.min.js'));
if (crypto.createHash('sha256').update(src).digest('hex') !==
    '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2') throw Error('Expected Three r128');
const marker = 'this.compile=function(t,e){d=rt.get(t)';
const code = src.toString();
if (code.split(marker).length !== 2) throw Error('Renderer signature changed');

// r128 compile() calls getUniforms synchronously on each new program, which
// serializes the entire shader queue. Acquire one reference per unique key
// without touching any live material's currentProgram, bindings or uniforms.
// rt = render states, et = WebGLPrograms. Standard compile/render finalizes
// bindings later. Return a release callback, including for a cancelled load.
function prelink(scene, camera, objects, held) {
  const state = rt.get(scene);
  state.init();
  scene.traverseVisible(light => {
    if (!light.isLight || !light.layers.test(camera.layers)) return;
    state.pushLight(light);
    if (light.castShadow) state.pushShadow(light);
  });
  state.setupLights();
  const submit = (object, material) => {
    const params = et.getParameters(material, state.state.lights.state, state.state.shadowsArray, scene, object);
    const key = et.getProgramCacheKey(params);
    if (held.has(key)) return;
    params.uniforms = et.getUniforms(material);
    material.onBuild(params, this);
    material.onBeforeCompile(params, this);
    // Even a successful getProgramInfoLog forces a GPU wait. Only skip
    // synchronous diagnostics during this opt-in pass, never during gameplay.
    const check = this.debug.checkShaderErrors;
    try {
      this.debug.checkShaderErrors = false;
      const program = et.acquireProgram(params, key);
      held.set(key, () => et.releaseProgram(program));
    } finally { this.debug.checkShaderErrors = check; }
  };
  for (const object of objects) {
    const mat = object.material;
    if (Array.isArray(mat)) mat.forEach(m => submit(object, m));
    else if (mat) submit(object, mat);
  }
}
// r128's WebGLObjects owns attribute versions and dispose listeners.
// Reuse that path for the town's first vertex uploads, without drawing or
// binding an index buffer on the current VAO. Draws still validate versions.
if (!code.includes("tt=new Ei(pt,$,K,Y)") || !code.includes("tt.update(t)")) throw Error("WebGLObjects signature changed");
function stageGeometry(object) {
  if (object.geometry && object.geometry.isBufferGeometry) tt.update(object);
}
// ---- first sight without a freeze -------------------------------------------------
// r128 reads a new program's uniforms the moment it is linked, which stops the page
// until the GPU driver has finished (100-300 ms on a slow one). While `linkLater` is
// on (mmo_smooth.js: the live world only, never behind a loading screen), an object
// that has not been drawn yet waits a few frames for its textures and its program.
// Anything already on screen keeps the old, blocking path, so nothing ever blinks out.
// pt = GL context, Z = material properties, J = textures.
function firstSight() {
  const ext = pt.getExtension('KHR_parallel_shader_compile'), stats = this.linkStats = { waits: 0, textures: 0, forced: 0, blocked: 0, frame: 0, spent: 0, made: 0 };
  const SLOTS = ['map', 'normalMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'gradientMap', 'bumpMap', 'specularMap', 'lightMap'];
  const late = o => { const n = performance.now(); return n - (o._lkAt || (o._lkAt = n)) > 6000; };
  this.linkLater = false;
  // Upload an unseen object's textures over several frames, `linkBudget` ms of them per frame.
  this.linkBudget = 5;
  const wants = t => t && t.isTexture && !t.isRenderTargetTexture && !t.isCubeTexture && !t.isVideoTexture && !t.isDataTexture3D && !t.isDataTexture2DArray && t.version > 0 && Z.get(t).__version !== t.version && t.image && t.image.complete !== false;
  this.linkTextures = (o, m) => {
    if (o._lk & 1 || m.isMeshDepthMaterial || m.isMeshDistanceMaterial) return true;
    if (m._lkTex === m.version || late(o)) return true;
    const put = t => {
      if (!wants(t)) return true;
      if (stats.spent >= this.linkBudget) return false;
      const at = performance.now(); this.initTexture(t); stats.spent += performance.now() - at + .2; stats.textures++;
      return true;
    };
    for (const k of SLOTS) if (!put(m[k])) { stats.waits++; return false; }
    if (m.uniforms) for (const k in m.uniforms) if (m.uniforms[k] && !put(m.uniforms[k].value)) { stats.waits++; return false; }
    m._lkTex = m.version;
    return true;
  };
  // Two new programs per frame at most: the driver's front end translates them one after another.
  this.linkMake = o => { if (o._lk || stats.made < 2 || late(o)) return true; stats.waits++; return false; };
  this.linkReady = (prog, o, m, props, lights) => {
    if (prog._lkDone) return true;
    const bit = m.isMeshDepthMaterial || m.isMeshDistanceMaterial ? 2 : 1;
    // Even asking "are you done?" waits for everything queued before it, so give the driver a few frames first.
    const young = prog._lkF !== undefined && stats.frame - prog._lkF < 5;
    if (!ext || !young && pt.getProgramParameter(prog.program, 0x91B1)) { o._lkAt = 0; return prog._lkDone = true; }
    // Already on screen: keep its previous program until the new one is linked, unless the lights changed.
    if (o._lk & bit && props.currentProgram && props.currentProgram !== prog && props._lkN === lights && !late(o)) { props._lkKeep = props.currentProgram; stats.kept = (stats.kept || 0) + 1; return false; }
    if (o._lk & bit) { stats.blocked++; if (this.linkLog) this.linkLog.push([performance.now() | 0, o.name || o.type, o.parent && o.parent.name, m.name || m.type, prog.cacheKey.replace(/^[\s\S]*?(?=highp|mediump)/, '').slice(0, 400)]); return true; }
    if (late(o)) { stats.forced++; return true; }
    stats.waits++;
    return false;
  };
}
const swaps = [
  ['else o.uniforms=et.getUniforms(t),t.onBuild(o,f),t.onBeforeCompile(o,f),h=et.acquireProgram(o,l),c.set(l,h),i.uniforms=o.uniforms;', 'else{if(f.linkLater&&!f.linkMake(n))return null;const lkN=et.programs.length;o.uniforms=et.getUniforms(t),t.onBuild(o,f),t.onBeforeCompile(o,f),h=et.acquireProgram(o,l),c.set(l,h),i.uniforms=o.uniforms;if(et.programs.length>lkN){h._lkF=f.linkStats.frame;f.linkStats.made++}}'],
  ['a=r.isMesh&&r.matrixWorld.determinant()<0,o=It(t,e,i,r);', 'a=r.isMesh&&r.matrixWorld.determinant()<0;if(this.linkLater&&!this.linkTextures(r,i))return;const o=It(t,e,i,r);if(null===o)return;r._lk|=i.isMeshDepthMaterial||i.isMeshDistanceMaterial?2:1;'],
  ['!0===u&&(p=Pt(n,e,i));', '!0===u&&(p=Pt(n,e,i));if(null===p){c.__version=-1;return null}if(c._lkStale){c._lkStale=false;c.__version=-1}'],
  ['const p=h.getUniforms(),m=Cr.seqWithValue(p.seq,u);', 'const lk=r.state.directional.length+"/"+r.state.point.length+"/"+r.state.spot.length+"/"+r.state.directionalShadow.length;if(f.linkLater&&!f.linkReady(h,n,t,i,lk)){const o=i._lkKeep;i._lkKeep=null;if(!o)return null;i.uniformsList=Cr.seqWithValue(o.getUniforms().seq,u);i._lkStale=true;return o}i._lkN=lk;const p=h.getUniforms(),m=Cr.seqWithValue(p.seq,u);']
];
let out = code;
for (const [a, b] of swaps) { if (out.split(a).length !== 2) throw Error('Signature changed: ' + a); out = out.replace(a, () => b); }
fs.writeFileSync(path.join(__dirname,'../public/assets/js/three-r128.js'),
  out.replace(marker, () => '\n/* Chrono-Rift r128 extension. Source in tools/build_three_prelink.js */\nthis.prelink=' + prelink.toString() + ';\nthis.stageGeometry=' + stageGeometry.toString() + ';\n(' + firstSight.toString() + ').call(this);\n' + marker));
