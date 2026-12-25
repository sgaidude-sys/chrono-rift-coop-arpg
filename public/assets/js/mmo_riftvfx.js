/* ============================================================================
 * Chrono-Rift — High-VFX Dimensional Rift, Signal Spire & Town Portal System
 * Powered by BlenderKit assets packed in cove.crpk (rift_vfx.glb + lava crack textures)
 * ============================================================================ */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;

  const GP = ChronoRiftCoOpGame.prototype;

  // Shared lightweight 64x64 radial glow sprite texture (created lazily once)
  let _sparkTex = null;
  function getSparkTex() {
    if (_sparkTex) return _sparkTex;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.28, 'rgba(255,235,200,0.85)');
    g.addColorStop(0.65, 'rgba(180,120,255,0.28)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    _sparkTex = new THREE.CanvasTexture(c);
    _sparkTex.needsUpdate = true;
    return _sparkTex;
  }

  let _sharedGeos = null, _sharedGeoSet = null;
  // Four staircases lead into the same gate. Batch the arch faces so a
  // player approaching from the side sees the same opening as from the front.
  function gateApertures() {
    const position=[], uv=[], indices=[];
    for (let face=0;face<4;face++) {
      const a=face*Math.PI/2, x=Math.sin(a), z=Math.cos(a);
      const center=position.length/3;
      position.push(1.7*x,0,1.7*z);
      uv.push(.5,.5);
      for (let i=0;i<=48;i++) {
        const t=i*Math.PI/24, dx=Math.cos(t), dy=Math.sin(t);
        position.push(1.7*x+1.44*dx*z,1.44*dy,1.7*z-1.44*dx*x);
        uv.push(.5+.5*dx,.5+.5*dy);
        if(i)indices.push(center,center+i,center+i+1);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    return geo;
  }

  function getSharedGeos() {
    if (_sharedGeos) return _sharedGeos;
    _sharedGeos = {
      plane1: new THREE.PlaneGeometry(1, 1),
      circle1: new THREE.CircleGeometry(1, 44),
      gate: gateApertures(),
      ring1: new THREE.RingGeometry(0.65, 1.0, 40),
      cylBeam: new THREE.CylinderGeometry(0.28, 1.05, 18, 20, 1, true),
      cylCore: new THREE.CylinderGeometry(0.12, 0.38, 18, 14, 1, true),
      cylPillar: new THREE.CylinderGeometry(0.85, 1.9, 22, 24, 1, true),
      octa: new THREE.OctahedronGeometry(0.28, 0),
    };
    _sharedGeoSet = new Set(Object.values(_sharedGeos));
    return _sharedGeos;
  }

  // ---- Custom GLSL Shaders ---------------------------------------------------
  const NOISE_GLSL = `
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * vnoise(p);
        p *= 2.07;
        a *= 0.5;
      }
      return v;
    }
  `;

  // A single camera-facing split on the beach. Each wave used to draw
  // two plasma sheets, a ground decal, shards, lightning, sparks and a ring per mob.
  function shoreSplit() {
    return new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, side:THREE.DoubleSide,
      uniforms:{ t:{value:0}, aperture:{value:0} },
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 vUv; uniform float t, aperture;
        void main(){
          float y=vUv.y, arc=sin(3.141593*y);
          float crack=0.13*sin(y*10.+t)+0.056*abs(fract(y*5.+t*.06)-.5)*2.;
          float x=abs(vUv.x-.5-crack*arc);
          float edge=x-arc*aperture*(.115+.032*sin(y*18.-t*3.));
          float fire=exp(-abs(edge)*65.);
          float glow=exp(-abs(edge)*14.)*arc;
          float body=1.-smoothstep(-.01,.01,edge);
          vec3 c=mix(vec3(.57,.11,.018),vec3(.046,.008,.013),body);
          c+=vec3(1.85,.92,.28)*fire+vec3(.68,.13,.015)*glow;
          float a=min(1.,body*.94+fire+.46*glow)*smoothstep(0.,.16,arc)*smoothstep(0.,.24,aperture);
          gl_FragColor=vec4(c,a);
        }`
    });
  }

  function makeTearVoidMat() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 1 },
        uRimCol: { value: new THREE.Color(0xb44cff) },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 crW = modelMatrix * vec4(position, 1.0);
          #ifdef TERRAIN_DISPLACE
          crW.y += terrainHeightAt(crW.xz);   // onto the ground like every other mesh (mmo_terrain.js)
          #endif
          gl_Position = projectionMatrix * viewMatrix * crW;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpen;
        uniform vec3 uRimCol;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float jag = (fbm(vec2(p.y * 4.2 - uTime * 1.4, p.y * 2.1)) - 0.5) * 0.28;
          p.x += jag;
          float pinch = max(0.08, 1.0 - pow(abs(p.y), 1.55));
          float rx = p.x / (0.36 * pinch * max(0.05, uOpen));
          float dist = length(vec2(rx, p.y));
          float mask = 1.0 - smoothstep(0.66, 0.95, dist);
          if (mask < 0.02) discard;
          float rim = smoothstep(0.40, 0.68, dist);
          vec3 col = mix(vec3(0.014, 0.005, 0.038), uRimCol * 1.6, rim);
          gl_FragColor = vec4(col, mask * 0.96);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  function makeTearPlasmaMat(c1, c2) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 1 },
        uAlpha: { value: 1 },
        uColA: { value: new THREE.Color(c1 || 0xff4422) },
        uColB: { value: new THREE.Color(c2 || 0xa64dff) },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 crW = modelMatrix * vec4(position, 1.0);
          #ifdef TERRAIN_DISPLACE
          crW.y += terrainHeightAt(crW.xz);   // onto the ground like every other mesh (mmo_terrain.js)
          #endif
          gl_Position = projectionMatrix * viewMatrix * crW;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpen;
        uniform float uAlpha;
        uniform vec3 uColA;
        uniform vec3 uColB;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          // Use the same moving spine as the void, with a pair of torn, heated edges.
          vec2 q = p * vec2(3.2 / 2.5, 4.1 / 3.6);
          float jag = (fbm(vec2(q.y * 4.2 - uTime * 1.4, q.y * 2.1)) - 0.5) * 0.28;
          float pinch = max(0.08, 1.0 - pow(abs(q.y), 1.55));
          float rx = (q.x + jag) / (0.36 * pinch * max(0.05, uOpen));
          float d = length(vec2(rx, q.y));
          if (d > 3.5 || d < 0.35) discard;
          float flow = fbm(vec2(q.x * 5.0 + uTime * 0.9, q.y * 4.0 + uTime * 1.7));
          float seam = abs(d - 0.78 + (flow - 0.5) * 0.35);
          float edge = 1.0 - smoothstep(0.035, 0.23, seam);
          float glow = 1.0 - smoothstep(0.0, 2.6, seam);
          vec3 col = mix(uColB, uColA, edge) + vec3(1.0, 0.85, 0.56) * edge * flow;
          float a = (edge * 1.5 + glow * flow * 0.85) * smoothstep(0.36, 0.62, d);
          gl_FragColor = vec4(col, min(1.0, a * uAlpha) * (1.0 - smoothstep(0.75, 1.0, abs(q.y))));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  }

  function makeCrackGroundMat(albedoTex, emissiveTex, tintHex, tintHotHex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
        uHasAlb: { value: albedoTex ? 1.0 : 0.0 },
        uHasEmis: { value: emissiveTex ? 1.0 : 0.0 },
        uAlb: { value: albedoTex || null },
        uEmis: { value: emissiveTex || null },
        uTint: { value: new THREE.Color(tintHex || 0xa64dff) },
        uHot: { value: new THREE.Color(tintHotHex || 0xffb347) },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 transformed = position;
          #include <project_vertex>
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        uniform float uHasAlb;
        uniform float uHasEmis;
        uniform sampler2D uAlb;
        uniform sampler2D uEmis;
        uniform vec3 uTint;
        uniform vec3 uHot;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float radial = smoothstep(1.0, 0.42, r);
          if (radial < 0.01) discard;
          vec2 tuv = vUv * 1.65;
          vec3 alb = uHasAlb > 0.5 ? texture2D(uAlb, tuv).rgb : vec3(0.08, 0.06, 0.07);
          float rawCrack = uHasEmis > 0.5 ? texture2D(uEmis, tuv).r : pow(max(0.0, 1.0 - abs(fbm(tuv * 7.0) - 0.5) * 4.5), 2.0);
          float crack = pow(clamp(rawCrack, 0.0, 1.0), 0.85);
          float pulse = 0.78 + 0.35 * sin(uTime * 3.8 - r * 5.0);
          float inner = smoothstep(0.68, 0.08, r);
          vec3 glow = mix(uTint, uHot, clamp(crack * 1.35 + inner * 0.45, 0.0, 1.0)) * crack * pulse * 3.2;
          vec3 col = mix(alb * 0.24, vec3(0.04, 0.02, 0.06), inner * 0.55) + glow;
          float a = clamp(radial * (0.64 + crack * 0.65) * uAlpha, 0.0, 0.98);
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }

  // A single reusable draw for both rising streams, the ground ripple and
  // camera-facing glints. The vertex data encodes distance, side and strand.
  function makePotionMend() {
    const coords = [], indices = [];
    for (let k=0; k<29; k++) {
      const n = k<3 ? 64 : 1;
      for (let i=0; i<=n; i++) {
        const v = coords.length / 3;
        coords.push(i/n,-1,k, i/n,1,k);
        if (i<n) indices.push(v,v+1,v+2, v+2,v+1,v+3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      uniforms:{life:{value:0}},
      transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.AdditiveBlending,
      vertexShader:`
        uniform float life;
        varying vec2 tex;
        varying vec3 tint;
        void main(){
          float k=position.z, s=position.x, edge=position.y;
          float u=life;
          vec3 offset;
          vec2 billboard=vec2(0.);
          tex=vec2(0.,edge);
          if(k<1.5){
            float f=clamp(u*1.65-.42*(1.-s),0.,1.);
            float a=k*3.141593+f*8.6+u*2.;
            float r=1.12-.74*f+.15*sin(6.28*f);
            float fade=sin(3.141593*s)*smoothstep(0.,.1,f)*(1.-smoothstep(.78,1.,f));
            offset=vec3(cos(a)*r,.14+2.58*f+.145*edge,sin(a)*r);
            tint=mix(vec3(.025,1.45,.56),vec3(.66,1.45,1.15),s)*fade;
          } else if(k<2.5){
            float r=.32+1.52*(1.-pow(1.-u,4.))+.16*edge;
            offset=vec3(sin(6.283185*s)*r,.12,cos(6.283185*s)*r);
            tint=vec3(.15,1.3,.66)*(1.-smoothstep(.03,.47,u));
          } else {
            float seed=fract(k*.618034);
            float f=clamp((u-.26*seed)*1.36,0.,1.);
            float a=k*2.4+f*1.6;
            float r=(.32+.83*fract(k*.373))*(1.-.45*f);
            offset=vec3(r*cos(a),.18+f*(1.6+1.65*seed),r*sin(a));
            tex=vec2(2.*s-1.,edge);
            billboard=tex*vec2(.105,.16)*(.57+seed)*sin(f*3.141593);
            tint=mix(vec3(.12,1.75,.86),vec3(1.6,1.15,.4),step(.72,seed))*sin(f*3.141593);
          }
          vec4 view=modelViewMatrix*vec4(offset,1.);
          view.xy+=billboard;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        varying vec2 tex;
        varying vec3 tint;
        void main(){
          vec2 d=abs(tex);
          float falloff=max(0.,1.-length(tex));
          float glint=pow(max(0.,1.-min(d.x,d.y)),9.);
          float v=falloff*falloff*(.55+glint)+.6*pow(falloff,10.);
          gl_FragColor=vec4(tint*v,1.);
        }`
    });
    const mesh = new THREE.Mesh(geo,mat);
    mesh.frustumCulled = false;
    mesh.name = 'Potion • lifebloom';
    return mesh;
  }

  function makeWarpVortexMat(cA, cB, cGold) {
    // photoreal pass: a real opening with depth (mmo_worldvfx.js); it takes the same uniforms
    if (window.CR_PORTAL) return window.CR_PORTAL.mat({ a: cA, b: cB, g: cGold });
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
        uArrival: { value: -1 },
        uColA: { value: new THREE.Color(cA || 0x4b1fa8) },
        uColB: { value: new THREE.Color(cB || 0x38d8ff) },
        uColG: { value: new THREE.Color(cGold || 0xffd269) },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 transformed = position;
          #include <project_vertex>
        }
      `,
      fragmentShader: `
        uniform float uArrival;
        uniform float uTime;
        uniform float uAlpha;
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform vec3 uColG;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          // Lyra's gate opens from a single golden point. The moving veins
          // use Cartesian noise so there is no seam along the angular wrap.
          if (uArrival >= 0.) {
            if (!gl_FrontFacing) discard;
            float t = uArrival;
            float openK = smoothstep(.0,.50,t);
            float front = .05 + .91*openK;
            float lens = max(.065,r);
            float spiral = ang + 1.84*log(lens) - .76*t;
            vec2 ray = vec2(cos(spiral),sin(spiral));
            float mist = fbm(ray*(1.82+r)+p*1.6+vec2(t*.2,-.36*t));
            float silk = vnoise(ray*9.+vec2(7.*mist,t*.82));
            float arc = 1.-smoothstep(.012,.085,abs(r-.79-.08*(mist-.5)));
            float veins = pow(smoothstep(.23,.96,silk),3.);
            float haze = smoothstep(.15,.83,r);
            vec3 col = mix(vec3(.008,.024,.11),uColA,mist*.82);
            col += uColB*(.14+veins*1.6+arc*.8)*haze*(.24+mist);
            col += vec3(.26,.45,1.)*pow(1.-r,3.)*(.6+mist);
            // A distant star, with its reflection pulled into the opening.
            float star = .024/(.022+length(p*vec2(1.,3.6))) + .012/(.018+length(p*vec2(4.,1.)));
            float wake = 1.-smoothstep(.004,.046,abs(r-front));
            float dial = 1.-smoothstep(.004,.013,abs(r-.872));
            float hands = smoothstep(.78,.99,cos(ang*36.-t*2.))*(1.-smoothstep(.016,.039,abs(r-.917)));
            float sunrise = exp(-8.*abs(t-.64));
            col += uColG*(dial*.94+hands*.82+wake*(1.7-openK)+.35*veins);
            col += vec3(1.7,1.45,.86)*star*(.75+sunrise*3.);
            col += vec3(.26,.86,1.)*arc*(.55+.55*sin(ang*3.-t*3.));
            float cover = 1.-smoothstep(front-.02,front+.06,r);
            gl_FragColor=vec4(col,cover*uAlpha);
            return;
          }
          // A dark aperture, two moving currents and a separate gold minute track.
          float neb = fbm(3.5 * p + vec2(0.18, -0.23) * uTime);
          float phase = 3.0 * ang - 13.0 * r + 4.8 * neb + 2.7 * uTime;
          float curl = 0.5 + 0.5 * sin(phase);
          float filament = pow(curl, 8.0) + 0.34 * pow(0.5 + 0.5 * cos(phase * 2.0 + neb * 7.0), 6.0);
          float body = smoothstep(0.12, 0.76, r) * (1.0 - smoothstep(0.78, 0.98, r));
          vec3 col = vec3(0.012, 0.008, 0.055) + uColA * (0.18 + neb + curl * 0.55) * body;
          col += uColB * (0.19 + filament) * body * (0.35 + neb);
          vec2 dust = p * 12.0 + vec2(0.12, -0.2) * uTime;
          float star = hash21(floor(dust));
          col += vec3(0.78, 0.9, 1.0) * step(0.83, star) * (1.0 - smoothstep(0.0, 0.13, length(fract(dust) - 0.5)));
          float rim = 1.0 - smoothstep(0.006, 0.026, abs(r - 0.815 + 0.035 * (neb - 0.5)));
          float ticks = smoothstep(0.58, 0.96, cos(ang * 48.0 - uTime * 4.0)) * (1.0 - smoothstep(0.018, 0.05, abs(r - 0.89)));
          col += uColG * (rim + ticks * 0.9 + 0.25 * body * pow(curl, 16.0));
          gl_FragColor = vec4(col, (1.0 - smoothstep(0.92, 1.0, r)) * uAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  function makeGlowDiscMat(colHex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
        uCol: { value: new THREE.Color(colHex || 0xffd56b) },
      },
      vertexShader: `
        #include <common>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 transformed = position;
          #include <project_vertex>
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        uniform vec3 uCol;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float a = atan(p.y, p.x);
          float r1 = 1.0 - smoothstep(0.0, 0.045, abs(r - 0.78));
          float r2 = 1.0 - smoothstep(0.0, 0.03, abs(r - 0.52));
          float ticks = step(0.45, fract(a * 1.90986 + uTime * 0.25)) * (1.0 - smoothstep(0.0, 0.055, abs(r - 0.65)));
          float glow = pow(max(0.0, 1.0 - r), 1.8) * 0.55;
          float alpha = clamp((r1 + r2 + ticks * 0.9 + glow) * uAlpha, 0.0, 1.0);
          gl_FragColor = vec4(uCol * 1.8, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  }

  // ---- Spark cloud helper ----------------------------------------------------
  function makeSparkCloud(count, radius, height, colA, colB, size) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const c1 = new THREE.Color(colA), c2 = new THREE.Color(colB), tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.15 + Math.random() * 0.85) * radius;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.random() * height;
      pos[i * 3 + 2] = Math.sin(a) * r;
      vel[i * 3] = (Math.random() - 0.5) * 0.5;
      vel[i * 3 + 1] = 0.8 + Math.random() * 1.9;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
      tmp.copy(c1).lerp(c2, Math.random());
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: size || 0.24,
      map: getSparkTex(),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(g, m);
    pts.userData = { vel, radius, height };
    return pts;
  }

  function updateSparkCloud(pts, dt, swirlSpeed) {
    const attr = pts.geometry.attributes.position;
    const arr = attr.array;
    const { vel, radius, height } = pts.userData;
    const n = arr.length / 3;
    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      let x = arr[ix], y = arr[ix + 1], z = arr[ix + 2];
      if (swirlSpeed) {
        const ang = swirlSpeed * dt;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const nx = x * ca - z * sa, nz = x * sa + z * ca;
        x = nx; z = nz;
      }
      x += vel[ix] * dt;
      y += vel[ix + 1] * dt;
      z += vel[ix + 2] * dt;
      if (y > height) {
        const a = Math.random() * Math.PI * 2;
        const r = (0.12 + Math.random() * 0.82) * radius;
        x = Math.cos(a) * r; y = 0.05; z = Math.sin(a) * r;
      }
      arr[ix] = x; arr[ix + 1] = y; arr[ix + 2] = z;
    }
    attr.needsUpdate = true;
  }

  function makeBoltLine(colHex) {
    const pts = new Float32Array(7 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const m = new THREE.LineBasicMaterial({
      color: colHex || 0xd99cff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Line(g, m);
  }

  function reseedBolt(line, p0, p1, jag) {
    const attr = line.geometry.attributes.position;
    const a = attr.array;
    const segs = a.length / 3 - 1;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI) * (jag || 0.32);
      a[i * 3] = p0.x + (p1.x - p0.x) * t + (Math.random() - 0.5) * env;
      a[i * 3 + 1] = p0.y + (p1.y - p0.y) * t + (Math.random() - 0.5) * env;
      a[i * 3 + 2] = p0.z + (p1.z - p0.z) * t + (Math.random() - 0.5) * env;
    }
    attr.needsUpdate = true;
  }

  // ---- Safe cleanup of cloned / procedural trees -----------------------------
  function disposeNode(root, templateGeoms) {
    root.traverse((ch) => {
      if (ch.geometry && (!templateGeoms || !templateGeoms.has(ch.geometry)) && (!_sharedGeoSet || !_sharedGeoSet.has(ch.geometry))) {
        ch.geometry.dispose();
      }
      if (ch.material) {
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        mats.forEach((m) => { if (m && m.dispose) m.dispose(); });
      }
    });
  }

  function cloneTemplate(tpl, emissiveHex, emissiveInt, metalness) {
    if (!tpl) return null;
    const isShard = /Shard/i.test(tpl.name || '');
    const c = tpl.clone(true);
    c.traverse((ch) => {
      if (!ch.isMesh) return;
      if (emissiveHex !== undefined) {
        const srcMat = Array.isArray(ch.material) ? ch.material[0] : ch.material;
        const m = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: 0x1b102d });
        if (isShard) {
          if (m.color) m.color.setHex(0x1b102d);
          if (m.roughness !== undefined) m.roughness = 0.22;
          if (m.metalness !== undefined) m.metalness = 0.35;
          m.flatShading = true;
          m.needsUpdate = true;
        }
        if (m.emissive) {
          m.emissive.setHex(emissiveHex);
          m.emissiveIntensity = emissiveInt !== undefined ? emissiveInt : (isShard ? 0.45 : 1.1);
        }
        if (metalness !== undefined && m.metalness !== undefined) m.metalness = metalness;
        ch.material = m;
      } else if (ch.material) {
        ch.material = Array.isArray(ch.material) ? ch.material.map((m) => m.clone()) : ch.material.clone();
      }
      ch.castShadow = false;
      ch.receiveShadow = false;
    });
    return c;
  }

  Object.assign(GP, {
    riftVfxSetAssets(glbScene, crackAlbTex, crackEmisTex) {
      const store = this._riftAssets = {
        arch: null, shardA: null, shardB: null, ring: null,
        crackAlb: crackAlbTex || null, crackEmis: crackEmisTex || null,
        templateGeoms: new Set(),
      };
      if (crackAlbTex) { crackAlbTex.wrapS = crackAlbTex.wrapT = THREE.RepeatWrapping; crackAlbTex.needsUpdate = true; }
      if (crackEmisTex) { crackEmisTex.wrapS = crackEmisTex.wrapT = THREE.RepeatWrapping; crackEmisTex.needsUpdate = true; }
      if (!glbScene) return;
      glbScene.traverse((o) => {
        if (o.isMesh && o.geometry) store.templateGeoms.add(o.geometry);
        const n = (o.name || '');
        if (/Town_Portal_Arch/i.test(n)) store.arch = o;
        else if (/Rift_Shard_A/i.test(n)) store.shardA = o;
        else if (/Rift_Shard_B/i.test(n)) store.shardB = o;
        else if (/Rift_RuneRing/i.test(n)) store.ring = o;
      });
    },

    _riftGroundY(x, z, fallbackY) {
      if (this.inCove && this.inCove() && this.groundY) {
        const y = this.groundY(x, z);
        if (isFinite(y)) return y;
      }
      if (this.getGroundHeight) {
        const y = this.getGroundHeight(x, z);
        if (isFinite(y)) return y;
      }
      return fallbackY || 0;
    },

    riftVfxClear() {
      const S = this._riftState;
      if (!S) return;
      const geoms = this._riftAssets && this._riftAssets.templateGeoms;
      (S.items || []).forEach((it) => {
        if (it.group.parent) it.group.parent.remove(it.group);
        disposeNode(it.group, geoms);
      });
      S.items = [];
      if (S.beacon) {
        if (S.beacon.group.parent) S.beacon.group.parent.remove(S.beacon.group);
        disposeNode(S.beacon.group, geoms);
        S.beacon = null;
      }
      if (S.portal) {
        if (S.portal.group.parent) S.portal.group.parent.remove(S.portal.group);
        disposeNode(S.portal.group, geoms);
        S.portal = null;
      }
    },

    playPotionMend() {
      if (!this.scene || !this.player) return false;
      const mesh = this._potionMend ||= makePotionMend();
      this._mendOwner = this.player;
      this._mendStart = performance.now();
      this.scene.add(mesh);
      this.tickPotionMend();
      return true;
    },

    tickPotionMend() {
      const mesh = this._potionMend, p = this.player;
      const t = (performance.now()-this._mendStart)/1150;
      if (t>=1 || this._mendOwner!==p || p.dead || this._lv) {
        mesh.parent?.remove(mesh);
        this._mendOwner = null;
        return;
      }
      mesh.position.copy(p.pos);
      mesh.position.y += this.terrainVisualHeight?.(p.pos.x,p.pos.z) || 0;
      mesh.material.uniforms.life.value = t;
    },

    _ensureRiftState() {
      if (!this._riftState) this._riftState = { items: [], beacon: null, portal: null, time: 0 };
      return this._riftState;
    },

    // ---- 1. Monster Rift Crack ----------------------------------------------
    makeShoreSplit() {
      return new THREE.Mesh(getSharedGeos().plane1, shoreSplit());
    },
    spawnRiftCrack(pos, opts) {
      if (!this.scene || !pos) return null;
      const S = this._ensureRiftState();
      const A = this._riftAssets || {};
      const o = opts || {};
      const scale = o.scale || 1.0;
      const elite = !!o.elite;
      const dur = o.dur || (elite ? 7.5 : 5.2);
      const shore = !!(this.inCove && this.inCove());
      if (shore) {
        const split = this.makeShoreSplit(), mat = split.material;
        split.position.set(pos.x, this.terrainVisualHeight(pos.x, pos.z) + 1.48 * scale, pos.z);
        split.scale.set(2.6 * scale, 3.2 * scale, 1);
        this.scene.add(split);
        const life = Math.min(dur, elite ? 2.1 : 1.35);
        S.items.push({kind:'crack', group:split, age:0, dur:life, update:(dt) => {
          const age = mat.uniforms.t.value += dt;
          const k = age / life;
          mat.uniforms.aperture.value = Math.max(0, Math.min(1, k * 6, (1 - k) * 1.8));
          split.rotation.y = Math.atan2(this.camera.position.x-pos.x, this.camera.position.z-pos.z);
          return k >= 1;
        }});
        return split;
      }
      const colMain = elite ? 0xff4d1f : 0xa64dff;
      const colHot = elite ? 0xffd25a : 0xff4fd8;

      const gx = pos.x, gz = pos.z;
      const gy = this._riftGroundY(gx, gz, pos.y);
      const g = new THREE.Group();
      g.position.set(gx, gy, gz);
      this.scene.add(g);

      const SG = getSharedGeos();
      // 1) Cracked-lava ground decal with pulsing magma-void veins
      const gMat = makeCrackGroundMat(A.crackAlb, A.crackEmis, colMain, colHot);
      const groundMesh = new THREE.Mesh(SG.plane1, gMat);
      groundMesh.scale.set(5.2 * scale, 5.2 * scale, 1);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.position.y = 0.06;
      g.add(groundMesh);

      // 2) Vertical dimensional tear (void core + additive plasma aura)
      const tearPivot = new THREE.Group();
      tearPivot.position.y = 1.65 * scale;
      g.add(tearPivot);
      const voidMat = makeTearVoidMat();
      voidMat.uniforms.uRimCol.value.setHex(colMain);
      const voidPlane = new THREE.Mesh(SG.plane1, voidMat);
      voidPlane.scale.set(2.5 * scale, 3.6 * scale, 1);
      tearPivot.add(voidPlane);

      const plasmaMat = makeTearPlasmaMat(colHot, colMain);
      const plasmaPlane = new THREE.Mesh(SG.plane1, plasmaMat);
      plasmaPlane.scale.set(3.2 * scale, 4.1 * scale, 1);
      plasmaPlane.position.z = 0.03;
      tearPivot.add(plasmaPlane);

      // 3) BlenderKit quartz shards erupting around the fracture
      const shards = [];
      const shardCount = elite ? 8 : 5;
      for (let i = 0; i < shardCount; i++) {
        const ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const dist = (0.95 + Math.random() * 0.65) * scale;
        const tpl = (i % 2 === 0 ? A.shardA : A.shardB) || null;
        let sm = cloneTemplate(tpl, colMain, elite ? 0.52 : 0.42);
        if (!sm) {
          sm = new THREE.Mesh(
            SG.octa,
            new THREE.MeshStandardMaterial({ color: 0x1e102e, emissive: colMain, emissiveIntensity: 1.4, roughness: 0.25 })
          );
          sm.scale.set(0.6 * scale, 1.9 * scale, 0.6 * scale);
        } else {
          const s = (0.95 + Math.random() * 0.55) * scale;
          sm.scale.multiplyScalar(s);
        }
        sm.position.set(Math.cos(ang) * dist, 0.28 * scale, Math.sin(ang) * dist);
        sm.rotation.set((Math.random() - 0.5) * 0.5, ang, (Math.random() - 0.5) * 0.5 - 0.28);
        g.add(sm);
        shards.push({ mesh: sm, baseY: sm.position.y, phase: i * 1.1, rise: 0.4 + Math.random() * 0.55 });
      }

      // 4) Expanding shockwave ring
      const shockMat = new THREE.MeshBasicMaterial({
        color: colHot, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const shockRing = new THREE.Mesh(SG.ring1, shockMat);
      shockRing.rotation.x = -Math.PI / 2;
      shockRing.position.y = 0.09;
      g.add(shockRing);

      // 5) Jagged lightning arcs + rising embers
      const bolts = [];
      for (let i = 0; i < (elite ? 4 : 2); i++) {
        const b = makeBoltLine(elite ? 0xffcf70 : 0xd79eff);
        tearPivot.add(b);
        bolts.push(b);
      }
      const sparks = makeSparkCloud(elite ? 46 : 28, 1.45 * scale, 3.6 * scale, colHot, colMain, 0.28 * scale);
      g.add(sparks);

      const inst = {
        kind: 'crack',
        group: g,
        age: 0,
        dur,
        boltTick: 0,
        update: (dt) => {
          inst.age += dt;
          const k = inst.age / inst.dur;
          const open = k < 0.14 ? (k / 0.14) : (k > 0.72 ? Math.max(0, 1 - (k - 0.72) / 0.28) : 1);
          const fade = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1;

          // Billboard vertical tear toward camera yaw
          if (this.camera) {
            const dx = this.camera.position.x - gx, dz = this.camera.position.z - gz;
            tearPivot.rotation.y = Math.atan2(dx, dz);
          }

          gMat.uniforms.uTime.value = S.time;
          gMat.uniforms.uAlpha.value = fade;
          voidMat.uniforms.uTime.value = S.time;
          voidMat.uniforms.uOpen.value = open;
          plasmaMat.uniforms.uTime.value = S.time;
          plasmaMat.uniforms.uOpen.value = open;
          plasmaMat.uniforms.uAlpha.value = fade;

          // Shockwave expansion in first 0.7s
          const sk = Math.min(1, inst.age / 0.75);
          const sc = (0.3 + sk * 3.4) * scale;
          shockRing.scale.setScalar(sc);
          shockMat.opacity = (1 - sk) * 0.85;
          shockRing.visible = sk < 0.99;

          // Levitate quartz shards smoothly
          for (let i = 0; i < shards.length; i++) {
            const sh = shards[i];
            sh.mesh.position.y = sh.baseY + open * sh.rise * scale + Math.sin(S.time * 2.6 + sh.phase) * 0.12 * scale;
            sh.mesh.rotation.y += dt * 0.45;
          }

          inst.boltTick -= dt;
          if (inst.boltTick <= 0) {
            inst.boltTick = 0.085;
            for (let i = 0; i < bolts.length; i++) {
              bolts[i].material.opacity = 0.75 * fade;
              const a = Math.random() * Math.PI * 2;
              reseedBolt(
                bolts[i],
                { x: 0, y: (Math.random() - 0.5) * 1.8 * scale, z: 0 },
                { x: Math.cos(a) * 1.15 * scale, y: (Math.random() - 0.4) * 1.4 * scale, z: Math.sin(a) * 0.45 * scale },
                0.3 * scale
              );
            }
          }

          sparks.material.opacity = 0.88 * fade;
          updateSparkCloud(sparks, dt, 1.4);
          return inst.age >= inst.dur;
        },
      };
      S.items.push(inst);
      return g;
    },

    // ---- 2. Lyra's Dimensional Signal Spire (Beacon at MEET) ---------------
    createLyraBeacon(pos) {
      if (!this.scene || !pos) return null;
      const S = this._ensureRiftState();
      const A = this._riftAssets || {};
      const gx = pos.x, gz = pos.z;
      const gy = this._riftGroundY(gx, gz, pos.y);

      if (S.beacon) {
        if (S.beacon.group.parent) S.beacon.group.parent.remove(S.beacon.group);
        disposeNode(S.beacon.group, A.templateGeoms);
        S.beacon = null;
      }

      const g = new THREE.Group();
      g.position.set(gx, gy, gz);
      this.scene.add(g);

      const SG = getSharedGeos();
      // Arcane rune disc on ground
      const discMat = makeGlowDiscMat(0xffd56b);
      const disc = new THREE.Mesh(SG.plane1, discMat);
      disc.scale.set(4.2, 4.2, 1);
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.07;
      g.add(disc);

      // BlenderKit RuneRings (ground halo + floating tilted gyro ring)
      const ringA = cloneTemplate(A.ring, 0xffc84a, 1.25, 0.9);
      if (ringA) {
        ringA.scale.setScalar(0.66);
        ringA.position.y = 0.14;
        g.add(ringA);
      }
      const ringB = cloneTemplate(A.ring, 0x9c6bff, 1.15, 0.85);
      if (ringB) {
        ringB.scale.setScalar(0.42);
        ringB.position.y = 2.35;
        ringB.rotation.set(Math.PI / 2.6, 0.3, 0);
        g.add(ringB);
      }

      // Tall golden-violet sky beacon spire
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd56b, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(SG.cylBeam, beamMat);
      beam.position.y = 9;
      g.add(beam);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xb68aff, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const coreBeam = new THREE.Mesh(SG.cylCore, coreMat);
      coreBeam.position.y = 9;
      g.add(coreBeam);

      // Orbiting Quartz Shards
      const orbiters = [];
      for (let i = 0; i < 3; i++) {
        const tpl = i % 2 === 0 ? A.shardA : A.shardB;
        const sm = cloneTemplate(tpl, 0x9b6dff, 0.45) || new THREE.Mesh(
          SG.octa,
          new THREE.MeshBasicMaterial({ color: 0xffe08a })
        );
        sm.scale.multiplyScalar(0.85);
        g.add(sm);
        orbiters.push({ mesh: sm, phase: (i / 3) * Math.PI * 2 });
      }

      const sparks = makeSparkCloud(34, 1.4, 7.0, 0xffe488, 0xb17eff, 0.26);
      g.add(sparks);

      S.beacon = {
        group: g,
        update: (dt) => {
          discMat.uniforms.uTime.value = S.time;
          if (ringA) ringA.rotation.y += dt * 0.55;
          if (ringB) { ringB.rotation.z += dt * 0.9; ringB.rotation.y -= dt * 0.45; }
          beamMat.opacity = 0.18 + 0.06 * Math.sin(S.time * 2.4);
          for (let i = 0; i < orbiters.length; i++) {
            const o = orbiters[i];
            const a = S.time * 1.15 + o.phase;
            o.mesh.position.set(Math.cos(a) * 1.5, 1.45 + Math.sin(S.time * 2.0 + o.phase) * 0.32, Math.sin(a) * 1.5);
            o.mesh.rotation.y = -a;
          }
          updateSparkCloud(sparks, dt, 0.9);
        },
      };
      return g;
    },

    // ---- 3. Lyra Arrival Rift Burst (at MEET) -------------------------------
    playLyraArrivalRift(pos) {
      if (!this.scene || !pos) return null;
      const S = this._ensureRiftState();
      const A = this._riftAssets || {};
      const gx = pos.x, gz = pos.z;
      const gy = this._riftGroundY(gx, gz, pos.y);

      const g = new THREE.Group();
      g.position.set(gx, gy, gz);
      this.scene.add(g);

      const SG = getSharedGeos();
      const vortexMat = makeWarpVortexMat(0x6128d6, 0x7ce6ff, 0xffd56b);
      const vortex = new THREE.Mesh(SG.circle1, vortexMat);
      vortex.scale.setScalar(2.15);
      vortex.position.y = 2.05;
      g.add(vortex);

      const gMat = makeCrackGroundMat(A.crackAlb, A.crackEmis, 0x8d5eff, 0xffe07d);
      const gMesh = new THREE.Mesh(SG.plane1, gMat);
      gMesh.scale.set(5.8, 5.8, 1);
      gMesh.rotation.x = -Math.PI / 2;
      gMesh.position.y = 0.08;
      g.add(gMesh);

      const ring1 = cloneTemplate(A.ring, 0xffd56b, 1.45, 0.95);
      if (ring1) { ring1.scale.setScalar(0.85); ring1.position.y = 2.05; ring1.rotation.x = Math.PI / 2; g.add(ring1); }

      const ring2 = cloneTemplate(A.ring, 0x8f6bff, 1.35, 0.9);
      if (ring2) { ring2.scale.setScalar(1.0); ring2.position.y = 0.16; g.add(ring2); }

      const shockMat = new THREE.MeshBasicMaterial({
        color: 0xffe28a, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const shock = new THREE.Mesh(SG.ring1, shockMat);
      shock.rotation.x = -Math.PI / 2;
      shock.position.y = 0.11;
      g.add(shock);

      const sparks = makeSparkCloud(64, 2.4, 5.2, 0xffdf7a, 0x9e7bff, 0.34);
      g.add(sparks);

      const inst = {
        kind: 'arrival',
        group: g,
        age: 0,
        dur: 4.5,
        update: (dt) => {
          inst.age += dt;
          const k = inst.age / inst.dur;
          const fade = k < 0.15 ? k / 0.15 : (k > 0.68 ? Math.max(0, 1 - (k - 0.68) / 0.32) : 1);
          if (this.camera) {
            vortex.lookAt(this.camera.position);
            if (ring1) { ring1.lookAt(this.camera.position); ring1.rotateX(Math.PI / 2); ring1.rotateY(S.time * 1.4); }
          } else if (ring1) {
            ring1.rotation.z += dt * 1.4;
          }
          if (ring2) ring2.rotation.y -= dt * 1.1;
          vortexMat.uniforms.uTime.value = S.time;
          // The first wave appears at 0.9 s. Fold the opaque disc away
          // then, leaving only ground light and sparks over the fight.
          const close = Math.min(1, Math.max(0, (inst.age-.68)/.55));
          const size = 1 - close*close*(3-2*close);
          vortexMat.uniforms.uAlpha.value = fade * size;
          vortexMat.uniforms.uArrival.value = inst.age;
          vortex.visible = size > .01;
          vortex.scale.setScalar(2.15 * size);
          if (ring1) {
            ring1.visible = vortex.visible;
            ring1.scale.setScalar(.85 * size);
          }
          gMat.uniforms.uTime.value = S.time;
          gMat.uniforms.uAlpha.value = fade;

          const sk = Math.min(1, inst.age / 1.1);
          shock.scale.setScalar(0.5 + sk * 6.0);
          shockMat.opacity = (1 - sk) * 0.9;
          shock.visible = sk < 0.99;

          sparks.material.opacity = fade;
          updateSparkCloud(sparks, dt, 2.2);
          return inst.age >= inst.dur;
        },
      };
      S.items.push(inst);
      return g;
    },

    // ---- 4. Monumental Ancient Stone Town Warp Portal (to Ashenvale) --------
    spawnTownWarpPortal(pos, yaw) {
      if (!this.scene || !pos) return null;
      const S = this._ensureRiftState();
      const A = this._riftAssets || {};
      const gx = pos.x, gz = pos.z;
      const gy = this._riftGroundY(gx, gz, pos.y);

      if (S.portal) {
        if (S.portal.group.parent) S.portal.group.parent.remove(S.portal.group);
        disposeNode(S.portal.group, A.templateGeoms);
        S.portal = null;
      }

      const root = new THREE.Group();
      root.position.set(gx, gy, gz);
      if (isFinite(yaw)) root.rotation.y = yaw;
      this.scene.add(root);

      const archScale = 0.72;
      const shrine = new THREE.Group();
      shrine.position.y = -4.2; // animates smoothly up out of sand
      root.add(shrine);

      // 1) BlenderKit Ancient Stone Portal + gilded Chrono-Rune Arch Trim
      const arch = cloneTemplate(A.arch);
      if (arch) {
        arch.scale.setScalar(archScale);
        // Sink pedestal slightly (-0.28m) so cross-stair footpads embed cleanly in sloped sand
        arch.position.y = -0.28;
        arch.traverse(m => {
          if (!m.isMesh || !m.material || !m.material.emissive) return;
          if (m.material.name === 'Rift_Chrono_Gold') m.material.emissive.setHex(0xdf912b);
          else if (m.material.name === 'circular structure') m.material.emissive.setHex(0x271644);
          else return;
          m.material.emissiveIntensity = 0.5;
        });
        shrine.add(arch);
      }

      const SG = getSharedGeos();
      // 2) Set a dial in the sand below the arch.
      const gMat = makeGlowDiscMat(0xffd56b);
      const sealGround = new THREE.Mesh(SG.plane1, gMat);
      sealGround.scale.set(8.5, 8.5, 1);
      sealGround.rotation.x = -Math.PI / 2;
      sealGround.position.y = 0.08;
      root.add(sealGround);

      // 3) Celestial Swirling Warp Core inside the 4 stone sanctum rings
      // Arch center height in Blender was Z ~ 3.38m -> scaled by 0.72 - 0.28 = 2.15m
      const coreH = 3.38 * archScale - 0.28;
      const vortexMatA = makeWarpVortexMat(0x3a148c, 0x5be3ff, 0xffd970);
      vortexMatA.uniforms.uArrival.value = 0;
      const vortexA = new THREE.Mesh(arch ? SG.gate : SG.circle1, vortexMatA);
      if (!arch) vortexA.scale.setScalar(1.44);
      vortexA.position.y = coreH;
      shrine.add(vortexA);

      // 4) Counter-rotating rings and orbiting quartz.
      const halo1 = cloneTemplate(A.ring, 0xffd86b, 1.5, 0.95);
      if (halo1) { halo1.scale.setScalar(0.54); halo1.position.y = coreH; halo1.rotation.x = Math.PI / 2; shrine.add(halo1); }
      const halo2 = cloneTemplate(A.ring, 0x8d63ff, 1.35, 0.9);
      if (halo2) { halo2.scale.setScalar(0.45); halo2.position.y = coreH; halo2.rotation.z = Math.PI / 2; shrine.add(halo2); }

      const shards = [];
      for (let i = 0; i < 6; i++) {
        const tpl = i % 2 === 0 ? A.shardA : A.shardB;
        const sm = cloneTemplate(tpl, i % 2 === 0 ? 0x7b4dff : 0xd49b35, 0.48);
        if (sm) {
          sm.scale.multiplyScalar(0.55);
          shrine.add(sm);
          shards.push({ mesh: sm, phase: (i / 6) * Math.PI * 2 });
        }
      }

      const shockMat = new THREE.MeshBasicMaterial({
        color: 0xffd56b, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const shock = new THREE.Mesh(SG.ring1, shockMat);
      shock.scale.setScalar(1.4);
      shock.rotation.x = -Math.PI / 2;
      shock.position.y = 0.14;
      root.add(shock);

      const sparks = makeSparkCloud(85, 3.6, 7.5, 0xffdf7a, 0x8aeaff, 0.26);
      root.add(sparks);

      let age = 0;
      S.portal = {
        group: root,
        update: (dt) => {
          age += dt;
          const riseK = Math.min(1, age / 0.62);
          const ease = 1 - Math.pow(1 - riseK, 3);
          shrine.position.y = -4.2 * (1 - ease);

          gMat.uniforms.uTime.value = S.time;
          gMat.uniforms.uAlpha.value = Math.min(1, age / 0.35);
          vortexMatA.uniforms.uTime.value = S.time;
          vortexMatA.uniforms.uAlpha.value = Math.min(1,age/.35);
          vortexMatA.uniforms.uArrival.value = age;

          if (halo1) halo1.rotation.z += dt * 0.85;
          if (halo2) { halo2.rotation.x += dt * 1.05; halo2.rotation.y += dt * 0.65; }

          for (let i = 0; i < shards.length; i++) {
            const sh = shards[i];
            const a = S.time * 0.75 + sh.phase;
            sh.mesh.position.set(Math.cos(a) * 3.1, coreH + 0.5 + Math.sin(S.time * 2.1 + sh.phase) * 0.42, Math.sin(a) * 3.1);
            sh.mesh.rotation.set(0.28, -a, 0.35 * Math.sin(a));
          }

          const sk = Math.min(1, age / 1.25);
          shock.scale.setScalar(0.7 + sk * 8.5);
          shockMat.opacity = (1 - sk) * 0.48;
          shock.visible = sk < 0.99;

          // Pull motes in front of the arch through the aperture. Reuse
          // the existing cloud and keep the centre clear for the player.
          const pos = sparks.geometry.attributes.position;
          const mouth = shrine.position.y + coreH;
          for (let i=0;i<pos.count;i++) {
            const f = (i*.618034 + age*(.36+.035*(i%7)))%1;
            const a = i*2.4 - f*2.3 + age*.5;
            const radius = .54+2.05*(1-f)*(1-f);
            const side = arch ? (i%4)*Math.PI*.5 : 0;
            const across = Math.cos(a)*radius, depth = (arch ? 1.78 : .08)+1.25*(1-f);
            pos.setXYZ(i,across*Math.cos(side)+depth*Math.sin(side),mouth+Math.sin(a)*radius,
              depth*Math.cos(side)-across*Math.sin(side));
          }
          pos.needsUpdate = true;
          sparks.material.opacity = ease*(.62+.3*Math.exp(-6*Math.abs(age-.65)));
        },
      };
      return root;
    },

    riftVfxPrewarm(collect) {
      const r = this.renderer, sc = this.scene, cam = this.camera;
      if (this._riftPrewarmed || !r || !r.compile || !sc || !cam) return;
      this._riftPrewarmed = true;
      try {
        const A = this._riftAssets || {};
        const SG = getSharedGeos();
        const stex = getSparkTex();
        const TEX_FIELDS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
        const initTex = (t) => {
          if (!t || !t.isTexture || !r.initTexture) return;
          const img = t.image;
          if (img && (img.width || img.videoWidth || img.data)) r.initTexture(t);
        };
        initTex(stex);
        initTex(A.crackAlb);
        initTex(A.crackEmis);

        const keepers = this._riftKeepers = [];
        const tmp = new THREE.Scene();
        tmp.fog = sc.fog; tmp.environment = sc.environment || null;
        sc.traverseVisible((o) => {
          if (!o.isLight || o.parent === tmp) return;
          const L = o.isDirectionalLight ? new THREE.DirectionalLight() : o.isPointLight ? new THREE.PointLight() : o.isSpotLight ? new THREE.SpotLight()
            : o.isHemisphereLight ? new THREE.HemisphereLight() : o.isAmbientLight ? new THREE.AmbientLight() : o.isLightProbe ? new THREE.LightProbe() : null;
          if (L) { L.castShadow = !!o.castShadow; L.layers.mask = o.layers.mask; tmp.add(L); }
        });

        const addKeeperMesh = (geom, mat) => {
          const m = new THREE.Mesh(geom, mat);
          m.frustumCulled = false;
          tmp.add(m);
          keepers.push(mat);
        };
        addKeeperMesh(SG.plane1, shoreSplit());
        addKeeperMesh(SG.plane1, makeTearVoidMat());
        addKeeperMesh(SG.plane1, makeTearPlasmaMat());
        addKeeperMesh(SG.plane1, makeCrackGroundMat(A.crackAlb, A.crackEmis));
        addKeeperMesh(SG.circle1, makeWarpVortexMat());
        const mend = this._potionMend ||= makePotionMend();
        addKeeperMesh(mend.geometry, mend.material);
        addKeeperMesh(SG.plane1, makeGlowDiscMat());
        addKeeperMesh(SG.ring1, new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));

        const spGeo = new THREE.BufferGeometry();
        spGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
        spGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1]), 3));
        const spMat = new THREE.PointsMaterial({ size: 0.25, map: stex, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const spPts = new THREE.Points(spGeo, spMat); spPts.frustumCulled = false;
        tmp.add(spPts);
        keepers.push(spGeo, spMat);

        const lnGeo = new THREE.BufferGeometry();
        lnGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
        const lnMat = new THREE.LineBasicMaterial({ color: 0xd79eff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        const lnObj = new THREE.Line(lnGeo, lnMat); lnObj.frustumCulled = false;
        tmp.add(lnObj);
        keepers.push(lnGeo, lnMat);

        [[A.arch, undefined, undefined], [A.shardA, 0xa64dff, 0.45], [A.ring, 0xffd86b, 1.3]].forEach(([tpl, hex, ei]) => {
          const c = cloneTemplate(tpl, hex, ei);
          if (!c) return;
          c.traverse((ch) => {
            if (!ch.isMesh || !ch.material) return;
            const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
            mats.forEach((mt) => { TEX_FIELDS.forEach((k) => initTex(mt[k])); keepers.push(mt); });
          });
          tmp.add(c);
        });

        if (collect) { collect(tmp); return; }
        const tm0 = r.toneMapping;
        r.toneMapping = (this.composer && this.fxOn) ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        try { r.compile(tmp, cam); } finally { r.toneMapping = tm0; }
      } catch (e) { /* compiles lazily if skipped */ }
    },

    riftVfxTick(dt) {
      const S = this._riftState;
      if (!S) return;
      const step = Math.min(0.1, dt || 0.016);
      S.time += step;
      const geoms = this._riftAssets && this._riftAssets.templateGeoms;
      for (let i = S.items.length - 1; i >= 0; i--) {
        const it = S.items[i];
        if (it.update(step)) {
          if (it.group.parent) it.group.parent.remove(it.group);
          disposeNode(it.group, geoms);
          S.items.splice(i, 1);
        }
      }
      if (S.beacon) {
        if (!S.beacon.group.parent) { disposeNode(S.beacon.group, geoms); S.beacon = null; }
        else S.beacon.update(step);
      }
      if (S.portal) {
        if (!S.portal.group.parent) { disposeNode(S.portal.group, geoms); S.portal = null; }
        else S.portal.update(step);
      }
    },
  });

  // QA helper for deterministic live browser visual verification
  window.crVfxPreview = function (which, opts) {
    const g = window.game;
    if (!g || !g.player) return { ok: false, reason: 'no game' };
    const p = g.player;
    const dist = which === 'portal' ? 9.5 : 5.2;
    const fwdX = Math.sin(p.yaw || 0), fwdZ = Math.cos(p.yaw || 0);
    const x = p.pos.x + fwdX * dist, z = p.pos.z + fwdZ * dist;
    const y = g._riftGroundY(x, z, p.pos.y);
    const pos = new THREE.Vector3(x, y, z);
    if (which === 'clear') { g.riftVfxClear(); return { ok: true, cleared: true }; }
    if (which === 'crack') { g.spawnRiftCrack(pos, Object.assign({ scale: 1.25, elite: true, dur: 25 }, opts)); return { ok: true, which, x, y, z }; }
    if (which === 'beacon') { g.createLyraBeacon(pos); return { ok: true, which, x, y, z }; }
    if (which === 'arrival') { g.playLyraArrivalRift(pos); return { ok: true, which, x, y, z }; }
    if (which === 'portal') {
      const grp = g.spawnTownWarpPortal(pos, p.yaw);
      // Fast-forward portal emergence for crisp QA capture
      for (let i = 0; i < 60; i++) g.riftVfxTick(0.02);
      return { ok: true, which, x, y, z, children: grp ? grp.children.length : 0 };
    }
    return { ok: false, reason: 'unknown mode' };
  };
})();
