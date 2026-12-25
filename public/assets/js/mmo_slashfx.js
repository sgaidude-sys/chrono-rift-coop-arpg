/* =============================================================================
 * Chrono-Rift — SLASH FX: one clear effect per hit instead of twenty stacked ones
 *
 *  A single kill used to fire about twenty flashes, rings and sparks from ten
 *  different modules, all additive white over a sunlit scene. While a local hit
 *  resolves those layers stay quiet, and this file draws the hit instead:
 *   • CRESCENTS  one-colour blade arcs with a bright leading edge. They stay in
 *                the air for a moment and dissolve from the tail.
 *   • CUTS       thin tapered lines through whatever was struck, plus a spray of
 *                sparks along the blade's path.
 *   • DIM        skills and ultimates pull the daylight down for a moment, so the
 *                colour of the spell carries instead of washing out to white.
 *   • STAGE      ultimates: the world goes dark, cuts hang still, then it all lands.
 *  Two draw calls in total, plus one for the dim. ?impact=off disables it.
 *  Tuning: window.CR_SLASHFX.T
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_IMPACT) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const T = {
    arcLife:.46, reachEnd:5, arcRadius:{ vanguard:2.35, berserker:2.6 }, arcWidth:.36,
    skillDim:.42, ultDim:.74, ultHold:1.55, clutter:.36,
    cuts:22, cutSpread:7.5
  };
  const LOOK = {
    vanguard:  { body:0x1f9dff, edge:0xe4f8ff, dim:[.30,.38,.58] },
    berserker: { body:0xff2a12, edge:0xffe0b0, dim:[.46,.29,.27] },
    ranger:    { body:0x18d68c, edge:0xe6fff2, dim:[.27,.42,.38] },
    arcanist:  { body:0x9145ff, edge:0xf4e8ff, dim:[.35,.28,.56] }
  };
  window.CR_SLASHFX = { T, LOOK };
  const look = g => LOOK[g.player?.classId] || LOOK.vanguard;
  const _c = new THREE.Color(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0,1,0);
  const KIT = window.CR_VFXKIT && CR_VFXKIT.on ? CR_VFXKIT : null;      // physically based look: other shaders, real debris
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(0,0,0,'YXZ');

  const NOISE = `
    float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;

  function instanced(base, n, layout) {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(base.index); g.setAttribute('position',base.attributes.position);
    const a = {};
    for (const k in layout) {
      a[k] = new THREE.InstancedBufferAttribute(new Float32Array(n*layout[k]),layout[k]).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k,a[k]);
    }
    g.instanceCount = n;
    return { g, a, n, head:0, until:0 };
  }
  function grid(nx, ny) {
    const p = [], ix = [];
    for (let i=0;i<=nx;i++) for (let j=0;j<=ny;j++) p.push(i/nx,j/ny,0);
    for (let i=0;i<nx;i++) for (let j=0;j<ny;j++) { const a = i*(ny+1)+j, b = a+ny+1; ix.push(a,b,a+1,a+1,b,b+1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix);
    return g;
  }
  function make(g) {
    const time = { value:0 };
    const mat = (vs,fs) => {
      const m = new THREE.ShaderMaterial({ uniforms:{ uT:time }, vertexShader:vs, fragmentShader:fs, transparent:true,
        depthWrite:false, side:THREE.DoubleSide, toneMapped:false, fog:false,
        blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor });
      if (KIT) m.extensions.derivatives = true;
      m.userData.noTerrain = true;
      return m;
    };
    const arcs = instanced(grid(40,KIT ? 4 : 1),18,{ aPos:3, aRot:4, aA:4, aB:4, aCol:3, aEdge:3 });
    // aA: birth, life, radius, sweep. aB: direction, width, seed, bow
    const arcM = mat(`
      attribute vec3 aPos,aCol,aEdge; attribute vec4 aRot,aA,aB; uniform float uT;
      varying vec2 vUv; varying float vAge,vSeed; varying vec3 vCol,vEdge;
      vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
      void main(){
        float age=(uT-aA.x)/aA.y; vUv=position.xy; vAge=age; vSeed=aB.z; vCol=aCol; vEdge=aEdge;
        if(aA.y<=0.||age<0.||age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        float x=position.x, w=pow(max(0.,sin(3.14159*pow(x,1.25))),.62);
        float a=(x-.5)*aA.w*aB.x, r=aA.z*(1.+.05*age);
        r*=1.-aB.y*w*(1.-position.y);
        vec3 p=vec3(sin(a)*r,aB.w*sin(3.14159*x),cos(a)*r);${KIT ? `
        p.y-=(1.-position.y)*w*aA.z*aB.y*(.16+.20*sin(x*7.+aB.z)+.30*age);              // the torn air curls off the plane of the cut` : ''}
        gl_Position=projectionMatrix*viewMatrix*vec4(aPos+rot(aRot,p),1.);
      }`,KIT ? `
      varying vec2 vUv; varying float vAge,vSeed; varying vec3 vCol,vEdge; ${KIT.GLSL.hot} ${KIT.GLSL.noise} ${KIT.GLSL.slash}
      void main(){
        float x=vUv.x,y=vUv.y,head=min(1.06,vAge*8.5+.14); if(x>head)discard;
        float born=clamp((vAge-x/8.5)/(1.-x/8.5),0.,1.);
        vec4 s=crSlash(x,y,clamp(born*.98+(1.-x)*.26*smoothstep(0.,.25,vAge),0.,1.),vAge,vSeed,vCol,fwidth(y)*.8);
        float tip=smoothstep(.13,.0,head-x)*step(vAge,.12)*smoothstep(.55,.93,y)*smoothstep(1.,.95,y);
        s+=vec4(crHot(vCol,.9)*tip*.6,tip*.3)*smoothstep(1.,.86,x);
        gl_FragColor=s*(1.-smoothstep(.75,1.,vAge))*smoothstep(0.,.10,x)*smoothstep(1.,.90,x);
      }` : `
      varying vec2 vUv; varying float vAge,vSeed; varying vec3 vCol,vEdge; ${NOISE}
      void main(){
        float x=vUv.x,y=vUv.y;
        // The blade crosses in the first eighth of its life. The rest is the trace it leaves.
        float head=min(1.06,vAge*8.5+.14); if(x>head)discard;
        float born=clamp((vAge-x/8.5)/(1.-x/8.5),0.,1.);
        float grain=ns(vec2(x*3.+vSeed,y*15.+vSeed*3.)), body=ns(vec2(x*9.-vSeed,y*3.+vSeed));
        float eat=grain*.62+body*.38;
        // Dissolve inwards from the tail and the inner side. The edge goes last.
        float hold=1.18-born*1.42+(y-.5)*.42+(x-.5)*.3;
        float a=smoothstep(eat-.10,eat+.16,hold);
        float inner=smoothstep(.0,.62,y);
        float lip=.90+.07*(ns(vec2(x*14.+vSeed,vSeed))-.5);
        float edge=smoothstep(lip-.10,lip,y)*smoothstep(1.,.985,y);
        float tip=smoothstep(.16,.0,head-x)*step(vAge,.12);
        float fade=1.-smoothstep(.72,1.,vAge);
        float streak=smoothstep(.18,.8,ns(vec2(x*2.2+vSeed,y*26.)));
        float cover=a*fade*(inner*(.22+.62*streak)*(.35+.65*x)+edge*.72);
        vec3 col=mix(vCol*(.62+.75*grain),vEdge*1.25,clamp(edge*(1.-born*.55)+tip*.8,0.,1.));
        gl_FragColor=vec4(col*cover,cover*.86);
      }`);
    const cuts = instanced(grid(14,1),64,{ aP:3, aQ:3, aA:4, aCol:3, aEdge:3 });
    // aA: birth, life, half width, hold (share of life at full width)
    const cutM = mat(`
      attribute vec3 aP,aQ,aCol,aEdge; attribute vec4 aA; uniform float uT;
      varying vec2 vUv; varying vec3 vCol,vEdge; varying float vK;
      void main(){
        float age=(uT-aA.x)/aA.y; vUv=position.xy; vCol=aCol; vEdge=aEdge;
        if(aA.y<=0.||age<0.||age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        float x=position.x, grow=min(1.,(uT-aA.x)/.05), k=1.-smoothstep(aA.w,1.,age); vK=k;
        vec4 p=viewMatrix*vec4(mix(aP,aQ,x*grow),1.), a=viewMatrix*vec4(aP,1.), b=viewMatrix*vec4(aQ,1.);
        vec2 d=normalize(b.xy/-b.z-a.xy/-a.z+vec2(1e-5));
        // A line passing close to the lens must not fill the screen.
        float w=min(aA.z,max(.012,-p.z*.011))*k*pow(max(0.,sin(3.14159*clamp(x,.004,.996))),.7);
        p.xy+=vec2(-d.y,d.x)*(position.y-.5)*2.*w;
        gl_Position=projectionMatrix*p;
      }`,KIT ? KIT.FX.cut : `
      varying vec2 vUv; varying vec3 vCol,vEdge; varying float vK;
      void main(){
        float d=abs(vUv.y-.5)*2., core=smoothstep(.42,.16,d), glow=pow(1.-d,1.7);
        vec3 col=mix(vCol*1.15,vEdge*1.5,core);
        float a=max(core,glow*.62);
        gl_FragColor=vec4(col*a,a*(.55+.4*core));
      }`);
    const mesh = (pool,m,name,order) => {
      const o = new THREE.Mesh(pool.g,m);
      o.name = name; o.frustumCulled = false; o.renderOrder = order;
      g.scene.add(o); pool.mesh = o;
      return pool;
    };
    // Multiplies what is already drawn. Effects come later and keep their full colour.
    const dimM = new THREE.ShaderMaterial({ uniforms:{ uTint:{ value:new THREE.Color(1,1,1) }, uK:{ value:0 } },
      vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`uniform vec3 uTint;uniform float uK;varying vec2 v;
        void main(){float e=dot(v,v);gl_FragColor=vec4(mix(vec3(1.),uTint*(1.08-.28*e),uK),1.);}`,
      blending:THREE.CustomBlending, blendSrc:THREE.ZeroFactor, blendDst:THREE.SrcColorFactor,
      transparent:true, depthTest:false, depthWrite:false, toneMapped:false, fog:false });
    dimM.userData.noTerrain = true;
    const dim = new THREE.Mesh(new THREE.PlaneBufferGeometry(2,2),dimM);
    dim.name = 'Spell dim'; dim.frustumCulled = false; dim.renderOrder = 1; dim.visible = false;
    g.scene.add(dim);
    arcs.until = cuts.until = .2;
    return { time, arcs:mesh(arcs,arcM,'Blade crescents',7), cuts:mesh(cuts,cutM,'Blade cuts',8),
      dim, k:0, d:null, stage:null };
  }
  const fx = g => g.scene?.add ? g._slash || (g._slash = make(g)) : null;
  window.CR_SLASHFX.meshes = g => { const S = fx(g); return S ? [S.arcs.mesh,S.cuts.mesh,S.dim] : []; };      // for shader warm-up
  const ground = (g,x,z) => g.terrainVisualHeight ? g.terrainVisualHeight(x,z) : 0;
  const calm = () => document.body.classList.contains('cr-noflash');

  function put(pool, now, life, values) {
    const i = pool.head; pool.head = (i+1)%pool.n;
    for (const k in values) {
      const a = pool.a[k], v = values[k], n = a.itemSize;
      for (let j=0;j<n;j++) a.array[i*n+j] = v[j];
      a.needsUpdate = true;
    }
    pool.until = Math.max(pool.until,now+life); pool.mesh.visible = true;
    return i;
  }
  const rgb = hex => { _c.setHex(hex).convertSRGBToLinear(); return [_c.r,_c.g,_c.b]; };

  // Rings and halos read as white discs in daylight. Their core takes the spell's colour.
  const CORE = { vfxArc:[3,4], vfxGroundRing:[3,4], vfxShock:[3,4], vfxPillar:[3,4], vfxRune:[2,3], vfxFlash:[2,3] };
  const MUTED = ['vfxFlash','vfxGroundRing','vfxShock','vfxArc','vfxRune','vfxPillar','vfxSparks','spawnShockwaveRing',
    'spawnLightPillar','spawnVFXFlipbook','spawnHitSparks','spawnShockPillars','epicLines'];
  for (const name of MUTED) {
    const fn = GP[name], at = CORE[name];
    if (!fn) continue;
    GP[name] = function () {
      if (!this._iDraw) {
        if (this._iMute === 2 || (this._iMute === 1 && /Flash|Flipbook|Sparks/.test(name))) return;
        if (at && !this._cvLock && !this.cutsceneActive && this._blFightAt && this.blInFight()) {
          const core = arguments[at[1]];
          if (core === undefined || core === null || ((core>>16&255)+(core>>8&255)+(core&255)) > 630) {
            const c = _c.setHex(arguments[at[0]] || 0xffffff);
            const args = Array.prototype.slice.call(arguments);
            args[at[1]] = c.lerp(_k.set(1,1,1),.38).getHex();
            return fn.apply(this,args);
          }
        }
      }
      return fn.apply(this,arguments);
    };
  }
  const _k = new THREE.Color();
  for (const [name,i] of [['spawnShockDome',5],['spawnSuperPillar',7]]) {
    const fn = GP[name];
    if (fn) GP[name] = function () {
      const a = Array.prototype.slice.call(arguments); while (a.length <= i) a.push(undefined);
      a[i] = (a[i] ?? 1)*T.clutter;
      return fn.apply(this,a);
    };
  }
  const circles = GP.spawnSkyMagicCircles;
  if (circles) GP.spawnSkyMagicCircles = function (pos, o = {}) {
    return circles.call(this,pos,{ ...o, layers:Math.min(2,o.layers || 2), alphaScale:(o.alphaScale ?? 1)*T.clutter });
  };

  const orig = { useSkill:GP.useSkill, updateMMOWorld:GP.updateMMOWorld, vfxRibbon:GP.vfxRibbon, playSkillVfx:GP.playSkillVfx };
  Object.assign(GP, {
    // One blade arc. o: x,y,z (logical height), yaw, tilt, pitch, r, sweep, dir, width, life, at (delay)
    fxCrescent(o) {
      const F = fx(this); if (!F) return;
      const L = look(this), life = o.life || T.arcLife, t = F.time.value+(o.at || 0);
      _q.setFromEuler(_e.set(o.pitch || 0,o.yaw || 0,o.tilt || 0));
      return put(F.arcs,t,life,{ aPos:[o.x,o.y+ground(this,o.x,o.z),o.z], aRot:[_q.x,_q.y,_q.z,_q.w],
        aA:[t,life,o.r || 2.2,o.sweep || 3.1], aB:[o.dir || 1,o.width || T.arcWidth,Math.random()*30,o.bow || 0],
        aCol:rgb(o.body || L.body), aEdge:rgb(o.edge || L.edge) });
    },
    // Arcs drawn on this blow stretch to the farthest foe it struck, never past its real range.
    fxReach(list, r) {
      const A = this._slash?.arcs.a.aA; if (!A || !list) return;
      for (const i of list) if (A.array[i*4+2] < r) { A.array[i*4+2] = r; A.needsUpdate = true; }
    },
    // The edge has connected: what is left of earlier arcs dissolves within a few frames.
    fxThin(keep = .11) {
      const F = this._slash, A = F?.arcs.a.aA; if (!A || !F.arcs.mesh.visible) return;
      const t = F.time.value, a = A.array;
      for (let i=0;i<F.arcs.n;i++) { const age = t-a[i*4]; if (age > .012 && age < a[i*4+1] && a[i*4+1] > age+keep) { a[i*4+1] = age+keep; A.needsUpdate = true; } }
    },
    fxCut(a, b, w, life, o = {}) {
      const F = fx(this); if (!F) return;
      const L = look(this), t = F.time.value+(o.at || 0), y = ground(this,(a.x+b.x)/2,(a.z+b.z)/2);
      put(F.cuts,t,life,{ aP:[a.x,a.y+y,a.z], aQ:[b.x,b.y+y,b.z], aA:[t,life,w,o.hold ?? .12],
        aCol:rgb(o.body || L.body), aEdge:rgb(o.edge || L.edge) });
    },
    fxDim(k, hold, out = .5, into = .07) {
      const F = fx(this); if (!F || (F.d && F.d.k > k && F.d.t < F.d.into+F.d.hold)) return;
      F.d = { k, hold, out, into, t:0, from:F.k };
      const c = look(this).dim; F.dim.material.uniforms.uTint.value.setRGB(c[0],c[1],c[2]);
    },
    // The visible half of a swing, drawn at contact
    fxSwing(hit) {
      const p = hit.p, axe = p.classId === 'berserker';
      let R = T.arcRadius[p.classId];
      if (!R) return;
      const i = hit.beat || hit.index+1, air = !!hit.beat, end = hit.index === 2 || hit.spiked;
      if (axe) this.fxThin();
      // The arc reaches as far as the blow did: out to the last foe it has just struck.
      let far = 0; const now = performance.now();
      for (const m of this.monsters) if (now-(m._iAt || 0) < 12) far = Math.max(far,Math.hypot(m.pos.x-p.pos.x,m.pos.z-p.pos.z));
      R = Math.max(R,Math.min(end ? T.reachEnd : axe ? 4 : 3.8,far+.2)/(end && !air ? 1.16 : 1));
      const at = { x:p.pos.x, y:p.pos.y+1.02, z:p.pos.z, yaw:p.yaw };
      if (hit.rise || hit.lift) { this.fxCrescent({ ...at, y:p.pos.y+1.25, tilt:1.38, r:R*1.12, sweep:3.5, dir:-1, width:.42, life:.6 }); return; }
      if (hit.spiked || i === 3 && air) {
        this.fxCrescent({ ...at, y:p.pos.y+.9, tilt:1.46, r:R*1.18, sweep:3.3, dir:1, width:.46, life:.6 });
        if (axe) this.fxCrescent({ ...at, y:p.pos.y+.9, tilt:1.05, r:R*1.05, sweep:2.9, dir:1, width:.18, life:.26, at:.03 });
        return;
      }
      const flip = i%2 ? 1 : -1;
      this.fxCrescent({ ...at, tilt:flip*(air ? .62 : .3), pitch:-.06, r:R*(end ? 1.16 : 1), sweep:end ? 4.3 : 3.3, dir:flip,
        width:end ? .46 : .36, life:end ? .62 : .46 });
      if (axe || end) this.fxCrescent({ ...at, y:at.y-.1, tilt:-flip*(air ? .5 : .24), r:R*(end ? .98 : .86), sweep:end ? 3.6 : 2.7,
        dir:-flip, width:axe ? .17 : .28, life:axe ? .24 : .42, at:.035 });
    },
    // Everything the struck body shows. Runs with the older layers muted.
    fxHit(m, dir, kind, dead, strike, broke) {
      const F = fx(this); if (!F) return;
      const L = look(this), h = Math.min(4,m.desiredHeight || 1.6);
      const y = (m._body ? m._body.y : (m.cc?.y || 0)+(m._hy || 0))+Math.min(1.7,h*.55);
      const splash = kind === 'splash', heavy = dead || kind === 'finish' || kind === 'spike' || kind === 'rise';
      const i = strike ? strike.beat || strike.index+1 : Math.floor(Math.random()*4), flip = i%2 ? 1 : -1;
      const up = kind === 'rise' ? 3 : kind === 'spike' ? -3 : flip*(.25+.5*Math.random());
      _s.set(dir.z*flip,up,-dir.x*flip).normalize();
      const len = (splash ? .7 : heavy ? 2.3 : 1.45)*Math.min(1.5,.7+h*.2)*(KIT ? .74 : 1);
      _p.set(m.pos.x-dir.x*.2,y,m.pos.z-dir.z*.2);
      const line = (s,l,w,t,o) => this.fxCut(_p.clone().addScaledVector(s,-l),_p.clone().addScaledVector(s,l),w,t,o);
      line(_s,len,splash ? .05 : heavy ? .15 : .095,heavy ? .3 : .2);
      if (dead || broke) { const s = _s.clone(); s.y = -s.y; s.x *= .6; line(s.normalize(),len*.8,.09,.26,{ at:.025 }); }
      const contact = this._blContact, fight = this._blHitFx, mine = this._iDraw;
      this._blContact = null; this._blHitFx = false; this._iDraw = true;
      try {
        const steel = KIT && (this.player.classId === 'vanguard' || this.player.classId === 'berserker');
        const cols = steel ? [0xffb060,0xff9238,L.body] : [L.edge,L.body,0xffffff];
        const g = this.terrainVisualHeight ? _p.clone() : _p;
        if (!splash) this.vfxSparks?.(g,heavy ? 15 : 8,{ dir:_s, cone:.86, cols, speed:heavy ? [9,21] : [7,15], life:[.10,.26], grav:9, drag:3.6, width:.026, jitter:.12 });
        this.vfxSparks?.(g,dead ? 20 : heavy ? 11 : 5,{ dir:_u.clone().multiplyScalar(.45).add(dir), cone:.3, cols, speed:heavy ? [5,16] : [4,10], life:[.18,dead ? .62 : .4], grav:15, drag:2.6, width:.03, jitter:.22 });
        if (heavy && !calm()) this.vfxLight?.(m.pos,4.4,L.body,.9,.16,y);
        else if (KIT && !splash && !calm()) this.vfxLight?.(m.pos,2.8,L.body,.45,.10,y);
        if (KIT && this.vfxMatter && !splash && !steel) {
          const arc = this.player.classId === 'arcanist';
          this.vfxMatter(_p,arc ? 7 : 5,arc ? { kind:'arcane', hue:L.body, dir, cone:-.2, speed:[1.5,6], drag:4, size:[.18,heavy ? .85 : .6], life:[.2,.45] }
            : { kind:'mist', col:0xc9dccf, dir, cone:.45, speed:[3,10], drag:5, size:[.1,.55], life:[.2,.45], alpha:.32 });
          this.vfxSparks(_p,heavy ? 14 : 8,{ dir, cone:.3, cols:[L.body], speed:[6,16], life:[.15,.38], grav:9, drag:3, width:.034 });
        }
        if (KIT && this.vfxMatter && !splash) {
          // what comes off the body, and the earth the blow drives it across
          const bone = /bone|skel/.test((m.typeKey || '')+(m.modelKey || ''));
          this.vfxMatter(_p,heavy ? 9 : 4,{ kind:'chip', col:bone ? 0xcfc2a4 : 0x6b6156, dir:{ x:dir.x+_s.x*.5, y:.55+Math.max(0,_s.y)*.4, z:dir.z+_s.z*.5 }, cone:.62, speed:heavy ? [4,11] : [3,7], size:[heavy ? .05 : .035,.1], jitter:.25 });
          if (heavy) this.vfxMatter(_p,5,{ kind:'dust', col:bone ? 0xb9ad93 : 0x7d7264, dir, cone:.55, speed:[2,6], drag:5, size:[.14,.62], life:[.3,.65], alpha:.34, jitter:.3 });
          if (heavy && y < 2.1 && kind !== 'rise') this.vfxDust(m.pos,dead ? 1.5 : 1.1,{ dir, force:dead ? 1 : .7, chips:4 });
          else if (kind === 'rise') this.vfxDust(m.pos,1.2,{ force:.8, chips:6 });
          else if (kind === 'spike') { this.vfxDust(m.pos,2,{ force:1.2 }); this.worldReact?.(m.pos,{ r:2.6, force:.7, kind:'slam', dir }); }
        }
      } finally { this._blContact = contact; this._blHitFx = fight; this._iDraw = mine; }
    },
    // Leave a silhouette where the hero was
    fxGhost(life = .34) {
      const p = this.player;
      this.spawnHeroAfterimage?.(p,p.pos.clone(),p.yaw,look(this).body,life);
    },

    useSkill(slot, remote, actor) {
      const p = this.player, mine = !remote && (!actor || actor === p) && p && slot >= 2 && slot <= 5;
      if (!mine) return orig.useSkill.apply(this,arguments);
      const cd = p.cooldowns?.[slot] || 0;
      const r = orig.useSkill.apply(this,arguments);
      if ((p.cooldowns?.[slot] || 0) > cd+.05 && !this._cvLock && !this.cutsceneActive && this.isInWorld) {
        if (slot === 5) this.fxStage(p);
        else { if (this.blInFight()) this.fxDim(T.skillDim,.24,.5); this.fxSkill(p,slot); }
      }
      return r;
    },
    playSkillVfx(ent, slot) {
      // The staged version replaces the stock slam, rune and light pillar.
      if (slot === 5 && ent === this.player) return;
      return orig.playSkillVfx?.apply(this,arguments);
    },
    // Melee skills get the same blade language as the basic string
    fxSkill(p, slot) {
      const axe = p.classId === 'berserker', at = { x:p.pos.x, y:p.pos.y+1.05, z:p.pos.z, yaw:p.yaw };
      if (!axe && p.classId !== 'vanguard') return;
      p._swingUntil = 0;
      if (axe && slot === 2) for (let i=0;i<4;i++)
        this.fxCrescent({ ...at, y:at.y-.15+.12*(i%2), yaw:p.yaw+i*1.7, tilt:(i%2 ? -1 : 1)*.12, r:3+.22*i, sweep:4.9, dir:1, width:.34, life:.5, at:i*.19 });
      else if (!axe && slot === 2) this.fxCrescent({ ...at, tilt:1.44, r:2.9, sweep:3.5, width:.44, life:.6, at:.2 });
      else if (axe && slot === 3) this.fxCrescent({ ...at, tilt:1.4, r:2.7, sweep:3.2, dir:-1, width:.4, life:.5, at:.05 });
    },
    vfxRibbon(ent, color, core, opts = {}) {
      // The flat band behind a dash becomes one cut along its path.
      if (ent !== this.player || !this.blInFight() || this._cvLock || !this.isInWorld) return orig.vfxRibbon?.apply(this,arguments);
      const a = (opts.from || ent.pos).clone(); a.y += 1;
      const draw = () => {
        const b = (opts.to || ent.pos).clone(); b.y += 1.08;
        const l = Math.hypot(b.x-a.x,b.z-a.z);
        if (l > 1.6 && l < 16) { this.fxCut(a,b,.12,.42,{ hold:.25 }); }
      };
      if (opts.to) draw(); else this.vfxLater?.(.15,draw);
    },
    fxStage(p) {
      const F = fx(this); if (!F) return;
      // The stage is the pause. A frozen frame first would only delay it.
      this.hitStopTimer = 0; p._swingUntil = 0;
      this.fxDim(T.ultDim,T.ultHold,.75,.1);
      this.fxGhost(.6);
      const aim = new THREE.Vector3(Math.sin(p.yaw),0,Math.cos(p.yaw)), red = p.classId === 'berserker';
      const spot = red || !this.ultSpot ? p.pos.clone().addScaledVector(aim,7) : this.ultSpot(p,aim,p.classId === 'vanguard' ? 13.5 : 11);
      this._iFocus = { x:spot.x, z:spot.z, until:performance.now()+2800 };
      this.slowMo?.(.42,.3);
      if (p.classId !== 'vanguard' && p.classId !== 'berserker') return;
      const f = aim, c = spot.clone(), S = T.cutSpread, ends = red ? .30 : .52;
      if (red) for (let i=0;i<4;i++) this.fxCrescent({ x:p.pos.x+f.x*(1+i), y:p.pos.y+1.6, z:p.pos.z+f.z*(1+i), yaw:p.yaw,
        tilt:[.55,-.7,1.1,.12][i], r:4.6+i*1.5, sweep:3.7, dir:i%2 ? -1 : 1, width:.3, life:i === 3 ? 1 : .72, at:.03+i*.1 });
      // Every cut appears in turn, hangs in the air, and all of them close on the landing.
      for (let i=0;i<T.cuts;i++) {
        const a = Math.random()*Math.PI*2, tilt = (Math.random()-.5)*(red ? 1.1 : 1.7), l = S*(.75+Math.random()*.9);
        const d = new THREE.Vector3(Math.cos(a)*Math.cos(tilt),Math.sin(tilt),Math.sin(a)*Math.cos(tilt)).multiplyScalar(l);
        const o = c.clone().add(_p.set((Math.random()-.5)*S,1.3+Math.random()*2.4,(Math.random()-.5)*S));
        const at = .04+i/T.cuts*ends*.72;
        this.fxCut(o.clone().sub(d),o.add(d),.035+Math.random()*.075,ends-at+.42+Math.random()*.14,{ at, hold:.6 });
      }
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this,arguments), F = this._slash || (this.isInWorld ? fx(this) : null);
      if (!F) return r;
      F.time.value += dt;
      for (const pool of [F.arcs,F.cuts]) if (pool.mesh.visible && F.time.value > pool.until) { pool.mesh.visible = false; pool.until = 0; }
      const d = F.d;
      if (d) {
        d.t += dt;
        const u = d.t < d.into ? d.from+(d.k-d.from)*d.t/d.into : d.k*(1-THREE.MathUtils.smoothstep(d.t,d.into+d.hold,d.into+d.hold+d.out));
        F.k = u;
        if (d.t > d.into+d.hold+d.out || this.cutsceneActive || this._cvLock || !this.isInWorld) { F.d = null; F.k = 0; }
      }
      // The first frames draw all three empty, so their shaders are ready before the first fight.
      F.dim.visible = F.k > .004 || F.time.value < .2;
      F.dim.material.uniforms.uK.value = F.k;
      return r;
    }
  });
})();
