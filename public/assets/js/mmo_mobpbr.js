/* =============================================================================
 * mmo_mobpbr.js — what monsters and bosses are made of
 *
 *  Every creature keeps its painted map, rig, tints and hit flash. This lays a real surface on top of them, in the
 *  body's own rest pose so it never swims: two scales of relief (hide, scales, chitin, fur, rock, ice, ...), darker
 *  creases, a roughness that varies, light that passes through jelly and thin wings, a soft edge on fur, metal
 *  that mirrors the sky and glow that stays in the cracks.
 *
 *  One hook and one cache key for all of them: which skin a creature wears is only numbers and a small tile, so no
 *  creature needs a shader of its own. It goes in through patchMobSurface, which the live monsters and the
 *  loading-screen warm-ups both call, before the first draw. Off with CR_PBR.on (phones, ?fx=low, ?pbr=0).
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (!K || !K.on || typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype, T = THREE;

  // ---------------------------------------------------------------- tiles: r height, g b its slope, a crease light
  const N = 128, TAU = Math.PI * 2, tiles = {};
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (u, v, f, s, g) => {                                  // g: other frequency along v (streaks)
    g = g || f; const x = u * f, y = v * g, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), h = (m, n) => hash(((m % f) + f) % f, ((n % g) + g) % g, s);
    return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q;
  };
  const C = { d: 0, e: 0, id: 0, x: 0, y: 0 };                        // nearest cell: distance, edge distance, id, offset
  const cell = (u, v, f, s, jit) => {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; jit = jit == null ? 1 : jit;
    for (let n = -1; n < 2; n++) for (let m = -1; m < 2; m++) {
      const p = (i + m + f) % f, q = (j + n + f) % f, dx = i + m + .5 + (hash(p, q, s) - .5) * jit + (q % 2) * .5 * (1 - jit) - x, dy = j + n + .5 + (hash(p, q, s + 9) - .5) * jit - y, d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; C.id = hash(p, q, s + 5); C.x = dx; C.y = dy; } else if (d < b) b = d;
    }
    C.d = Math.sqrt(a); C.e = Math.sqrt(b) - C.d; return C;
  };
  const cl = (x) => Math.max(0, Math.min(1, x)), st = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, ridge = (n) => 1 - Math.abs(n * 2 - 1);
  const KIND = {
    hide: (u, v) => { const w = u + .03 * noise(u, v, 6, 1), c = cell(w % 1, v, 12, 2); return .34 * st(-.05, .75, c.e) + .34 * ridge(noise(u, v, 7, 3)) + .22 * noise(u, v, 16, 46) + .1 * noise(u, v, 34, 4); },
    scale: (u, v) => { const c = cell(u, v, 10, 5, .34); return st(-.1, .62, c.e) * (.42 + .3 * (c.y + .5)) + .14 * c.id + .08 * noise(u, v, 40, 6); },
    chitin: (u, v) => { const c = cell(u, v, 26, 7), h = .5 + .28 * noise(u, v, 5, 8) + .14 * ridge(noise(u, v, 10, 9, 4)); return h - .3 * (1 - st(.05, .3, c.d)) * (c.id > .45 ? 1 : 0); },
    fur: (u, v) => { const b = u + .035 * noise(u, v, 4, 10) + .012 * noise(u, v, 11, 11), m = ((b % 1) + 1) % 1; return .36 * noise(m, v, 40, 12, 10) + .34 * noise(m, v, 21, 13, 9) + .3 * noise(m, v, 9, 14, 8); },
    moss: (u, v) => { const c = cell(u, v, 22, 15); return .4 * noise(u, v, 9, 16) + .28 * (1 - st(0, .7, c.d)) + .24 * noise(u, v, 40, 17); },
    rock: (u, v) => { const c = cell((u + .05 * noise(u, v, 6, 18)) % 1, (v + .05 * noise(u, v, 6, 19)) % 1, 6, 20), k = st(0, .1, c.e); return (.3 * noise(u, v, 7, 21) + .24 * noise(u, v, 17, 22) + .2 * noise(u, v, 42, 23) + .26 * c.id) * (.45 + .55 * k); },
    ice: (u, v) => { const c = cell(u, v, 7, 24), s = c.x * (hash(c.id * 999 | 0, 3, 25) - .5) + c.y * (hash(c.id * 999 | 0, 4, 26) - .5); return .5 + s * 1.05 + .14 * c.id - .3 * (1 - st(0, .05, c.e)) + .07 * noise(u, v, 36, 27); },
    bone: (u, v) => { const c = cell(u, v, 24, 28); return .6 + .3 * noise(u, v, 8, 29) + .14 * noise(u, v, 30, 30, 6) - .2 * Math.max(0, noise(u, v, 40, 31, 5) - .7) * 3 - .22 * (1 - st(.06, .3, c.d)) * (c.id > .6 ? 1 : 0); },
    slime: (u, v) => { const c = cell(u, v, 9, 32), r = .16 + .2 * c.id; return .55 * noise(u, v, 4, 33) + .25 * noise(u, v, 9, 34) + (c.id > .5 ? .22 * st(r, r * .5, c.d) : 0); },
    cloth: (u, v) => { const x = Math.sin(u * TAU * 24), y = Math.sin(v * TAU * 24), o = (Math.floor(u * 24) + Math.floor(v * 24)) % 2; return .4 * Math.abs(o ? x : y) + .42 * noise(u, v, 6, 35, 3) + .18 * noise(u, v, 40, 36); },
    plate: (u, v) => { const s = noise(u, ((v + u * 2) % 1 + 1) % 1, 5, 37, 60), q = noise(((u + v * 3) % 1 + 1) % 1, v, 60, 38, 5); return .62 + .22 * noise(u, v, 6, 39) + .1 * noise(u, v, 26, 40) - .4 * Math.max(0, s - .8) * 3 - .35 * Math.max(0, q - .84) * 3; },
    crust: (u, v) => { const c = cell((u + .07 * noise(u, v, 5, 41)) % 1, (v + .07 * noise(u, v, 5, 42)) % 1, 7, 43); return st(-.03, .36, c.e) * (.42 + .16 * c.id) + .22 * noise(u, v, 18, 44) + .12 * noise(u, v, 44, 45); }
  };
  const SL = 22;                                                       // steepest slope a tile stores, in heights per tile
  function tile(kind) {
    if (tiles[kind]) return tiles[kind];
    const f = KIND[kind], h = new Float32Array(N * N), d = new Uint8Array(N * N * 4); let sum = 0;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++) sum += h[i++] = f(x / N, y / N);
    const off = .5 - sum / h.length, at = (x, y) => h[(y & N - 1) * N + (x & N - 1)], by = (x) => Math.max(0, Math.min(255, Math.round(x)));
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
      const c = at(x, y), m = (at(x - 5, y) + at(x + 5, y) + at(x, y - 5) + at(x, y + 5) + at(x - 3, y - 3) + at(x + 3, y + 3) + at(x - 3, y + 3) + at(x + 3, y - 3)) / 8;
      d[i] = by((c + off) * 255); d[i + 1] = by(127.5 + (at(x + 1, y) - at(x - 1, y)) * N / 2 / SL * 127.5); d[i + 2] = by(127.5 + (at(x, y + 1) - at(x, y - 1)) * N / 2 / SL * 127.5); d[i + 3] = by((.75 + (c - m) * 1.5) * 255);
    }
    const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return (tiles[kind] = t);
  }
  // about 6 ms each: make them one at a time while the title is up
  { const q = Object.keys(KIND), next = () => { const k = q.shift(); if (k) { tile(k); setTimeout(next, 90); } }; setTimeout(next, 600); }

  // ---------------------------------------------------------------- skins
  //  tile, how many of them along the body, how steep; the same again for the fine grain
  //  rough: base roughness (rv: how much the relief varies it) · keep: share of the painted roughness that stays
  //  cav: dark creases · sss: light through the body · fuzz: soft lit edge · spec: direct, sky · deep: something frozen inside
  //  metal: gain on the painted metal mask · steel: read metal from grey paint · glow: how much the relief gathers the glow in its cracks
  const S = {
    slime:  { a: ['slime', 1.5, .26], b: ['slime', 6, .1], rough: .43, rv: .16, cav: .22, sss: .85, spec: [.8, .8], deep: .5 },
    tar:    { a: ['slime', 1.6, .3], b: ['hide', 5, .14], rough: .42, rv: .18, cav: .3, sss: .3, spec: [.85, .9], deep: .25 },
    wet:    { a: ['hide', 1.8, .34], b: ['hide', 6.5, .28], rough: .42, rv: .3, cav: .5, sss: .22, spec: [1.1, 1.25] },
    hide:   { a: ['hide', 1.7, .42], b: ['hide', 6.5, .32], rough: .66, rv: .3, cav: .6, sss: .06, spec: [.9, 1] },
    scale:  { a: ['scale', 6, .42], b: ['hide', 14, .2], rough: .46, rv: .34, cav: .5, spec: [1.1, 1.2] },
    chitin: { a: ['chitin', 1.8, .38], b: ['chitin', 7, .26], rough: .38, rv: .26, cav: .5, spec: [1.25, 1.5] },
    fur:    { a: ['fur', 2.6, .3], b: ['fur', 8, .34], rough: .95, rv: .06, cav: .5, fuzz: .8, spec: [.3, .35] },
    moss:   { a: ['moss', 1.8, .5], b: ['moss', 6.5, .42], rough: .96, rv: .06, cav: .7, fuzz: .5, spec: [.3, .4] },
    feather:{ a: ['fur', 1.6, .42], b: ['fur', 6, .4], rough: .84, rv: .1, cav: .6, fuzz: .45, spec: [.5, .6] },
    cap:    { a: ['hide', 1.3, .34], b: ['moss', 6, .34], rough: .82, rv: .16, cav: .58, sss: .28, fuzz: .15, spec: [.55, .7] },
    plant:  { a: ['hide', 1.6, .3], b: ['moss', 7, .28], rough: .72, rv: .2, cav: .55, sss: .2, spec: [.8, .9] },
    bone:   { a: ['bone', 1.8, .42], b: ['bone', 6.5, .34], rough: .88, rv: .12, cav: .7, warm: .55, sss: .08, spec: [.55, .6] },
    rock:   { a: ['rock', 1.9, .72], b: ['rock', 7, .5], rough: .9, rv: .14, cav: .75, spec: [.6, .7] },
    ice:    { a: ['ice', 1.5, .46], b: ['ice', 6, .2], rough: .3, rv: .3, cav: .4, sss: .35, spec: [1.25, 1.7], deep: 1 },
    crust:  { a: ['crust', 1.8, .62], b: ['rock', 7, .4], rough: .84, rv: .2, cav: .7, spec: [.7, .8], glow: .75 },
    ember:  { a: ['scale', 3, .48], b: ['rock', 8, .3], rough: .58, rv: .3, cav: .68, spec: [1, 1.1], glow: .6 },
    cloth:  { a: ['cloth', 1.7, .3], b: ['cloth', 5.5, .34], rough: .92, rv: .08, cav: .5, fuzz: .28, spec: [.5, .5] },
    ghost:  { a: ['cloth', 1.4, .16], b: ['cloth', 5, .16], rough: .92, rv: .05, cav: .28, fuzz: .2, spec: [.5, .5] },
    orc:    { a: ['hide', 1.8, .4], b: ['hide', 7, .3], rough: .64, rv: .28, cav: .6, sss: .06, spec: [1, 1.1], steel: .7 },
    plate:  { a: ['plate', 1.6, .3], b: ['plate', 6, .3], rough: .42, rv: .3, cav: .55, spec: [1.2, 1.8], metal: 3.6, steel: .35, keep: .5 }
  };
  const of = (s, o) => Object.assign({}, S[s], o);
  // the big ones: broad relief that reads across the arena, and fine relief that keeps a hand-sized patch busy
  const B = {
    'sf/mycelord': of('cap', { a: ['hide', 4.5, .26], b: ['moss', 13, .34], cav: .5 }),
    'qm/tm_monkroose': of('fur', { a: ['fur', 3.4, .32], b: ['fur', 11, .36] }),
    'qm/tm_frostmaw': of('fur', { a: ['fur', 3, .34], b: ['fur', 10, .32], rough: .8, spec: [.6, .8], fuzz: .55 }),
    'sf/frostmaw': of('ice', { a: ['ice', 3, .55], b: ['ice', 10, .3] }),
    'giant/ignaroth': of('ember', { a: ['scale', 5.5, .62], b: ['hide', 17, .32], rough: .62, glow: .35, keep: .4 }),
    'giant/thornback': of('rock', { a: ['rock', 3.6, .62], b: ['moss', 14, .42], cav: .62, keep: .3 }),
    'giant/hywirl': of('scale', { a: ['scale', 6.5, .6], b: ['ice', 20, .24], rough: .4, sss: .1, keep: .4 }),
    'giant/leviathan': of('wet', { a: ['hide', 4.2, .62], b: ['hide', 15, .4], rough: .46, sss: .12, keep: .4 }),
    'giant/malakor_knight': of('plate', { a: ['plate', 2.6, .4], b: ['plate', 9, .34] }),
    'giant/malakor_titan': of('plate', { a: ['plate', 4, .5], b: ['rock', 15, .34], rough: .5 }),
    'qm/tm_azhazel': of('scale', { a: ['scale', 5, .46], b: ['hide', 14, .26], rough: .44 }),
    'qm/tm_matriarch': of('scale', { a: ['scale', 10, .4], b: ['hide', 24, .18] }), 'qm/tm_moss_viper': of('scale', { a: ['scale', 11, .4], b: ['hide', 26, .18] }),
    'qm/tm_cyclops': of('chitin', { a: ['chitin', 2.6, .5], b: ['hide', 10, .3] }),
    'qm/tm_warchief': of('orc', { a: ['hide', 2.6, .46], b: ['hide', 10, .34], steel: 1 }),
    'boss_chrono_archon': of('plate')
  };
  S.bone.ink = [1.20, .74, .40, .55]; S.crust.ink = S.ember.ink = [1.16, 1.0, .34, .55];
  for (const k in B) B[k].ink = /^giant/.test(k) ? [1.08, /ignaroth/.test(k) ? .92 : 1.08, .20, 1] : [1.10, 1.14, .22, .6];        // bosses: deeper colour, deeper shade
  const WEAR = {
    slime: 'tm_moss_slime tm_pond_ooze tm_xblob more_slime blob_greenblob blob_pinkblob blob_greenspikyblob', tar: 'tm_tar', wet: 'tm_bog_toad tm_glub tm_gulper tm_squidle tm_oculi fly_glub fly_squidle blob_fish big_fish big_frog basic_frog monster_alien_oculichrysalis',
    scale: 'tm_moss_viper tm_matriarch tm_raptor basic_snake basic_snake_angry big_dino', chitin: 'tm_webspinner tm_thornwing tm_sandwasp tm_sandqueen tm_scolitex tm_stalker basic_spider basic_wasp fly_armabee fly_armabee_evolved monster_alien_scolitex monster_alien_cyclop',
    fur: 'tm_rift_rat tm_prowler tm_thicket_hound tm_thumper tm_bat tm_yeti tm_yetiling more_bat big_yeti blob_yeti basic_rat big_bunny big_monkroose blob_cat blob_dog', feather: 'tm_cluckbeast tm_glade_pecker tm_birbling big_birb blob_birb blob_chicken blob_pigeon fly_pigeon',
    cap: 'tm_sporecap blob_mushnub blob_mushnub_evolved big_mushroomking', plant: 'tm_cactus tm_prickle big_cactoro blob_cactoro', bone: 'tm_bones more_skeleton', ice: 'tm_golem tm_goleling fly_goleling fly_goleling_evolved tm_cryoimp monster_imp_frost fly_hywirl',
    crust: 'tm_fiend tm_imp big_demon', ember: 'tm_drake tm_whelp fly_dragon more_dragon fly_dragon_evolved', cloth: 'tm_magus tm_shade tm_assassin big_ninja blob_ninja blob_wizard', ghost: 'tm_wraith tm_wraithlord fly_ghost fly_ghost_skull', orc: 'tm_orc tm_raider big_orc big_orc_skull big_tribal blob_orc fly_tribal monster_puglin monster_puglin_chieftain monster_imp'
  };
  const SKIN = {}; for (const k in WEAR) for (const n of WEAR[k].split(' ')) SKIN[/^monster/.test(n) ? n : 'qm/' + n] = S[k];
  SKIN['qm/tm_scorchmane'] = of('fur', { glow: .4 }); Object.assign(SKIN, B);
  const skinOf = (key) => SKIN[key] || (/^(qm|sf|giant)\/|^monster_/.test(key || '') ? S.hide : null);
  // parts of a model that are not its skin
  const part = (skin, name) => (/eye/i.test(name) ? { a: ['slime', 1, 0], b: ['slime', 1, 0], rough: .2, rv: 0, cav: 0, spec: [1.2, 1.4] } :
    /membrane/i.test(name) ? of('chitin', { a: ['chitin', 1.4, .12], b: ['chitin', 5, .1], cav: .15, sss: .9, rough: .34 }) :
    /steel|gold|crown/i.test(name) ? of('plate', { rough: .36, keep: 0 }) : /wood/i.test(name) ? of('hide', { a: ['fur', 2, .3], b: ['fur', 6, .2] }) : /crystal/i.test(name) ? S.ice : skin);

  // ---------------------------------------------------------------- the one hook
  const PAINT = !!(window.CR_PAINT && window.CR_PAINT.on);           // the painted world (mmo_paint.js): flat clean colour, two tones of light, a drawn edge
  const LIVE = { value: 2 }, WHITE = new T.Color(1, 1, 1);
  const VARY = 'varying vec3 mqP; varying vec3 mqN;';
  const PARS = `
    uniform sampler2D mqTa; uniform sampler2D mqTb; uniform float mqLive;
    uniform vec4 mqRel;   // tiles per unit a, slope a, tiles per unit b, slope b
    uniform vec4 mqRgh;   // roughness, how much of the painted one stays, variation, creases
    uniform vec4 mqLit;   // through light, soft edge, direct highlight, sky highlight
    uniform vec4 mqMat;   // frozen inside, metal mask gain, steel from grey paint, glow into cracks
    uniform float mqWarm; // warm creases
    uniform vec4 mqInk;   // painted: lift, colour, how dark the shade is, how much sculpted detail stays
    uniform vec3 mqGa; uniform vec3 mqGb; uniform vec4 mqG;   // boss grade: shade, edge; mix, contrast, saturation, edge strength
    ${VARY}
    vec4 mqTap(sampler2D t, vec3 p, vec3 w, vec3 px, vec3 py, out vec3 g) {
      vec4 s = vec4(0.0), c; g = vec3(0.0);
      if (w.x > 0.0) { c = texture2DGradEXT(t, vec2(p.z + .5 * p.y, p.y), vec2(px.z + .5 * px.y, px.y), vec2(py.z + .5 * py.y, py.y)); g.yz += vec2(c.b - .5 + .5 * (c.g - .5), c.g - .5) * w.x; s += c * w.x; }   // hair and scales run down and back
      if (w.y > 0.0) { c = texture2DGradEXT(t, p.xz + .37, px.xz, py.xz); g.xz += (c.gb - .5) * w.y; s += c * w.y; }
      if (w.z > 0.0) { c = texture2DGradEXT(t, p.xy + .71, px.xy, py.xy); g.xy += (c.gb - .5) * w.z; s += c * w.z; }
      return s;
    }
    float mqCave, mqMet; vec3 mqSoft;`;
  const BODY = `#include <normal_fragment_maps>
    mqCave = 1.0; mqMet = 0.0; mqSoft = normal;
    if (mqLive > .5) {
      vec3 an = abs(mqN) + 1e-4; an /= max(an.x, max(an.y, an.z)); vec3 w = an * an; w = max(w * w * an - .12, 0.0); w /= w.x + w.y + w.z;
      vec3 ox = dFdx(mqP), oy = dFdy(mqP), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), g, sum = vec3(0.0);
      float per = sqrt(max(dot(sx, sx) + dot(sy, sy), 1e-14) / max(dot(ox, ox) + dot(oy, oy), 1e-14)), foot = max(length(ox), length(oy));   // metres per unit of the mesh
      vec4 s = mqTap(mqTa, mqP * mqRel.x, w, ox * mqRel.x, oy * mqRel.x, g); sum = g * mqRel.y;
      float h = s.r, cave = s.a;
      float fine = (1.0 - smoothstep(.02, .07, foot * mqRel.z)) * step(1.5, mqLive);
      if (fine > 0.0) { vec4 f = mqTap(mqTb, mqP * mqRel.z, w, ox * mqRel.z, oy * mqRel.z, g); sum += g * mqRel.w * fine; h += (f.r - .5) * .6 * fine; cave += (f.a - .75) * .7 * fine; }
      #ifdef USE_EMISSIVEMAP
        vec3 lamp = texture2D(emissiveMap, vUv).rgb; float eye = 1.0 - .9 * smoothstep(.10, .40, max(lamp.r, max(lamp.g, lamp.b)));   // eyes and embers are smooth
        sum *= eye; cave = mix(.76, cave, eye); h = mix(.5, h, eye);
      #endif
      ${PAINT ? 'sum *= mqInk.w; cave = mix(.76, cave, .3 + .7 * mqInk.w);' : ''}
      sum *= per * ${(SL * 2 / 7).toFixed(2)};
      vec3 g1 = cross(sy, normal), g2 = cross(normal, sx); float det = dot(sx, g1);
      vec3 q = abs(det) * normal - sign(det) * (dot(sum, ox) * g1 + dot(sum, oy) * g2); float L = dot(q, q);
      vec3 flatN = normal; if (L > 1e-24) normal = q * inversesqrt(L);
      if (dot(normal, vViewPosition) < 0.0) normal = flatN;                                     // never let a bump face away
      mqSoft = normalize(mix(flatN, normal, .25) + 1e-6);                                       // outlines and rims follow the body, not every hair on it
      cave = clamp(cave, 0.0, 1.0); mqCave = mix(1.0, clamp(cave * 1.32, 0.0, 1.25), mqRgh.w);
      vec3 c = diffuseColor.rgb;
      ${PAINT ? `#ifdef USE_MAP                                                 // broad strokes: the fine speckle of the photo-like skin is brushed out, its big shapes stay
      { vec3 skinA = mapTexelToLinear(texture2D(map, vUv)).rgb, skinB = mapTexelToLinear(texture2D(map, vUv, 2.4)).rgb; c = max(c + diffuse * (skinB - skinA) * (.95 - .85 * mqInk.w), 0.0); }
      #endif
      { float q = dot(c, vec3(.3, .59, .11)); c = pow(c, vec3(1.0 / mqInk.x)); float q2 = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(q2), c, mix(mqInk.y, .72, smoothstep(.22, .55, q2))), 0.0); c = mix(c, c * c * (3.0 - 2.0 * min(c, 1.0)), .30) * .84; }` : ''}
      float l = dot(c, vec3(.3, .59, .11));
      // boss grade: colder or warmer shade, a little less sugar
      if (mqG.x > 0.0) { c = mix(vec3(l), c, mqG.z); c = pow(max(c, 0.0), vec3(mqG.y)); c = mix(c * mqGa * 1.9, c, clamp(1.0 - mqG.x * (1.0 - l) - mqG.x * .35 * (1.0 - 2.0 * h), 0.0, 1.0)); c *= .98; }
      if (mqMat.x > 0.0) {                                                                      // cracks and bubbles below the surface move against it
        vec3 gi; vec4 d = mqTap(mqTa, mqP * mqRel.x * .8 + vec3(normal.xy, -normal.y) * .16, w, ox * mqRel.x, oy * mqRel.x, gi);
        c *= 1.0 + mqMat.x * ((d.r - .5) * .7 + (.75 - d.a) * .9);
      }
      c *= mix(vec3(1.0), mix(vec3(1.0), vec3(1.10, .96, .78), mqWarm) , clamp((1.0 - mqCave) * 2.2, 0.0, 1.0)) * mix(1.0, mqCave, .8) * (1.0 + (h - .5) * .5 * mqRgh.w);
      float grey = 1.0 - smoothstep(.10, .30, (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(.02, max(c.r, max(c.g, c.b))));
      float steel = mqMat.z * grey * smoothstep(.035, .10, l) * (1.0 - smoothstep(.42, .7, l));
      mqMet = clamp(max(metalnessFactor * mqMat.y, steel), 0.0, .88); metalnessFactor = max(metalnessFactor, mqMet);
      roughnessFactor = clamp(mix(mix(mqRgh.x, roughnessFactor, mqRgh.y), .4, mqMet * .7) + (.5 - h) * mqRgh.z, .16, 1.0);
      diffuseColor.rgb = c * (1.0 + .55 * mqMet);
    }`;
  const RIM = 'vec3 nV = normalize(normal + vec3(1e-5));', OUT = 'vec3 outgoingLight = reflectedLight.directDiffuse';
  const CEL = `{
      const vec3 W3 = vec3(.3, .59, .11);
      vec3 Vv = normalize(vViewPosition + vec3(1e-5)), Nn = normalize(mix(mqSoft, normal, .2 + .5 * mqInk.w)), upV = viewMatrix[1].xyz, base = diffuseColor.rgb, cd = vec3(0.), was = vec3(0.), sun = vec3(0.), lc, D; float nl, k;
      #if NUM_DIR_LIGHTS > 0
      #pragma unroll_loop_start
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) { D = directionalLights[i].direction; lc = mix(vec3(dot(directionalLights[i].color, W3)), directionalLights[i].color, .22); nl = dot(Nn, D); k = smoothstep(.0, .11, nl);
        sun += lc * k; cd += lc * mix(vec3(.70, .66, .88) * mqInk.z, vec3(.62), k); was += directionalLights[i].color * max(dot(normal, D), 0.); }
      #pragma unroll_loop_end
      #endif
      float seen = clamp(dot(reflectedLight.directDiffuse, vec3(.33)) / max(1e-4, dot(was * diffuseColor.rgb * (1. - metalnessFactor), vec3(.33))), 0., 1.);
      float lit = mix(1., smoothstep(.30, .55, seen), smoothstep(.10, .30, dot(was, vec3(.33)))), uy = dot(Nn, upV), turnK = 1. - clamp(dot(mqSoft, Vv), 0., 1.);
      float gloss = 1. - smoothstep(.36, .72, roughnessFactor), up = dot(reflect(-Vv, Nn), upV);
      vec3 dd = cd * mix(vec3(.80, .78, .92), vec3(1.), lit) * base;
      dd *= 1. + mqMet * (.55 * smoothstep(.28, .36, up) * smoothstep(.80, .72, up) - .22);                                     // metal: a hard band of sky
      float rim = smoothstep(.60, .74, turnK) * (.35 + .65 * smoothstep(-.3, .4, uy));
      dd += rim * sun * lit * (base * .50 + .02);
      reflectedLight.directDiffuse = dd;
      vec3 sky = mix(vec3(dot(ambientLightColor, W3)), ambientLightColor, .6) * .85 + vec3(.25, .24, .285);
      reflectedLight.indirectDiffuse = sky * base * (.92 + .26 * uy) * mix(vec3(.46, .46, .60), vec3(1.), mqInk.z * 2.) * mix(vec3(1.), vec3(1.45, 1.55, 1.85), uAnimeNight) + sky * vec3(.018, .022, .040) * uAnimeNight;
      reflectedLight.directSpecular *= .9 * gloss; reflectedLight.indirectSpecular *= .55 * gloss;
      float ink = smoothstep(.80, .90, turnK) * (1. - rim * lit * .5); reflectedLight.directDiffuse *= 1. - .62 * ink; reflectedLight.indirectDiffuse *= 1. - .62 * ink;     // the drawn edge
    }`;
  const POST = `
    if (mqLive > .5) {
      ${PAINT ? CEL : ''}
      vec3 V = normalize(vViewPosition + vec3(1e-5)); float nv = clamp(dot(mqSoft, V), 0.0, 1.0), nl = dot(mqSoft, uAnimeSunV), edge = 1.0 - nv;
      reflectedLight.indirectDiffuse *= mix(1.0, mqCave, ${PAINT ? '.80 * mqInk.w' : '.75'}); reflectedLight.indirectSpecular *= mqLit.w * mqCave * (1.0 + 1.5 * mqMet); reflectedLight.directSpecular *= mqLit.z * mix(1.0, mqCave, .6);
      if (mqLit.x > 0.0) {                                                                      // jelly, gills, thin wings: the light goes round and comes through
        float wrap = clamp((nl + .75) / 1.75, 0.0, 1.0) - clamp(nl, 0.0, 1.0), back = pow(clamp(dot(-V, uAnimeSunV) * .5 + .5, 0.0, 1.0), 3.0) * (.35 + .65 * edge);
        vec3 c = diffuseColor.rgb; float m = max(c.r, max(c.g, c.b)); c *= mix(vec3(1.0), c / max(m, .02), .55) * 1.25;
        reflectedLight.directDiffuse += c * uAnimeSunCol * mqLit.x * (.50 * wrap + .75 * back);
      }
      reflectedLight.indirectDiffuse += diffuseColor.rgb * mqLit.y * edge * edge * (uAnimeFill * 1.6 + uAnimeSunCol * .55 * clamp(nl * .6 + .4, 0.0, 1.0));
      #ifdef USE_EMISSIVEMAP
        totalEmissiveRadiance *= mix(1.0, clamp(1.75 - 1.15 * mqCave, .25, 1.6), mqMat.w);
      #else
        float tell = max(emissive.r, max(emissive.g, emissive.b));                                // a faint flat tint becomes a tinted edge; wind-up tells and rage stay as loud as they were
        totalEmissiveRadiance *= mix(.42 + 1.25 * edge * edge, 1.0, smoothstep(.12, .22, tell));
      #endif
      totalEmissiveRadiance += mqGb * edge * edge * edge * mqG.w;
      float e = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)); totalEmissiveRadiance /= 1.0 + max(0.0, e - .55) * .6;
    }
    `;
  const wear = new WeakMap();                                          // material -> its numbers (never in userData: copies of a material turn that into text)
  function patch(mat, skin, size) {
    if (!mat || !mat.isMeshStandardMaterial || wear.has(mat)) return;
    const s = part(skin, mat.name || ''), a = s.a, b = s.b, sp = s.spec || [1, 1];
    const U = {
      mqTa: { value: tile(a[0]) }, mqTb: { value: tile(b[0]) }, mqLive: LIVE,
      mqRel: { value: new T.Vector4(a[1] / size, a[2], b[1] / size, b[2]) }, mqRgh: { value: new T.Vector4(s.rough, mat.roughnessMap ? (s.keep == null ? .45 : s.keep) : 0, s.rv || 0, s.cav || 0) },
      mqLit: { value: new T.Vector4(s.sss || 0, s.fuzz || 0, sp[0], sp[1]) }, mqMat: { value: new T.Vector4(s.deep || 0, mat.metalnessMap || /steel|gold/i.test(mat.name) ? s.metal || 1 : 1, s.steel || 0, s.glow || 0) },
      mqWarm: { value: s.warm || 0 }, mqInk: { value: new T.Vector4(...(s.ink || [1.24, 1.15, .40, .42])) }, mqGa: { value: WHITE }, mqGb: { value: WHITE }, mqG: { value: new T.Vector4(0, 1, 1, 0) }
    };
    wear.set(mat, U);
    const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey === T.Material.prototype.customProgramCacheKey ? '' : mat.customProgramCacheKey();
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      if (!r.capabilities.isWebGL2 || sh.fragmentShader.indexOf('uAnimeSunCol') < 0 || sh.fragmentShader.indexOf('#include <normal_fragment_maps>') < 0) return;
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VARY).replace('#include <begin_vertex>', '#include <begin_vertex>\nmqP = position; mqN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <normal_fragment_maps>', BODY).replace(OUT, POST + OUT).replace(RIM, 'vec3 nV = normalize(mqSoft + vec3(1e-5));').replace('uAnimeRim * rimMask * uAnimeRimK', PAINT ? 'uAnimeRim * rimMask * uAnimeRimK * .30' : 'uAnimeRim * rimMask * uAnimeRimK');
    };
    mat.customProgramCacheKey = () => key + '|mq1';
    mat.needsUpdate = true;                                            // before the first draw: called while the body is being put together
  }
  // how long the body is, in the units its mesh is stored in
  const SIZE = new Map();
  function sizeOf(g, key) {
    if (SIZE.has(key)) return SIZE.get(key);
    let best = null, n = 0; const root = g.modelCache && g.modelCache[key]; if (!root) return null;
    root.traverse((o) => { const p = o.isMesh && o.geometry && o.geometry.attributes.position; if (p && p.count > n) { n = p.count; best = o.geometry; } }); if (!best) return null;
    if (!best.boundingBox) best.computeBoundingBox(); const v = best.boundingBox.getSize(new T.Vector3()), r = Math.max(1e-4, Math.min(Math.max(v.x, v.y, v.z), Math.max(v.y, v.z) * 1.6)); SIZE.set(key, r); return r;
  }
  const surface = GP.patchMobSurface;
  GP.patchMobSurface = function (mat, key) {
    if (surface) surface.apply(this, arguments);
    try { const skin = skinOf(key), q = skin && sizeOf(this, key); if (q) patch(mat, skin, q); } catch (e) { if (!K.mobErr) { K.mobErr = e; console.warn('[mobpbr]', key, e); } }
  };
  // a boss fight's own grade (mmo_titans.js) becomes numbers on the skin that is already there, not a second shader
  K.mobGrade = (mat, o) => {
    const U = wear.get(mat); if (!U) return false;
    U.mqGa.value = new T.Color(o.deep); U.mqGb.value = new T.Color(o.rim); U.mqG.value = new T.Vector4(o.mix == null ? .5 : o.mix, o.contrast || 1.2, o.sat == null ? 1.1 : o.sat, o.rimK || 0); return true;
  };
  K.mobs = { SKIN, S, wear, tiles, tile, LIVE };
  const upd = GP.updateMMOWorld;
  GP.updateMMOWorld = function () { LIVE.value = K.tier(this); return upd.apply(this, arguments); };
})();
