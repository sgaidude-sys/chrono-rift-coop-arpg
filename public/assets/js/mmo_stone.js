/* =============================================================================
 * mmo_stone.js : painted stone, moss and worn edges for models that carry no pictures
 *  CR_STONE.gate(mat)   the Rift Gate: vertex alpha says what a point is (0-.6 stone, how mossy; .8 leaf; 1 gold)
 *  CR_STONE.GLSL        the brush itself, shared with the rocks (mmo_envmodels.js)
 *  One tileable 128 px tile, made on first use. Rounded edges need no extra data: across a bevel the two
 *  corner normals blend, so the blended normal is shorter than one. That is where stone wears pale.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof THREE === 'undefined') return;
  let tile = null;
  const K = window.CR_STONE = { tile: () => tile || (tile = { value: window.CR_PBR ? CR_PBR.tile('stone') : new THREE.Texture() }) };
  K.GLSL = `
    uniform sampler2D uStoneT; varying vec3 vStP; varying vec3 vStN; varying float vStUp;
    // x: fine grain, y: broad washes, z: brush strokes running down the faces
    vec3 stBrush(vec3 p, vec3 n) {
      vec3 a = abs(n); vec2 q = a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? p.zy : p.xy;
      return vec3(texture2D(uStoneT, q * .62).r, texture2D(uStoneT, q * .11 + .37).r, texture2D(uStoneT, vec2(q.x * .45 + q.y * .06, q.y * .12) + .71).r);
    }
    vec3 stPaint(vec3 c, vec3 b, float wear, float moss) {
      float w = b.z * .62 + b.y * .38, lo = smoothstep(.43, .49, w), hi = smoothstep(.555, .60, w);      // three flat tones with a soft brush border
      c *= (.70 + .24 * lo + .24 * hi) * (1. + (b.x - .5) * .55) * mix(vec3(.90, .97, 1.12), vec3(1.07, 1.02, .93), lo * .6 + hi * .4);
      float e = smoothstep(.03, .15, 1. - length(vNormal)) * smoothstep(.40, .56, b.x * .5 + b.y * .5);
      c = mix(c, c * 1.45 + .03, e * wear);
      // moss: soft cushions with a clean painted border, sunny on top
      float m = moss + ((b.y - .5) * 1.5 + (b.x - .5) * .7) * smoothstep(.12, .40, moss), k = smoothstep(.47, .54, m), lip = smoothstep(.38, .47, m) * (1. - k);
      c *= 1. - .34 * lip;
      return mix(c, mix(vec3(.026, .050, .020), vec3(.078, .108, .036), clamp(smoothstep(.36, .70, b.x) * .6 + smoothstep(.5, 1., m) * .45, 0., 1.)), k);
    }
    // the same strokes read as chisel marks: free relief, taken from how the brush changes across the screen
    vec3 stRelief(vec3 N, vec3 b) {
      vec3 a = abs(normalize(vStN)); float top = max(a.x, max(a.y, a.z)), mid = a.x + a.y + a.z - top - min(a.x, min(a.y, a.z));
      if (top - mid < .06 || length(vNormal) < .985) return N;             // where the brush changes side, and on worn edges: no marks
      float h = b.z * .085 + b.x * .030; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), g1 = cross(sy, N), g2 = cross(N, sx); float det = dot(sx, g1);
      vec3 q = abs(det) * N - sign(det) * (dFdx(h) * g1 + dFdy(h) * g2); float L = dot(q, q); q = L > 1e-24 ? q * inversesqrt(L) : N; return dot(q, N) > .55 ? q : N;
    }`;
  const has = (sh) => sh.fragmentShader.indexOf('#include <color_fragment>') >= 0;
  K.gate = (mat) => {
    if (!mat || mat.userData.crStone) return mat; mat.userData.crStone = 1;
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      if (!has(sh)) return;
      sh.uniforms.uStoneT = K.tile();
      sh.vertexShader = 'varying vec3 vStP; varying vec3 vStN; varying float vStUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStP = position; vStN = normal; vStUp = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', K.GLSL + '\nvoid main() {')
        .replace('#include <color_fragment>', `float stA = vColor.a, stGold = step(.9, stA), stLeaf = step(.7, stA) - stGold;
          diffuseColor.rgb *= vColor.rgb; vec3 stB = stBrush(vStP, normalize(vStN));
          if (stLeaf < .5) diffuseColor.rgb = stGold > .5 ? diffuseColor.rgb * mix(.80, 1.16, stB.y) : stPaint(diffuseColor.rgb, stB, .8, stA < .02 ? -1. : stA / .6);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .30 + .22 * stB.x, stGold);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = .62 * stGold;');
    };
    mat.customProgramCacheKey = () => key + '|crStone1';
    mat.needsUpdate = true; return mat;
  };
})();
