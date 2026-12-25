/* =============================================================================
 * mmo_matter.js — what buildings, props and the Rift Depths are made of (part of the physically based look)
 *  CR_MATTER.uv(key, geo, box, x, z)  texture coordinates that follow the piece: grain runs along a beam, stone
 *                                     courses run along a low wall, round and odd shapes never stretch a scan
 *  CR_MATTER.arch(mats)               settlement metals, cloth, leaves
 *  CR_MATTER.masonry(shader, key)     damp footings, run-off, worn and rounded edges on the scanned walls
 *  CR_MATTER.depths(solid, floor, dais, centre, R)  slabs, joints, chips and torchlight in the Rift Depths halls
 *  All of it is off with ?pbr=0, on phones and with ?fx=low (CR_PBR.on).
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (typeof THREE === 'undefined' || !K || !K.on) return;
  const M = window.CR_MATTER = {};
  const SCAN = { stone: 1, stoneDark: 1, plaster: 1, timber: 1, slate: 1, shingleWarm: 1 };
  const EDGED = { stone: 1, stoneDark: 1, timber: 1 };
  const S = .36, frac = (x) => x - Math.floor(x);

  // geo: not indexed, still in its own space. box: [w, h, d] for plain boxes. round: 1 for upright cylinders and cones
  M.uv = (key, g, box, round, wx, wz) => {
    if (!SCAN[key] || !g.attributes.uv) return;
    const p = g.attributes.position.array, u = g.attributes.uv.array, n = p.length / 3;
    if (box && EDGED[key]) {                                            // where on its face each corner sits: the shader wears the edges
      const N = g.attributes.normal.array, e = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const nx = Math.abs(N[i * 3]), ny = Math.abs(N[i * 3 + 1]), a = nx > .7 ? 2 : 0, b = ny > .7 ? 2 : 1, A = box[a], B = box[b];
        if (Math.min(A, B) < .09) continue;
        e.set([p[i * 3 + a] + A / 2, p[i * 3 + b] + B / 2, A, B], i * 4);
      }
      g.setAttribute('aEdge', new THREE.BufferAttribute(e, 4));
    }
    if (key === 'timber') {
      g.computeBoundingBox();
      const b = g.boundingBox, d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], L = d[1] >= d[0] && d[1] >= d[2] ? 1 : d[0] >= d[2] ? 0 : 2;
      const thin = Math.max(d[(L + 1) % 3], d[(L + 2) % 3]) < .7, ou = thin ? frac(wx * 12.989 + wz * 4.1) : 0, ov = thin ? frac(wx * 7.23 + wz * 9.37 + d[L] * 3.3) : 0;
      for (let t = 0; t < n; t += 3) {
        const ax = facing(p, t * 3), end = ax === L, c = end ? (L + 1) % 3 : 3 - L - ax, f = end ? (L + 2) % 3 : L, k = end ? .09 : S;
        for (let i = t; i < t + 3; i++) { u[i * 2] = p[i * 3 + f] * k + ou; u[i * 2 + 1] = p[i * 3 + c] * k + ov; }
      }
      return;
    }
    if (key === 'slate' || key === 'shingleWarm') return;               // laid by the roof builders, eaves to ridge
    if (box) {
      const small = Math.max(box[0], box[2]) < 4 && box[1] < 1.1, along = small && box[2] > box[0] * 1.4;
      if (small) for (let i = 0; i < n; i++) {                          // kerbs, benches, copings: smaller stones, laid lengthways
        const N = g.attributes.normal.array, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], o = frac(wx * .37 + wz * .73);
        if (Math.abs(N[i * 3 + 1]) > .7) { u[i * 2] = (along ? z : x) * .46 + o; u[i * 2 + 1] = (along ? x : z) * .46 + o; }
        else { u[i * 2] = (Math.abs(N[i * 3]) > .7 ? z : x) * .46 + o; u[i * 2 + 1] = y * .46 + o * 3; }
      }
      return;
    }
    if (round) {                                                        // true height on the side, flat across the ends
      const N = g.attributes.normal.array; g.computeBoundingBox(); const b = g.boundingBox, h = Math.max(.01, b.max.y - b.min.y);
      for (let t = 0; t < n; t += 3) {
        const flat = facing(p, t * 3) === 1 && Math.abs(N[t * 3 + 1]) > .98;
        for (let i = t; i < t + 3; i++) if (flat) { u[i * 2] = p[i * 3] * S; u[i * 2 + 1] = p[i * 3 + 2] * S; } else u[i * 2 + 1] = (p[i * 3 + 1] - b.min.y) * S;
      }
      return;
    }
    for (let t = 0; t < n; t += 3) {                                    // anything else: only where the picture is stretched, squashed or huge
      const i = t * 3, j = t * 2, e1 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], e2 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const a = e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2], b = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], c = e2[0] * e2[0] + e2[1] * e2[1] + e2[2] * e2[2], det = a * c - b * b;
      if (det < 1e-10) continue;
      const dens = (k) => { const q = u[j + 2 + k] - u[j + k], r = u[j + 4 + k] - u[j + k], x = (q * c - r * b) / det, y = (r * a - q * b) / det; return Math.sqrt(Math.max(0, x * x * a + 2 * x * y * b + y * y * c)); };
      const U = dens(0), V = dens(1);
      if (Math.min(U, V) > .2 && Math.max(U, V) < .8) continue;
      const ax = facing(p, i), f = ax === 0 ? 2 : 0, h = ax === 1 ? 2 : 1;
      for (let q = t; q < t + 3; q++) { u[q * 2] = p[q * 3 + f] * S; u[q * 2 + 1] = p[q * 3 + h] * S; }
    }
  };
  function facing(p, i) {                                               // the axis a triangle looks along most
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const x = Math.abs(ay * bz - az * by), y = Math.abs(az * bx - ax * bz), z = Math.abs(ax * by - ay * bx);
    return y >= x && y >= z ? 1 : x >= z ? 0 : 2;
  }

  // ---- metals, cloth and leaves of the settlements (before their first draw) ----
  M.arch = (m) => {
    m.iron.color.setHex(0x565b63); m.iron.metalness = .82; m.iron.roughness = .52; K.detail(m.iron, 'metal', { scale: 1.6, strength: .006 });
    m.gold.color.setHex(0xc79a45); m.gold.metalness = .9; m.gold.roughness = .38; K.detail(m.gold, 'metal', { scale: 2, strength: .004 });
    for (const k of ['canvasNavy', 'canvasCrimson', 'banner']) { m[k].metalness = 0; m[k].roughness = .95; m[k].envMapIntensity = .8; K.detail(m[k], 'weave', { scale: 3.2, strength: .006 }); }
    m.plaster.metalness = m.stone.metalness = m.stoneDark.metalness = m.timber.metalness = 0;
    m.windowGlow.color.multiplyScalar(.6); m.windowGlow.roughness = .16; m.windowGlow.metalness = 0; m.windowGlow.envMapIntensity = 1.5;
    m.snow.color.multiplyScalar(.74); m.snow.metalness = 0; m.snow.roughness = .75; m.snow.envMapIntensity = .8; K.detail(m.snow, 'skin', { scale: .5, strength: .05 });    // room above for the sun, so drifts keep their shape
    m.foliage.color.setHex(0x2f4523); m.foliage.metalness = 0; m.foliage.roughness = .95; K.detail(m.foliage, 'grain', { scale: .7, strength: .06 });
    m.notice.metalness = 0;
  };
  // baked tints of the meadow settlements: grey slate and stone instead of blue
  M.TINT = { stoneDark: [.86, .90, 1.0], slate: [.70, .78, .94], shingleWarm: [1.16, .84, .74] };

  // ---- weather on the scanned walls: two texture reads ----
  const WEAR = { stone: [1, 1, .8, 1], stoneDark: [1, 1, .7, 1], plaster: [.7, 1, .3, 0], timber: [.7, .8, .3, .8], slate: [.9, 0, .5, 0], shingleWarm: [.8, 0, .5, 0] };
  const BEVEL = `
      {
        vec3 wsx = dFdx(-vViewPosition), wsy = dFdy(-vViewPosition), wg1 = cross(wsy, normal), wg2 = cross(normal, wsx);
        vec3 wgr = sign(dot(wsx, wg1)) * (dFdx(wD) * wg1 + dFdy(wD) * wg2); float wgl = dot(wgr, wgr);
        if (wD < .045 && wPx < .02 && wgl > 1e-20) normal = normalize(normal - wgr * inversesqrt(wgl) * (1. - wD / .045) * .7 * uWK.w);
      }`;
  M.masonry = (sh, key) => {
    sh.uniforms.uWear = { value: K.tile('stone') }; sh.uniforms.uWK = { value: new THREE.Vector4(...(WEAR[key] || WEAR.stone)) };
    sh.vertexShader = 'attribute vec4 aEdge; varying vec4 vWE; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWE = aEdge; vWP = position; vWN = normal;');
    sh.fragmentShader = 'uniform sampler2D uWear; uniform vec4 uWK; varying vec4 vWE; varying vec3 vWP; varying vec3 vWN;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `
      float wUp = abs(vWN.y); vec2 wT = vec2(-vWN.z, vWN.x);
      vec2 wQ = wUp > .75 ? vWP.xz : vec2(dot(vWP.xz, wT / max(length(wT), .01)), vWP.y);
      float wA = clamp((texture2D(uWear, wQ * .13).r - .5) * 3. + .5, 0., 1.), wB = texture2D(uWear, vec2(wQ.x * .23, wQ.y * .05) + .37).r;
      float wD = vWE.z > 0. ? min(min(vWE.x, vWE.z - vWE.x), min(vWE.y, vWE.w - vWE.y)) : 9., wPx = min(fwidth(wD), 1.);
      float wDamp = (1. - smoothstep(.04, .35 + 1.2 * wA, vWP.y)) * (1. - smoothstep(.6, .8, vWN.y)) * uWK.y;
      float wRun = smoothstep(.50, .70, wB) * (1. - smoothstep(.3, .6, wUp)) * uWK.z;
      float wWorn = uWK.w * (1. - smoothstep(.01, .05, wD + (wA - .5) * .07)) * (1. - smoothstep(.02, .06, wPx));
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.78, .79, .83), vec3(1.18, 1.15, 1.09), wA), uWK.x);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.56, .53, .43), wDamp * .75) * (1. - .28 * wRun);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + .015, wWorn * .7);
      #include <color_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (.88 + .26 * wA) + .12 * wDamp - .10 * wWorn, .3, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + BEVEL);
  };
  // ---- the Rift Depths halls: one set of numbers for all five bands, so a new band only changes uniforms ----
  // how each band's floor and wall answer light: floor roughness, floor metal, how uneven the slabs lie, wall roughness, floor brightness
  const BANDS = [[.90, 0, 1, .92, .92], [.40, 0, .5, .62, 1.08], [.80, 0, 1.1, .86, .95], [.55, .35, .7, .60, 1.15], [.48, .08, .6, .66, 1]];
  const DU = { uDK: { value: new THREE.Vector4(.9, 0, 1, .92) }, uDC: { value: new THREE.Vector3() }, uDT: { value: null }, uDF: { value: new THREE.Color(1, .6, .3) }, uDB: { value: 1 } };
  M.depthsBand = (bi, flame) => {
    const b = BANDS[bi] || BANDS[0]; DU.uDK.value.set(b[0], b[1], b[2], b[3]); DU.uDB.value = b[4];
    const c = DU.uDF.value.setHex(flame), m = Math.max(c.r, c.g, c.b, .01); c.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), .12);
  };
  const DV = (sh) => { sh.vertexShader = 'varying vec3 vDW; varying vec3 vDN; varying float vDM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDW = (modelMatrix * vec4(position, 1.)).xyz; vDN = mat3(modelMatrix) * normal; vDM = floor(uv.x / 8. + .001);'); Object.assign(sh.uniforms, DU); };
  const DP = `uniform vec4 uDK; uniform vec3 uDC; uniform sampler2D uDT; uniform vec3 uDF; uniform float uDB; varying vec3 vDW; varying vec3 vDN; varying float vDM;
    float dH1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    // slope of a height given its change to the next pixel each way (read from the mipmapped tile, so it is smooth and fades with distance)
    vec3 dTilt(vec3 N, vec3 vp, vec2 dh) {
      vec3 sx = dFdx(vp), sy = dFdy(vp), g1 = cross(sy, N), g2 = cross(N, sx); float det = dot(sx, g1);
      vec3 q = abs(det) * N - sign(det) * (dh.x * g1 + dh.y * g2); float L = dot(q, q); return L > 1e-24 ? q * inversesqrt(L) : N;
    }\n`;
  // the two nearest braziers of the nine (every 40 degrees, none in front of the way out) really light the stone
  const TORCH = `#include <lights_fragment_begin>
      {
        vec3 tp = vDW - uDC; float ta = degrees(atan(tp.z, tp.x)), t0 = floor((ta - 110.) / 40.);
        for (int i = 0; i < 2; i++) {
          float an = 110. + 40. * (t0 + float(i)); if (abs(mod(an - 270. + 180., 360.) - 180.) < 5.) continue;
          vec3 tl = vec3(cos(radians(an)) * TORCH_R, 3.1, sin(radians(an)) * TORCH_R) - tp; float d2 = dot(tl, tl), fall = max(0., 1. - d2 / 170.);
          IncidentLight fire; fire.visible = true; fire.direction = normalize((viewMatrix * vec4(tl, 0.)).xyz);
          fire.color = uDF * 13. * fall * fall / (d2 + 2.5);
          RE_Direct(fire, geometry, material, reflectedLight);
        }
      }`;
  M.depths = (solid, floor, dais, ch, R) => {
    DU.uDC.value.set(ch.x, 0, ch.z); DU.uDT.value = K.tile('stone'); const torch = TORCH.replace(/TORCH_R/g, (R - .9).toFixed(1));
    const hook = (m, key, fn) => { const prev = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); DV(sh); sh.fragmentShader = DP + fn(sh.fragmentShader).replace('#include <lights_fragment_begin>', torch); }; m.customProgramCacheKey = () => key; };
    const rock = (f, joints) => f.replace('#include <color_fragment>', `
        vec3 dA = abs(vDN); vec2 dQ = dA.y > .7 ? vDW.xz : dA.x > dA.z ? vDW.zy : vDW.xy;
        float d1 = texture2D(uDT, dQ * .19).r, d2 = texture2D(uDT, dQ * .83 + .31).r, dV = clamp((d1 - .5) * 3. + .5, 0., 1.);
        float dMet = step(.5, vDM) * step(vDM, 1.5), dIce = step(1.5, vDM) * step(vDM, 2.5), dCl = step(2.5, vDM), dSt = 1. - min(1., dMet + dIce + dCl);
        float dRough, dMetal; vec2 dRel = vec2(texture2D(uDT, dQ * .83 + .31 + dFdx(dQ) * .83).r, texture2D(uDT, dQ * .83 + .31 + dFdy(dQ) * .83).r) - d2;
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.76, .77, .80), vec3(1.20, 1.17, 1.12), dV * .55 + clamp((d2 - .5) * 3. + .5, 0., 1.) * .45), 1. - .55 * dCl);
        diffuseColor.rgb *= mix(1., .62 + .38 * smoothstep(.0, 1.3, vDW.y - .3 * dV), dSt * step(dA.y, .7));                    // soot and dust at the foot
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.25, .62, .34), vec3(1.5), smoothstep(.25, .75, dV)), dMet * .5);     // rust in the hollows, bare metal where it is rubbed
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(.8, 1.35, smoothstep(.45, .75, d2)), dIce);
        ${joints}
        #include <color_fragment>`);
    hook(solid, 'dp-solid-1', (f) => rock(f, `dRough = mix(mix(uDK.w + .16 * (d2 - .5), .44 + .4 * (1. - dV), dMet), .16 + .5 * smoothstep(.4, .7, dV), dIce); dMetal = .85 * dMet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(dRough, .95, dCl), .14, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float far = 1. - smoothstep(26., 60., length(vViewPosition)); vec3 bw = vec3(.333);
          vec2 bj = (vec2(dot(texture2D(map, vUv + dFdx(vUv)).rgb, bw), dot(texture2D(map, vUv + dFdy(vUv)).rgb, bw)) - dot(texture2D(map, vUv).rgb, bw)) * step(.01, dSt);
          normal = dTilt(normal, -vViewPosition, (dRel * (.03 + .05 * dSt) * (1. - .6 * dIce) * (1. - dCl) + bj * .11) * far); }`));
    // the floor's slabs are the same rings its picture is painted from: each lies at its own angle, with worn edges
    hook(floor, 'dp-floor-1', (f) => rock(f, `
        vec2 fP = vDW.xz - uDC.xz; float fR = length(fP), fN = fR / FLOOR_R, k = step(.17, fN) + step(.3, fN) + step(.43, fN) + step(.56, fN) + step(.7, fN) + step(.84, fN);
        float in0 = k < .5 ? 0. : k < 1.5 ? .17 : k < 2.5 ? .3 : k < 3.5 ? .43 : k < 4.5 ? .56 : k < 5.5 ? .7 : .84, in1 = k < .5 ? .17 : k < 1.5 ? .3 : k < 2.5 ? .43 : k < 3.5 ? .56 : k < 4.5 ? .7 : k < 5.5 ? .84 : 1.;
        float fC = 6. + 7. * k, fA = (atan(fP.y, fP.x) - k * .21) / 6.2831853 * fC, fI = mod(floor(fA), fC), fF = fract(fA);
        float fJ = min(min(fN - in0, in1 - fN) * FLOOR_R, min(fF, 1. - fF) * 6.2831853 / fC * fR), fChip = fJ + (d2 - .5) * .16 + (dV - .5) * .06, fOn = smoothstep(.015, .085, fChip);
        float id = dH1(vec2(k, fI)), id2 = dH1(vec2(fI + 7., k));
        diffuseColor.rgb *= (.86 + .28 * id) * mix(.72, 1., fOn) * uDB;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.22, smoothstep(.10, .16, fChip) * (1. - smoothstep(.16, .34, fChip)) * .7);   // edges rubbed pale by feet
        float wornIn = smoothstep(.35, .75, dV * .7 + id2 * .3);
        dRough = clamp(uDK.x + .22 * (id - .5) + .30 * (1. - wornIn) * (1. - uDK.x) + .30 * (1. - fOn), .2, 1.); dMetal = uDK.y * fOn;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float far = 1. - smoothstep(24., 55., length(vViewPosition)); vec3 lean = vec3((id - .5) * .13, 0., (id2 - .5) * .13) * uDK.z * fOn;
          // worn shoulders fall away towards the joint
          vec2 rad = fP / max(fR, .01), away = min(fF, 1. - fF) * 6.2831853 / fC * fR < min(fN - in0, in1 - fN) * FLOOR_R ? vec2(-rad.y, rad.x) * (fF < .5 ? -1. : 1.) : rad * (fN - in0 < in1 - fN ? -1. : 1.);
          float sh = (1. - smoothstep(.03, .17, fChip)) * step(.0, fJ) * far; lean.xz += away * sh * .55;
          normal = normalize(normal + (viewMatrix * vec4(lean, 0.)).xyz); normal = dTilt(normal, -vViewPosition, dRel * .05 * far * (.3 + .8 * uDK.x)); }`).replace(/FLOOR_R/g, (R + .8).toFixed(1)));
    hook(dais, 'dp-dais-1', (f) => rock(f, 'dRough = uDK.x; dMetal = uDK.y * .6;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(dRough + .2 * (.5 - dV), .2, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = dTilt(normal, -vViewPosition, dRel * .04);'));
  };
})();
