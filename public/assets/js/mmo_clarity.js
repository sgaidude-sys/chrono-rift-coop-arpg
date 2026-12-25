/* =============================================================================
 * Chrono-Rift — clear fights: one place decides what may be drawn over the action (?clarity=0 = off)
 *
 *  Loaded last, so no other file can undo these decisions:
 *   • ONE health display per boss: while the panel at the top tracks a boss, its floating plate is hidden.
 *     Any other boss, and a boss without the panel, keeps the full plate.
 *   • GROUPS: names that would cover each other fold into short health ticks. The nearest foe, elites and
 *     anyone winding up an attack keep the full name; elites that collide are stacked, not folded.
 *     Folding only moves the window onto the same picture: nothing is redrawn or uploaded.
 *   • SPEECH during a boss fight sits in a subtitle lane above the skill row, not on the boss's body.
 *   • TIPS and the "equip this?" card wait at the quiet right-hand edge, not at the hero's feet.
 *   • Shield domes that overlap thin out inside; their rim stays bright.
 *  Nothing here measures the page: positions come from the camera, eight times a second.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]clarity=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { renderFrame: GP.renderFrame };

  const st = document.createElement('style'); st.id = 'cr-clarity-css';
  const D = 'body:not(.touch-ui)';
  st.textContent = `
  ${D}.cr-boss-hud-on #cr-story-talk { left: 50% !important; top: auto !important; bottom: 158px; transform: translateX(-50%); max-width: min(64vw, 780px); padding: 6px 40px 7px; }
  ${D}.cr-boss-hud-on:has(#cr-op-talk.on) #cr-story-talk { bottom: 222px; }
  ${D}.cr-boss-hud-on #cr-story-talk .st-txt { font: 500 clamp(15px, 1.2vw, 22px)/1.35 Inter, Arial, sans-serif; letter-spacing: 0; text-wrap: balance; }
  ${D} #combat-tip { left: auto; right: 20px; bottom: 156px; max-width: min(30vw, 340px); transform: translateY(10px); }
  ${D} #combat-tip.on { transform: none; }
  ${D} #cr-equip-card { left: auto; right: 20px; bottom: 156px; transform: none; }
  ${D}:has(#combat-tip.on) #cr-equip-card { bottom: 252px; }
  ${D}.cr-boss-hud-on #combat-tip:not(.air-coach) { opacity: 0 !important; pointer-events: none; }
  ${D}.cr-boss-hud-on :is(#cr-chest, #cr-tal-nudge, #cr-goal-arrow, .cr-bounty, .cr-daily-trk, .cr-set-trk, .cr-weekly, .cr-inc, .cr-chal-go) { display: none !important; }
  `;
  document.head.appendChild(st);

  // the window onto the plate that shows only its health (and posture) bar: canvas 256 x 56, bars at x 36-220, y 35-56
  const TICK = { u: 36 / 256, w: 184 / 256, h: 21 / 56 };
  const v = new THREE.Vector3();

  function fold(sp, on) {
    const U = sp.userData, map = sp.material.map;
    if (!!U.clTick === on || !map) return;
    U.clTick = on; U.clAt = performance.now();
    if (on) {
      U.clW = sp.scale.x; U.clH = sp.scale.y;
      map.offset.set(TICK.u, 0); map.repeat.set(TICK.w, TICK.h);
      sp.scale.set(U.clW * .4, U.clW * .4 * 21 / 184, 1);
    } else {
      map.offset.set(0, 0); map.repeat.set(1, 1);
      sp.scale.set(U.clW, U.clH, 1);
    }
  }

  // the boss the panel at the top is showing
  function panelBoss(g) {
    const S = g.uiState;
    if (!S || !S.bossVisible) return null;
    let near = null, nd = 1e9;
    for (const m of g.monsters) {
      if (!m || m.dead || m.name !== S.bossName || !(m.isBoss || m.isElite)) continue;
      const d = m.pos.distanceToSquared(g.player.pos);
      if (d < nd) { nd = d; near = m; }
    }
    return near;
  }

  const rows = [], kept = [];
  function sortPlates(g, owner) {
    const cam = g.camera, P = g.player.pos, px = cam.projectionMatrix.elements[0], py = cam.projectionMatrix.elements[5];
    const now = performance.now();
    rows.length = 0; kept.length = 0;
    let lead = null, best = 1e9;
    for (const m of g.monsters) {
      const sp = m.nameplateSprite;
      if (!sp || !sp.visible || m.dead || m === owner || !m.meshRoot || !m.meshRoot.visible) continue;
      const d = Math.hypot(m.pos.x - P.x, m.pos.z - P.z) - (g._clLead === m ? 1.5 : 0);
      if (d < best) { best = d; lead = m; }
      const S = sp.userData, k = m.meshRoot.scale.y || 1;
      v.set(m.pos.x, (g.terrainVisualHeight ? g.terrainVisualHeight(m.pos.x, m.pos.z) : 0) + m.meshRoot.position.y + sp.position.y * k, m.pos.z);
      const depth = -v.applyMatrix4(cam.matrixWorldInverse).z;
      if (depth < .5) continue;
      const w = (S.clTick ? S.clW : sp.scale.x) * k, h = (S.clTick ? S.clH : sp.scale.y) * k;
      rows.push({ m, sp, d, x: v.x * px / depth, y: v.y * py / depth, w: w * .44 * px / depth, h: h * .5 * py / depth, s: 0 });
    }
    g._clLead = lead;
    for (const r of rows) r.s = (r.m.isBoss ? 4e3 : 0) + (r.m.isElite ? 2e3 : 0) + (r.m === lead ? 1e3 : 0) + (r.m._windup || r.m.windupTimer > 0 ? 500 : 0) - r.d;
    rows.sort((a, b) => b.s - a.s);
    for (const r of rows) {
      const S = r.sp.userData, big = r.m.isBoss || r.m.isElite || r.m === lead;
      // a folded name needs clear space before it returns; a full one may touch a little before it folds
      const slack = S.clTick ? 1.18 : .86;
      let up = 0, hit = null;
      for (let n = 0; n < 4; n++) {
        hit = kept.find((o) => Math.abs(o.x - r.x) < (o.w + r.w) * slack && Math.abs(o.y - r.y - up) < (o.h + r.h) * slack);
        if (!hit || !big) break;
        up = hit.y - r.y + (hit.h + r.h) * 1.02;               // elites and the lead stack upwards
      }
      const want = !!hit && !big;
      if (want !== !!S.clTick && now - (S.clAt || 0) > 350) fold(r.sp, want);
      S.clUp = want ? 0 : Math.min(2.4, up / (r.h * 2));
      if (!want) { r.y += up; kept.push(r); }
    }
  }

  function wards(g) {
    let n = 0; const list = g._clWards || (g._clWards = []); list.length = 0;
    for (const m of g.monsters) { const b = m.foe && m.foe.bubble; if (b && b.visible && !m.dead) list.push(m); }
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      const a = list[i], b = list[j];
      if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < a.foe.bubble.scale.x + b.foe.bubble.scale.x) n++;
    }
    const U = list[0] && list[0].foe.bubble.material.uniforms;
    if (U && U.uCrowd) U.uCrowd.value += ((n ? 1 : 0) - U.uCrowd.value) * .3;
  }

  let tick = 0;
  GP.renderFrame = function () {
    if (this.isInWorld && this.monsters && this.camera) {
      try {
        const now = performance.now(), owner = panelBoss(this);
        if (now - tick > 125) { tick = now; sortPlates(this, owner); wards(this); }
        if (owner && owner.nameplateSprite) owner.nameplateSprite.visible = false;
        for (const r of rows) {
          const c = r.sp.center, to = .5 - (r.sp.userData.clUp || 0);
          if (Math.abs(c.y - to) > .002) c.y += (to - c.y) * .16;
        }
      } catch (e) { /* labels only */ }
    }
    return orig.renderFrame.apply(this, arguments);
  };
  window.CR_CLARITY = { panelBoss };
})();
