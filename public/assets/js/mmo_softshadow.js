/* =============================================================================
 * mmo_softshadow.js — contact-hardening soft shadows for the sun and moon (PCSS)
 *  One text change in three's own shadow function, made at load before anything compiles, so every
 *  material gets it and none gets a program of its own. A blocker search finds how far the thing that
 *  casts the shadow is; the filter widens with that distance: crisp at the feet, soft from tree tops.
 *  - Taps follow a Vogel spiral. The jitter only moves each tap inside its own ring: it hides the steps
 *    and leaves no visible grain. It never changes while the camera rests.
 *  - Each tap is compared against the slope of the surface itself, so wide filters make no acne.
 *  - The map's border fades out instead of cutting.
 *  crSh = (blocker taps, filter taps, texels of penumbra per unit of depth, widest radius in texels), one
 *  array shared by all materials. It is filled only while the game's own scene is drawn: every other
 *  scene (films, portraits), Low, and phones run the old filter.
 *  High 8 + 12 reads, medium 4 + 8; the old filter took 16. Test: ?pcss=0
 * ============================================================================= */
(function () {
  'use strict';
  const K = window.CR_PBR;
  if (!K || !K.on || new URLSearchParams(location.search).get('pcss') === '0') return;
  const SC = THREE.ShaderChunk, OLD = 'if ( frustumTest ) {', at = SC.shadowmap_pars_fragment.indexOf('float getShadow(');
  if (at < 0 || SC.shadowmap_pars_fragment.indexOf(OLD, at) < 0) return console.warn('[pbr] shadow code not found');

  const FN = `
  #if __VERSION__ >= 300
    uniform vec4 crSh; uniform vec2 crShG;
    float crSoftShadow( sampler2D map, float texel, vec3 c ) {
      vec3 px = dFdx( c ), py = dFdy( c );
      float det = px.x * py.y - px.y * py.x;
      vec2 g = crShG;                                                      // depth slope of the surface, per unit of map
      if ( g.y == 0.0 && abs( det ) > 1e-18 ) g = vec2( py.y * px.z - px.y * py.z, px.x * py.z - py.x * px.z ) / det;
      g *= min( 1.0, 3.6 / max( length( g ), 1e-6 ) );
      float z = c.z - dot( abs( g ), vec2( 0.55 * texel ) );
      float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      float a = j * 0.52; vec2 v = vec2( cos( a ), sin( a ) ), o;
      const mat2 GOLD = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 );
      float n = 0.0, gap = 0.0, d;
      for ( int i = 0; i < 8; i ++ ) {
        float k = float( i ); if ( k >= crSh.x ) break;
        o = v * ( crSh.w * texel * ( i == 0 ? 0.0 : ( k + j ) / crSh.x ) ); v = GOLD * v;
        d = z + dot( g, o ) - unpackRGBAToDepth( textureLod( map, c.xy + o, 0.0 ) );
        if ( d > 0.0 ) { gap += d; n += 1.0; }
      }
      if ( n < 0.5 ) return 1.0;
      float R = clamp( gap / n * crSh.z, 1.35, crSh.w ) * texel, s = 0.0;
      for ( int i = 0; i < 12; i ++ ) {
        float k = float( i ); if ( k >= crSh.y ) break;
        o = v * ( R * sqrt( ( k + j ) / crSh.y ) ); v = GOLD * v;
        s += step( z + dot( g, o ), unpackRGBAToDepth( textureLod( map, c.xy + o, 0.0 ) ) );
      }
      return s / crSh.y;
    }
  #endif
  `;
  const USE = `
    #if __VERSION__ >= 300
      if ( crSh.x > 0.5 && frustumTest ) {
        vec2 e = abs( shadowCoord.xy - 0.5 ) * 2.0;
        float edge = smoothstep( 0.80, 0.985, max( e.x, e.y ) );
        return mix( crSoftShadow( shadowMap, 1.0 / shadowMapSize.x, shadowCoord.xyz ), 1.0, edge );
      }
    #endif
    `;
  const src = SC.shadowmap_pars_fragment;
  SC.shadowmap_pars_fragment = src.slice(0, at) + FN + src.slice(at).replace(OLD, USE + OLD);

  // one array for every material (three copies numbers and vectors, but keeps a typed array by reference)
  const V = K.shadowU = new Float32Array(4), ZERO = new Float32Array(2);
  const G = new Float32Array(4), GG = new Float32Array(2);                   // grass: fewer taps, and level ground instead of the blade's own slope
  for (const k of ['lambert', 'phong', 'toon', 'standard', 'physical', 'shadow']) {
    const U = THREE.ShaderLib[k] && THREE.ShaderLib[k].uniforms; if (!U) continue;
    U.crSh = { value: V }; U.crShG = { value: ZERO };
  }

  const GP = ChronoRiftCoOpGame.prototype, SUN = .018, MOON = .022, WIDE = .30;   // metres of blur per metre of distance; widest blur
  function aim(g) {
    const t = K.tier(g), L = g.sunLight;
    if (!t || !L || !L.castShadow) { V[0] = G[0] = 0; return; }
    const c = L.shadow.camera, w = c.right - c.left, texel = w / L.shadow.mapSize.x, deep = c.far - c.near;
    V[0] = t > 1 ? 8 : 4; V[1] = t > 1 ? 12 : 8;
    V[2] = (SUN + (MOON - SUN) * (g.nightFactor || 0)) * deep / texel; V[3] = Math.max(2, WIDE / texel);
    G[0] = 4; G[1] = t > 1 ? 7 : 5; G[2] = V[2]; G[3] = V[3];
    const p = L.position, q = L.target.position, y = Math.max(.05, p.y - q.y);
    GG[1] = Math.max(1e-3, Math.hypot(p.x - q.x, p.z - q.z) / y * w / deep);
  }
  const init = GP.initMMOWorld;
  GP.initMMOWorld = function () {
    const r = init.apply(this, arguments), s = this.scene;
    if (s && !s._crSh) {
      s._crSh = true;
      const b = s.onBeforeRender, a = s.onAfterRender;
      s.onBeforeRender = (...x) => { b.apply(s, x); aim(this); };
      s.onAfterRender = (...x) => { a.apply(s, x); V[0] = G[0] = 0; };
    }
    return r;
  };
  const grass = GP.initFoliage;
  if (grass) GP.initFoliage = function () {
    const r = grass.apply(this, arguments);
    if (this.grassU) { this.grassU.crSh = { value: G }; this.grassU.crShG = { value: GG }; }
    return r;
  };
})();
