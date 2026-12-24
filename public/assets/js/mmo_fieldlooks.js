/* =============================================================================
 * CHRONO-RIFT  -  THE BOSSES OUT IN THE WORLD ARE NOT THE ONES FROM THE STORY
 * Every zone boss dies once in the story; the one that holds the arena afterwards has a
 * new name (MMO.fieldBoss) and, here, a new body.
 * Mycelord Fungaron and Grimtooth are fought in private story scenes. The bosses
 * that hold the Meadows and Whisperwood arenas (Mirecap, Briarjaw: MMO.fieldBoss)
 * share their rigs and duels, so they get their own hide and their own growths.
 *   paint(r,g,b,out)  repaints the hide texture, a strip at a time, once
 *   grow              what sticks out of the body: one skinned mesh on the same
 *                     skeleton, rooted in real points of the skin (one draw call)
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v, mix = (a, b, t) => a + (b - a) * t;
  const lum = (r, g, b) => (r * .3 + g * .59 + b * .11) / 255;
  const ramp = (o, l, a, b, c) => { const t = cl(l) * 2, k = t < 1 ? t : t - 1, A = t < 1 ? a : b, B = t < 1 ? b : c; o[0] = mix(A[0], B[0], k); o[1] = mix(A[1], B[1], k); o[2] = mix(A[2], B[2], k); };
  const stats = { painted: 0, grown: 0, failed: '' };

  const LOOKS = {
    'Mycelord Fungaron': {                                  // Mirecap: rust and marsh mud, spots the colour of old bone
      paint(r, g, b, o) {
        const l = (r * .3 + g * .59 + b * .11) / 255, spot = cl((Math.min(r, b) - g) / 34), red = cl((r - Math.max(g, b) - 26) / 40), grey = 1 - cl((Math.max(r, g, b) - Math.min(r, g, b)) / 22);
        const k = cl((l - .12) / .75), R = mix(34, 148, k), G = mix(25, 108, k), B = mix(17, 66, k);
        o[0] = mix(R, 226 * (.45 + l * .85), spot); o[1] = mix(G, 204 * (.45 + l * .85), spot); o[2] = mix(B, 150 * (.45 + l * .85), spot);
        o[0] = mix(o[0], r * .62, red); o[1] = mix(o[1], g * .5, red); o[2] = mix(o[2], b * .78, red);
        o[0] = mix(o[0], r * .96, grey); o[1] = mix(o[1], g * .88, grey); o[2] = mix(o[2], b * .7, grey);
      },
      grow: { kind: 'cap', bones: /Hat00[123]|Spine003|Head002/, n: 17, gap: .34, size: [.22, .62], up: .75, want: (w, n) => n.y > .12 }
    },
    'Grimtooth': {                                          // Briarjaw: ash fur, a soot-dark face, thorns
      paint(r, g, b, o) {
        const l = (r * .3 + g * .59 + b * .11) / 255, skin = cl((r - g - 14) / 26), k = Math.pow(cl(l * 2.7), 1.15);
        o[0] = mix(mix(24, 186, k), r * .7, skin); o[1] = mix(mix(27, 192, k), g * .42, skin); o[2] = mix(mix(27, 176, k), b * .42, skin);
      },
      grow: { kind: 'thorn', bones: /Spine|Neck|Shoulder|LeftArm|RightArm|ForeArm/, n: 64, gap: .27, size: [.34, .95], up: .42, want: (w, n) => n.z < -.1 || (n.y > .45 && n.z < .5) }
    },
    'Gronk': {                              // Krag the Gaoler: drowned grey skin, rusted iron, bone shards through the shoulders
      color: 0xffffff,
      paint(r, g, b, o) {
        const l = cl(lum(r, g, b) * 1.7), skin = cl((g - Math.max(r * .98, b) - 4) / 26); ramp(o, l, [30, 28, 32], [126, 108, 96], [226, 208, 184]);
        const k = Math.pow(cl(l * 1.6), .7); o[0] = mix(o[0], mix(40, 176, k), skin); o[1] = mix(o[1], mix(62, 212, k), skin); o[2] = mix(o[2], mix(62, 196, k), skin);
      },
      grow: { kind: 'thorn', bones: /spine_0[23]|clavicle|upperarm/, n: 34, gap: .26, size: [.34, 1.0], up: .5, tint: [2.1, 2.2, 2.3], want: (w, n) => n.z < .1 || n.y > .5 }
    },
    'Warchief Skullcrusher': {                               // Varkesh: burnt clay hide, a crust of salt growing out of his back
      paint(r, g, b, o) {
        const l = lum(r, g, b), skin = cl((g - Math.max(r, b) - 3) / 24); ramp(o, l, [26, 20, 20], [118, 92, 76], [236, 226, 210]);
        const k = cl(l * 1.7); o[0] = mix(o[0], mix(52, 206, k), skin); o[1] = mix(o[1], mix(24, 112, k), skin); o[2] = mix(o[2], mix(20, 78, k), skin);
      },
      glow: [1, .62, .3],
      grow: { kind: 'shard', bones: /spine|clavicle|upperarm|neck/, n: 44, gap: .26, size: [.26, .95], up: .5, tint: [1.5, 1.32, 1.24], want: (w, n) => n.z < -.05 || n.y > .55 }
    },
    'Frostmaw': {                              // Rimehorn: storm-dark fur, glacier blades down the spine
      paint(r, g, b, o) { const l = lum(r, g, b); ramp(o, Math.pow(l, 1.35), [9, 14, 24], [44, 66, 92], [168, 206, 226]); },
      glow: [.35, 1, 1.1],
      grow: { kind: 'shard', bones: /spine|clavicle|upperarm|lowerarm|neck/, n: 52, gap: .27, size: [.4, 1.35], up: .55, tint: [.42, .92, 1.28], light: 0x1c5a78, want: (w, n) => n.z < -.15 || n.y > .6 }
    },
    'Astral Cyclops Juggernaut': {                                 // The Hourglass Sentinel: sand-worn brass, a green light still burning inside
      paint(r, g, b, o) { const l = lum(r, g, b), hot = cl((Math.max(r, g, b) - 200) / 55); ramp(o, l, [24, 18, 13], [128, 92, 44], [246, 214, 142]); o[0] = mix(o[0], 150, hot); o[1] = mix(o[1], 255, hot); o[2] = mix(o[2], 216, hot); },
      glow: [.35, 1.15, .78],
      grow: { kind: 'shard', bones: /spine_03|clavicle|upperarm|Head/, n: 20, gap: .4, size: [.4, 1.1], up: .7, tint: [1.35, .92, .42], want: (w, n) => n.z < .1 || n.y > .5 }
    },
    'Azhazel': {                               // Veyrax: everything the vault burned, white ash over cold fire
      paint(r, g, b, o) { const l = lum(r, g, b), blue = cl((b - r - 50) / 80); ramp(o, Math.pow(cl(l * 1.5), .8), [30, 28, 32], [142, 134, 132], [240, 234, 226]); o[0] = mix(o[0], r, blue * .7); o[1] = mix(o[1], g, blue * .7); o[2] = mix(o[2], b, blue * .7); },
      grow: { kind: 'thorn', bones: /spine_03|clavicle|upperarm|neck|Head/, n: 30, gap: .3, size: [.35, 1.1], up: .55, tint: [.55, .6, .8], want: (w, n) => n.z < 0 || n.y > .55 }
    },
    'MALAKOR': {                                // The Hollow Regent: the same armour with nobody in it, blackened, silver at the edges
      paint(r, g, b, o) { const l = lum(r, g, b); ramp(o, Math.pow(l, .85), [14, 16, 26], [82, 90, 118], [226, 232, 250]); }, color: 0xaebadc,
      grow: { kind: 'shard', bones: /Spine[12]|Shoulder|LeftArm$|RightArm$|Neck/, n: 34, gap: .3, size: [.35, 1.25], up: .6, tint: [.78, .42, 1.35], light: 0x3a1266, want: (w, n) => n.z < -.1 || n.y > .6 }
    }
  };

  // ---------------------------------------------------------------- hide
  const PAINT = {};
  function repaint(g, key, look, src, done, glow) {
    const id = key + src.uuid, P = PAINT[id] || (PAINT[id] = { wait: [], tex: null }); if (P.tex) return done(P.tex); P.wait.push(done); if (P.wait.length > 1) return;
    const im = src.image, w = Math.min(1024, im.width), h = Math.min(1024, im.height), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); let y = 0; const o = [0, 0, 0], ROWS = 96;
    (function strip() {
      const n = Math.min(ROWS, h - y), D = x.getImageData(0, y, w, n), d = D.data; for (let i = 0; i < d.length; i += 4) { if (glow) { const q = Math.max(d[i], d[i + 1], d[i + 2]); o[0] = q * glow[0]; o[1] = q * glow[1]; o[2] = q * glow[2]; } else look.paint(d[i], d[i + 1], d[i + 2], o); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; }
      x.putImageData(D, 0, y); y += n; if (y < h) return setTimeout(strip, 12);
      const T = new THREE.CanvasTexture(c); T.flipY = src.flipY; T.encoding = src.encoding; T.wrapS = src.wrapS; T.wrapT = src.wrapT; T.anisotropy = src.anisotropy; T.minFilter = src.minFilter; T.magFilter = src.magFilter; T.offset.copy(src.offset); T.repeat.copy(src.repeat); T.needsUpdate = true;
      g.renderer.initTexture && g.renderer.initTexture(T); P.tex = T; stats.painted++; P.wait.splice(0).forEach((f) => f(T));
    })();
  }

  // ---------------------------------------------------------------- growths
  // shapes stand on the origin along +Y, about one unit tall: rings of [height, radius, bend, r, g, b]
  const THORN = [[-.12, .15, 0, .10, .075, .055], [.1, .125, .01, .14, .10, .07], [.38, .088, .06, .21, .15, .10], [.68, .048, .16, .36, .27, .18], [1, .003, .34, .66, .56, .40]];
  const CAP = [[-.14, .11, 0, .42, .33, .22], [.2, .085, .02, .50, .41, .28], [.62, .07, .05, .58, .49, .35], [.6, .3, .05, .30, .20, .12], [.56, .42, .05, .36, .17, .07], [.68, .4, .05, .46, .20, .06], [.86, .28, .05, .52, .24, .08], [.97, .12, .05, .62, .34, .14], [1, .002, .05, .66, .40, .18]];
  const SHARD = [[-.16, .12, 0, .30, .34, .40], [.12, .17, .01, .46, .50, .56], [.62, .12, .05, .72, .76, .80], [1, .004, .1, 1, 1, 1]];
  function build(m, node, grow, k) {
    let B = null; node.traverse((o) => { if (o.isSkinnedMesh && (!B || o.geometry.attributes.position.count > B.geometry.attributes.position.count)) B = o; }); if (!B) return null;
    node.updateMatrixWorld(true); const G = B.geometry, A = G.attributes, S = B.skeleton, n = A.position.count, base = node.getWorldPosition(V(0, 0, 0)), inv = node.getWorldQuaternion(new THREE.Quaternion()).invert();
    const den = (a) => !a.normalized ? 1 : a.array instanceof Int16Array ? 1 / 32767 : a.array instanceof Int8Array ? 1 / 127 : a.array instanceof Uint16Array ? 1 / 65535 : 1 / 255, dp = den(A.position), dn = den(A.normal), dw = den(A.skinWeight);
    const M = S.bones.map((b, i) => b && new THREE.Matrix4().multiplyMatrices(b.matrixWorld, S.boneInverses[i]).multiply(B.bindMatrix)), R = M.map((q) => q && new THREE.Matrix3().getNormalMatrix(q));
    let seed = 91; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const pick = [], w = V(0, 0, 0), nr = V(0, 0, 0);
    for (let t = 0; t < 9000 && pick.length < grow.n; t++) {
      const i = Math.floor(rnd() * n); let bi = 0, bw = 0; for (let j = 0; j < 4; j++) { const q = A.skinWeight.array[i * A.skinWeight.itemSize + j] * dw; if (q > bw) { bw = q; bi = A.skinIndex.array[i * A.skinIndex.itemSize + j]; } }
      const bone = S.bones[bi]; if (!bone || bw < .55 || !grow.bones.test(bone.name)) continue;
      w.fromBufferAttribute(A.position, i).multiplyScalar(dp).applyMatrix4(M[bi]).sub(base).applyQuaternion(inv); nr.fromBufferAttribute(A.normal, i).multiplyScalar(dn).applyMatrix3(R[bi]).normalize().applyQuaternion(inv);
      if (!grow.want(w, nr) || pick.some((p) => p.w.distanceTo(w) < grow.gap * k)) continue;
      pick.push({ i, bi, w: w.clone(), n: nr.clone() });
    }
    if (!pick.length) return null;
    const P = [], N = [], C = [], I = [], SI = [], SW = [], SH = grow.kind === 'thorn' ? THORN : grow.kind === 'shard' ? SHARD : CAP, SEG = grow.kind === 'thorn' ? 6 : grow.kind === 'shard' ? 5 : 10, TI = grow.tint || [1, 1, 1], Y = V(0, 1, 0), q = new THREE.Quaternion(), tw = new THREE.Quaternion(), qn = node.getWorldQuaternion(new THREE.Quaternion());
    for (const p of pick) {
      const back = M[p.bi].clone().invert(), nb = new THREE.Matrix3().getNormalMatrix(back), s = mix(grow.size[0], grow.size[1], Math.pow(rnd(), 1.6)) * k, dir = p.n.clone().lerp(Y, grow.up * (.6 + rnd() * .4)); if (grow.kind === 'thorn') dir.z -= .35; dir.normalize();
      q.setFromUnitVectors(Y, dir).multiply(tw.setFromAxisAngle(Y, rnd() * 6.283)); const start = P.length / 3, shade = .8 + rnd() * .4, fat = .85 + rnd() * .4;
      for (let a = 0; a < SH.length; a++) for (let b = 0; b <= SEG; b++) {
        const c = SH[a], th = b / SEG * 6.2832, up = SH[Math.min(SH.length - 1, a + 1)], lo = SH[Math.max(0, a - 1)], wob = 1 + (grow.kind === 'thorn' ? Math.sin(b * 2.4 + a) * .1 : Math.sin(b * 1.9 + s * 9) * .05);
        const v = V(Math.cos(th) * c[1] * fat * wob + c[2], c[0], Math.sin(th) * c[1] * fat * wob).multiplyScalar(s).applyQuaternion(q).add(p.w).applyQuaternion(qn).add(base).applyMatrix4(back);
        const sl = V(Math.cos(th) * (up[0] - lo[0]), lo[1] - up[1], Math.sin(th) * (up[0] - lo[0])).normalize().applyQuaternion(q).applyQuaternion(qn).applyMatrix3(nb).normalize();
        P.push(v.x, v.y, v.z); N.push(sl.x, sl.y, sl.z); C.push(c[3] * shade * TI[0], c[4] * shade * TI[1], c[5] * shade * TI[2]); SI.push(p.bi, 0, 0, 0); SW.push(1, 0, 0, 0);
      }
      for (let a = 0; a < SH.length - 1; a++) for (let b = 0; b < SEG; b++) { const e = start + a * (SEG + 1) + b, f = e + SEG + 1; I.push(e, f, e + 1, f, f + 1, e + 1); }
    }
    const O = new THREE.BufferGeometry(); O.setIndex(I); O.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); O.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); O.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); O.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); O.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
    return { geo: O, on: B.name };
  }
  const GROWN = {};
  function dress(g, m, key) {
    const name = m.bossDef && m.bossDef.storyName, look = LOOKS[name], node = m.glbNode; if (!look || !node || node.userData.fieldLook) return; node.userData.fieldLook = true;
    for (const mt of m.materials || []) if (mt.map && mt.map.image) repaint(g, name, look, mt.map, (T) => { mt.map = T; mt.needsUpdate = false; });
    if (look.color) for (const mt of m.materials || []) if (mt.map && mt.color) mt.color.setHex(look.color);
    if (look.glow) for (const mt of m.materials || []) if (mt.emissiveMap && mt.emissiveMap.image) repaint(g, name + '_glow', look, mt.emissiveMap, (T) => { mt.emissiveMap = T; }, look.glow);
    const D = GROWN[key + name] || (GROWN[key + name] = build(m, node, look.grow, (m.desiredHeight || 5) / 5)); if (!D) { stats.failed = 'no points on ' + key; return; }
    let on = null; node.traverse((o) => { if (o.isSkinnedMesh && o.name === D.on) on = o; }); if (!on) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, skinning: true, roughness: look.grow.kind === 'shard' ? .3 : .84, metalness: 0, flatShading: look.grow.kind === 'shard', side: THREE.DoubleSide }), s = new THREE.SkinnedMesh(D.geo, mat); if (look.grow.light) mat.emissive.setHex(look.grow.light);
    s.name = 'field_growth'; s.castShadow = true; s.receiveShadow = false; s.frustumCulled = false; on.parent.add(s); s.position.copy(on.position); s.quaternion.copy(on.quaternion); s.scale.copy(on.scale); s.updateMatrixWorld(true); s.bind(on.skeleton, on.bindMatrix); s.bindMode = on.bindMode;
    if (Array.isArray(m.materials)) { mat.userData.origEmissive = mat.emissive.clone(); m.materials.push(mat); } stats.grown++;
  }
  const up0 = GP.upgradeEntityToGLB;
  GP.upgradeEntityToGLB = function (m, key) { const out = up0.apply(this, arguments); try { if (m && m.isBoss && !m.isWorldBoss) dress(this, m, key); } catch (e) { stats.failed = String(e.stack || e).slice(0, 300); console.warn('[fieldlooks]', e); } return out; };
  window.CR_FIELDLOOKS = { LOOKS, stats };
})();
