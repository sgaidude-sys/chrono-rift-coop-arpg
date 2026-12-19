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
fs.writeFileSync(path.join(__dirname,'../public/assets/js/three-r128.js'),
  code.replace(marker, () => '\n/* Chrono-Rift r128 extension. Source in tools/build_three_prelink.js */\nthis.prelink=' + prelink.toString() + ';\nthis.stageGeometry=' + stageGeometry.toString() + ';\n' + marker));
