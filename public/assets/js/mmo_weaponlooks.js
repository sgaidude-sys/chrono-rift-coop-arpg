/* =============================================================================
 * Chrono-Rift — WEAPON LOOKS: the rarity of a weapon is the shape in her hand
 *
 *  Every weapon type has five models: Common/Uncommon, Rare, Epic, Legendary, Mythic/Chrono
 *  (models/weapons/<Model>_L<1-5>.glb, made in Blender for this game). weaponId stays what it always was, so
 *  reach, grip, skills, saves and co-op messages do not change; only the model that is cloned into the hand does.
 *  A look is fetched the first time somebody holds it. Until it is in, the plain model stands in.
 *  Friends' looks come from the rarity they already send with their gear. ?looks=0 = the old models
 * ============================================================================= */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO || q.get('looks') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype, V = 1;
  const HAVE = {}; for (const id of ['Sword_Golden', 'Claymore', 'Hammer_Double', 'Axe_Double', 'Spear', 'Dagger_2', 'Staff_Arcane', 'Bow_Golden', 'Bow_Evil', 'Shield_Celtic_Golden', 'Shield_Heater_2']) HAVE[id] = 1;
  const TIER = [1, 1, 2, 3, 4, 5, 5];                     // by rarity: common, uncommon, rare, epic, legendary, mythic, chrono
  const QA = Math.max(0, Math.min(5, parseInt(q.get('qaLook'), 10) || 0));
  const asked = {}, glow = [];

  const tierOf = (g, ent, id) => {
    const F = g.flairOf && g.flairOf(ent);
    if (QA && ent === g.player) return QA;
    if (F) return TIER[id === F.wm ? F.w : F.o] || 1;
    return g.aiAllies && g.aiAllies.includes(ent) ? 3 : 0;   // hired companions carry good steel; monsters keep their own
  };
  function fetch(g, key) {
    if (asked[key] || !g.loader) return;
    asked[key] = 1;
    g.loader.load('assets/models/weapons/' + key.replace('@', '_L') + '.glb?v=' + V, (gl) => {
      const S = gl.scene, b = new THREE.Vector3();
      S.traverse((c) => {
        c.frustumCulled = false;
        if (!c.isMesh) return;
        c.castShadow = c.receiveShadow = false;
        for (const m of [].concat(c.material)) if (/^Glow/.test(m.name)) { m.emissiveIntensity = 1.15; glow.push(m); }
      });
      new THREE.Box3().setFromObject(S).getSize(b);
      S.userData.rawMaxDim = Math.max(b.x, b.y, b.z, .001);
      g.modelCache['weapon_' + key] = S;
      g._looksT = 0;
    }, undefined, () => { setTimeout(() => { asked[key] = 0; }, 20000); });
  }

  // the model to clone for this hand: "Sword_Golden@4", or the plain id while it is on its way
  GP.weaponLook = function (ent, id) {
    if (!id || !HAVE[id] || !ent) return id;
    const t = tierOf(this, ent, id); if (!t) return id;
    const key = id + '@' + t;
    if (this.modelCache['weapon_' + key]) return key;
    fetch(this, key);
    return id;
  };

  // a look that has just arrived, or a friend's new find, goes into the hand it belongs to
  const tick = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = tick.apply(this, arguments);
    const beat = 1.1 + .22 * Math.sin(performance.now() * .0021);          // the light in a blade breathes slowly
    for (const m of glow) m.emissiveIntensity = beat;
    this._looksT = (this._looksT || 0) - dt;
    if (this._looksT <= 0) {
      this._looksT = .5;
      const see = (e) => {
        if (!e || !e.meshRoot || !(e.weaponId || e.offhandId) || !(e.handRightBone || e.handLeftBone)) return;
        for (const b of [e.handRightBone, e.handLeftBone]) if (b) for (const h of b.children) if (h.userData.isAttachedWeapon && this.weaponLook(e, h.userData.weaponId) !== h.userData.look) { this.attachWeaponsToEntity(e); return; }
      };
      see(this.player); if (this.aiAllies) this.aiAllies.forEach(see); if (this.remotePeers) this.remotePeers.forEach(see);
    }
    return r;
  };
  window.CR_WLOOK = { HAVE, TIER };
})();
