/* ============================================================================
 * mmo_neck.js — A NECK THAT STOPS TURNING
 * ----------------------------------------------------------------------------
 * The sword clips keep the eyes on the foe while the chest winds up to 110 deg
 * away from them. On our heroines that put the face over the shoulder in the
 * second cut and in every spin. The head may turn freely up to FREE degrees off
 * the chest, then gives way softly and never passes MAX: past that it goes round
 * with the body. Works on the two joints alone (no world matrices), after the
 * clip has been posed. ?neck=0 turns it off.
 * ==========================================================================*/
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || typeof ChronoRiftCoOpGame === 'undefined' || /[?&]neck=0/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype, SET = { vanguard: 1, berserker: 1, ranger: 1, arcanist: 1 }, R = Math.PI / 180, FREE = 14 * R, MAX = 40 * R;
  const Y = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), D = new THREE.Quaternion(), A = new THREE.Quaternion(), B = new THREE.Quaternion();
  function rig(node) {
    let sk = null; const b = {};
    node.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o.skeleton; if (o.isBone && !b[o.name]) b[o.name] = o; });
    if (!sk || !b.Head || !b.neck_01 || !b.spine_03 || b.Head.parent !== b.neck_01 || b.neck_01.parent !== b.spine_03) return null;
    const rest = (o) => { const i = sk.bones.indexOf(o); return i < 0 ? null : new THREE.Quaternion().setFromRotationMatrix(m.copy(sk.boneInverses[i]).invert()); };
    const c = rest(b.spine_03), h = rest(b.Head); if (!c || !h) return null;
    return { neck: b.neck_01, head: b.Head, c, ci: c.clone().invert(), hi: h.invert(), n0: new THREE.Quaternion(), h0: new THREE.Quaternion(), on: false };
  }
  const about = (r, ang, out) => out.setFromAxisAngle(Y, ang).premultiply(r.ci).multiply(r.c);          // a turn about the chest's own upright, in the chest's space
  // the mixer only writes a joint when its value changes, so a held pose must be handed back clean first
  const undo = (r) => { if (r.on) { r.neck.quaternion.copy(r.n0); r.head.quaternion.copy(r.h0); r.on = false; } };
  function limit(r) {
    const n = r.neck.quaternion, h = r.head.quaternion;
    D.copy(r.c).multiply(n).multiply(h).multiply(r.hi);
    let a = 2 * Math.atan2(D.y, D.w); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI;
    const s = Math.abs(a); if (!(s > FREE)) return;
    const d = Math.sign(a) * (FREE + (MAX - FREE) * (1 - Math.exp(-(s - FREE) / (MAX - FREE)))) - a;
    r.n0.copy(n); r.h0.copy(h); r.on = true;
    n.premultiply(about(r, d * .45, A));
    B.copy(n).invert().multiply(about(r, d * .55, A)).multiply(n); h.premultiply(B);
  }
  const pose = GP.updateEntityPose;
  GP.updateEntityPose = function (ent) {
    const hero = ent && ent.glbNode && !ent.typeKey && SET[ent.classId]; if (!hero) return pose.apply(this, arguments);
    let r = ent._neck; if (!r || r.of !== ent.glbNode) { r = rig(ent.glbNode) || {}; r.of = ent.glbNode; ent._neck = r; }
    if (r.neck) undo(r);
    const out = pose.apply(this, arguments);
    if (r.neck && !ent.dead) limit(r);
    return out;
  };
  window.CR_NECK = { rig, limit, undo };
})();
