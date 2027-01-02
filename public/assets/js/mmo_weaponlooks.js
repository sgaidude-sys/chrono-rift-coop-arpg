/* =============================================================================
 * Chrono-Rift — WEAPON LOOKS: the rarity of a weapon is the shape in her hand
 *
 *  Every weapon type has five models: Common/Uncommon, Rare, Epic, Legendary, Mythic/Chrono
 *  (models/weapons/<Model>_L<1-5>.glb, made in Blender for this game). weaponId stays what it always was, so
 *  reach, grip, skills, saves and co-op messages do not change; only the model that is cloned into the hand does.
 *  A look is fetched the first time somebody holds it. Until it is in, the plain model stands in.
 *  Friends' looks come from the rarity they already send with their gear. ?looks=0 = the old models
 *
 *  THE WARDROBE: every look a hero has ever carried stays hers (mmoState.looks.own, one bit per tier) and can be worn over
 *  any weapon of the same type (looks.wear). Only the model changes. It lives in the Rift Cache window as its own tab,
 *  beside the wings and crowns, and opens from the bag. Friends see it too: fl.l = [main hand, off hand, armor].
 *  Her chest armor has looks as well (mmo_armorlooks.js): they are kept as 'Armor_<class>' beside the weapon types.
 * ============================================================================= */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO || q.get('looks') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype, V = 1;
  const HAVE = {}; for (const id of ['Sword_Golden', 'Claymore', 'Hammer_Double', 'Axe_Double', 'Spear', 'Dagger_2', 'Staff_Arcane', 'Bow_Golden', 'Bow_Evil', 'Shield_Celtic_Golden', 'Shield_Heater_2']) HAVE[id] = 1;
  const ARMOR = {}; for (const c of ['vanguard', 'berserker', 'ranger', 'arcanist']) { ARMOR['Armor_' + c] = 1; }          // her chest armor, one set of looks per heroine
  const TIER = [1, 1, 2, 3, 4, 5, 5];                     // by rarity: common, uncommon, rare, epic, legendary, mythic, chrono
  const QA = Math.max(0, Math.min(5, parseInt(q.get('qaLook'), 10) || 0));
  const asked = {}, glow = [];

  const has = (S, id, t) => t === 1 || !!((S.own[id] || 0) & (1 << t));    // the plain look is everybody's
  const tierOf = (g, ent, id) => {
    const F = g.flairOf && g.flairOf(ent);
    if (QA && ent === g.player) return QA;
    if (ent === g.player) {
      const v = g._lookPrev; if (v && v.id === id) return v.t;                       // tried on in the wardrobe
      const S = g.mmoState && g.mmoState.looks, t = S && S.wear && S.wear[id]; if (t && has(S, id, t)) return t;
    } else {
      const l = ent._flairNet && ent._flairNet.l, t = Array.isArray(l) ? l[ARMOR[id] ? 2 : id === ent.weaponId ? 0 : 1] : 0; if (t >= 1 && t <= 5) return t | 0;
    }
    if (ARMOR[id]) return (F && F.a && TIER[F.a[1]]) || 1;                          // head, chest, hands, legs, feet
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
    const now = ent._lookNow || (ent._lookNow = {});
    if (this.modelCache['weapon_' + key]) return now[id] = key;
    fetch(this, key);
    return now[id] || id;                                 // keep the look she has until the new one is in
  };

  // a look that has just arrived, or a friend's new find, goes into the hand it belongs to
  const tick = GP.updateMMOWorld;
  GP.updateMMOWorld = function (dt) {
    const r = tick.apply(this, arguments);
    const beat = 1.1 + .22 * Math.sin(performance.now() * .0021);          // the light in a blade breathes slowly
    for (const m of glow) m.emissiveIntensity = beat;
    if (this._lookCam) this.lookAim();
    this._looksT = (this._looksT || 0) - dt;
    if (this._looksT <= 0) {
      this._looksT = .5; this.lookScan();
      const see = (e) => {
        if (this.armorSee) this.armorSee(e);
        if (!e || !e.meshRoot || !(e.weaponId || e.offhandId) || !(e.handRightBone || e.handLeftBone)) return;
        for (const b of [e.handRightBone, e.handLeftBone]) if (b) for (const h of b.children) if (h.userData.isAttachedWeapon && this.weaponLook(e, h.userData.weaponId) !== h.userData.look) { this.attachWeaponsToEntity(e); return; }
      };
      see(this.player); if (this.aiAllies) this.aiAllies.forEach(see); if (this.remotePeers) this.remotePeers.forEach(see);
    }
    return r;
  };

  // ---- the wardrobe ---------------------------------------------------------------------------------------------
  const M = window.MMO, NAME = { Sword_Golden: 'Sword', Claymore: 'Greatsword', Hammer_Double: 'Hammer', Axe_Double: 'Axe', Spear: 'Spear', Dagger_2: 'Dagger', Staff_Arcane: 'Staff', Bow_Golden: 'Bow', Bow_Evil: 'Dark bow', Shield_Celtic_Golden: 'Kite shield', Shield_Heater_2: 'Knight shield' };
  for (const id in ARMOR) NAME[id] = 'Armor';
  const mine = (g) => { const id = 'Armor_' + (g.player && g.player.classId); return ARMOR[id] && window.CR_ARMORLOOK ? id : ''; };
  const RID = ['', 'common', 'rare', 'epic', 'legendary', 'mythic'], RNAME = {}, RCOL = {}, RIDX = {};
  (M.RARITIES || []).forEach((r, i) => { RNAME[r.id] = r.name; RCOL[r.id] = r.color; RIDX[r.id] = i; });
  const typesFor = (cls) => [...new Set(M.WEAPON_BASES.filter((b) => HAVE[b.model] && b.cls.includes(cls)).map((b) => b.model))];
  const orig = { gcRender: GP.gcRender, closeModals: GP.closeModals, renderInventoryModal: GP.renderInventoryModal, buildPlayerStatePayload: GP.buildPlayerStatePayload, initMMOWorld: GP.initMMOWorld };
  const inTab = (g) => g._gcTab === 'looks' && !!document.getElementById('gacha-modal')?.classList.contains('active');

  const CSS = `
  body.cr-looks-on > :not(#game-canvas, #gacha-modal, #gacha-stage) { visibility: hidden !important; }
  body.cr-looks-on #gacha-modal.gc-wardrobe { background: none !important; backdrop-filter: none !important; }
  #gacha-modal .wl-now { font: 500 12.5px/1.45 'Plus Jakarta Sans', Inter, sans-serif; color: #cfc9bc; margin: 0 0 4px; }
  #gacha-modal .wl-now b { color: #f5f2eb; }
  #gacha-modal .wl-list { max-height: 64vh; overflow: auto; scrollbar-width: thin; padding-right: 4px; }
  #gacha-modal .wl-h { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 14px 0 7px; font: 600 14px 'Cinzel', serif; color: #ebd396; }
  #gacha-modal .wl-h small { font: 500 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #a9a59b; margin-left: 8px; }
  #gacha-modal .wl-auto { all: unset; box-sizing: border-box; cursor: pointer; min-height: 28px; padding: 5px 10px; border-radius: 2px; border: 1px solid rgba(255,255,255,.18); font: 600 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #cfc9bc; }
  #gacha-modal .wl-auto:hover { border-color: #d4af37; color: #fff; }
  #gacha-modal .wl-auto.on { border-color: #d4af37; color: #ffdf88; background: rgba(212,175,55,.15); }
  #gacha-modal .wl-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
  #gacha-modal .wl-c { all: unset; box-sizing: border-box; cursor: pointer; position: relative; padding: 4px 2px 6px; text-align: center; border: 1px solid rgba(255,255,255,.12); border-radius: 2px; background: #0c1018; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; color: var(--rc); }
  #gacha-modal .wl-c img { display: block; width: 100%; aspect-ratio: 1; }
  #gacha-modal .wl-c small { display: block; min-height: 14px; font-weight: 500; font-size: 11px; color: #a9a59b; }
  #gacha-modal .wl-c:hover { border-color: var(--rc); }
  #gacha-modal .wl-c.no img { filter: brightness(.34) saturate(.3); }
  #gacha-modal .wl-c.on { border-color: #d4af37; background: rgba(212,175,55,.12); box-shadow: inset 0 0 0 1px #d4af37; }
  #gacha-modal .wl-c.on small { color: #ffdf88; }
  #gacha-modal .wl-c.try { border-color: #5ea8ff; background: rgba(94,168,255,.12); }
  #gacha-modal .wl-c.try img { filter: none; }
  #gacha-modal .wl-c.try small { color: #9fcbff; }
  #gacha-modal .wl-c i { position: absolute; top: 3px; right: 3px; padding: 1px 5px; border-radius: 2px; background: #86dbbf; color: #0c1812; font: 700 10px 'Plus Jakarta Sans', Inter, sans-serif; }
  #gacha-modal :is(.wl-c, .wl-auto):focus-visible { outline: 2px solid #f3d478; outline-offset: 1px; }
  .wl-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .wl-head .mini-btn b { color: #86dbbf; margin-left: 5px; }
  @media (max-width: 640px) { #gacha-modal .wl-list { max-height: 46vh; } }`;

  Object.assign(GP, {
    lookState() {
      const S = this.mmoState; if (!S) return null;
      const L = S.looks && typeof S.looks === 'object' ? S.looks : (S.looks = {});
      if (!L.own) L.own = {}; if (!L.wear) L.wear = {}; if (!Array.isArray(L.fresh)) L.fresh = [];
      return L;
    },
    // whatever she carries is hers to wear from now on, even after it is sold
    lookScan() {
      const S = this.mmoState; if (!S || !S.equip || !this.isInWorld) return;
      const L = this.lookState(), found = [], first = !L.on, firstA = !L.ar, AR = mine(this); L.on = 1; if (AR) L.ar = 1;      // what she carried before today is not news
      const see = (it) => {
        if (!it) return;
        const hers = !it.clsList || it.clsList.includes(this.player.classId), id = HAVE[it.model] ? it.model : it.slot === 'chest' && hers ? AR : ''; if (!id) return;
        const t = TIER[RIDX[it.rarity]] || 1; if (has(L, id, t)) return;
        L.own[id] = (L.own[id] || 0) | (1 << t);
        if (!(id === AR ? firstA : first) && hers) { L.fresh.push(id + '@' + t); found.push(RNAME[RID[t]] + ' ' + NAME[id].toLowerCase()); }
      };
      see(S.equip.weapon); see(S.equip.offhand); see(S.equip.chest); (S.bag || []).forEach(see); (S.sack || []).forEach(see);
      if (!found.length) return;
      if (this.showLootToast && !this._cvS && !this.holdEpisodeNotices?.()) this.showLootToast(`New look for your wardrobe: ${found[0]}${found.length > 1 ? ` and ${found.length - 1} more` : ''}`);
      this.saveMMOState(); if (inTab(this)) this.gcRender();
    },
    lookHas(id, t) { const L = this.lookState(); return !!L && has(L, id, t); },
    // a look handed to her (mmo_daily.js): hers for good, and worn at once over what is in her hand
    lookGive(id, t) {
      const L = this.lookState(); if (!L || !(HAVE[id] || ARMOR[id])) return;
      if (!has(L, id, t)) { L.own[id] = (L.own[id] || 0) | (1 << t); L.fresh.push(id + '@' + t); }
      L.wear[id] = t; this._looksT = 0; this.saveMMOState(); this.broadcastPlayerState?.(true);
    },
    lookOpen() { this._gcTab = 'looks'; this.openGacha(); },
    // a look she has is worn at once, one she has not is only tried on; the worn one again = back to the weapon's own
    lookPick(id, t) {
      const L = this.lookState(); if (!L || !(HAVE[id] || ARMOR[id])) return;
      const v = this._lookPrev; this._lookPrev = null;
      if (!t) delete L.wear[id];
      else if (!has(L, id, t)) { if (!(v && v.id === id && v.t === t)) this._lookPrev = { id, t }; }
      else if (L.wear[id] === t && !(v && v.id === id)) delete L.wear[id]; else L.wear[id] = t;
      this._looksT = 0;
      if (!this._lookPrev) { this.saveMMOState(); this.broadcastPlayerState?.(true); }
      this.audio?.playSample?.('ui_select', 1.1, .25);
      this.gcRender();
    },
    // in the wardrobe the camera comes round to her front with her beside the window, and goes back afterwards
    lookCam(on) {
      const p = this.player, c = this._lookCam;
      if (on && !c && p && performance.now() - (this._lastCombatTime || -1e9) > 5000 && !this._camLookBlend) {
        this._lookCam = { y: this.cameraYaw, p: this.cameraPitch, z: this.cameraZoom, at: new THREE.Vector3() };
        this.cameraYaw = (p.yaw || 0) + .3; this.cameraPitch = .2; this.cameraZoom = 4.2; this.lookAim();
        document.body.classList.add('cr-looks-on');
      } else if (!on && c) {
        this._lookCam = null; for (const o of c.hid || []) o.visible = true;
        this.cameraYaw = c.y; this.cameraPitch = c.p; this.cameraZoom = c.z;
        if (this._camLookTarget === c.at) { this._camLookTarget = null; this._camLookBlend = 0; }
        document.body.classList.remove('cr-looks-on');
      }
    },
    // aim past her, so that she stands in the middle of what the window leaves free
    lookAim() {
      const c = this._lookCam, cam = this.camera; if (!c || !cam) return;
      const box = document.querySelector('#gacha-modal .modal-box'), W = innerWidth, x0 = box ? box.offsetLeft : W, free = x0 > W * .3 ? x0 / W : 1;
      const p = this.player.pos, dx = cam.position.x - p.x, dz = cam.position.z - p.z, d = Math.hypot(dx, dz) || 1;
      const off = (1 - free) * d * Math.tan(cam.fov * Math.PI / 360) * cam.aspect;
      c.at.set(p.x + dz / d * off, (p.y || 0) + (this._camTerrY || 0) + 1.02, p.z - dx / d * off);
      this._camLookTarget = c.at; this._camLookBlend = 1;
      if (!c.tags) { c.tags = []; c.hid = new Set(); this.scene.traverse((o) => { if (o.isSprite && o.material.depthTest === false) c.tags.push(o); }); }
      for (const o of c.tags) if (o.visible) { c.hid.add(o); o.visible = false; }                                      // name tags would show through her
    },
    lookEnd() {
      if (this._lookPrev) { this._lookPrev = null; this._looksT = 0; }
      this.lookCam(false);
      if (this._lookSeen) { this._lookSeen = false; const L = this.lookState(); if (L && L.fresh.length) { L.fresh = []; this.saveMMOState(); } }
    },

    gcRender(bare) {                                        // bare = drawn ahead behind the loading screen, no pictures fetched
      if (this._gcTab !== 'looks') { this.lookEnd(); return orig.gcRender.apply(this, arguments); }
      const m = document.getElementById('gacha-modal'), L = this.lookState(); if (!m || !L) return;
      const E = this.mmoState.equip, held = [E.weapon, E.offhand].filter((it) => it && HAVE[it.model]), v = this._lookPrev;
      m.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === 'looks'));
      m.classList.add('gc-wardrobe'); if (m.classList.contains('active')) { this._lookSeen = true; this.lookCam(true); }
      const AR = mine(this), types = typesFor(this.player.classId).sort((a, b) => held.some((i) => i.model === b) - held.some((i) => i.model === a)); if (AR) types.unshift(AR);
      const row = (id) => {
        const ar = id === AR, it = ar ? E.chest || { rarity: 'common' } : held.find((i) => i.model === id), own = it ? TIER[RIDX[it.rarity]] || 1 : 0, w = L.wear[id] && has(L, id, L.wear[id]) ? L.wear[id] : 0, n = [1, 2, 3, 4, 5].filter((t) => has(L, id, t)).length;
        return `<div class="wl-h"><span>${NAME[id]}<small>${ar ? (E.chest ? 'On her now' : 'No chest armor on') : it ? 'In your hand' : 'Not in your hand'} · ${n} of 5 found</small></span><button type="button" class="wl-auto${w ? '' : ' on'}" aria-pressed="${!w}" onclick="window.game.lookPick('${id}',0)">${ar ? 'Match armor' : 'Match weapon'}</button></div>
        <div class="wl-row">${[1, 2, 3, 4, 5].map((t) => {
          const r = RID[t], got = has(L, id, t), on = w ? w === t : own === t, tr = !!v && v.id === id && v.t === t;
          const say = tr ? 'Trying on' : !got ? (it ? 'Try on' : 'Not found') : on && !(v && v.id === id) ? 'Worn' : 'Wear';
          return `<button type="button" class="wl-c${got ? '' : ' no'}${say === 'Worn' ? ' on' : ''}${tr ? ' try' : ''}" style="--rc:${RCOL[r]}" ${!got && !it ? 'aria-disabled="true"' : `onclick="window.game.lookPick('${id}',${t})"`} title="${got ? '' : `Carry any ${RNAME[r]} ${ar ? 'chest armor' : NAME[id].toLowerCase()} once to keep this look`}">${L.fresh.includes(id + '@' + t) ? '<i>New</i>' : ''}<img ${bare ? 'data-src' : 'src'}="assets/icons/looks/${id}_${t}.webp?v=1" alt="" decoding="async"/>${RNAME[r]}<small>${say}</small></button>`;
        }).join('')}</div>`;
      };
      const back = this.keepFocus ? this.keepFocus(m.querySelector('.gc-body')) : null, top = m.querySelector('.wl-list')?.scrollTop || 0;
      m.querySelector('.gc-body').innerHTML = `<p class="wl-now">${v ? `Trying on the <b>${RNAME[RID[v.t]]} ${NAME[v.id].toLowerCase()}</b>. ${v.id === AR ? 'Carry a chest armor of that rarity' : 'Carry one'} once and the look is yours to keep.` : 'Wear any look you have found, over whatever you have on. <b>Damage, armor and bonuses stay those of your gear.</b>'}</p><div class="wl-list">${types.map(row).join('')}</div>`;
      const list = m.querySelector('.wl-list'); if (list) list.scrollTop = top;
      if (back) back();
    },
    closeModals(fromOpenModal) { this.lookEnd(); if (!fromOpenModal && this._gcTab === 'looks') this._gcTab = 'banner'; return orig.closeModals.apply(this, arguments); },
    initMMOWorld() {
      const r = orig.initMMOWorld ? orig.initMMOWorld.apply(this, arguments) : undefined;
      if (!document.getElementById('cr-looks-css')) { const s = document.createElement('style'); s.id = 'cr-looks-css'; s.textContent = CSS; document.head.appendChild(s); }
      const tabs = document.querySelector('#gacha-modal .gc-tabs');
      if (tabs && !tabs.querySelector('[data-tab="looks"]')) { const b = document.createElement('button'); b.dataset.tab = 'looks'; b.textContent = 'Gear looks'; tabs.insertBefore(b, tabs.querySelector('[data-tab="odds"]')); }
      return r;
    },
    renderInventoryModal() {
      const r = orig.renderInventoryModal.apply(this, arguments);
      const h = document.getElementById('inv-equipped-slots')?.previousElementSibling, L = this.lookState(); if (!h || !L) return r;
      let b = h.querySelector('button');
      if (!b) { h.classList.add('wl-head'); b = document.createElement('button'); b.type = 'button'; b.className = 'mini-btn'; b.onclick = () => this.lookOpen(); h.appendChild(b); }
      const n = L.fresh.length; b.innerHTML = `Gear looks${n ? `<b>${n} new</b>` : ''}`;
      return r;
    },
    buildPlayerStatePayload() {
      const p = orig.buildPlayerStatePayload.apply(this, arguments), S = this.mmoState && this.mmoState.looks;
      if (p && p.fl && S && S.wear) {
        const P = this.player, one = (id) => (S.wear[id] && HAVE[id] && has(S, id, S.wear[id]) ? S.wear[id] : 0), l = [one(P.weaponId), one(P.offhandId)], a = 'Armor_' + P.classId, t = ARMOR[a] && S.wear[a] && has(S, a, S.wear[a]) ? S.wear[a] : 0;
        if (t) l.push(t); if (l[0] || l[1] || t) p.fl.l = l;
      }
      return p;
    }
  });
  window.CR_WLOOK = { HAVE, TIER, NAME, ARMOR, tierOf, img: (id, t) => `assets/icons/looks/${id}_${t}.webp?v=1` };
})();
