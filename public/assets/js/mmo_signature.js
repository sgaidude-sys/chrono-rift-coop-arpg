/* =============================================================================
 * Chrono-Rift — SIGNATURE MOVEMENT: every heroine dodges and runs in her own way.
 *
 * The clips are shared by all four, so what makes a heroine herself is placed here by hand: hips, chest,
 * head, hands, feet and blade, solved onto her skeleton each frame. No extra downloads.
 *
 *  - Feet, hips and lean are written along the way she is going, the rest along the way she faces, so one
 *    set of poses serves a dodge to any side. Near a foe she keeps her eyes on it.
 *  - Rules are not touched: distance, time, stamina and safe frames of the dodge stay in mmo_combat.js.
 *
 *  ?signature=off keeps the old roll. Tuning: window.CR_SIG
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  if (new URLSearchParams(location.search).get('signature') === 'off') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---- a pose -------------------------------------------------------------------------------------
   * Metres and radians, x to her left, y up, z ahead.
   * H hips from where they stand   P hips turn [yaw, pitch, roll]   C chest [yaw, pitch, roll]   D head
   * L R  hands, measured from between the shoulders and turning with the chest
   * l r  what the hand holds points this way (shield: its face; blade, bow, staff: its length)
   * e f  the way the left and right elbow point
   * A B  leading and trailing foot [side, height, along, turn, heel lift]
   * S    whole turns about the upright   F  turning over, along the way she goes
   */
  const PART = { H: 0, P: 3, C: 6, D: 9, L: 12, l: 15, e: 18, R: 21, r: 24, f: 27, A: 30, B: 35, S: 40, F: 41 }, N = 42;
  const track = (keys) => {
    const last = {}, out = [];
    for (const [t, v] of keys) { Object.assign(last, v); const a = new Float32Array(N); for (const k in last) { const x = last[k]; (Array.isArray(x) ? x : [x]).forEach((n, i) => { a[PART[k] + i] = n; }); } out.push({ t, a }); }
    return out;
  };
  // a smooth path through the keys (Catmull-Rom on uneven times)
  function sample(K, t, out) {
    let i = 0; while (i < K.length - 2 && t >= K[i + 1].t) i++;
    const b = K[i], c = K[i + 1] || b, a = K[i - 1] || b, d = K[i + 2] || c, h = Math.max(1e-4, c.t - b.t), u = clamp((t - b.t) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    const p = 2 * u3 - 3 * u2 + 1, q = u3 - 2 * u2 + u, r = 3 * u2 - 2 * u3, s = u3 - u2, m0 = h / Math.max(1e-4, c.t - a.t), m1 = h / Math.max(1e-4, d.t - b.t);
    for (let j = 0; j < N; j++) out[j] = p * b.a[j] + q * (c.a[j] - a.a[j]) * m0 + r * c.a[j] + s * (d.a[j] - b.a[j]) * m1;
    return out;
  }

  const SIG = {
    // Dawn Glide: low behind the shield on a line of light, one full turn with the blade out, up again facing the foe
    vanguard: {
      col: 0xffc85a, core: 0xfff6dc, holdsShield: true, end: .86,
      dodge: track([
        [0, { H: [0, -.10, 0], P: [0, .10, 0], C: [0, .20, 0], D: [0, 0, 0], L: [.10, -.12, .40], l: [.15, .1, 1], e: [1, -.6, 0], R: [-.34, -.46, -.12], r: [-.25, -.25, -1], f: [-.6, 0, -1], A: [.08, .06, .28, .2, 0], B: [-.10, 0, -.34, .5, .3], S: 0, F: 0 }],
        [.09, { H: [0, -.30, .02], P: [0, .16, 0], C: [.1, .34, 0], D: [0, -.05, 0], A: [.05, .05, .52, .2, -.25], B: [-.12, 0, -.44, .6, .6] }],
        [.22, { H: [0, -.40, -.04], P: [0, -.10, 0], C: [.2, -.06, 0], S: .22, L: [.16, -.06, .42], l: [.4, .15, 1], R: [-.52, -.24, .06], r: [-1, -.12, -.25], f: [-.3, -.6, -1], A: [.04, .03, .58, .2, -.3], B: [-.16, 0, -.36, .7, .8] }],
        [.36, { H: [0, -.38, -.03], P: [0, -.08, 0], C: [.1, .02, 0], S: .76, R: [-.56, -.12, .18], r: [-1, .05, .1], A: [.08, 0, .46, .2, 0], B: [-.16, 0, -.38, .6, .7] }],
        [.48, { H: [0, -.34, -.02], P: [.1, .02, 0], C: [-.1, .12, 0], S: 1, L: [.06, -.02, .44], l: [0, .15, 1], R: [-.46, -.30, -.20], r: [-.55, -.1, -1], f: [-.7, 0, -.8], A: [.12, 0, .40, .1, 0], B: [-.18, 0, -.42, .7, .3] }],
        [.60, { H: [0, -.22, 0], C: [-.18, .10, 0], R: [-.42, -.36, -.22], r: [-.45, -.3, -1], A: [.12, 0, .30, .1, 0], B: [-.18, 0, -.34, .7, .1] }],
        [.86, { H: [0, -.10, 0], C: [-.12, .05, 0], R: [-.36, -.46, -.10], r: [-.3, -.45, -.8] }]
      ]),
      // her run is the clip's own: the sword held up in front is how the player likes her
      // light that her feet and her blade leave: [bone, from, to, seconds from, to]
      trail: [['foot', .20, 0, .02, .50], ['hand_r', [-.02, .08, .30], [-.02, .08, .97], .13, .56]], ghost: [.20]
    },
    // Veil Step: a tear in the air takes her in, another throws her out, and her staff comes down where she lands.
    // All of the way is covered while nobody sees her (hop), so she never hangs or drifts
    arcanist: {
      col: 0x7a35ff, core: 0xd9bcff, end: .92, gone: [.085, .25], hop: [.06, .26], thin: [.03, .085, .25, .33],
      dodge: track([
        [0, { H: [0, -.08, 0], P: [0, .05, 0], C: [0, .10, 0], D: [0, 0, 0], L: [.26, -.30, .20], l: [.2, .3, 1], e: [1, -.5, -.6], R: [-.30, -.20, .22], r: [-.1, 1, .15], f: [-1, -.5, -.5], A: [.06, 0, .10, .1, .1], B: [-.08, 0, -.16, .2, .4], S: 0, F: 0 }],
        [.08, { H: [0, .02, .04], P: [0, .34, 0], C: [.2, .46, 0], L: [.42, -.10, -.16], l: [.5, .2, -1], R: [-.40, -.14, .04], r: [-.35, 1, -.3], A: [.05, .06, .16, .1, .5], B: [-.05, .12, -.40, .2, 1.0] }],
        [.24, { H: [0, -.16, 0], P: [.1, .10, 0], C: [.40, .10, 0], D: [-.10, -.06, 0], L: [.52, .06, .16], l: [.6, .7, .8], R: [-.44, .22, .02], r: [-.55, 1, -.5], A: [.11, .10, .40, .1, -.1], B: [-.13, .04, -.34, .5, .8] }],
        [.33, { H: [0, -.40, .02], P: [.05, .22, 0], C: [-.10, .34, 0], D: [0, -.16, 0], L: [.56, -.10, -.06], l: [.8, .4, -.4], R: [-.30, -.08, .40], r: [-.10, 1, .10], A: [.13, 0, .44, .1, 0], B: [-.15, 0, -.42, .5, .8] }],
        [.47, { H: [0, -.36, 0], C: [-.08, .24, 0], D: [0, -.14, 0], L: [.54, -.14, .0], A: [.13, 0, .42, .1, 0], B: [-.15, 0, -.38, .5, .7] }],
        [.68, { H: [0, -.12, 0], P: [.05, .06, 0], C: [.06, .06, 0], D: [0, -.02, 0], L: [.36, -.26, .18], l: [.4, .3, 1], R: [-.34, -.18, .28], A: [.08, 0, .22, .1, 0], B: [-.10, 0, -.22, .4, .4] }],
        [.92, { H: [0, -.03, 0], L: [.26, -.32, .18], A: [.06, 0, .10, .1, 0], B: [-.08, 0, -.14, .3, .3] }]
      ]),
      // three bands leave the first tear, open round her way and close on the second
      trail: [['path', [.46, .92, .20, 0], 0, .06, .27], ['path', [.42, 1.20, .26, 2.1], 0, .06, .27], ['path', [.38, 1.05, .15, 4.2], 0, .06, .27]], ghost: [.05],
      at: [[.045, 'tear', 0], [.225, 'tear', 1], [.33, 'slam']]
    },
    // Leafwind: a split-legged flip, bow out, onto one bent knee
    ranger: {
      col: 0x35d98a, core: 0xeafff0, end: .84,
      dodge: track([
        [0, { H: [0, -.20, 0], P: [0, .10, 0], C: [0, .25, 0], D: [0, 0, 0], L: [.36, -.26, .22], l: [.05, 1, .2], e: [1, -.4, -.4], R: [-.32, -.40, -.05], r: [-.2, -.3, -1], f: [-1, -.2, -.6], A: [.07, 0, .18, .1, 0], B: [-.09, 0, -.26, .3, .4], S: 0, F: 0 }],
        [.08, { H: [0, .08, 0], C: [0, .10, 0], L: [.44, .06, .16], l: [.2, 1, .1], R: [-.46, -.04, -.10], r: [-1, 0, -.4], A: [.07, .18, .34, .1, .6], B: [-.08, .16, -.42, .2, 1.0], F: .06 }],
        [.22, { H: [0, .46, 0], P: [0, .10, 0], C: [0, .10, 0], L: [.52, .10, .06], R: [-.52, .08, .0], A: [.06, .72, .56, .1, .8], B: [-.06, .62, -.50, .1, 1.0], F: .47 }],
        [.34, { H: [0, .34, 0], f: [-.25, -.3, -1], A: [.07, .56, .44, .1, .5], B: [-.08, .42, -.40, .2, .9], F: .80 }],
        [.45, { H: [0, -.06, 0], P: [0, .12, 0], C: [0, .24, 0], L: [.42, -.02, .28], R: [-.50, -.10, -.18], A: [.10, .01, .26, .1, -.1], B: [-.13, .02, -.30, .4, .6], F: 1 }],
        [.56, { H: [0, -.36, 0], P: [.1, .10, 0], C: [-.1, .26, 0], D: [0, -.08, 0], L: [.30, -.04, .44], l: [.15, 1, 0], R: [-.48, -.02, -.24], r: [-.7, .3, -1], A: [.13, 0, .30, .1, 0], B: [-.17, 0, -.36, .6, .7], F: 1 }],
        [.84, { H: [0, -.08, 0], C: [0, .08, 0], D: [0, 0, 0], L: [.34, -.24, .24], R: [-.34, -.40, -.05], r: [-.3, -.3, -1], A: [.08, 0, .16, .1, 0], B: [-.10, 0, -.20, .3, .2] }]
      ]),
      trail: [['foot_l', [0, -.04, 0], [0, .16, 0], .05, .47, 1], ['foot_r', [0, -.04, 0], [0, .16, 0], .05, .47, 1], ['hand_r', [-.02, .08, .20], [-.02, .08, .50], .05, .50, 1]], ghost: [.21]
    },
    // Blood Rush: under the blow with both axes tearing the ground, then she plants her heel and opens her arms
    berserker: {
      col: 0xff3a24, core: 0xffd9b0, end: .84,
      dodge: track([
        [0, { H: [0, -.20, 0], P: [.2, .25, 0], C: [.3, .45, 0], D: [0, -.10, 0], L: [.40, -.36, -.14], l: [.3, -.3, -1], e: [1, .1, -.8], R: [-.40, -.36, -.14], r: [-.3, -.3, -1], f: [-1, .1, -.8], A: [.10, 0, .32, .1, 0], B: [-.12, 0, -.38, .4, .5], S: 0, F: 0 }],
        [.12, { H: [0, -.42, .06], P: [.3, .42, 0], C: [.5, .72, 0], D: [0, -.25, 0], L: [.48, -.30, -.20], l: [.55, -.22, -1], R: [-.48, -.30, -.20], r: [-.55, -.22, -1], A: [.10, .03, .60, .1, 0], B: [-.12, .02, -.58, .5, 1.0] }],
        [.24, { H: [0, -.45, .04], P: [.1, .36, 0], C: [0, .60, 0], A: [.12, .02, .62, .1, -.2], B: [-.14, 0, -.52, .5, .9] }],
        [.36, { H: [0, -.46, -.10], P: [-.2, .04, 0], C: [-.4, .16, 0], D: [0, -.05, 0], L: [.52, -.02, .12], l: [1, .1, .5], R: [-.52, -.20, -.18], r: [-.9, -.2, -.8], A: [.14, 0, .56, .2, -.25], B: [-.20, 0, -.32, .8, .2] }],
        [.52, { H: [0, -.36, -.04], P: [-.15, .08, 0], C: [-.35, .22, 0], D: [0, -.12, 0], L: [.38, -.16, .36], l: [-.1, .5, 1], R: [-.52, .06, -.16], r: [-.5, .7, -.8], A: [.16, 0, .40, .2, 0], B: [-.20, 0, -.34, .8, .2] }],
        [.84, { H: [0, -.12, 0], P: [0, .05, 0], C: [-.1, .10, 0], D: [0, 0, 0], L: [.36, -.34, .20], l: [.1, .2, 1], R: [-.38, -.34, .02], r: [-.2, .1, 1], A: [.10, 0, .20, .1, 0], B: [-.12, 0, -.20, .5, .1] }]
      ]),
      trail: [['foot', .20, 0, .02, .46], ['hand_l', [.02, .08, .30], [.02, .08, .78], .03, .52, 1], ['hand_r', [-.02, .08, .22], [-.02, .08, .66], .03, .52, 1]], ghost: [.12],
      // pressed again before she is up, she does not slide a second time: over her shoulder with the axes out for an
      // axle, then off the ground and round with both of them, and over again
      chain: [
        { end: .82, along: .34, ghost: [], at: [[.17, 'dust', .8], [.41, 'dust', .55]], trail: [['hand_l', [.02, .08, .42], [.02, .08, .78], .05, .46, 1], ['hand_r', [-.02, .08, .34], [-.02, .08, .66], .05, .46, 1]],
          dodge: track([
            [0, { H: [0, -.32, .04], P: [0, .45, 0], C: [0, .85, 0], D: [0, .25, 0], L: [.44, -.26, .16], l: [1, -.1, .1], e: [1, -.1, -.6], R: [-.44, -.26, .16], r: [-1, -.1, .1], f: [-1, -.1, -.6], A: [.10, .02, .40, .1, 0], B: [-.12, .04, -.42, .3, .9], S: 0, F: 0 }],
            [.08, { H: [0, -.48, .02], P: [0, .85, 0], C: [0, 1.40, 0], D: [0, .50, 0], L: [.36, -.20, .28], l: [1, 0, .05], R: [-.36, -.20, .28], r: [-1, 0, .05], A: [.10, .22, .12, .1, .3], B: [-.10, .34, -.16, .2, .9], F: .13 }],
            [.20, { H: [0, -.40, 0], P: [0, .95, 0], C: [0, 1.55, 0], D: [0, .60, 0], A: [.09, .38, .10, .1, .4], B: [-.09, .40, .02, .1, .5], F: .52 }],
            [.31, { H: [0, -.48, 0], P: [0, .75, 0], C: [0, 1.20, 0], D: [0, .30, 0], A: [.11, .20, .34, .1, -.1], B: [-.12, .26, .02, .3, .4], F: .87 }],
            [.41, { H: [0, -.46, -.02], P: [0, .26, 0], C: [.1, .44, 0], D: [0, -.10, 0], L: [.52, -.14, .14], l: [1, .1, .5], R: [-.52, -.18, .0], r: [-1, 0, -.3], A: [.14, 0, .48, .1, 0], B: [-.18, 0, -.26, .6, .7], F: 1 }],
            [.55, { H: [0, -.30, 0], P: [0, .10, 0], C: [.05, .20, 0], D: [0, -.10, 0], L: [.42, -.24, .28], l: [.3, .3, 1], R: [-.46, -.20, .04], r: [-.7, .3, .4], A: [.13, 0, .34, .1, 0], B: [-.17, 0, -.28, .6, .4], F: 1 }],
            [.82, { H: [0, -.12, 0], P: [0, .05, 0], C: [0, .10, 0], D: [0, 0, 0], L: [.36, -.34, .20], l: [.1, .2, 1], R: [-.38, -.34, .02], r: [-.2, .1, 1], A: [.10, 0, .20, .1, 0], B: [-.12, 0, -.20, .5, .1], F: 1 }]
          ]) },
        { end: .82, ghost: [.20], at: [[.03, 'dust', .5], [.41, 'dust', .9]], trail: [['hand_l', [.02, .08, .30], [.02, .08, .78], .06, .50], ['hand_r', [-.02, .08, .22], [-.02, .08, .66], .06, .50]],
          dodge: track([
            [0, { H: [0, -.36, 0], P: [-.1, .16, 0], C: [-.4, .30, 0], D: [0, -.10, 0], L: [.40, -.26, .20], l: [.6, -.2, .8], e: [1, 0, -.6], R: [-.46, -.22, -.10], r: [-.9, -.2, -.5], f: [-1, 0, -.6], A: [.12, 0, .30, .1, 0], B: [-.14, 0, -.36, .5, .6], S: 0, F: 0 }],
            [.08, { H: [0, -.18, 0], C: [-.2, .22, 0], L: [.50, -.10, .12], l: [1, 0, .4], R: [-.52, -.08, .0], r: [-1, 0, -.2], A: [.10, .16, .30, .1, .3], B: [-.10, .10, -.46, .3, 1.0], S: .10 }],
            [.21, { H: [0, .30, 0], P: [.1, .12, 0], C: [.1, .16, 0], D: [0, 0, 0], L: [.55, .04, .04], l: [1, .12, 0], R: [-.55, .0, .04], r: [-1, .06, 0], A: [.09, .62, .26, .1, .6], B: [-.09, .56, -.22, .2, 1.0], S: .52 }],
            [.33, { H: [0, .06, 0], C: [.1, .20, 0], A: [.13, .20, .36, .1, .1], B: [-.14, .20, -.34, .4, .7], S: .88 }],
            [.42, { H: [0, -.38, -.02], P: [.1, .18, 0], C: [.2, .34, 0], D: [0, -.16, 0], L: [.52, -.24, .16], l: [.9, -.35, .5], R: [-.50, .08, -.10], r: [-.9, .4, -.5], A: [.18, 0, .46, .15, 0], B: [-.21, 0, -.40, .6, .5], S: 1 }],
            [.55, { H: [0, -.32, 0], C: [.1, .24, 0], L: [.46, -.26, .24], l: [.6, -.1, 1], R: [-.48, -.04, .0], r: [-.7, .5, .1], A: [.16, 0, .38, .15, 0], B: [-.19, 0, -.34, .6, .3], S: 1 }],
            [.82, { H: [0, -.12, 0], P: [0, .05, 0], C: [0, .10, 0], D: [0, 0, 0], L: [.36, -.34, .20], l: [.1, .2, 1], R: [-.38, -.34, .02], r: [-.2, .1, 1], A: [.10, 0, .20, .1, 0], B: [-.12, 0, -.20, .5, .1], S: 1 }]
          ]) }
      ]
    }
  };
  /* ---- the catch: Ignaroth's dive taken on the blade, flung over her head, and a quiet moment after it.
   * 0 contact, .62 the throw, 1.1 on she simply stands there. Written facing the dragon as he comes in. */
  SIG.vanguard.catch = track([                              // the shield takes his jaws, the sword goes up through them
    [0, { H: [0, -.20, 0], P: [0, .08, 0], C: [0, .12, 0], D: [0, 0, 0], L: [.10, .02, .36], l: [0, .2, 1], e: [1, -.7, 0], R: [-.34, -.30, .02], r: [-.3, .2, 1], f: [-1, -.3, -.6], A: [.10, 0, .30, .1, 0], B: [-.13, 0, -.36, .5, .3], S: 0, F: 0 }],
    [.07, { H: [0, -.36, -.12], P: [0, .06, 0], C: [.05, .04, 0], D: [0, -.10, 0], L: [.04, .12, .42], l: [0, .30, 1], R: [-.16, .06, .30], r: [.9, .45, .1], A: [.12, 0, .44, .1, 0], B: [-.16, 0, -.56, .6, .35] }],
    [.48, { H: [0, -.44, -.04], P: [0, .20, 0], C: [.08, .26, 0], D: [0, -.22, 0], L: [.04, .10, .40], R: [-.16, .04, .28] }],
    [.62, { H: [0, -.40, .02], P: [-.1, .14, 0], C: [-.25, .16, 0], L: [.08, .02, .40], R: [-.44, -.34, .02], r: [-.4, -.5, .8] }],
    [.76, { H: [0, .02, .10], P: [.15, -.10, 0], C: [.35, -.20, 0], D: [.1, -.30, 0], L: [.40, .04, .22], l: [.6, .4, .8], R: [-.16, .60, .24], r: [.15, 1, .25], f: [-1, .2, -.2], A: [.12, 0, .30, .1, 0], B: [-.13, .02, -.30, .5, .7] }],
    [1.02, { H: [0, -.02, .04], C: [.22, -.10, 0], D: [.05, -.26, 0], L: [.38, -.20, .14], l: [.8, .2, .6], R: [-.38, .34, .10], r: [-.5, 1, -.1], B: [-.13, 0, -.22, .5, .3] }],
    [1.42, { H: [-.03, -.02, 0], P: [-.10, 0, .04], C: [-.12, -.05, -.05], D: [-.04, -.02, .04], L: [.32, -.36, .10], l: [.9, .05, .45], R: [-.36, -.46, .08], r: [-.30, -1, .28], f: [-1, 0, -.5], A: [.11, 0, .10, .35, 0], B: [-.12, 0, -.10, .45, 0] }],
    [2.95, { H: [-.03, -.015, 0], C: [-.12, -.07, -.05], D: [-.10, -.04, .05] }]
  ]);
  SIG.arcanist.catch = track([                              // the staff across, one open hand: he stops on nothing at all
    [0, { H: [0, -.08, 0], P: [0, .05, 0], C: [0, .08, 0], D: [0, 0, 0], L: [.24, -.10, .34], l: [.1, .4, 1], e: [1, -.6, -.3], R: [-.26, -.12, .26], r: [.2, 1, .1], f: [-1, -.4, -.4], A: [.08, 0, .20, .1, 0], B: [-.10, 0, -.24, .4, .3], S: 0, F: 0 }],
    [.07, { H: [0, -.16, -.12], P: [0, -.04, 0], C: [.1, -.02, 0], D: [0, -.04, 0], L: [.20, .12, .46], l: [0, .7, 1], R: [-.20, .06, .38], r: [.95, .35, .1], A: [.09, 0, .34, .1, 0], B: [-.12, 0, -.40, .5, .5] }],
    [.48, { H: [0, -.20, -.02], P: [0, .10, 0], C: [.1, .12, 0], D: [0, -.12, 0], L: [.18, .10, .44], R: [-.20, .04, .36] }],
    [.62, { H: [0, -.24, 0], C: [-.15, .16, 0], L: [.28, -.20, .34], l: [.1, .2, 1], R: [-.34, -.26, .24], r: [.5, .7, .4] }],
    [.78, { H: [0, .12, .06], P: [.1, -.10, 0], C: [.2, -.22, 0], D: [.05, -.30, 0], L: [.34, .54, .22], l: [.2, 1, .3], R: [-.40, .34, .16], r: [-.35, 1, .0], A: [.07, .05, .16, .1, .9], B: [-.08, .10, -.18, .3, 1.0] }],
    [1.05, { H: [0, .04, .02], C: [.12, -.12, 0], D: [.05, -.24, 0], L: [.42, .22, .20], l: [.5, .8, .4], R: [-.40, .06, .16], r: [-.2, 1, .05], A: [.07, 0, .12, .1, .3], B: [-.08, .02, -.16, .3, .6] }],
    [1.45, { H: [.03, -.02, 0], P: [.10, 0, -.05], C: [.14, -.05, .05], D: [.04, -.03, -.05], L: [.22, -.34, .20], l: [-.2, .3, 1], e: [1, -.3, -.5], R: [-.40, -.30, .18], r: [-.08, 1, .06], A: [.06, 0, .14, .1, 0], B: [-.09, 0, -.10, .4, .1] }],
    [2.95, { H: [.03, -.015, 0], C: [.14, -.07, .05], D: [.10, -.05, -.06] }]
  ]);
  SIG.ranger.catch = track([                                // bow and dagger crossed, then a kick that sends him on his way
    [0, { H: [0, -.18, 0], P: [0, .08, 0], C: [0, .16, 0], D: [0, 0, 0], L: [.24, -.10, .34], l: [-.1, 1, .1], e: [1, -.5, -.3], R: [-.26, -.14, .30], r: [.2, .6, .8], f: [-1, -.4, -.4], A: [.09, 0, .26, .1, 0], B: [-.11, 0, -.32, .4, .4], S: 0, F: 0 }],
    [.07, { H: [0, -.30, -.12], P: [0, .02, 0], C: [0, .04, 0], D: [0, -.08, 0], L: [.10, .10, .44], l: [-.55, 1, .05], R: [-.10, .10, .42], r: [.7, 1, .1], A: [.11, 0, .40, .1, 0], B: [-.14, 0, -.50, .5, .5] }],
    [.48, { H: [0, -.38, -.02], P: [0, .16, 0], C: [0, .22, 0], D: [0, -.18, 0], L: [.10, .08, .42], R: [-.10, .08, .40] }],
    [.62, { H: [0, -.34, 0], P: [.1, .10, 0], C: [.1, .14, 0], A: [.10, .02, .30, .1, .3], B: [-.12, 0, -.40, .5, .7] }],
    [.76, { H: [0, .04, .02], P: [.1, -.46, 0], C: [.1, -.36, 0], D: [0, -.05, 0], L: [.46, .10, .02], l: [.3, 1, -.2], R: [-.48, .0, -.06], r: [-.8, .2, -.5], A: [.06, 1.10, .62, 0, -.7], B: [-.06, .03, -.06, .4, .8] }],
    [1.02, { H: [0, -.10, 0], P: [.05, -.06, 0], C: [.05, -.06, 0], D: [0, -.24, 0], L: [.42, -.04, .16], R: [-.40, -.24, .04], r: [-.5, -.2, -.8], A: [.09, .10, .30, .1, 0], B: [-.10, 0, -.18, .4, .2] }],
    [1.45, { H: [.05, -.03, 0], P: [.12, 0, -.08], C: [.10, -.05, .08], D: [.06, -.02, -.12], L: [.26, -.06, .16], l: [.35, .75, -.55], e: [1, -.6, -.1], R: [-.30, -.45, .04], r: [-.35, -.2, -1], f: [-1, .1, -.5], A: [.07, 0, .14, .3, 0], B: [-.12, 0, -.08, .5, 0] }],
    [2.95, { H: [.05, -.025, 0], C: [.10, -.07, .08], D: [.14, -.04, -.14] }]
  ]);
  SIG.berserker.catch = track([                             // both axes in his teeth, then she tears them apart
    [0, { H: [0, -.22, 0], P: [0, .12, 0], C: [0, .22, 0], D: [0, -.05, 0], L: [.36, -.02, .22], l: [.3, .8, .6], e: [1, -.3, -.4], R: [-.36, -.02, .22], r: [-.3, .8, .6], f: [-1, -.3, -.4], A: [.12, 0, .32, .1, 0], B: [-.15, 0, -.38, .5, .3], S: 0, F: 0 }],
    [.07, { H: [0, -.36, -.12], P: [0, .06, 0], C: [0, .08, 0], D: [0, -.10, 0], L: [.05, .12, .42], l: [-.6, 1, .25], R: [-.05, .10, .40], r: [.6, 1, .25], A: [.15, 0, .46, .15, 0], B: [-.20, 0, -.58, .6, .35] }],
    [.48, { H: [0, -.46, .0], P: [0, .22, 0], C: [0, .34, 0], D: [0, -.30, 0], L: [.07, .06, .40], R: [-.07, .04, .38] }],
    [.62, { H: [0, -.44, .02], C: [0, .38, 0], L: [-.02, -.10, .40], R: [.02, -.12, .38] }],
    [.76, { H: [0, .0, .08], P: [0, -.14, 0], C: [0, -.34, 0], D: [0, -.20, 0], L: [.50, .48, .14], l: [.7, 1, -.1], e: [1, .1, -.4], R: [-.50, .48, .14], r: [-.7, 1, -.1], f: [-1, .1, -.4], A: [.17, 0, .30, .2, 0], B: [-.20, 0, -.26, .5, .5] }],
    [1.02, { H: [0, -.06, .03], C: [0, -.22, 0], D: [0, -.26, 0], L: [.54, .18, .10], l: [.9, .6, .1], R: [-.52, .22, .08], r: [-.8, .7, -.2], B: [-.20, 0, -.16, .6, .2] }],
    [1.45, { H: [-.05, -.04, 0], P: [-.14, 0, .08], C: [-.10, -.04, -.08], D: [.02, .02, .10], L: [.40, -.46, .06], l: [.25, -1, .25], e: [1, 0, -.4], R: [-.26, .0, .16], r: [-.18, .60, -1], f: [-.8, -.9, .3], A: [.13, 0, .10, .4, 0], B: [-.15, 0, -.10, .5, 0] }],
    [2.95, { H: [-.05, -.035, 0], C: [-.10, -.06, -.08], D: [-.04, .0, .12] }]
  ]);
  /* ---- standing easy, and the moment after a fight is won ------------------------------------------------
   * rest: how she stands when nothing wants her, the end of her catch, breathing. win: a short flourish that
   * ends there. Neither holds the player back: any step, blow or foe takes her out of it. */
  for (const k in SIG) { const K = SIG[k].catch; SIG[k].rest = [K[K.length - 2].a, K[K.length - 1].a]; }
  const won = (cls, keys) => { SIG[cls].win = track(keys); const K = SIG[cls].win, z = K[K.length - 1], end = z.t + .5, a = SIG[cls].rest[0].slice(); a[40] = z.a[40]; a[41] = z.a[41]; K.push({ t: end, a }, { t: end + .3, a }); };
  won('vanguard', [                                         // the blade upright before her face, then down to the ground
    [0, { H: [0, -.08, 0], P: [0, .04, 0], C: [0, .06, 0], D: [0, 0, 0], L: [.28, -.34, .16], l: [.6, .05, .8], e: [1, -.4, -.2], R: [-.36, -.36, .10], r: [-.3, .1, 1], f: [-1, -.2, -.5], A: [.11, 0, .12, .2, 0], B: [-.12, 0, -.14, .4, .1], S: 0, F: 0 }],
    [.34, { C: [.18, .02, 0], R: [-.46, -.10, .12], r: [-.7, .7, .3], L: [.32, -.32, .10] }],
    [.66, { H: [0, -.01, .02], P: [0, -.02, 0], C: [.06, -.06, 0], D: [0, -.02, 0], R: [-.21, -.16, .30], r: [-.05, 1, .04], f: [-1, -.7, .0], A: [.07, 0, .05, .25, 0], B: [-.08, 0, -.05, .35, 0] }],
    [1.12, { C: [.04, -.08, 0], D: [0, .06, 0] }],
    [1.40, { C: [-.10, -.02, 0], D: [-.03, -.04, 0], R: [-.48, -.16, .22], r: [-.75, -.1, .6], f: [-1, -.1, -.4] }]
  ]);
  won('arcanist', [                                         // a slow ring of the staff, and her free hand puts her hair back
    [0, { H: [0, -.05, 0], P: [0, .02, 0], C: [0, .04, 0], D: [0, 0, 0], L: [.24, -.34, .20], l: [0, .2, 1], e: [1, -.4, -.4], R: [-.34, -.26, .20], r: [-.1, 1, .1], f: [-1, -.4, -.4], A: [.06, 0, .12, .1, 0], B: [-.09, 0, -.12, .4, .1], S: 0, F: 0 }],
    [.36, { H: [0, .0, 0], C: [-.14, -.04, 0], R: [-.44, -.04, .20], r: [-.8, .7, .2], L: [.32, -.16, .22] }],
    [.74, { H: [.02, 0, 0], P: [.06, -.02, -.03], C: [.10, -.08, .03], D: [-.12, -.04, .06], R: [-.42, -.22, .20], r: [-.12, 1, .06], L: [.24, .16, .10], l: [-.35, .8, -.4], e: [1, .1, -.1] }],
    [1.14, { C: [.14, -.10, .04], D: [.06, -.10, -.08], L: [.36, .10, -.04], l: [.5, .5, -.6], e: [1, .2, .1] }],
    [1.46, { D: [.05, -.04, -.05], L: [.38, -.20, .14], l: [.4, .1, .8], e: [1, -.2, -.4] }]
  ]);
  won('ranger', [                                           // once round on her toes, and a finger to the brow
    [0, { H: [0, -.10, 0], P: [0, .06, 0], C: [0, .10, 0], D: [0, 0, 0], L: [.32, -.22, .22], l: [.05, 1, .2], e: [1, -.4, -.4], R: [-.32, -.38, .02], r: [-.3, -.2, -1], f: [-1, 0, -.6], A: [.07, 0, .14, .1, 0], B: [-.09, 0, -.16, .3, .2], S: 0, F: 0 }],
    [.18, { H: [0, -.14, 0], C: [-.25, .10, 0], L: [.24, -.18, .32], S: -.04 }],
    [.42, { H: [0, .05, 0], P: [0, 0, 0], C: [.10, -.04, 0], L: [.50, -.02, .08], l: [.3, 1, -.2], R: [-.48, -.06, .02], r: [-.9, .1, -.4], A: [.04, .06, .06, .1, .9], B: [-.05, .10, -.10, .2, 1.0], S: .55 }],
    [.70, { H: [.02, -.05, 0], A: [.07, 0, .12, .2, .1], B: [-.10, 0, -.10, .4, .2], L: [.36, -.10, .16], S: 1 }],
    [.92, { H: [.05, -.02, 0], P: [.12, 0, -.08], C: [.12, -.05, .06], D: [.08, .02, .14], L: [.28, -.10, .14], l: [.35, .8, -.4], R: [-.24, .12, .28], r: [-.35, .75, .7], f: [-1, -.35, 0], S: 1 }],
    [1.30, { D: [.10, -.02, .16], R: [-.25, .13, .29], S: 1 }],
    [1.46, { D: [.08, -.06, .0], R: [-.42, .06, .26], r: [-.8, .3, .4], S: 1 }]
  ]);
  won('berserker', [                                        // the blood off both blades, one to her shoulder, chin up
    [0, { H: [0, -.14, 0], P: [0, .10, 0], C: [0, .14, 0], D: [0, 0, 0], L: [.38, -.32, .18], l: [.2, .1, 1], e: [1, -.1, -.5], R: [-.38, -.32, .12], r: [-.2, .1, 1], f: [-1, -.1, -.5], A: [.12, 0, .18, .2, 0], B: [-.14, 0, -.18, .5, .1], S: 0, F: 0 }],
    [.24, { H: [0, -.18, 0], C: [0, .22, 0], L: [.12, -.04, .40], l: [-.6, .8, .3], R: [-.12, -.02, .38], r: [.6, .8, .3] }],
    [.42, { H: [0, -.12, .02], C: [0, -.04, 0], D: [0, -.08, 0], L: [.58, -.26, .02], l: [1, -.45, .1], R: [-.58, -.26, .02], r: [-1, -.45, .1] }],
    [.74, { H: [0, -.06, 0], C: [0, -.10, 0], D: [0, -.16, 0], L: [.56, -.30, .04], R: [-.54, -.18, .10], r: [-.9, .3, .4] }],
    [1.06, { H: [-.03, -.04, 0], P: [-.08, 0, .04], C: [-.06, -.12, -.04], D: [.04, -.12, .10], L: [.46, -.40, .06], l: [.5, -1, .2], R: [-.40, .10, .22], r: [-.4, 1, -.1], f: [-.9, -.6, .2] }],
    [1.36, { D: [.04, -.08, .14], R: [-.26, .03, .17], r: [-.18, .60, -1], f: [-.8, -.9, .3] }]
  ]);
  const EDGE = { vanguard: [['hand_r', [-.02, .08, .30], [-.02, .08, .97], .60, .95]], arcanist: [['hand_r', [0, .05, .70], [0, .05, 1.05], .60, .95]], ranger: [['foot_l', [0, -.04, 0], [0, .20, 0], .60, .95, 1]], berserker: [['hand_l', [.02, .08, .30], [.02, .08, .78], .60, .95], ['hand_r', [-.02, .08, .22], [-.02, .08, .66], .60, .95]] };
  window.CR_SIG = { SIG, track, on: true, stats: { dodges: 0, trail: 0, wins: 0 } };

  /* ---- the skeleton ------------------------------------------------------------------------------- */
  const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
  const UP = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];
  function rigOf(ent) {
    const n = ent.glbNode, K = ent._sg;
    if (!n) return null;
    if (K && K.node === n) return K.ok ? K : null;
    const R = ent._sg = { node: n, ok: false, on: false };
    let sk = null; n.traverse((o) => { if (o.isSkinnedMesh && !sk && o.skeleton.bones.length > 40) sk = o.skeleton; });
    if (!sk) return null;
    const bones = BONES.map((k) => sk.bones.find((b) => b.name === k)); if (!bones.every(Boolean)) return null;
    const rest = bones.map((b) => { const q = Q(), p = V(0, 0, 0); sk.boneInverses[sk.bones.indexOf(b)].clone().invert().decompose(p, q, V(0, 0, 0)); return { q, p }; });
    Object.assign(R, { ok: true, bones, rest, base: BONES.map(Q), hip: V(0, 0, 0), g: BONES.map(Q), w: BONES.map(() => 0), cur: new Float32Array(N), clip: BONES.map(Q),
      off: BONES.map((_, i) => (UP[i] < 0 ? V(0, 0, 0) : bones[i].position.clone())), len: (i, j) => rest[i].p.distanceTo(rest[j].p) });
    R.arm = [R.len(7, 8), R.len(8, 9)]; R.leg = [R.len(14, 15), R.len(15, 16)];
    return R;
  }
  function give(ent) {                                      // hand the skeleton back before the clips run
    const R = ent && ent._sg; if (!R || !R.on) return;
    R.on = false; if (R.node !== ent.glbNode) return;
    for (let i = 0; i < BONES.length; i++) if (R.w[i] > 0) R.bones[i].quaternion.copy(R.base[i]);
    R.bones[0].position.copy(R.hip);
  }

  // for whoever poses her next: let go now, not on the next frame, when it would undo a pose that is only held
  if (window.CR_SIG) window.CR_SIG.release = (ent) => { give(ent); ent._sig = null; ent._sgRest = ent._sgStill = ent._sgRun = 0; };

  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = Q(), _q2 = Q(), _q3 = Q(), _root = Q(), _hip = Q(), _chest = Q(), _head = Q(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
  const _s = V(0, 0, 0), _t = V(0, 0, 0), _d = V(0, 0, 0), _p = V(0, 0, 0), _k = V(0, 0, 0), _u = V(0, 0, 0), _f = V(0, 0, 0), _h = V(0, 0, 0), _x = V(0, 0, 0), _c = V(0, 0, 0), _y = V(0, 0, 0), _z = V(0, 0, 0), _H = V(0, 0, 0);
  const turn = (q, y, p, r) => q.setFromEuler(_e.set(p, y, r));
  const frame = (q, a, b) => { _x.crossVectors(b, a).normalize(); _c.crossVectors(a, _x).normalize(); return q.setFromRotationMatrix(_m.makeBasis(_c, a, _x)); };   // y along a, x near b
  // two bones to a point: i j k are shoulder-elbow-hand or hip-knee-ankle; at: where i is; to: goal; pole: where the middle joint points
  function limb(R, i, at, to, pole, a, b, ax, hinge) {
    _d.subVectors(to, at); let l = _d.length(); if (l < 1e-4) return; _d.divideScalar(l); l = clamp(l, Math.abs(a - b) + .03, (a + b) * .995);
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-5) _p.set(0, 0, 1).addScaledVector(_d, -_d.z); _p.normalize();
    const c = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), s = Math.sqrt(1 - c * c);
    _k.copy(at).addScaledVector(_d, a * c).addScaledVector(_p, a * s); _f.copy(at).addScaledVector(_d, l);
    _u.subVectors(_k, at).normalize(); _f.sub(_k).normalize(); _h.crossVectors(_p, _d).normalize();        // the hinge, the same way round as at rest
    frame(_q, ax, hinge).invert();
    R.g[i].copy(frame(_q2, _u, _h)).multiply(_q).multiply(R.rest[i].q);
    R.g[i + 1].copy(frame(_q2, _f, _h)).multiply(_q).multiply(R.rest[i + 1].q);
    R.end = R.end || V(0, 0, 0); R.end.copy(_k).addScaledVector(_f, b); R.dir = R.dir || V(0, 0, 0); R.dir.copy(_f);
  }
  const AX = { l: V(1, 0, 0), r: V(-1, 0, 0), leg: V(0, -1, 0), hl: V(0, -1, 0), hr: V(0, 1, 0), hleg: V(1, 0, 0) };
  // hinge at rest = pole x limb: left arm points +x with the elbow back (0,0,-1); right arm -x; leg down with the knee ahead
  AX.hl.crossVectors(V(0, 0, -1), AX.l); AX.hr.crossVectors(V(0, 0, -1), AX.r); AX.hleg.crossVectors(V(0, 0, 1), AX.leg);
  // the hand keeps the line of the forearm as far as what it holds allows; half of the twist goes to the forearm
  function hand(R, i, aim, shield) {
    const y = _y.copy(R.dir); _z.copy(aim).normalize();
    if (shield) { _x.copy(_z).negate(); y.addScaledVector(_x, -y.dot(_x)); if (y.lengthSq() < .02) y.set(0, 1, 0).addScaledVector(_x, -_x.y); y.normalize(); _z.crossVectors(_x, y); }
    else { y.addScaledVector(_z, -y.dot(_z)); if (y.lengthSq() < .02) y.set(0, 1, 0).addScaledVector(_z, -_z.y); y.normalize(); _x.crossVectors(y, _z); }
    R.g[i].setFromRotationMatrix(_m2.makeBasis(_x, y, _z));
    _q.copy(R.g[i - 1]).invert().multiply(R.g[i]); const T = R.tw || (R.tw = {}), now = performance.now(), was = T[i] && now - T[i].at < 150 ? T[i] : null; let a = wrap(2 * Math.atan2(_q.y, _q.w)), off = 0;
    // the turn is followed past half a circle: cut there, her forearm would snap round in one frame
    if (was) { a = was.a + wrap(a - was.a); off = was.off * Math.exp(-(now - was.at) / 60); if (Math.abs(a) > 4.4) { off += Math.sign(a) * Math.PI; a -= Math.sign(a) * Math.PI * 2; } }
    T[i] = { a, off, at: now }; const h = a * .5 + off;
    R.g[i - 1].multiply(_q2.set(0, Math.sin(h / 2), 0, Math.cos(h / 2)));
  }
  const pos = (R, i, at) => _t.copy(R.off[i]).applyQuaternion(R.g[UP[i]]).add(at);

  // write the whole body from the pose in R.cur; phi: the way she goes, seen from the way she faces
  function pose(R, S, phi, side, w) {
    const c = R.cur, b = R.bones, g = R.g, cs = Math.cos(phi), sn = Math.sin(phi), back = Math.abs(phi) > 2.1;
    const lean = (q, i) => turn(q, c[i] * side, 0, 0).premultiply(turn(_q3, 0, c[i + 1] * cs - c[i + 2] * sn, -c[i + 1] * sn - c[i + 2] * cs));
    _root.identity(); for (let p = b[0].parent; p && p !== R.node; p = p.parent) _root.premultiply(p.quaternion);
    lean(_hip, 3); lean(_chest, 6); turn(_head, c[9] * side, c[10], c[11]);
    g[0].copy(_hip).multiply(R.rest[0].q);
    const H = _H.copy(R.rest[0].p); H.x += c[0] * cs + c[2] * sn; H.y += c[1]; H.z += c[2] * cs - c[0] * sn;
    for (let i = 1; i < 4; i++) g[i].copy(_hip).slerp(_chest, i / 3).multiply(R.rest[i].q);
    g[4].copy(_chest).slerp(_head, .5).multiply(R.rest[4].q); g[5].copy(_head).multiply(R.rest[5].q);
    let at = _s.copy(H); const sp = []; for (let i = 1; i < 4; i++) { at.add(pos(R, i, V(0, 0, 0))); sp.push(i); }
    const ch = V(at.x, at.y, at.z), mid = V(0, 0, 0), sh = [];
    for (const [cl, i] of [[6, 7], [10, 11]]) {
      g[cl].copy(_chest).multiply(R.rest[cl].q);
      const p = V(0, 0, 0).copy(pos(R, cl, ch)); p.add(pos(R, i, V(0, 0, 0))); sh.push(p); mid.add(p);
    }
    mid.multiplyScalar(.5);
    arms(R, S, c, _chest, sh, mid);
    // feet
    const lead = side > 0 ? 14 : 17;
    for (const [i, o] of [[lead, 30], [lead === 14 ? 17 : 14, 35]]) {
      const s = i === 14 ? 1 : -1, x = Math.abs(c[o]) * s, z = c[o + 2], hipAt = V(0, 0, 0).copy(pos(R, i, H));
      // seen from her front, feet keep their own side when she goes straight on or back
      const wide = Math.abs(cs), to = V(x * wide + z * sn, R.rest[i + 2].p.y + c[o + 1], z * cs);
      const yaw = clamp(back ? 0 : phi, -1, 1) * (o === 30 ? 1 : .25) + c[o + 3] * s * (o === 30 ? .5 : 1) * wide;
      turn(_q, yaw, 0, 0); // the knee bends ahead of a leg that stands, and up from one that reaches forward
      const kn = V(1, 0, 0).applyQuaternion(_q); kn.crossVectors(_d.subVectors(to, hipAt).normalize(), kn).multiplyScalar(1.3).add(_u.set(0, .15, 1).applyQuaternion(_q));
      limb(R, i, hipAt, to, kn, R.leg[0], R.leg[1], AX.leg, AX.hleg);
      g[i + 2].copy(turn(_q, yaw, c[o + 4], 0)).multiply(R.rest[i + 2].q);
    }
    // the whole of her turns: about the upright, and over along her way
    const spin = c[40] * Math.PI * 2 * -side, over = c[41] * Math.PI * 2;
    _q3.identity(); if (over) _q3.setFromAxisAngle(_x.set(cs, 0, -sn), over); if (spin) { _q3.premultiply(_q2.setFromAxisAngle(_y.set(0, 1, 0), spin)); H.applyQuaternion(_q2); }
    R.whole = R.whole || Q(); R.whole.copy(_q3);
    write(R, w, H);
  }
  function arms(R, S, c, chest, sh, mid) {
    for (const [i, o, k] of [[7, 12, 0], [11, 21, 1]]) {
      const to = V(c[o], c[o + 1], c[o + 2]).applyQuaternion(chest).add(mid), aim = V(c[o + 3], c[o + 4], c[o + 5]).applyQuaternion(chest), el = V(c[o + 6], c[o + 7], c[o + 8]).applyQuaternion(chest);
      limb(R, i, sh[k], to, el, R.arm[0], R.arm[1], k ? AX.r : AX.l, k ? AX.hr : AX.hl);
      hand(R, i + 2, aim, !k && S.holdsShield);
    }
  }
  // node-space turns -> each bone's own turn, blended over the clip by w
  function write(R, w, H) {
    const b = R.bones, g = R.g;
    R.hip.copy(b[0].position); R.on = true;
    for (let i = 0; i < b.length; i++) { R.base[i].copy(b[i].quaternion); R.w[i] = 1; }
    _q.copy(_root).invert();
    _p.copy(H).applyQuaternion(_q); b[0].position.lerp(_p, w);
    b[0].quaternion.slerp(_q.multiply(R.whole).multiply(g[0]), w);
    for (let i = 1; i < b.length; i++) blend(R, i, _q.copy(g[UP[i]]).invert().multiply(g[i]), w);
  }
  // from the clip to the pose the short way round; a joint that is on its way keeps its way, or it would jump to the other one midway
  function blend(R, i, to, w) {
    const q = R.bones[i].quaternion, d = q.dot(to), S = R.way || (R.way = new Int8Array(BONES.length));
    if (!S[i] || w > .97 || w < .03 || Math.abs(d) > .5) S[i] = d < 0 ? -1 : 1;
    if (S[i] === (d < 0 ? -1 : 1)) { q.slerp(to, w); return; }
    const t = Math.acos(clamp(d * S[i], -1, 1)), n = Math.sin(t); if (n < .02) { q.slerp(to, w); return; }
    const k = Math.sin((1 - w) * t) / n, m = Math.sin(w * t) / n * S[i]; q.set(q.x * k + to.x * m, q.y * k + to.y * m, q.z * k + to.z * m, q.w * k + to.w * m).normalize();
  }

  /* ---- running: the clip keeps her legs, the rest is hers ------------------------------------------- */
  const _own = Q(), _want = Q();
  function run(R, ent, S, k, bank, fast) {
    const b = R.bones, g = R.g, U = S.run, a = ent.activeAction, ph = a ? a.time / Math.max(.01, a.getClip().duration) * Math.PI * 2 : 0, sn = Math.sin(ph), pit = U.pitch[0] + (U.pitch[1] - U.pitch[0]) * fast;
    _root.identity(); for (let p = b[0].parent; p && p !== R.node; p = p.parent) _root.premultiply(p.quaternion);
    R.hip.copy(b[0].position); R.on = true;
    for (let i = 0; i < b.length; i++) { R.w[i] = i < 14 || i === 14 || i === 17 ? 1 : 0; if (R.w[i]) R.base[i].copy(b[i].quaternion); R.clip[i].copy(i ? R.clip[UP[i]] : _root).multiply(b[i].quaternion); }
    turn(_hip, U.sway * sn, pit * .5, bank * U.bank * .5 + U.roll * Math.cos(ph)); turn(_chest, -U.twist * sn, pit, bank * U.bank); turn(_head, -.12 * U.twist * sn, pit * .25, bank * U.bank * .3);
    g[0].copy(R.clip[0]).slerp(_want.copy(_hip).multiply(R.rest[0].q), .75 * k);
    for (let i = 1; i < 4; i++) g[i].copy(R.clip[i]).slerp(_want.copy(_hip).slerp(_chest, i / 3).multiply(R.rest[i].q), k);
    g[4].copy(R.clip[4]).slerp(_want.copy(_chest).slerp(_head, .5).multiply(R.rest[4].q), k); g[5].copy(R.clip[5]).slerp(_want.copy(_head).multiply(R.rest[5].q), k);
    b[0].quaternion.copy(_q.copy(_root).invert().multiply(g[0])); for (let i = 1; i < 6; i++) b[i].quaternion.copy(_q.copy(g[UP[i]]).invert().multiply(g[i]));
    for (const i of [14, 17]) b[i].quaternion.copy(_q.copy(g[0]).invert().multiply(R.clip[i]));          // the legs stay where the clip has them
    if (!U.L) return;                                                    // no hands written: the clip's own
    _chest.copy(g[3]).multiply(_q.copy(R.rest[3].q).invert());
    const at = V(0, 0, 0).copy(b[0].position).applyQuaternion(_root); for (let i = 1; i < 4; i++) at.add(pos(R, i, V(0, 0, 0)));
    const mid = V(0, 0, 0), sh = [];
    for (const [cl, i] of [[6, 7], [10, 11]]) { g[cl].copy(_chest).multiply(R.rest[cl].q); const p = V(0, 0, 0).copy(pos(R, cl, at)); p.add(pos(R, i, V(0, 0, 0))); sh.push(p); mid.add(p); }
    mid.multiplyScalar(.5);
    const c = R.cur, sw = sn * U.swing, up = Math.cos(ph * 2) * U.swing * .35;
    [[12, U.L, 1], [15, U.l], [18, U.e], [21, U.R, -1], [24, U.r], [27, U.f]].forEach(([o, v, s]) => { c[o] = v[0]; c[o + 1] = v[1] + (s ? up : 0); c[o + 2] = v[2] + (s ? sw * s : 0); });
    arms(R, S, c, _chest, sh, mid);
    for (let i = 6; i < 14; i++) b[i].quaternion.slerp(_q.copy(g[UP[i]]).invert().multiply(g[i]), k);
  }

  /* ---- the light she leaves: up to three ribbons in one mesh, one draw, gone when not needed ---------- */
  const TN = 120, SUB = 4, TS = 3, LIFE = .34;
  function trailOf(game) {
    if (game._sgTrail) return game._sgTrail;
    const n = TN * TS, G = new THREE.BufferGeometry(), at = (k, w) => { const a = new THREE.BufferAttribute(new Float32Array(n * 2 * w), w); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, a); return a; };
    const P = at('position', 3), A = at('aBorn', 2), I = []; for (let s = 0; s < TS; s++) for (let i = 0; i < TN - 1; i++) { const q = (s * TN + i) * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    G.setIndex(I);
    const M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color() }, uCore: { value: new THREE.Color() } },
      vertexShader: 'attribute vec2 aBorn; uniform float uT; varying vec2 vS; void main(){ vS=vec2(clamp((uT-aBorn.x)/' + LIFE.toFixed(2) + ',0.,1.),aBorn.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      // foot ribbons (side 0..1) are a soft line; blade ribbons (side 2..3) burn at the tip
      fragmentShader: 'uniform vec3 uCol; uniform vec3 uCore; varying vec2 vS; void main(){ float v=step(3.5,vS.y), y=vS.y-4.*v, b=step(1.5,y), s=y-2.*b, f=(1.-vS.x)*mix(1.,smoothstep(0.,.30,vS.x)*.85,v); float line=1.-abs(s*2.-1.); float w=mix(line*line, s*s, b); float hot=mix(smoothstep(.62,1.,line), smoothstep(.86,1.,s), b)*f*(1.+.25*v); gl_FragColor=vec4(mix(uCol,uCore,hot),(w*.8+hot*.8)*f*(.35+.65*f)); }' });
    const mesh = new THREE.Mesh(G, M); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'SigTrail'; P.array.fill(0); A.array.fill(-9); game.scene.add(mesh);
    return (game._sgTrail = { mesh, M, P, A, n: new Int16Array(TS), last: [0, 1, 2].map(mark), next: [0, 1, 2].map(mark), t: 0, warm: 0, busy: false });
  }
  const mark = () => ({ t: 0, x: 0, z: 0, v: [[0, 0, 0], [0, 0, 0]] });
  const _a = V(0, 0, 0), _b = V(0, 0, 0);
  function trailTick(game, p, s, dt) {
    const E = s && (s.edge || s.M.trail), GH = s && !s.K && s.M.ghost;
    const T = trailOf(game); T.t += dt; T.M.uniforms.uT.value = T.t;
    if (!s) { if (T.busy && T.t > T.end) T.busy = false; if (!T.busy) { if (T.warm < 4) T.warm++; else T.mesh.visible = false; } return; }
    if (T.sig !== s) { T.sig = s; T.n.fill(0); T.A.array.fill(-9); T.M.uniforms.uCol.value.setHex(s.S.col).multiplyScalar(1.25); T.M.uniforms.uCore.value.setHex(s.S.core).multiplyScalar(1.5); }
    const R = p._sg; if (!R || !R.ok) return;
    T.busy = true; T.end = T.t + LIFE + .1; T.mesh.visible = true;
    p.meshRoot.updateMatrixWorld(true);
    E.forEach(([bone, u, v, t0, t1, straight], k) => {
      if (s.t < t0) return;
      const path = bone === 'path', blade = !path && bone !== 'foot', i = T.n[k], live = s.t <= t1 && i < TN;
      if (!live) return;
      if (blade) { const M = R.bones[BONES.indexOf(bone)].matrixWorld; _a.fromArray(u).applyMatrix4(M); _b.fromArray(v).applyMatrix4(M); }
      else if (path) {                                                   // a band beside her way, swaying as it goes
        const [side, high, wide, turn0] = u, q = clamp((s.t - t0) / (t1 - t0), 0, 1), env = Math.sin(q * Math.PI), a = turn0 + s.t * 13, o = Math.sin(a) * side * env, y = p.meshRoot.position.y + 1.05 + (high - 1.05 + Math.cos(a) * side) * env, w = wide * (.25 + .75 * env);
        _a.set(p.pos.x + Math.cos(s.way) * o, y - w, p.pos.z - Math.sin(s.way) * o); _b.set(_a.x, y + w, _a.z);
      } else {
        const f = R.bones[16].matrixWorld.elements, h = R.bones[19].matrixWorld.elements, x = (f[12] + h[12]) / 2, z = (f[14] + h[14]) / 2, y = p.meshRoot.position.y + .07, w = u * Math.min(1, i / 5 + .15) * (1 - ease((s.t - t1 + .15) / .15) * .85);
        const dx = Math.sin(s.way), dz = Math.cos(s.way); _a.set(x + dz * w, y, z - dx * w); _b.set(x - dz * w, y, z + dx * w);
      }
      // between two frames the blade goes round her, not straight across
      const L = T.last[k], now = T.next[k], c = p.pos; now.t = T.t; now.x = c.x; now.z = c.z;
      [_a, _b].forEach((v3, e) => { const w = now.v[e], x = v3.x - c.x, z = v3.z - c.z; w[0] = Math.hypot(x, z); w[1] = Math.atan2(x, z); w[2] = v3.y; });
      const m = i ? (blade ? SUB : 1) : 1;
      for (let u = 1; u <= m && T.n[k] < TN; u++) {
        const f = u / m, j0 = T.n[k]++, cx = i ? L.x + (now.x - L.x) * f : now.x, cz = i ? L.z + (now.z - L.z) * f : now.z, tt = i ? L.t + (now.t - L.t) * f : now.t;
        for (let e = 0; e < 2; e++) {
          const A = i ? L.v[e] : now.v[e], B = now.v[e], g = 1 - f, y = A[2] * g + B[2] * f; let x, z;
          if (straight) { x = cx + Math.sin(A[1]) * A[0] * g + Math.sin(B[1]) * B[0] * f; z = cz + Math.cos(A[1]) * A[0] * g + Math.cos(B[1]) * B[0] * f; }
          else { const rr = A[0] * g + B[0] * f, an = A[1] + wrap(B[1] - A[1]) * f; x = cx + Math.sin(an) * rr; z = cz + Math.cos(an) * rr; }
          for (let j = j0; j < TN; j++) { const q = (k * TN + j) * 2 + e; T.P.setXYZ(q, x, y, z); T.A.setXY(q, tt, (path ? 4 : blade ? 2 : 0) + e); }
        }
      }
      T.last[k] = now; T.next[k] = L; window.CR_SIG.stats.trail++;
    });
    T.P.needsUpdate = T.A.needsUpdate = true;
    if (GH && s.gi < GH.length && s.t >= GH[s.gi]) { s.gi++; if (game.spawnHeroAfterimage) game.spawnHeroAfterimage(p, p.pos, p.yaw, s.S.col, .26); }
  }

  /* ---- a tear in the air: a dark slit with burning lips, turned to the camera, open for a blink. Four at most, one draw each ---- */
  function tearsOf(game) {
    if (game._sgTears) return game._sgTears;
    const G = new THREE.PlaneGeometry(2, 1); G.boundingSphere = new THREE.Sphere(V(0, 0, 0), 9);
    const M = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uA: { value: 9 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color() }, uCore: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vP; void main(){ vP=vec2(position.x,position.y*2.); vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vec3 t=cameraPosition-c.xyz; t.y=0.; t=normalize(t+vec3(0.,0.,1e-4)); vec3 r=vec3(t.z,0.,-t.x); gl_Position=projectionMatrix*viewMatrix*vec4(c.xyz+r*position.x*1.25+vec3(0.,position.y*2.5,0.)+t*.25,1.); }',
      fragmentShader: `uniform float uA, uSeed; uniform vec3 uCol, uCore; varying vec2 vP;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
        void main(){ if(uA>=1.) discard; float y=vP.y, open=smoothstep(0.,.14,uA)*(1.-smoothstep(.30,.82,uA)), fade=1.-smoothstep(.72,1.,uA), len=mix(.55,1.,smoothstep(0.,.12,uA));
          float tp=max(0.,1.-abs(y)/len), jag=(n(vec2(y*5.+uSeed,uSeed))-.5)*.16+(n(vec2(y*17.+uSeed,2.))-.5)*.05, x=vP.x-jag*(1.-.3*open);
          float w=open*(.21*pow(tp,.8))*(.72+.56*n(vec2(y*4.-uA*3.,uSeed+x*2.)))+.004, d=abs(x)/w, in_=(1.-smoothstep(.80,1.,d))*step(.001,tp);
          float lip=exp(-abs(abs(x)-w)*mix(70.,34.,open))*smoothstep(0.,.10,tp), glow=exp(-max(0.,abs(x)-w)*11.)*smoothstep(0.,.35,tp)*.34*step(w,abs(x));
          float st=step(.985,h(floor((vP+vec2(uA*.25,0.))*vec2(46.,58.))+uSeed)); vec3 deep=vec3(.004,.001,.016)+uCol*.05*n(vP*vec2(5.,2.5)+uSeed+uA*2.)+vec3(.8,.7,1.)*st;
          vec3 c=deep*in_+uCol*(glow+lip*.9)+uCore*lip*lip*1.5; gl_FragColor=vec4(c*fade,in_*.94*fade); }` });
    const L = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(G, M()); m.renderOrder = 5; m.frustumCulled = false; m.name = 'SigTear'; game.scene.add(m); L.push({ m, u: m.material.uniforms, on: false }); }
    return (game._sgTears = { L, i: 0, warm: 0 });
  }
  // for a fight that wants her light ready before its first move (the beach): stand-ins to draw once, off screen
  window.CR_SIG.prime = (game) => {
    const had = game._sgTrail, T = trailOf(game), W = tearsOf(game), G = new THREE.PlaneGeometry(2, 2); if (!had) T.mesh.visible = false;
    G.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]), 2));
    for (const q of W.L) if (!q.on) { q.m.visible = false; q.u.uA.value = .2; }
    return [new THREE.Mesh(G, T.M), W.L[0].m];
  };
  function tear(game, x, y, z, S) { const T = tearsOf(game), q = T.L[T.i++ % 4]; q.on = true; q.u.uA.value = 0; q.u.uSeed.value = (T.i * 7.31) % 40; q.u.uCol.value.setHex(S.col).multiplyScalar(1.5); q.u.uCore.value.setHex(S.core).multiplyScalar(1.6); q.m.position.set(x, y + 1.12, z); q.m.visible = true; }
  function tearTick(game, dt) {                                          // drawn open for its first frames, deep under the ground: an empty draw does not get it ready
    const T = tearsOf(game); if (T.warm < 12) { T.warm++; for (const q of T.L) if (!q.on) { q.u.uA.value = .2; q.m.position.set(0, -60, 0); q.m.visible = T.warm < 12; } if (!T.L.some((q) => q.on)) return; } for (const q of T.L) if (q.on || q.m.visible) { q.u.uA.value += dt / .42; if (!q.on || q.u.uA.value >= 1) { q.on = false; q.m.visible = false; } }
  }
  // what a move does to the world around her
  function deed(game, p, s, [, what, a]) {
    const y = p.meshRoot.position.y;
    if (what === 'dust') { if (game.vfxDust) game.vfxDust(p.pos, a, { dir: { x: -Math.sin(s.way), z: -Math.cos(s.way) }, force: a, chips: Math.round(a * 4) }); }
    else if (what === 'tear') {
      const o = a ? p.pos : s.from0; tear(game, o.x, a ? y : s.y0, o.z, s.S);
      if (game.vfxSparks) game.vfxSparks(_v.set(o.x, 1.1, o.z), a ? 20 : 12, { dir: a ? { x: Math.sin(s.way), y: .15, z: Math.cos(s.way) } : { x: 0, y: 1, z: 0 }, cone: a ? .35 : .1, cols: [s.S.col, s.S.core, 0xffffff], speed: a ? [5, 13] : [2, 6], life: [.16, .38], grav: 3, drag: 3, width: .035 });
    } else if (what === 'slam') {
      if (game.vfxDust) game.vfxDust(p.pos, .9, { force: .8, chips: 5 });
      if (game.vfxShards) game.vfxShards(p.pos, .7, { hue: 0x9a5cff, n: 9 });
    }
  }
  const _v = V(0, 0, 0);

  /* ---- the game ------------------------------------------------------------------------------------- */
  const orig = {}; ['dodgeRoll', 'updateRoll', 'updateEntityPose', 'buildPlayerStatePayload', 'useSkill', 'jump', 'startBlock', 'getMoveSpeedMult', 'dirMoveTry'].forEach((k) => { orig[k] = GP[k]; });
  const nearest = (g, r) => { const p = g.player; let best = null, d = r; for (const m of g.monsters) { if (m.dead || !(m.hp > 0)) continue; const x = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) - (m._bodyR || 0); if (x < d) { d = x; best = m; } } return best; };

  // she is in the middle of something written: nothing else until it lets go. Her feet are free before her hands
  const held = (g, feet) => { const s = g.player && g.player._sig; return !!(s && s.K && s.t < (feet ? s.feet : s.free)); };
  // someone who is after her, not whatever grazes nearby
  const threat = (g, r) => { const p = g.player; for (const m of g.monsters) { if (m.dead || !(m.hp > 0) || !(m.aggroTimer > 0 || m.windupTimer > 0 || m.attackAnimTimer > 0 || m.isBoss || m.giant)) continue; if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) - (m._bodyR || 0) < r) return true; } return false; };
  // nothing wants her: she stands her own way. A fight just won: the flourish first
  function easy(g, p, S, off, dt) {
    const free = !off && p.grounded && !g._roll && !p._ms && !g._blStrike && !g._blocking && !((p.attackTimer || 0) > 0) && !((p._flinchT || 0) > 0) && (p._gaitV || 0) < .3 && /Idle/.test(p.animState || '') && !/Talk/.test(p.animState);
    p._sgStill = free ? (p._sgStill || 0) + dt : 0; p._sgLook = (p._sgLook || 0) - dt;
    if (p._sgLook <= 0) {                                                 // five times a second is enough to know who is near
      p._sgLook = .2; p._sgFoe = threat(g, 13);
      let B = null; for (const m of g.monsters) if ((m.isBoss || m.giant) && !m._igHead && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 34 && (!m.dead || m === g._sgBoss)) { B = m; if (m.dead) break; }
      if (g._sgBoss && g._sgBoss.dead && !g._sgBoss._sgSeen) { g._sgBoss._sgSeen = true; g._sgWon = { t: 0, from: 1.4, to: 12 }; }
      g._sgBoss = B && !B.dead ? B : null;
    }
    const W = g._sgWon; if (W) {
      W.t += dt; if (W.t > W.to) g._sgWon = null;
      else if (W.t > W.from && p._sgStill > .22 && !threat(g, 13)) { g._sgWon = null; const s = g.sigPlay('win', { feet: 0, free: 0, show: true, was: ease(p._sgRest || 0), turnTo: g.cameraYaw || 0 }); if (s) window.CR_SIG.stats.wins++; }
    }
    const on = free && !p._sgFoe && p._sgStill > 1.5; p._sgRest = clamp((p._sgRest || 0) + (on ? dt / .8 : -dt / .11), 0, 1); if (p._sgRest <= 0) return false;
    const R = rigOf(p); if (!R) return false; const t = p._sgStill ? (p._sgAt = (p._sgAt || 0) + dt) : p._sgAt || 0, k = .5 - .5 * Math.cos(t * 1.5), [a, b] = S.rest;
    for (let j = 0; j < N; j++) R.cur[j] = a[j] + (b[j] - a[j]) * k;
    R.cur[7] += .012 * Math.sin(t * 1.5); R.cur[9] += .20 * Math.sin(t * .41) * ease(Math.sin(t * .23) * 2); pose(R, S, 0, 1, ease(p._sgRest)); return true;
  }
  Object.assign(GP, {
    // a written moment for the player's heroine. o: face (yaw), feet and free (seconds until she may move, act), end
    sigPlay(name, o = {}) {
      const p = this.player, S = p && SIG[p.classId], K = S && S[name]; if (!K || !window.CR_SIG.on || !rigOf(p)) return null;
      give(p); const face = o.face == null ? p.yaw : o.face; p.yaw = face; if (p.meshRoot) p.meshRoot.rotation.y = face;
      return (p._sig = Object.assign({ S, M: S, K, t: 0, foe: null, face, way: face, phi: 0, side: 1, out: 0, gi: 0, feet: .3, free: .3, end: K[K.length - 1].t, edge: name === 'catch' ? EDGE[p.classId] : [] }, o, { face }));
    },
    useSkill(slot, remote, actor) {
      const mine = !remote && (!actor || actor === this.player); if (mine && held(this)) return;
      const full = mine && slot === 5 && this.player && this.player.synergy, r = orig.useSkill.apply(this, arguments);
      if (full && this.player.synergy < full && nearest(this, 18)) this._sgWon = { t: 0, from: 1, to: 7 };
      return r;
    },
    jump() { if (held(this, true)) return; return orig.jump.apply(this, arguments); },
    startBlock() { if (held(this)) return; return orig.startBlock.apply(this, arguments); },
    dirMoveTry() { if (held(this)) return true; return orig.dirMoveTry ? orig.dirMoveTry.apply(this, arguments) : false; },
    getMoveSpeedMult() { return held(this, true) ? 0 : orig.getMoveSpeedMult.apply(this, arguments); },
    dodgeRoll() {
      if (held(this, true)) return;
      const was = this._roll, p = this.player, yaw0 = p && p.yaw, old = p && p._sig && !p._sig.K && p._sig.w > .15 && p._sg && p._sg.ok ? p._sig : null, x0 = p && p.pos.x, z0 = p && p.pos.z, au = this.audio, mine = window.CR_SIG.on && p && SIG[p.classId] && SIG[p.classId].dodge && p.grounded;
      // her own light replaces the ring and the band of the plain roll
      const hush = mine ? ['vfxRibbon', 'spawnShockwaveRing'].filter((k) => !Object.prototype.hasOwnProperty.call(this, k)) : []; hush.forEach((k) => { this[k] = () => {}; });
      const veil = mine && SIG[p.classId].hop && au && au.buffers && au.buffers.p3_blink && au.playRoll && !Object.prototype.hasOwnProperty.call(au, 'playRoll'); if (veil) au.playRoll = function () { if (this.ctx && !this.muted) { this.playSample('p3_blink', 1.18, .30); } return true; };
      let r; try { r = orig.dodgeRoll.apply(this, arguments); } finally { hush.forEach((k) => { delete this[k]; }); if (veil) delete au.playRoll; }
      const R = this._roll;
      if (!R || R === was || !mine) return r;
      const S = SIG[p.classId], G = S && S.dodge && rigOf(p); if (!G) return r;
      const foe = nearest(this, 12), way = Math.atan2(R.dx, R.dz), to = foe ? Math.atan2(foe.pos.x - p.pos.x, foe.pos.z - p.pos.z) : way, face = old ? yaw0 : to;
      // the next dodge of a run: her other moves, and always out of the pose she is in
      const C = this._sgChain || (this._sgChain = { at: -9, n: 0 }), now = this.cNow(); C.n = now - C.at < .95 ? C.n + 1 : 0; C.at = now; const M = C.n && S.chain ? S.chain[(C.n - 1) % S.chain.length] : S;
      const phi = wrap(way - face), aim = wrap(way - to), side = (M.along ? 1 : aim < -.02 ? -1 : 1), s = p._sig = R.sig = { S, M, t: 0, foe, face, way, phi, side, out: 0, gi: 0, di: 0, w: 0, w0: 0, to: M.along ? (Math.abs(aim) <= Math.PI / 2 ? way : wrap(way + Math.PI)) : null, from0: { x: x0, z: z0 }, y0: p.meshRoot ? p.meshRoot.position.y : 0 }; R.ghosts = 9;
      if (old) {
        const c = s.from = G.cur.slice(); s.w0 = old.w; s.phi0 = old.phiW == null ? old.phi : old.phiW; c[40] -= Math.round(c[40]); c[41] -= Math.round(c[41]);
        if (old.side !== side) { for (const j of [3, 6, 9, 40]) c[j] = -c[j]; for (let j = 30; j < 35; j++) { const q = c[j]; c[j] = c[j + 5]; c[j + 5] = q; } }
      }
      window.CR_SIG.stats.dodges++;
      give(p);                                                             // the roll clip runs on unseen: partners are shown that one
      if (old) { G.cur.set(s.from); pose(G, S, s.phi0, side, s.w0); }      // a queued dodge starts after the body was placed: this frame is still hers
      if (this.vfxDust) this.vfxDust(p.pos, .7, { dir: { x: -R.dx, z: -R.dz }, force: .5, chips: 2 });
      p.yaw = face; if (p.meshRoot) p.meshRoot.rotation.y = face;
      return r;
    },
    updateRoll(dt) {
      const R = this._roll, s = R && R.sig, p = this.player, hop = s && s.M.hop; let r;
      if (hop) {                                                           // the same ground in the same dodge, all of it while she is out of sight; in short steps, so no wall is jumped
        const D = R.d0 || (R.d0 = R.dist), k = (t) => 1 - Math.pow(1 - Math.min(1, t / R.dur), 2.2), g = (t) => ease((t - hop[0]) / (hop[1] - hop[0])), n = Math.max(1, Math.ceil((g(R.t + dt) - g(R.t)) * D / .4));
        for (let i = 0; i < n && this._roll === R; i++) { const a = R.t, b = a + dt / n, q = k(b) - k(a); R.dist = q > 1e-6 ? (g(b) - g(a)) * D / q : 0; r = orig.updateRoll.call(this, dt / n); }
      } else r = orig.updateRoll.apply(this, arguments);
      if (s) {
        const roll = s.to != null && s.t < s.M.along, to = roll ? s.to : s.foe && !s.foe.dead ? Math.atan2(s.foe.pos.x - p.pos.x, s.foe.pos.z - p.pos.z) : s.to != null ? s.way : null, v = roll ? 22 : s.from ? 14 : 7;
        if (to != null) { s.face += clamp(wrap(to - s.face), -v * dt, v * dt); s.phi = wrap(s.way - s.face); }
        p.yaw = s.face; if (p.meshRoot) p.meshRoot.rotation.y = s.face;
      }
      return r;
    },
    // a partner sees the plain roll, so it has to point the way she goes
    buildPlayerStatePayload() {
      const p = this.player, s = this._roll && this._roll.sig, yaw = p && p.yaw; if (!s) return orig.buildPlayerStatePayload.apply(this, arguments);
      p.yaw = s.way; try { return orig.buildPlayerStatePayload.apply(this, arguments); } finally { p.yaw = yaw; }
    },
    updateEntityPose(ent, dt) {
      if (ent && ent._sg) { give(ent); if (ent._sg.hid) { ent._sg.hid = false; ent._sg.node.visible = true; } if (ent._sg.thin) { ent._sg.thin = false; ent._sg.node.scale.copy(ent._sg.sc); } }
      const r = orig.updateEntityPose.apply(this, arguments);
      if (ent !== this.player || !ent.glbNode || !SIG[ent.classId] || !window.CR_SIG.on) return r;
      const S = SIG[ent.classId], s = ent._sig, off = ent.dead || this._cvLock || this.cutsceneActive || ent._mount || ent._swim;
      if (s) {
        s.t += dt;
        const K = s.K, lock = K && s.t < s.feet, idle = ent.attackTimer > .02 && K && s.t < s.free;
        if (lock && s.turnTo != null && s.t > s.turnAt) { const d = wrap(s.turnTo - s.face); s.face += clamp(d, -9 * dt, 9 * dt) * ease((s.t - s.turnAt) / .12); }
        if (lock || (K && s.t >= s.end - .4)) { if (s.t > s.end - .4 && s.then != null) { const d = wrap(s.then - s.face), k = Math.min(1, dt * 14); s.face += d * k; } ent.yaw = s.face; if (ent.meshRoot) ent.meshRoot.rotation.y = s.face; }
        const busy = lock || idle ? off : off || ent._ms || this._blStrike || (ent.attackTimer || 0) > .02 || (ent._flinchT || 0) > 0 || !ent.grounded || (this._roll && this._roll.sig !== s), moving = !lock && !this._roll && (ent._gaitV || 0) > 2;
        if (busy) s.out += dt / .07; else if (moving) s.out += dt / .16;
        if (s.show && s.out <= 0) { s.face += clamp(wrap(s.turnTo - s.face), -7 * dt, 7 * dt) * ease(s.t / .3); ent.yaw = s.face; if (ent.meshRoot) ent.meshRoot.rotation.y = s.face; if (threat(this, 9) || this._blocking || s.px != null && Math.hypot(ent.pos.x - s.px, ent.pos.z - s.pz) > .8 * dt) s.out = .01; s.px = ent.pos.x; s.pz = ent.pos.z; }
        if (s.show && s.out > 0) { s.out += dt / .14; ent._sgRest = 0; }
        const end = K ? s.end : s.M.end, u = s.show ? ease(s.t / .35) : 1, w = Math.min(s.show ? s.was + (1 - s.was) * u : Math.max(s.w0 || 0, ease(s.t / .05)), s.show ? 1 : 1 - ease((s.t - (end - .22)) / .22), 1 - ease(s.out)), R = rigOf(ent);
        if (s.show && s.t >= end && s.out <= 0) { ent._sig = null; ent._sgRest = 1; ent._sgStill = 9; } else
        if (w <= .001 && s.t > .1 || !R) { ent._sig = null; } else {
          sample(K || s.M.dodge, s.t, R.cur); s.w = w; let phi = s.phi;
          if (s.from && s.t < .11) { const m = ease(s.t / .11); for (let j = 0; j < N; j++) R.cur[j] = s.from[j] + (R.cur[j] - s.from[j]) * m; phi = s.phi0 + wrap(s.phi - s.phi0) * m; } s.phiW = phi;
          if (!K) { const E = s.M.at; while (E && s.di < E.length && s.t >= E[s.di][0]) deed(this, ent, s, E[s.di++]); }
          if (u < 1) for (let j = 0; j < 40; j++) R.cur[j] = S.rest[0][j] + (R.cur[j] - S.rest[0][j]) * u; pose(R, S, phi, s.side, w); trailTick(this, ent, s, dt); tearTick(this, dt);
          const T = !K && s.M.thin; if (T && this._roll) { const q = s.t < T[2] ? ease((s.t - T[0]) / (T[1] - T[0])) : 1 - ease((s.t - T[2]) / (T[3] - T[2])); if (q > .001) { const n = ent.glbNode; (R.sc = R.sc || V(1, 1, 1)).copy(n.scale); R.thin = true; n.scale.set(R.sc.x * (1 - .9 * q), R.sc.y * (1 + .16 * q), R.sc.z * (1 - .9 * q)); } }
          const G = !K && s.M.gone; if (G && s.t > G[0] && s.t < G[1] && this._roll) { R.hid = true; ent.glbNode.visible = false; } return r; }
      }
      trailTick(this, ent, null, dt); if (S.hop) tearTick(this, dt);
      if (easy(this, ent, S, off, dt)) return r;
      const fast = ent.animState === 'Sprint_Loop', spr = (fast || ent.animState === 'Jog_Fwd_Loop') && !off && !ent._ms && !this._blStrike && (ent.attackTimer || 0) <= 0;
      ent._sgRun = clamp((ent._sgRun || 0) + (spr ? dt / .22 : -dt / .14), 0, 1);
      ent._sgFast = clamp((ent._sgFast || 0) + (fast ? dt : -dt) / .3, 0, 1);
      const dy = dt > 0 ? wrap(ent.yaw - (ent._sgYaw == null ? ent.yaw : ent._sgYaw)) / dt : 0; ent._sgYaw = ent.yaw; ent._sgBank = (ent._sgBank || 0) + (clamp(dy * .09, -.45, .45) - (ent._sgBank || 0)) * (1 - Math.exp(-8 * dt));
      if (ent._sgRun > .001 && S.run) { const R = rigOf(ent); if (R) run(R, ent, S, ease(ent._sgRun), -ent._sgBank, ease(ent._sgFast)); }
      return r;
    }
  });
})();
