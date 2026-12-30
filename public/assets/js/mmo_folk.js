/* =============================================================================
 * Chrono-Rift  -  TOWNSFOLK
 *
 *  Everyone you can talk to, drawn in the same hand as the heroines (mmo_cast.js), and
 *  nobody twice: four models and two heads, twelve people. Each has a face shape, eyes,
 *  hair, clothes, marks, a resting mood, a way of looking at you, and something to say.
 *  They are dressed in small slices while still far away, and only move their faces nearby.
 *  ?folk=0: the old faces
 * ============================================================================= */
(function () {
  'use strict';
  const C = window.CR_CAST, GP = typeof ChronoRiftCoOpGame === 'function' && ChronoRiftCoOpGame.prototype; if (!C || !GP || new URLSearchParams(location.search).get('folk') === '0') return;

  // ---- things worn on the head, made here (metres, on the bare model: x across, y up, z to the front) ----
  const at = (g, x, y, z, rx, ry, rz) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1)));
  function join(L) {
    const P = [], N = [], I = []; let b = 0;
    for (const g of L) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); } const x = g.index; for (let i = 0; i < x.count; i++) I.push(x.getX(i) + b); b += p.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  const ring = (r, t, sx, sy, n) => { const g = new THREE.TorusBufferGeometry(r, t, 8, n || 36); g.scale(sx || 1, sy || 1, 1); return g; };
  const ball = (r, sx, sy, sz) => { const g = new THREE.SphereBufferGeometry(r, 24, 14); g.scale(sx, sy, sz); g.computeVertexNormals(); return g; };
  const turban = (W) => { const y = W.eye, L = [at(ball(.1, 1.02, .74, 1.14), 0, y + .078, -.012)]; for (const [h, r, a, b] of [[.052, .0985, .16, .10], [.070, .1025, -.10, -.16], [.088, .1000, .12, .20], [.106, .0880, -.14, -.12], [.120, .0700, .10, .08]]) L.push(at(ring(r, .0165, 1, 1.13), 0, y + h, -.012, Math.PI / 2 + a, b, 0)); return join(L); };
  const jewel = (W) => join([at(ball(.013, .8, 1.25, .55), 0, W.eye + .073, .1175), at(ring(.0125, .0026, .85, 1.3, 18), 0, W.eye + .073, .118)]);
  const specs = (W) => { const y = W.eye - .003, z = W.brow + .0125, L = []; for (const s of [-1, 1]) { L.push(at(ring(.0215, .0011, 1.08, .92, 28), s * .0375, y, z, 0, s * .10, 0)); const arm = new THREE.BoxBufferGeometry(.0016, .0022, .098); L.push(at(arm, s * .0655, y + .006, z - .050, .03, -s * .075, 0)); } L.push(at(new THREE.BoxBufferGeometry(.0300, .0018, .0016), 0, y + .004, z + .0030)); return join(L); };
  const goggles = (W) => { const y = W.eye + .062, z = W.brow + .008, L = [at(ring(.0930, .0065, .90, 1.18), 0, y - .002, -.004, Math.PI / 2 - .10)]; for (const s of [-1, 1]) L.push(at(new THREE.CylinderBufferGeometry(.0245, .0270, .020, 20), s * .0300, y + .002, z + .004, Math.PI / 2 - .18, 0, -s * .22)); return join(L); };
  const lenses = (W) => { const y = W.eye + .062, z = W.brow + .008, L = []; for (const s of [-1, 1]) L.push(at(ball(.0190, 1, 1, .34), s * .0325, y + .0040, z + .0150, -.18, s * .22)); return join(L); };
  const hood = (W) => {                                                       // a deep cowl, open to the front, gathered at the throat
    const y = W.eye, g = new THREE.SphereBufferGeometry(.128, 30, 16, 0, Math.PI * 2, .86, Math.PI - .86); g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)); g.scale(.92, 1.14, 1.04); g.computeVertexNormals();
    const p = Math.sin(.86) * .128, z = Math.cos(.86) * .128 * 1.04, rim = ring(p, .0085, .92, 1.14); return join([at(g, 0, y + .010, -.014), at(rim, 0, y + .010, z - .014)]);
  };
  const band = (W) => join([at(ring(.0925, .0060, .90, 1.16), 0, W.eye + .054, -.006, Math.PI / 2 - .16)]);
  const feather = (W) => { const L = []; for (const [a, l] of [[.55, .115], [.95, .085]]) { const g = new THREE.SphereBufferGeometry(1, 12, 8); g.scale(.0032, l / 2, .0115); g.computeVertexNormals(); g.translate(0, l / 2, 0); L.push(at(g, .0855, W.eye + .050, -.030, -a, 0, -.16)); } return join(L); };

  // ---- who they are ----
  const GOLD = [.98, .80, .36], P = {};
  // look: [base, WHO fields, drawn style]; mood: resting pose; talk: pose while speaking; life: how often they blink, how much they look at you, how restless the eyes are; size: [width, height]
  function person(id, base, W, S, mood, says, extra) { C.add(id, base, W, S); P[id] = Object.assign({ mood, says, blink: 3.6, meet: 1, roam: .5, size: [1, 1] }, extra); }
  P.lyra = { mood: { mouthSmile: .10, browUp: .10 }, blink: 3.4, meet: 1, roam: .4, size: [1, 1], says: ['The rift is quiet tonight. I do not trust it.', 'Stay close. I know the way through.', 'You again? Good. I was hoping so.'] };
  // the smith: broad, sun-browned, soot on his cheek, a grin he tries to hide
  person('kaelen', 'malakor', { old: .45, skin: [.80, .555, .42], hair: [[.20, .095, .055], [.40, .20, .105]], brows: [.24, .12, .07], cloth: [.74, .58, .46], sat: .95, dye: [.045, .020, .010], trim: { LeatherApron: [.40, .27, .19], Brass: GOLD }, marks: { soot: 1 }, shape: { jaw: .10, chin: .16, long: .001, cheek: .0010 } },
    { eye: [.0304, .0152, .0062, .0056, .02], iris: [.0082, .0096], brow: [.0126, .0058, .02, .0200], mid: [.62, .40, .18], dark: [.25, .13, .05], glow: [1, .78, .42], mouth: [.0130, 1], lip: [.66, .38, .31] },
    { mouthSmile: .30, browUp: .12 }, ['Hah! Mind the sparks, friend.', 'Good steel sings. Bad steel lies to you.', 'Bring that blade here. I can hear it complaining.'], { blink: 4.4, size: [1.07, 1.015] });
  // the high cleric: golden, open, unhurried
  person('seraphina', 'lyra', { skin: [.97, .79, .67], hair: [[.72, .49, .20], [.98, .82, .48]], brows: [.72, .52, .28], cloth: [.96, .88, .74], sat: .45, dye: [.070, .055, .030], trim: { SunGold: [1, .82, .36], SunGem: [1, .94, .62] }, shape: { jaw: .035, cheek: .0010 } },
    { eye: [.0314, .0172, .0092, .0090, -.02], brow: [.0205, .0015, -.06, .0176], mid: [.42, .66, .34], dark: [.12, .30, .16], glow: [.88, 1, .55], lashC: [.42, .24, .10], browC: [.74, .54, .28], lip: [.90, .54, .51] },
    { mouthSmile: .42, browUp: .16, browSad: .10 }, ['Sun keep you, traveller.', 'Sit a moment. The light is in no hurry.', 'You carry so much. Let me ease it.'], { blink: 4.2, roam: .25 });
  // the lorekeeper: old, spectacled, always mid-thought
  person('aldous', 'malakor', { old: 1, skin: [.93, .75, .645], hair: [[.72, .71, .70], [.95, .94, .92]], brows: [.80, .79, .78], cloth: [.62, .66, .86], sat: .60, dye: [.020, .026, .060], hide: /Circlet/, trim: { Brass: GOLD, Tome: [.50, .16, .15] }, extra: [['Specs', specs, [.86, .66, .28]]], shape: { jaw: -.05, chin: -.05, long: .002, cheek: -.0012 } },
    { eye: [.0304, .0150, .0054, .0058, -.05], brow: [.0140, .0052, -.07, .0186], mid: [.36, .52, .74], dark: [.12, .20, .36], glow: [.72, .90, 1], lip: [.76, .52, .46] },
    { mouthSmile: .16, browUp: .42, browSad: .18 }, ['Ah! Now where did I put that page...', 'Every ruin is a letter. Few bother to read it.', 'Careful. That footnote has teeth.'], { blink: 2.6, roam: 1, size: [.965, .985] });
  // the warden of the meadows: grey at the temples, a scar, watching the road past your shoulder
  person('elric', 'malakor', { old: .70, skin: [.86, .645, .52], hair: [[.27, .245, .235], [.52, .49, .47]], brows: [.32, .28, .26], cloth: [.46, .62, .50], sat: .55, dye: [.012, .030, .022], hide: /Apron_Bib|Hammer/, trim: { LeatherApron: [.25, .30, .24], Brass: [.76, .78, .80] }, hairFrom: ['npc_scholar', 'Hair_SimpleParted'], marks: { scar: 1 }, shape: { jaw: .06, chin: .08, long: .003 } },
    { eye: [.0304, .0152, .0048, .0050, .08], brow: [.0112, .0052, .10, .0200], mid: [.42, .54, .56], dark: [.14, .22, .25], glow: [.78, .92, .92], lip: [.68, .43, .37] },
    { mouthFrown: .16, browAngry: .18 }, ['Road is clear to the bridge. No further.', 'Keep your eyes on the tree line.', 'I have buried braver than you. Do not hurry.'], { blink: 5.2, meet: .8, roam: .9 });
  // the ranger of the whisperwood: freckled, green-eyed, amused
  person('sylwen', 'lyra', { hide: /Lyra_Dress|Hair_Tails/, skin: [.84, .62, .475], hair: [[.225, .095, .050], [.47, .225, .115]], brows: [.36, .17, .09], cloth: [.68, .53, .37], sat: .30, dye: [.026, .020, .010], trim: { EmeraldTrim: [.42, .58, .36], QuiverLeather: [.42, .27, .15], ArrowWood: [.72, .54, .32] }, hairFrom: ['npc_cleric', 'Hair_Long'], extra: [['Band', band, [.30, .42, .26]], ['Feather', feather, [.92, .88, .76]]], marks: { freckles: 1 }, shape: { jaw: -.045, chin: -.06, cheek: .0006 } },
    { eye: [.0318, .0174, .0086, .0082, .12], brow: [.0190, .0020, .10, .0188], mid: [.34, .74, .30], dark: [.08, .30, .10], glow: [.82, 1, .46], lashC: [.24, .10, .05], browC: [.50, .22, .10], lip: [.78, .44, .37] },
    { mouthSmile: .26, browUp: .05 }, ['Shh. The birds stopped a minute ago.', 'You walk like a cart, you know that?', 'The wood remembers who steps softly.'], { blink: 3.0, roam: .9, size: [.985, .985] });
  // the gravekeeper: grey, hollow, tired, kind
  person('moss', 'malakor', { old: .85, skin: [.70, .665, .615], hair: [[.24, .25, .23], [.42, .44, .40]], brows: [.36, .37, .34], cloth: [.42, .47, .42], sat: .25, dye: [.012, .018, .014], hide: /Circlet|Hair_SimpleParted/, trim: { Brass: [.46, .50, .44], Tome: [.20, .24, .20] }, extra: [['Hood', hood, [.25, .285, .25]]], marks: { tired: 1 }, shape: { jaw: -.10, chin: -.08, long: .005, cheek: -.0030 } },
    { eye: [.0302, .0150, .0046, .0056, -.09], iris: [.0070, .0080], brow: [.0128, .0034, -.12, .0190], mid: [.62, .66, .56], dark: [.28, .32, .26], glow: [.90, .96, .80], lip: [.60, .48, .44] },
    { mouthFrown: .10, browSad: .45 }, ['They are resting. Step lightly.', 'I know all their names. Someone should.', 'Something below has started knocking.'], { blink: 6.0, meet: .7, roam: .2, size: [.95, 1.02] });
  // the caravan master: dark-skinned, turbaned, black-bearded, selling before you speak
  person('rhaz', 'malakor', { old: .30, skin: [.545, .345, .235], hair: [[.055, .040, .040], [.165, .120, .105]], brows: [.075, .050, .045], cloth: [.78, .50, .28], sat: .75, dye: [.045, .022, .008], hide: /Hair_Buzzed|Apron_Bib|Hammer/, trim: { LeatherApron: [.46, .16, .15], Brass: GOLD }, extra: [['Turban', turban, [.86, .82, .70]], ['Jewel', jewel, [.10, .62, .60]]], shape: { jaw: .04, chin: .04, cheek: .0014 } },
    { eye: [.0306, .0158, .0060, .0056, .10], iris: [.0082, .0094], lash: [.0030, .0022], brow: [.0136, .0054, .08, .0206], mid: [.46, .27, .12], dark: [.17, .08, .03], glow: [1, .74, .36], lashC: [.06, .04, .04], browC: [.09, .06, .05], lip: [.44, .22, .18] },
    { mouthSmile: .48, browUp: .26 }, ['Friend! For you, a very special price.', 'Sand hides everything. I sell the map.', 'My camels bite. My prices only nibble.'], { blink: 3.0, roam: .5, size: [1.05, 1] });
  // the seer: white-haired, ice-eyed, looking slightly through you
  person('ylva', 'lyra', { skin: [.90, .785, .755], hair: [[.60, .67, .78], [.93, .96, 1]], brows: [.70, .75, .84], cloth: [.66, .82, .98], sat: .30, dye: [.020, .036, .066], hide: /Circlet|Sun_Gem|Stole/, trim: { SunGold: [.78, .86, .94], SunGem: [.60, .92, 1] }, marks: { seal: 1, color: [.24, .52, .86] }, shape: { jaw: -.04, chin: -.04, long: .001, cheek: -.0006 } },
    { eye: [.0312, .0170, .0084, .0086, .0], iris: [.0108, .0130], brow: [.0214, .0012, -.03, .0172], mid: [.58, .82, .96], dark: [.26, .48, .74], glow: [.92, 1, 1], lashC: [.38, .42, .54], browC: [.72, .77, .86], lip: [.80, .56, .58] },
    { browUp: .20, browSad: .16 }, ['I saw you arrive. Yesterday.', 'The ice is speaking. It says your name.', 'Do not fear the cold. Fear the thaw.'], { blink: 6.5, meet: .55, roam: .15, size: [.97, .99] });
  // the riftwatcher: young, sleepless, one stare too long, goggles pushed up
  person('ozen', 'malakor', { skin: [.82, .715, .73], hair: [[.20, .175, .42], [.46, .42, .80]], brows: [.28, .25, .50], cloth: [.54, .47, .78], sat: .45, dye: [.026, .018, .058], hide: /Beard|Circlet|Tome/, trim: { Brass: [.56, .90, .92] }, extra: [['Goggles', goggles, [.34, .26, .24]], ['Lenses', lenses, [.36, .96, .94]]], marks: { tired: .55 }, shape: { jaw: -.09, chin: -.10, long: .001, cheek: -.0008 } },
    { eye: [.0306, .0162, .0082, .0072, .03], iris: [.0090, .0106], lash: [.0030, .0022], brow: [.0158, .0034, .02, .0186], mid: [.56, .40, .96], dark: [.20, .10, .46], glow: [.62, 1, 1], lashC: [.14, .11, .26], browC: [.30, .26, .54], lip: [.74, .52, .55] },
    { browUp: .36, mouthSmile: .08 }, ['It blinked. Did you see it blink?', 'Eleven days awake. The rift is louder now.', 'Stand there. No. Half a second to the left.'], { blink: 7.5, roam: 1.3, size: [.955, 1] });
  // the flamewarden: war paint, red hair knotted up, daring you
  person('ashka', 'lyra', { skin: [.665, .420, .290], hair: [[.20, .050, .045], [.46, .130, .095]], brows: [.26, .06, .05], cloth: [.40, .33, .32], sat: .40, dye: [.030, .010, .008], hide: /Circlet|Stole/, trim: { SunGold: [.96, .52, .18], SunGem: [1, .50, .14] }, hairFrom: ['npc_ranger', 'Hair_Buns', 'Hair_Wound'], marks: { paint: 1, color: [.98, .62, .22] }, shape: { jaw: .03, chin: .02, long: .001 } },
    { eye: [.0316, .0172, .0076, .0074, .17], brow: [.0172, .0028, .16, .0194], mid: [.98, .52, .12], dark: [.50, .14, .03], glow: [1, .90, .40], lashC: [.10, .03, .03], browC: [.40, .08, .05], lip: [.60, .26, .21] },
    { browAngry: .26, mouthSmile: .14 }, ['Still have your eyebrows? Then you are not trying.', 'The mountain burns. I hold its leash.', 'Stand up straight. Fire smells fear.'], { blink: 4.6, meet: 1, roam: .2, size: [1.01, 1.02] });
  // what the citadel kept of Lyra
  person('echo', 'lyra', { skin: [.70, .74, .90], hair: [[.36, .38, .68], [.66, .72, .98]], brows: [.48, .52, .82], cloth: [.62, .70, 1], sat: .15, dye: [.050, .060, .130], trim: { EmeraldTrim: [.56, .78, 1], QuiverLeather: [.36, .38, .60], ArrowWood: [.60, .66, .88] } },
    { mid: [.62, .74, 1], dark: [.30, .34, .74], glow: [.94, 1, 1], lashC: [.26, .26, .50], browC: [.50, .54, .84], lip: [.70, .58, .78] },
    { browSad: .34, browUp: .10 }, ['I remember your hand. Not your name.', 'She is still walking. I am where she stopped.', 'Tell her it did not hurt.'], { blink: 5.0, roam: .1, ghost: 1 });

  const POST = { blacksmith: 'kaelen', cleric: 'seraphina', gatekeeper: 'lyra', scholar: 'aldous', qg_meadows: 'elric', qg_whisperwood: 'sylwen', qg_catacombs: 'moss', qg_badlands: 'rhaz', qg_frostpeak: 'ylva', qg_breach: 'ozen', qg_infernal: 'ashka', qg_citadel: 'echo' };
  const whoIs = (g, e) => POST[e.id] || (e.modelKey === 'npc_ranger' ? 'lyra' : null);

  // ---- dressing ----
  const safe = (f) => { try { return f(); } catch (e) { if (!safe.told) { safe.told = 1; console.warn('[folk]', e); } } };
  const queue = []; let busy = null, ready = null;
  const load = () => ready || (ready = C.load().then((d) => { if (!d) ready = null; return d; }));
  function settle(g, e, f, who) {
    const p = P[who], L = []; if (!f) return;
    e.glbNode.scale.x *= p.size[0]; e.glbNode.scale.z *= p.size[0]; e.glbNode.scale.y *= p.size[1];
    e.glbNode.traverse((o) => { if (!o.isMesh || o.name === 'Ink') return; for (const m of [].concat(o.material)) if (m && L.indexOf(m) < 0) { m.userData.origEmissive = m.emissive ? m.emissive.clone() : null; m.userData.origEmissiveIntensity = m.emissiveIntensity; m.userData.origTransparent = !!m.transparent; m.userData.origOpacity = m.opacity; L.push(m); } });
    if (p.ghost) for (const m of L) if (m.emissive) { m.emissive.setRGB(.10, .14, .34); m.userData.origEmissive = m.emissive.clone(); }
    e.materials = L; e._folk = { f, p, who, root: e.glbNode, blink: 1 + Math.random() * 3, lid: 0, say: 0, met: 0, gx: 0, gy: 0, rx: 0, ry: 0, roam: 0, jaw: 0, mouth: 0, head: null };
    e.glbNode.traverse((o) => { if (o.isBone && o.name === 'Head') e._folk.head = o; });
  }
  const opts = (g) => ({ plain: true, hold: true, lib: (k) => g.modelCache[k] });
  // new shaders are linked quietly first; until then the old look stays, and then all of it changes at once
  const linking = [];
  function link(g, e, who, root, f) { if (!f) return; const seen = new Set(), todo = f.jobs.filter(([o, m]) => { const k = m.customProgramCacheKey() + (o.isSkinnedMesh ? 's' : '') + (o.receiveShadow ? 'r' : '') + !!m.map + !!m.normalMap + m.side; if (seen.has(k)) return false; seen.add(k); return true; }); linking.push({ e, who, root, f, jobs: { todo, wait: [] }, t: performance.now() }); }
  function linkStep(g) {
    const L = linking[0], r = g.renderer; if (!L) return; if (L.root !== L.e.glbNode) { linking.shift(); return; }
    let left = 0;
    if (r.linkSome && r.linkParallel && performance.now() - L.t < 9000) {
      const tm = r.toneMapping, rt = r.getRenderTarget(), fx = g.composer && g.fxOn;
      try { r.setRenderTarget(fx && g.composer.readBuffer || null); r.toneMapping = fx ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; left = r.linkSome(g.scene, g.camera, L.jobs, 2, 1); } finally { r.toneMapping = tm; r.setRenderTarget(rt); }
    }
    if (left) return; linking.shift(); L.f.commit(); settle(g, L.e, L.f, L.who);
  }
  function now(g, e, who) { const f = safe(() => C.wear(e.glbNode, who, opts(g))); link(g, e, who, e.glbNode, f); }
  // a few milliseconds a frame, more while a loading screen is up; the nearest person first
  function work(g) { const t = performance.now(), room = g._assetHold || g._lv ? 24 : 3; do work1(g); while (performance.now() - t < room && work.on); }
  function work1(g) { work.on = false;
    if (!busy) {
      if (!queue.length) return;
      const q = g.player.pos; let best = -1, near = 100 * 100;
      for (let i = queue.length - 1; i >= 0; i--) { const e = queue[i][0]; if (e.glbNode !== queue[i][2]) { queue.splice(i, 1); best = -1; near = 1e4; i = queue.length; continue; } const d = e.pos.distanceToSquared(q); if (d < near) { near = d; best = i; } }
      if (best < 0) return;
      const [e, who, root] = queue[best], need = C.WHO[who].hairFrom; if (need && !g.modelCache[need[0]]) return;
      queue.splice(best, 1); busy = { e, who, root, it: C.steps(root, who, opts(g)) };
    }
    work.on = true; const r = safe(() => busy.it.next()); if (r && !r.done) return;
    const b = busy; busy = null; if (r && r.value && b.e.glbNode === b.root) link(g, b.e, b.who, b.root, r.value);
  }

  // ---- faces in motion ----
  const v = new THREE.Vector3(), w = new THREE.Vector3(), q0 = new THREE.Quaternion(), pose = {};
  function live(g, e, dt, cam, tier) {
    const F = e._folk; if (!F || F.root !== e.glbNode || !e.meshRoot || !e.meshRoot.visible) return;
    const f = F.f, p = F.p, d = e.meshRoot.position.distanceToSquared(cam), far = d > tier; if (f.far !== far) { f.far = far; F.idle = 0; }
    if (d > 700) { if (!F.idle) { F.idle = 1; f.act(p.mood); } return; }
    F.idle = 0;
    // blinking, sometimes twice
    if ((F.blink -= dt) < 0) { F.lid = .16; F.blink = Math.random() < .14 ? .26 : p.blink * (.5 + Math.random()); }
    F.lid = Math.max(0, F.lid - dt); const lid = F.lid ? Math.sin(Math.PI * F.lid / .16) : 0;
    // they notice you, and say something the first time
    const near = e !== g.player && !e.isAI && e.talking;
    if (near && !F.near && g.clockNow > F.met) { F.met = g.clockNow + 75; const s = p.says[(F.line = ((F.line === undefined ? Math.floor(Math.random() * p.says.length) : F.line) + 1) % p.says.length)]; F.say = 1.2 + s.length * .045; if (g.showPlayerChatBubble) { g.showPlayerChatBubble(e, s, F.say * 1000 + 1600); if (e._bub) e._bub.baseY = (e.plateY || 2.3) + .78; } }
    F.near = near; if (F.voice > 0) { F.voice -= dt; F.say = Math.max(F.say, .05); }
    F.say = Math.max(0, F.say - dt);
    // syllables
    const T = g.clockNow, beat = F.say > 0 ? Math.max(0, Math.sin(T * 15.3 + Math.sin(T * 6.1) * 1.7)) * (.55 + .45 * Math.sin(T * 2.7)) : 0;
    F.jaw += (beat * .62 - F.jaw) * Math.min(1, dt * 24);
    // eyes: on you when you are close, otherwise wandering a little
    if ((F.roam -= dt) < 0) { F.roam = .7 + Math.random() * 2.6 / p.roam; F.rx = (Math.random() - .5) * 18 * p.roam; F.ry = (Math.random() - .5) * 8 * p.roam; }
    let gx = F.rx, gy = F.ry;
    if (e !== g.player && F.head && d < 100) {
      F.head.getWorldPosition(v); w.copy(e.isAI ? cam : g.player.pos); if (!e.isAI) w.y += 1.62; w.sub(v).applyQuaternion(F.head.getWorldQuaternion(q0).invert());
      const yaw = Math.atan2(w.x, w.z) * 57.3, up = Math.atan2(w.y, Math.hypot(w.x, w.z)) * 57.3; if (Math.abs(yaw) < 60) { gx = gx * (1 - p.meet) + Math.max(-16, Math.min(16, yaw * .6)) * p.meet + F.rx * .12; gy = gy * (1 - p.meet) + Math.max(-8, Math.min(8, up * .5)) * p.meet; }
    }
    F.gx += (gx - F.gx) * Math.min(1, dt * 14); F.gy += (gy - F.gy) * Math.min(1, dt * 14);
    for (const k in pose) pose[k] = 0; for (const k in p.mood) pose[k] = p.mood[k];
    pose.eyeBlink_L = pose.eyeBlink_R = lid; pose.jawOpen = F.jaw; pose.mouthWide = F.jaw * .5 * Math.sin(T * 4.4); pose.browUp = (pose.browUp || 0) + (F.say > 0 ? .12 + .10 * Math.sin(T * 3.1) : 0);
    f.act(pose, [F.gx, F.gy]);
  }

  const orig = { up: GP.upgradeEntityToGLB, tick: GP.updateMMOWorld, fade: GP.storyApplyLyraDecay, bub: GP.updateEntityChatBubble };
  Object.assign(GP, {
    upgradeEntityToGLB(ent, modelKey) {
      const r = orig.up.apply(this, arguments);
      if (ent && /^npc_/.test(modelKey || '') && ent.glbNode) safe(() => {
        ent._folk = null; const who = whoIs(this, ent), root = ent.glbNode; if (!who) return;
        const close = ent === this.player || ent.isAI;
        load().then((d) => { if (!d || ent.glbNode !== root) return; if (close) now(this, ent, who); else queue.push([ent, who, root]); });
      });
      else if (ent) ent._folk = null;
      return r;
    },
    updateMMOWorld(dt) {
      const r = orig.tick.apply(this, arguments);
      safe(() => {
        const cam = this.camera && this.camera.position; if (!cam || !this.player) return;
        this.clockNow = performance.now() / 1000; work(this); safe(() => linkStep(this));
        const a = this.audio; if (a && a.playVoice && !a._folk) { a._folk = 1; const say = a.playVoice, g = this; a.playVoice = function (id) { if (/^lyra_/.test(id || '')) for (const L of [g.aiAllies, g.townNPCs, [g.player]]) if (L) L.forEach((e) => { if (e && e._folk && e._folk.who === 'lyra') e._folk.voice = 2.4; }); return say.apply(this, arguments); }; }
        const tier = window.CR_PBR && CR_PBR.tier(this) ? 400 : 0;
        live(this, this.player, dt, cam, tier); for (const L of [this.aiAllies, this.townNPCs]) if (L) for (let i = 0; i < L.length; i++) { live(this, L[i], dt, cam, tier); if (L === this.townNPCs && L[i]._bub && L[i]._bub.sp.visible) { orig.bub.call(this, L[i], performance.now()); L[i]._bub.sp.scale.multiplyScalar(.72); } }
      });
      return r;
    }
  });
  // Lyra fading in the story: her drawn surfaces fade as they are (copies would lose the drawing)
  if (orig.fade) GP.storyApplyLyraDecay = function (ally, k) {
    const F = ally && ally._folk; if (!F || F.root !== ally.glbNode) { if (ally && ally.modelKey === 'npc_ranger' && ready) return; return orig.fade.apply(this, arguments); }      // still being drawn: it is asked again every frame
    this.storyEnsureUI(); const S = this._slState; if (F.fade !== undefined && Math.abs(F.fade - k) < .03) return;
    F.fade = k; S.fadingRootId = ally.meshRoot.id; S.fadingApplied = k;
    const low = k <= .35, worn = k <= .65; F.f.echo = worn;
    for (const m of ally.materials) { m.transparent = worn || m.userData.origTransparent; m.opacity = low ? .60 : worn ? .86 : 1; if (m.emissive) { m.emissive.setHex(low ? 0xb496ff : worn ? 0x6e44cc : 0); m.emissiveIntensity = low ? .26 : worn ? .14 : 0; } }
  };
  const soon = () => Promise.race([load(), new Promise((r) => setTimeout(r, 6000))]);
  window.CR_FOLK = { P, POST, load, soon, queue, linking, settle, now, busy: () => busy };
})();
