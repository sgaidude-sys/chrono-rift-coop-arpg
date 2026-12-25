// III. The Sunken Crypt. Gronk's last words, an empty tomb, and the name inside it.
(function(){
  'use strict';
  const C=window.CR_CINE;
  if(!C)return;
  const T=THREE,{V3:v,makeActor,canvasTex,softDot,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,fingers,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const END=40,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t));
  // The heroines' sculpted hands rest with a straight index finger. Even the row out
  // for an open palm: degrees of curl, index to little finger, then thumb.
  const HAND=[15,3,-6,-15,0];
  const LINES=[
    {t:3.45,key:'gronk',text:'We kept the tomb sealed for you. Every time she remembers, the world starts over.'},
    {t:18,key:'echo',text:'If you can hear me… you got out.'},
    {t:23.25,key:'name',text:'That’s my voice.'},
    {t:30.4,file:'../../../assets/audio/voice/arc_catacombs.mp3',text:'That tomb was empty. I know why now. Seraph was my name.'}
  ];
  const RIM=.92, BED=.40, WATER=-.13;
  // 1 while a face carries the shot.
  // Lights change on the cut itself. A ramp would show in the outgoing shot.
  const during=(a,b,t)=>t>=a&&t<b?1:0;
  const onHero=t=>during(10.6,13.9,t)+during(20.6,22.9,t);
  const onLyra=t=>during(22.9,26.8,t)+during(33.9,36.9,t);
  const look=t=>[1,.26+.10*(onHero(t)+onLyra(t)),.95,.72];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_lady_seraph.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.56*s(0,.9,t)*(1-s(END-2.2,END,t));
        for(const l of LINES){
          const d=files[l.file||l.key+'.mp3']?.duration||3.2;
          u*=1-.58*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);
        }
        g.linearRampToValueAtTime(u,at(t));
      }
      g.linearRampToValueAtTime(0,at(END));
    }
    const water=src(noiseBuffer(ctx,7),0,.03,{loop:true,stopAt:END});
    if(water)water.g.gain.linearRampToValueAtTime(.004,at(END-.2));
    const step=thudBuffer(ctx),drop=clinkBuffer(ctx),bell=bellBuffer(ctx,false);
    const cue=(b,t,g,rate,wet=1.1)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    cue(bell,.32,.39,.73);
    [.9,1.7,2.5,3.3,4.1,4.9].forEach((t,i)=>cue(step,t,i%2?.09:.12,i%2?1.8:1.55,.6));
    [2.1,6.35,9.2,12.4,15.1,16.4,21.9,27.1,33.1,37.4].forEach((t,i)=>cue(drop,t,.035+.012*(i%3),2.1+.23*(i%4),1.6));
    cue(step,13.4,.16,.8);cue(bell,17.3,.24,1.87);
    cue(bell,26.9,.33,1);cue(drop,28.1,.2,.8);cue(drop,36.95,.2,.7);cue(bell,37.2,.2,.6);
  }

  const NOISE=`
    float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){return n3(p)*.52+n3(p*2.13+7.1)*.27+n3(p*4.37+3.3)*.14+n3(p*9.1)*.07;}
`;
  const FAST=`uniform highp sampler2D grain;
    float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      vec2 g=texture2D(grain,(i.xy+vec2(37.,239.)*i.z+f.xy+.5)/256.).rg;return mix(g.x,g.y,f.z);}
    float fbm(vec3 p){return n3(p)*.52+n3(p*2.13+7.1)*.27+n3(p*4.37+3.3)*.14+n3(p*9.1)*.07;}
`;
  const WORLD=`
    vec4 wp4=vec4(transformed,1.);vec3 wn3=normal;
    #ifdef USE_INSTANCING
      wp4=instanceMatrix*wp4;wn3=mat3(instanceMatrix)*(wn3/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
    #endif
    vWp=(modelMatrix*wp4).xyz;vWn=normalize(mat3(modelMatrix)*wn3);`;
  // One stone for the whole crypt, in world space: coursed blocks, photographed
  // grain, tide marks, algae and the moving light the water throws back.
  // Value noise from one filtered fetch: green repeats red one depth slice on.
  // The stone fills the frame, so eight hashes per octave cost too much there.
  function grainTex(S){
    if(S.grain)return S.grain;
    const n=256,a=new Uint8Array(n*n*4),q=new Uint8Array(n*n);let h=20261;
    for(let i=0;i<n*n;i++){h=Math.imul(h^h>>>15,0x2c1b3c6d)+0x9e3779b9|0;q[i]=h>>>13;}
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;a[i*4]=q[i];a[i*4+1]=q[(y+239&255)*n+(x+37&255)];a[i*4+3]=255;}
    const x=S.grain=new T.DataTexture(a,n,n,T.RGBAFormat);
    x.wrapS=x.wrapT=T.RepeatWrapping;x.magFilter=x.minFilter=T.LinearFilter;x.needsUpdate=true;S.disp.push(x);
    return x;
  }
  function stoneMat(S,photo,color,opt={}){
    const m=new T.MeshStandardMaterial({color,roughness:.86,metalness:0});
    m.extensions={derivatives:true};
    m.defines={...m.defines};
    if(opt.blocks)m.defines.BLOCKS=opt.blocks;
    if(opt.dry)m.defines.DRY=1;
    if(opt.clean)m.defines.CLEAN=1;
    m.onBeforeCompile=q=>{
      q.uniforms.photo={value:photo};q.uniforms.grain={value:grainTex(S)};q.uniforms.clock=S.clock;q.uniforms.gleam=S.gleam;
      q.vertexShader='varying vec3 vWp,vWn;\n'+q.vertexShader.replace('#include <project_vertex>',WORLD+'\n#include <project_vertex>');
      q.fragmentShader='varying vec3 vWp,vWn;uniform sampler2D photo;uniform float clock,gleam;float sH,sWet;\n'+FAST+q.fragmentShader
        .replace('#include <map_fragment>',`
          vec3 aw=abs(vWn);aw/=aw.x+aw.y+aw.z;aw=pow(aw,vec3(4.));aw/=aw.x+aw.y+aw.z;
          vec3 ph=texture2D(photo,vWp.zy*.43).rgb*aw.x+texture2D(photo,vWp.xz*.43).rgb*aw.y+texture2D(photo,vWp.xy*.43).rgb*aw.z;
          float lum=dot(ph,vec3(.33)),big=fbm(vWp*.9),fine=fbm(vWp*6.3);
          float tone=.62+.55*big+.9*(lum-.35);
          sH=lum*.55+fine*.5;
          #ifdef BLOCKS
            vec2 bp=aw.y>.5?vWp.xz*vec2(1.,1.):(aw.x>aw.z?vec2(vWp.z,vWp.y):vec2(vWp.x,vWp.y));
            bp+=.014*vec2(n3(vWp*5.),n3(vWp*5.+9.));
            float ch=aw.y>.5?.78:.40,cw=aw.y>.5?.78:.86;
            float row=floor(bp.y/ch);bp.x+=cw*(.5*mod(row,2.)+.21*sin(row*12.9));
            vec2 cell=vec2(floor(bp.x/cw),row),e=vec2(fract(bp.x/cw)*cw,fract(bp.y/ch)*ch);
            float id=h3(vec3(cell,3.7)),edge=min(min(e.x,cw-e.x),min(e.y,ch-e.y));
            edge-=.012*fine;
            float joint=smoothstep(.002,.026,edge);
            tone*=mix(.30,1.,joint)*(.74+.48*id);
            sH+=joint*.55+.16*id;
          #endif
          float tide=.26*big+.05*fine;
          #ifdef DRY
            sWet=0.;
          #else
            sWet=(1.-smoothstep(.02,.62,vWp.y-tide+.08))*.9;
            sWet=max(sWet,smoothstep(.58,.80,fbm(vec3(vWp.xz*1.7,vWp.y*.16)))*.55*(1.-aw.y));
          #endif
          diffuseColor.rgb*=tone*mix(vec3(1.),vec3(.40,.46,.47),sWet);
          #ifndef CLEAN
          float alga=smoothstep(.50,.78,fbm(vWp*2.1+11.))*(1.-smoothstep(.1,1.5,vWp.y))*(.35+.65*aw.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.055,.032)*(1.+fine),alga*.75);
          #endif
          `)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness-.10*lum,.24,sWet);')
        .replace('#include <normal_fragment_maps>',`
          vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
          float dt=dot(sx,r1);
          float near=1.-smoothstep(5.,15.,length(vViewPosition));
          vec2 dh=clamp(vec2(dFdx(sH),dFdy(sH)),-.35,.35)*.017*near;
          normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));`)
        .replace('#include <emissivemap_fragment>',`
          vec2 cq=vWp.xz*4.1+vWp.y*vec2(2.3,3.1);float ca=0.;
          for(int i=0;i<2;i++){float f=float(i);cq+=.55*vec2(sin(cq.y*1.7+clock*(.7+f*.3)+f*2.),cos(cq.x*1.5-clock*(.6+f*.2)));
            ca+=pow(1.-abs(sin(cq.x+cq.y*.6+f)*cos(cq.y-f)),9.);}
          float reachW=(1.-smoothstep(-.1,1.7,vWp.y))*(1.-.75*aw.y)*.42;
          #ifdef DRY
            reachW=0.;
          #endif
          totalEmissiveRadiance+=diffuseColor.rgb*ca*reachW*(vec3(.10,.34,.42)+gleam*vec3(.7,.42,.16))*1.5;`);
    };
    return m;
  }

  // Everything still is instanced: one draw for each shape and stone.
  function kit(root){
    const sets=new Map(),q=new T.Object3D();
    return {
      put(g,m,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
        let a=sets.get(m);if(!a)sets.set(m,a=new Map());
        let b=a.get(g);if(!b)a.set(g,b=[]);
        q.position.set(x,y,z);q.scale.set(w,h,d);q.rotation.set(rx,ry,rz,'YXZ');q.updateMatrix();b.push(q.matrix.clone());
      },
      done(cast){
        sets.forEach((a,m)=>a.forEach((list,g)=>{
          const o=new T.InstancedMesh(g,m,list.length);list.forEach((x,i)=>o.setMatrixAt(i,x));
          o.frustumCulled=false;o.receiveShadow=!m.isShaderMaterial;o.castShadow=cast.has(g);root.add(o);
        }));
      }
    };
  }

  // Lyra, projected by the tomb: her own colours, thinning to light at the edges.
  function projection(S){
    const u=S.presence={value:0},seen=new Set();
    S.lyra.root.traverse(o=>{if(!o.isMesh)return;o.castShadow=false;
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;seen.add(m);
        m.color.multiply(new T.Color(1.62,1.46,1.22));
        m.onBeforeCompile=q=>{
          q.uniforms.presence=u;q.uniforms.clock=S.clock;
          q.vertexShader='varying vec3 vWp;\n'+q.vertexShader.replace('#include <project_vertex>','vWp=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
          q.fragmentShader='varying vec3 vWp;uniform float presence,clock;\n'+NOISE+q.fragmentShader.replace('#include <tonemapping_fragment>',`
            float body=presence*1.25-.30*(1.-smoothstep(.15,1.25,vWp.y))*(1.-.35*presence);
            float gr=n3(vWp*17.+vec3(0.,-clock*.35,0.))*.72+n3(vWp*47.)*.28;
            float cut=body-gr;
            if(cut<0.)discard;
            float rim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.6);
            float g=dot(gl_FragColor.rgb,vec3(.3,.59,.11));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(g)*vec3(.78,1.04,1.02),.16);
            gl_FragColor.rgb+=vec3(.20,.86,.80)*(rim*.34+.012);
            gl_FragColor.rgb+=vec3(.42,1.25,1.1)*(1.-smoothstep(0.,.10,cut))*step(.001,1.-smoothstep(.97,1.,presence));
            #include <tonemapping_fragment>`);
        };
        m.customProgramCacheKey=()=>'crypt-projection';
      }});
  }

  function waterMesh(S){
    const U={clock:S.clock,gleam:S.gleam,mirror:{value:null},ready:{value:0},matrix:{value:new T.Matrix4()},
      mist:{value:S.scene.fog.color},thick:{value:S.scene.fog.density}};
    const m=new T.ShaderMaterial({uniforms:U,
      vertexShader:`varying vec3 p;varying vec4 c;uniform mat4 matrix;
        void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;c=matrix*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`varying vec3 p;varying vec4 c;uniform float clock,ready,gleam,thick;uniform sampler2D mirror;uniform vec3 mist;${NOISE}
        float sf(vec2 q){return n3(vec3(q*1.5+clock*.05,clock*.16))*.6+n3(vec3(q*4.6-clock*.08,clock*.27))*.27+n3(vec3(q*12.,clock*.4))*.09;}
        void main(){
          float d=distance(cameraPosition,p),e=.02+.004*d,a=sf(p.xz);
          vec2 g=vec2(a-sf(p.xz+vec2(e,0.)),a-sf(p.xz+vec2(0.,e)))/e;
          float r=length(p.xz*vec2(1.,.8))-3.2;
          g+=normalize(p.xz)*.10*sin(r*9.-clock*2.)*exp(-abs(r)*1.1);
          vec3 N=normalize(vec3(g.x*.10,1.,g.y*.10)),V=normalize(cameraPosition-p);
          float F=.035+.965*pow(1.-max(dot(N,V),0.),4.2);
          vec3 R=reflect(-V,N);
          vec3 fake=mix(vec3(.010,.026,.034),vec3(.05,.13,.17),smoothstep(.2,.95,R.y))+vec3(.9,.42,.12)*pow(n3(vec3(R.xz*7.,2.)),6.)*.5;
          vec2 uv=c.xy/c.w+g*.021/(1.+d*.10);
          vec3 refl=mix(fake,texture2D(mirror,clamp(uv,.002,.998)).rgb,ready);
          vec3 col=mix(vec3(.0035,.013,.016)+gleam*vec3(.012,.008,.002),refl*vec3(.86,.97,1.),clamp(F*1.35+.05,0.,1.));
          float fg=1.-exp(-thick*thick*d*d);
          gl_FragColor=vec4(mix(col,mist,fg*(1.-.6*ready)),1.);
        }`});
    const o=new T.Mesh(new T.PlaneGeometry(60,60),m);o.rotation.x=-Math.PI/2;o.position.y=WATER;
    if(phone||!S.renderer.capabilities.isWebGL2)return o;
    // Planar mirror at reduced size. Same encoding as the lens target, so it
    // reuses every program already linked for the film.
    const target=new T.WebGLRenderTarget(16,16,{encoding:T.sRGBEncoding});S.disp.push(target);
    const cam=new T.PerspectiveCamera(),dir=v(),aim=v(),plane=new T.Plane(),clip=new T.Vector4(),far=new T.Vector4(),size=new T.Vector2();
    let busy=false;
    o.onBeforeRender=(renderer,scene,camera)=>{
      if(busy||scene!==S.scene||camera!==S.camera)return;
      busy=true;
      renderer.getDrawingBufferSize(size);
      const w=Math.max(16,Math.min(960,size.x>>1)),h=Math.max(16,Math.round(w*size.y/size.x));
      if(target.width!==w||target.height!==h)target.setSize(w,h);
      cam.position.copy(camera.position);cam.position.y=2*WATER-cam.position.y;
      camera.getWorldDirection(dir);aim.copy(camera.position).add(dir);aim.y=2*WATER-aim.y;
      cam.up.set(0,1,0).applyQuaternion(camera.quaternion);cam.up.y*=-1;
      cam.lookAt(aim);cam.near=camera.near;cam.far=camera.far;
      cam.updateMatrixWorld();cam.projectionMatrix.copy(camera.projectionMatrix);
      U.matrix.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // Clip at the surface.
      plane.setFromNormalAndCoplanarPoint(dir.set(0,1,0),aim.set(0,WATER+.004,0)).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
      const pm=cam.projectionMatrix,E=pm.elements;
      far.set((Math.sign(clip.x)+E[8])/E[0],(Math.sign(clip.y)+E[9])/E[5],-1,(1+E[10])/E[14]);
      clip.multiplyScalar(2/clip.dot(far));
      E[2]=clip.x;E[6]=clip.y;E[10]=clip.z+1;E[14]=clip.w;
      const was=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
      o.visible=false;renderer.shadowMap.autoUpdate=false;U.mirror.value=null;
      renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,cam);
      renderer.setRenderTarget(was);renderer.shadowMap.autoUpdate=auto;o.visible=true;
      U.mirror.value=target.texture;U.ready.value=1;busy=false;
    };
    return o;
  }

  function letters(){
    const make=paint=>{const t=canvasTex(2048,820,paint);t.anisotropy=8;return t;};
    const inscription=(g,fill)=>{
      g.textAlign='center';g.fillStyle=fill;g.strokeStyle=fill;
      g.font='600 168px Cinzel, Georgia, serif';g.fillText('LADY SERAPH',1130,410,1360);
      g.lineWidth=5;
      for(const d of [-1,1]){g.beginPath();g.moveTo(1130+d*110,486);g.lineTo(1130+d*640,486);g.stroke();}
      g.beginPath();g.moveTo(1040,486);g.lineTo(1130,460);g.lineTo(1220,486);g.lineTo(1130,512);g.closePath();g.stroke();
      g.font='600 76px Cinzel, Georgia, serif';g.fillText('ANCHOR OF ASHENVALE',1130,608,1240);
    };
    const glow=make(g=>{
      g.fillStyle='#000';g.fillRect(0,0,2048,820);
      g.filter='blur(16px)';inscription(g,'#00f');g.filter='none';
      g.globalCompositeOperation='lighter';inscription(g,'#f00');
    });
    // What sixty years of dust leaves when nobody has ever lain here:
    // an unbroken sheet, the carving only a shadow beneath it.
    const bed=make(g=>{
      g.fillStyle='#4a4d50';g.fillRect(0,0,2048,820);
      for(let i=0;i<5200;i++){
        const a=rnd();g.fillStyle=`rgba(${a>.5?'158,156,146':'26,28,34'},${.03+.10*rnd()})`;
        g.beginPath();g.ellipse(rnd()*2048,rnd()*820,3+rnd()*rnd()*70,2+rnd()*22,rnd()*3,0,7);g.fill();
      }
      g.save();g.translate(0,3);inscription(g,'rgba(190,186,170,.07)');g.restore();
      inscription(g,'rgba(12,13,18,.13)');
      g.strokeStyle='rgba(10,10,14,.8)';g.lineWidth=5;
      for(let i=0;i<5;i++){let x=rnd()*2048,y=rnd()<.5?0:820;g.beginPath();g.moveTo(x,y);
        for(let k=0;k<9;k++){x+=(rnd()-.5)*110;y+=(y<410?1:-1)*rnd()*44;g.lineTo(x,y);}g.lineWidth=1+3*rnd();g.stroke();}
      const e=g.createLinearGradient(0,0,0,820);e.addColorStop(0,'rgba(0,0,0,.75)');e.addColorStop(.16,'rgba(0,0,0,0)');e.addColorStop(.84,'rgba(0,0,0,0)');e.addColorStop(1,'rgba(0,0,0,.75)');
      g.fillStyle=e;g.fillRect(0,0,2048,820);
    });
    bed.encoding=T.sRGBEncoding;
    return {glow,bed};
  }

  function build(S,{maps,malG}){
    const {scene,champ:H,lyra:L}=S;
    S.clock={value:0};S.gleam={value:0};
    S.blade.visible=S.glint.visible=false;S.sky.mesh.visible=false;S.ash.pts.visible=false;
    scene.background=new T.Color(0x01050a);
    scene.fog.color.setHex(0x06141b);scene.fog.density=.066;
    maps.slate.repeat.set(1,1);
    const rock=stoneMat(S,maps.slate,0x7b828a,{blocks:1}),plain=stoneMat(S,maps.slate,0x868b8d),
      tomb=stoneMat(S,maps.slate,0x86837b,{dry:1}),dark=stoneMat(S,maps.slate,0x5c636b,{blocks:1});
    const brass=new T.MeshStandardMaterial({color:0xb98a45,metalness:.72,roughness:.36,emissive:0x140b02});
    const K=kit(scene),box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,24),cone=new T.CylinderGeometry(.8,1,1,24),
      oct=new T.CylinderGeometry(1,1.03,1,8);
    const chunk=new T.IcosahedronGeometry(1,1);{
      const p=chunk.attributes.position;
      for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i),k=.78+.4*Math.abs(Math.sin(a.x*5.1+a.y*3.7)*Math.cos(a.z*4.3+a.x*2.2));p.setXYZ(i,a.x*k,a.y*k*.8,a.z*k);}
      chunk.computeVertexNormals();
    }
    // Dais, its drowned steps, and the causeway the champion walks in on.
    K.put(oct,plain,0,-.25,0,3.25,.50,3.25,0,Math.PI/8);
    K.put(oct,rock,0,-.42,0,3.75,.5,3.75,0,Math.PI/8);
    for(let i=0;i<9;i++)K.put(box,plain,.05*Math.sin(i*4.1),-.27+.008*Math.sin(i*7),3.42+i*.94,1.95,.5,.90,0,.02*Math.sin(i*5),.008*Math.sin(i*3));
    for(const r of [2.05,2.17,2.86]){
      const o=new T.Mesh(new T.TorusGeometry(r,.011,5,96),brass);o.rotation.x=-Math.PI/2;o.position.y=.003;scene.add(o);
    }
    for(let i=0;i<24;i++){const a=i*tau/24;K.put(box,brass,2.51*Math.cos(a),.002,2.51*Math.sin(a),i%2?.34:.58,.006,.014,0,-a);}
    // Nave: clustered piers, wide arches, a vault that has come down over the tomb.
    const arch=new T.TorusGeometry(1,.055,8,40,Math.PI),R=4.15;
    const zs=[-7.2,-3.6,0,3.6,7.2,10.8];
    for(const sx of [-1,1])zs.forEach((z,i)=>{
      const x=sx*R,stub=sx<0&&i===3,h=stub?1.75:4.1;
      K.put(oct,plain,x,.02,z,.82,.5,.82,0,Math.PI/8);K.put(tube,plain,x,.34,z,.66,.16,.66);
      K.put(tube,rock,x,h/2+.2,z,.43,h,.43);
      for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]])K.put(tube,plain,x+.36*a,h/2+.2,z+.36*b,.13,h-(stub?.3*(a+b+2):0),.13);
      if(stub){for(let k=0;k<5;k++)K.put(chunk,rock,x+(rnd()-.5)*.5,h+.2+.1*rnd(),z+(rnd()-.5)*.5,.28,.3*rnd()+.12,.26,rnd(),rnd()*6,rnd());return;}
      for(const [y,r,e] of [[h+.24,.60,.09],[h+.40,.74,.20],[h+.58,.86,.14]])K.put(oct,plain,x,y,z,r,e,r,0,Math.PI/8);
      // arcade
      if(i<zs.length-1)K.put(arch,plain,x,h+.55,z+1.8,1.62,1.75,6,0,Math.PI/2);
      K.put(box,rock,x,h+3.1,z+1.8,.62,1.9,3.6);
    });
    zs.forEach((z,i)=>{if(i===2||i===3)return;
      K.put(arch,plain,0,4.55,z,R-.15,2.9,7);
      for(const d of [-1,1])for(let k=0;k<7;k++){const a=k/7*Math.PI/2+.08;K.put(box,dark,d*(R-.05)*Math.cos(a),4.7+3.02*Math.sin(a),z+1.8,.95,.26,3.7,0,0,d*(a-Math.PI/2)*.9);}
    });
    // The hole in the vault: ragged stone against the night, roots reaching in.
    for(let i=0;i<30;i++){const a=i*tau/30,r=3.1+.5*Math.sin(i*5.3);K.put(chunk,dark,r*Math.cos(a),7.1+.35*Math.sin(i*3.1),r*Math.sin(a)*.9,.75,.42,.7,rnd(),a,rnd());}
    for(const d of [-1,1])K.put(box,dark,d*7.3,3.4,1.5,.5,8,22);
    K.put(box,dark,0,3.6,-9.3,16,8.4,.5);
    for(const d of [-1,1])K.put(box,dark,d*4.6,3.6,12.6,6.6,8.4,.5);K.put(box,dark,0,6.1,12.6,3.2,3.6,.5);
    K.put(arch,plain,0,3.1,12.3,1.32,1.32,4);
    // Burial niches along both aisles.
    const pit=new T.MeshBasicMaterial({color:0x03070b});
    for(const d of [-1,1])for(let j=0;j<6;j++)for(let k=0;k<2;k++){
      const z=-7.4+j*3.05,y=.85+k*1.35;
      K.put(box,plain,d*7.0,y-.42,z,.34,.12,2.1);K.put(box,plain,d*7.0,y+.5,z,.34,.14,2.1);
      for(const e of [-1,1])K.put(box,plain,d*7.0,y,z+e*1.02,.34,.9,.13);
      K.put(box,pit,d*7.045,y+.03,z,.02,.86,1.96);
      K.put(tube,tomb,d*6.93,y-.24,z,.17,1.05,.13,Math.PI/2,0,0);K.put(chunk,tomb,d*6.92,y-.24,z+.66,.12,.13,.15);
    }
    // Rubble that fell with the roof, half drowned.
    for(let i=0;i<(phone?46:90);i++){
      const a=rnd()*tau,r=3.9+rnd()*3.1,k=.06+.34*rnd()**2.4,x=Math.cos(a)*r,z=Math.sin(a)*r*1.25;
      if(z>2.6&&(Math.abs(x)<1.5||x>0&&x<4.2))continue;
      K.put(chunk,i%3?rock:plain,x,WATER+k*.25,z,k*1.4,k,k*1.1,rnd()*.5,rnd()*6,rnd()*.5);
    }
    for(let i=0;i<26;i++){const a=rnd()*tau,r=1.75+rnd()*1.3,k=.02+.05*rnd();K.put(chunk,plain,Math.cos(a)*r,k*.4,Math.sin(a)*r,k*1.3,k,k,rnd(),rnd()*6);}

    // The tomb. Open, moulded, and with nobody in it.
    const plinth=[[2.75,.13,1.52,.065],[2.6,.10,1.38,.18]];
    for(const [w,h,d,y] of plinth)K.put(box,tomb,0,y,0,w,h,d);
    for(const d of [-1,1]){
      K.put(box,tomb,0,.55,d*.545,2.36,.66,.11);K.put(box,tomb,d*1.13,.55,0,.11,.66,.99);
      K.put(box,tomb,0,RIM-.045,d*.555,2.52,.09,.165);K.put(box,tomb,d*1.17,RIM-.045,0,.18,.09,1.12);
      K.put(box,tomb,0,.27,d*.555,2.46,.08,.15);
      for(let i=0;i<7;i++){const x=(i-3)*.345;K.put(tube,tomb,x-.17,.55,d*.61,.022,.46,.022);
        if(i<6||1)K.put(arch,tomb,x,.655,d*.602,.135,.13,.30);}
      K.put(tube,tomb,3.5*.345-.17,.55,d*.61,.022,.46,.022);
      for(const e of [-1,1])K.put(cone,tomb,e*1.19,.56,d*.60,.085,.66,.085);
    }
    // Its lid, thrown off and broken against the head of the dais.
    K.put(box,tomb,-1.86,.40,-.35,.13,1.05,1.12,0,.10,.42);K.put(box,tomb,-1.62,.09,.72,.62,.12,.78,0,.5,.06);
    K.put(chunk,tomb,-1.55,.08,1.18,.14,.10,.12);K.put(chunk,tomb,-1.95,.06,1.02,.09,.07,.1);

    // The guardian over the tomb. Time has taken her face and left the wings.
    const plume=new T.SphereGeometry(1,10,8);plume.scale(.5,1,.16);plume.translate(0,-.8,0);
    const SZ=-4.35,SY=.55;
    K.put(oct,plain,0,.1,SZ,1.45,.9,1.2,0,Math.PI/8);K.put(oct,tomb,0,SY+.06,SZ,1.12,.14,.95,0,Math.PI/8);
    for(const d of [-1,1])for(let row=0;row<4;row++)for(let i=0;i<13;i++){
      const u=i/12,a=d*(.26+1.72*u-.10*row),len=(1.36-.30*row)*(.62+.62*Math.sin(Math.PI*(.22+.66*u)));
      const px=d*(.20+1.42*Math.pow(u,.8)),py=SY+2.60+1.10*Math.sin(u*2.0)-.02*row;
      K.put(plume,tomb,px,py,SZ-.18+.075*row-.10*u,.25,len*.78,.42,-.06,0,a*.92);
    }
    for(const d of [-1,1])for(let i=0;i<7;i++){const u=i/6;K.put(chunk,tomb,d*(.18+1.44*Math.pow(u,.8)),SY+2.62+1.10*Math.sin(u*2),SZ-.08-.1*u,.17-.05*u,.13,.12,0,0,d*(.8-u));}
    const robe=new T.LatheGeometry([[.50,0],[.47,.25],[.36,.9],[.29,1.45],[.265,1.75],[.31,2.05],[.34,2.35],[.27,2.55],[.12,2.66],[.105,2.78]].map(p=>new T.Vector2(...p)),72);{
      const p=robe.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+(1-s(1.5,2.2,y))*(.075*Math.sin(a*13+y*1.1)+.04*Math.sin(a*29-y*2));p.setXYZ(i,x*k,y,z*k*.78);}
      robe.computeVertexNormals();
    }
    K.put(robe,tomb,0,SY+.12,SZ);
    K.put(chunk,tomb,0,SY+3.02,SZ+.02,.19,.29,.21,.12,.4,0);
    for(const d of [-1,1]){K.put(cone,tomb,d*.33,SY+2.15,SZ+.13,.085,.62,.085,-.42,0,d*-.18);K.put(cone,tomb,d*.19,SY+1.86,SZ+.39,.066,.52,.066,-1.35,d*-.62,0);}
    const halo=new T.Mesh(new T.TorusGeometry(.46,.022,8,60),brass);halo.position.set(0,SY+3.04,SZ-.12);scene.add(halo);
    for(let i=0;i<14;i++){const a=i*tau/14;K.put(box,brass,.55*Math.cos(a),SY+3.04+.55*Math.sin(a),SZ-.12,i%2?.09:.17,.013,.013,0,0,a);}

    // Candles: hundreds of years of vigil on every ledge.
    const wax=new T.MeshStandardMaterial({color:0xd8bf98,roughness:.62});
    wax.onBeforeCompile=q=>{
      q.vertexShader='varying float vUp;\n'+q.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvUp=position.y+.5;');
      q.fragmentShader='varying float vUp;\n'+q.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(1.,.42,.12)*(pow(vUp,5.)*.85+.05*vUp);');
    };
    const stick=new T.CylinderGeometry(.84,1,1,14,6);{
      const p=stick.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+.13*Math.max(0,Math.sin(a*3+y*2))*(1-Math.abs(y))+.2*(1-s(-.5,-.3,y));p.setXYZ(i,x*k,y,z*k);}
      stick.computeVertexNormals();
    }
    const flame=new T.ShaderMaterial({uniforms:{clock:S.clock,life:S.life={value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`varying vec2 u;varying float ph;
        void main(){u=uv;vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);ph=instanceMatrix[3].x*9.+instanceMatrix[3].z*13.;
          float k=length(instanceMatrix[0].xyz);c.xy+=vec2(position.x*.9,position.y+.34)*k;gl_Position=projectionMatrix*c;}`,
      fragmentShader:`varying vec2 u;varying float ph;uniform float clock,life;
        void main(){float y=u.y,lean=.10*sin(clock*2.1+ph)*y+.05*sin(clock*7.3+ph*2.)*y*y;
          float on=clamp(life*1.6-fract(ph*.37)*.6,0.,1.);y/=.55+.45*on;
          float x=(u.x-.5+lean)*2.,w=.42*pow(clamp(y,0.,1.),.45)*pow(clamp(1.-y,0.,1.),.72)*1.65;
          float body=1.-smoothstep(w*.35,w+.02,abs(x));
          vec3 c=mix(vec3(1.,.34,.05),vec3(1.,.86,.52),body*body*smoothstep(.02,.35,y));
          c=mix(vec3(.12,.25,.8),c,smoothstep(.0,.20,y));
          gl_FragColor=vec4(c*1.25,body*on*(.92+.08*sin(clock*11.+ph)));}`});
    const card=new T.PlaneGeometry(1,1),lights=[];
    const candle=(x,y,z,h=.08+.22*rnd(),r=.018+.014*rnd())=>{
      K.put(stick,wax,x,y+h/2,z,r,h,r,0,rnd()*6);K.put(card,flame,x,y+h,z,.085,.085,.085);lights.push(x,y+h+.05,z);
    };
    const cluster=(x,y,z,n,r)=>{for(let i=0;i<n;i++){const a=i*2.4,k=r*Math.sqrt((i+.3)/n);candle(x+Math.cos(a)*k,y,z+Math.sin(a)*k*.8);}};
    const few=phone?.6:1,N=n=>Math.max(2,Math.round(n*few));
    for(const [x,z,n,r] of [[1.95,-1.25,11,.36],[-2.2,-1.45,9,.34],[2.25,.95,9,.33],[-1.1,-2.05,6,.26],[1.05,-2.15,7,.28],[2.62,-.2,5,.18],[-2.75,.1,5,.2]])cluster(x,0,z,N(n),r);
    cluster(-1.42,0,2.36,N(4),.11);cluster(-2.95,0,1.02,N(5),.15);
    for(const d of [-1,1]){cluster(d*.78,.55,SZ+.55,N(8),.26);for(let i=0;i<4;i++)cluster(d*.84,-.02,4.1+i*1.9,N(4),.10);
      for(let j=0;j<6;j++)if((j+(d>0))%2)cluster(d*6.86,.49,-7.4+j*3.05,N(4),.13);}
    const cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(lights,3));
    S.halos=new T.Points(cg,new T.PointsMaterial({map:softDot(),size:.52,color:0xff8a2e,transparent:true,opacity:.42,depthWrite:false,blending:T.AdditiveBlending,fog:false}));
    S.halos.frustumCulled=false;scene.add(S.halos);
    K.done(new Set([oct,tube,cone,chunk,box,robe,plume]));

    // Roots.
    const bark=new T.MeshStandardMaterial({color:0x0d1210,roughness:1});
    for(let i=0;i<13;i++){
      const a=i*2.4,r=1.9+rnd()*1.2,x=Math.cos(a)*r,z=Math.sin(a)*r-.3,l=1.2+2.2*rnd(),pts=[];
      for(let k=0;k<6;k++)pts.push(v(x+.13*Math.sin(k*1.7+i)*k*.6,7.2-l*k/5,z+.13*Math.cos(k*1.3+i*2)*k*.6));
      scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),14,.022+.02*rnd(),5),bark));
    }
    // Moonlight falling through the hole.
    const beam=new T.CylinderGeometry(1.0,1.85,7.6,40,1,true);
    S.shaft=new T.Mesh(beam,new T.ShaderMaterial({uniforms:{clock:S.clock,power:{value:1}},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:`varying vec3 n,e,w;varying vec2 u;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;n=normalize(normalMatrix*normal);e=-m.xyz;gl_Position=projectionMatrix*m;}`,
      fragmentShader:`varying vec3 n,e,w;varying vec2 u;uniform float clock,power;${NOISE}
        void main(){float f=pow(abs(dot(normalize(n),normalize(e))),2.2);
          float st=.35+.9*n3(vec3(u.x*26.,u.y*.6,clock*.05))*n3(vec3(u.x*9.+4.,.3,clock*.03));
          float dust=.7+.6*n3(w*1.7+vec3(0.,clock*.08,clock*.03));
          gl_FragColor=vec4(vec3(.46,.74,.92)*f*st*dust*smoothstep(0.,.30,u.y)*(.35+.65*u.y)*power*.36,1.);}`}));
    S.shaft.position.set(-.15,3.7,-.2);S.shaft.rotation.set(.10,0,.06);scene.add(S.shaft);
    S.water=waterMesh(S);scene.add(S.water);
    // Mist over the water.
    const puff=canvasTex(256,128,g=>{for(let i=0;i<22;i++){const x=44+168*rnd(),y=46+36*rnd(),r=16+26*rnd(),c=g.createRadialGradient(x,y,0,x,y,r);c.addColorStop(0,'rgba(255,255,255,.15)');c.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=c;g.fillRect(0,0,256,128);}});
    S.mist=[];
    for(let i=0;i<(phone?9:18);i++){
      const o=new T.Sprite(new T.SpriteMaterial({map:puff,color:0x4c8ea4,transparent:true,depthWrite:false,opacity:.20,fog:false}));
      const a=i*2.4;o.userData={a,r:4.4+(i%5)*.9,y:.15+.25*rnd()};o.scale.set(3.6+2*rnd(),.9+.6*rnd(),1);scene.add(o);S.mist.push(o);
    }

    // The bed of the tomb and the name in it.
    const ink=letters();
    const bed=new T.Mesh(new T.PlaneGeometry(2.17,.985),new T.MeshStandardMaterial({map:ink.bed,roughness:.95}));bed.material.color.setRGB(1.9,1.85,1.75);
    bed.rotation.x=-Math.PI/2;bed.position.y=BED;bed.receiveShadow=true;scene.add(bed);
    S.name=new T.ShaderMaterial({uniforms:{map:{value:ink.glow},sweep:{value:0},clock:S.clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:'varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 u;varying vec3 w;uniform sampler2D map;uniform float sweep,clock;${NOISE}
        void main(){vec4 c=texture2D(map,u);float n=n3(vec3(u*vec2(34.,14.),1.)),q=sweep*1.5-u.x-.22*n;
          float on=smoothstep(0.,.10,q),hot=on*(1.-smoothstep(.06,.34,q));
          float fl=.90+.10*sin(clock*3.+u.x*9.);
          gl_FragColor=vec4(vec3(1.,.70,.32)*c.r*on*fl*1.05+vec3(1.,.93,.75)*c.r*hot+vec3(1.,.46,.12)*c.b*on*fl*.55,1.);}`});
    const glow=new T.Mesh(bed.geometry,S.name);glow.rotation.x=-Math.PI/2;glow.position.y=BED+.004;scene.add(glow);
    S.bloom=new T.Sprite(new T.SpriteMaterial({map:softDot(),color:0xffa848,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,fog:false}));
    S.bloom.position.set(.1,.86,0);S.bloom.scale.set(2.7,1.25,1);scene.add(S.bloom);
    // A folded cloak, never worn, at the head of the bed.
    const weave=canvasTex(256,512,g=>{g.fillStyle='#0f3a39';g.fillRect(0,0,256,512);
      for(let i=0;i<256;i+=2){g.fillStyle='rgba(0,0,0,'+(.10+.10*Math.sin(i*.9))+')';g.fillRect(i,0,1,512);g.fillRect(0,i*2,256,1);}
      g.strokeStyle='#b48a48';g.lineWidth=5;g.strokeRect(16,16,224,480);g.lineWidth=2;g.strokeRect(27,27,202,458);
      g.translate(128,256);g.beginPath();for(let i=0;i<=16;i++){const a=i*Math.PI/8,k=i%2?20:62;g.lineTo(k*Math.sin(a),k*Math.cos(a));}g.stroke();});
    weave.encoding=T.sRGBEncoding;
    const cloth=new T.MeshStandardMaterial({map:weave,color:0xb0b0b0,roughness:1,side:T.DoubleSide});
    const fold=new T.PlaneGeometry(.34,.78,30,40);{
      const p=fold.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),k=Math.min(1,(.17-Math.abs(x))*16)*Math.min(1,(.39-Math.abs(y))*16);
        p.setZ(i,(.046+.007*Math.sin(y*17+x*13)+.004*Math.sin(x*61+y*23)+.004*Math.sin(y*41-x*29))*k);}
      fold.computeVertexNormals();
    }
    const cloak=new T.Mesh(fold,cloth);cloak.rotation.set(-Math.PI/2,0,.05);cloak.position.set(-.86,BED+.003,0);cloak.castShadow=cloak.receiveShadow=true;scene.add(cloak);

    projection(S);
    S.motesUp=makeMotes(scene,S.disp,phone?150:320,0xa9ffe9);S.motesUp.m.size=.030;
    S.dust=makeMotes(scene,S.disp,phone?120:260,0xbfd8e6);S.dust.m.size=.017;
    S.goldUp=makeMotes(scene,S.disp,phone?70:150,0xffc56a);S.goldUp.m.size=.026;

    // Light: moon through the vault, candles at both sides, the name from below.
    S.rift.position.set(-1.6,13,-5.6);S.rift.color.setHex(0x9fd0f2);S.rift.intensity=1.15;
    S.riftV.position.set(7,6,-9);S.riftV.color.setHex(0x2f7f96);S.riftV.intensity=.30;
    Object.assign(S.rift.shadow.camera,{left:-5.5,right:5.5,top:6.5,bottom:-6.5,near:2,far:26});S.rift.shadow.camera.updateProjectionMatrix();
    S.ember.color.setHex(0xffb784);S.ember.position.set(2.1,.72,-.9);S.ember.distance=7.5;S.ember.intensity=1.5;
    S.warm=new T.PointLight(0xffb17c,1.3,7.5,2);S.warm.position.set(-2.35,.62,1.15);scene.add(S.warm);
    S.back=new T.PointLight(0xffa050,1.6,8,2);S.back.position.set(0,1.35,SZ+1.1);scene.add(S.back);
    S.mint.distance=3.6;S.mint.decay=1.6;S.mint.position.set(0,.98,0);S.mint.intensity=0;
    S.eyeLight=new T.PointLight(0xffdcba,0,3.4,2);scene.add(S.eyeLight);

    // Gronk, where the fight ended.
    if(malG){
      const G=S.king=makeActor(malG,malG.animations||[],1.92);
      G.play('Idle_Loop',{speed:.5});scene.add(G.root);
      G.root.position.set(-1.98,0,1.86);G.root.rotation.y=.80;
      G.model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material)){m.metalness=Math.min(m.metalness,.15);m.roughness=Math.max(m.roughness,.62);if(m.emissive&&m.emissiveMap)m.emissive.multiply(new T.Color(.62,.36,.14));}});
    }
    // How hard Gronk is speaking, for the head and chest.
    const pcm=S.audioFiles?.['gronk.mp3'];
    if(pcm){
      const d=pcm.getChannelData(0),hop=Math.round(pcm.sampleRate/25),e=[];
      for(let i=0;i<d.length;i+=hop){let q=0;for(let k=i;k<Math.min(i+hop,d.length);k+=4)q+=d[k]*d[k];e.push(Math.sqrt(q/hop*4));}
      const top=Math.max(...e)||1;S.growl=t=>{const k=(t-3.45)*25;let q=0;for(let j=-3;j<=3;j++)q+=e[Math.round(k)+j]||0;return q/7/top;};
    }else S.growl=()=>0;
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0,walk=0){
    A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.4,speed:walk||.6});
    if(walk&&A.cur){
      A.travel=(A.travel||0)+Math.hypot(x-(A.px??x),z-(A.pz??z));A.cur.timeScale=0;
      A.cur.time=((A.travel/1.16+.034)%1)*A.cur.getClip().duration;
    }
    A.px=x;A.pz=z;A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }
  function rise(M,t,strength,place){
    M.m.opacity=strength;M.pts.visible=strength>.004;if(!M.pts.visible)return;
    for(let i=0;i<M.count;i++){const k=i*4,p=place(M.seed[k],M.seed[k+1],M.seed[k+2],M.seed[k+3],t);M.p[i*3]=p[0];M.p[i*3+1]=p[1];M.p[i*3+2]=p[2];}
    M.pts.geometry.attributes.position.needsUpdate=true;
  }

  // Seated against the broken pier, one leg out, a hand pressed to the wound.
  const SIT=[['thigh_l',X,-74],['thigh_r',X,-96],['thigh_l',Y,14],['thigh_r',Y,-16],['calf_l',X,22],['calf_r',X,74],['foot_l',X,8],['foot_r',X,18],
    ['spine_01',X,-26],['spine_02',X,-6],['spine_03',X,2],['upperarm_r',Z,8],['upperarm_l',Z,-6]];
  function gronk(S,t,dt){
    const G=S.king;if(!G)return;
    const out=s(13.2,14.8,t);
    G.root.visible=t<17.9||t>36.8;if(!G.root.visible)return;
    if(!G.clean)G.clean=Object.values(G.bones).map(b=>[b,b.quaternion.clone()]);else for(const [b,q] of G.clean)b.quaternion.copy(q);
    G.mixer.update(dt*(1-out));for(const [b,q] of G.clean)q.copy(b.quaternion);
    G.model.position.y=G.baseY-S.seat;G.root.updateMatrixWorld(true);
    for(const [n,a,d] of SIT)rotBone(G,n,a,d);
    const g=S.growl(t)*(1-out),breath=Math.sin(t*2.1)*(1-out);
    rotBone(G,'spine_02',X,-2.2*breath-3*g);
    const up=pulse(4.6,6.2,12.6,14.6,t);
    rotBone(G,'neck_01',X,18-11*up-4*g+12*out);rotBone(G,'Head',X,14-9*up-7*g+15*out);
    rotBone(G,'Head',Y,20*up-14*pulse(7.2,8.2,9.6,10.6,t));rotBone(G,'Head',Z,6-10*g);
    const belly=G.bones.spine_01.getWorldPosition(v());
    palm(G,'l',belly.add(v(.30,-.02,.05)),v(-.1,-.1,-1),v(-1,0,0),v(-2.0,.5,3.4),1-.8*out,.5);
  }

  function direct(S,t,dt,skip){
    S.seat=.40;
    S.clock.value=t;
    const walk=s(-1.4,5.3,t),look=s(9.6,11.6,t),lean=s(13.0,15.6,t),wake=s(16.2,19.4,t),
      know=s(22.6,24.6,t),reach=pulse(26.5,27.9,30.2,32.0,t),name=s(27.0,29.6,t),leave=s(36.9,39.3,t);
    const H=S.champ,L=S.lyra;
    // She walks in, stops at the voice on her left, then faces what he guarded.
    const z=lerp(5.7,.97,walk),yaw=Math.PI+.62*pulse(4.6,6.4,9.4,11.3,t);
    act(H,dt,.10,z,yaw,4+16*lean*(1-s(18,19.6,t))-23*pulse(18,19.6,25.6,26.8,t)+9*pulse(26.6,27.8,29.6,31,t),34*pulse(4.4,6,9.6,11.5,t),walk<.995?.7:0);
    const hold=s(13.0,14.8,t)*(1-s(36.6,38.2,t));
    rotBone(H,'spine_01',X,7*hold);rotBone(H,'spine_02',X,8*hold);
    // Her fingers cross the rim towards the empty bed, stop, and curl back onto the
    // stone. Only after that does her head come up.
    const dare=s(15.0,15.75,t)*(1-s(16.42,17.1,t)),curl=pulse(16.28,16.62,18.2,19.4,t);
    palm(H,'l',v(-.17,RIM+.034+.14*(1-hold)+.010*curl,.575-.055*dare),v(.10,0,-1),v(0,-1,0),v(-.62,1.0,1.35),hold,.98);
    fingers(H,'l',HAND.map((a,i)=>hold*(a+(-5+1.5*i)*dare+[13,17,19,20,8][i]*pulse(16.28+.06*i,16.62+.06*i,18.2,19.4,t))));
    // Across the tomb, under the wings.
    // The hand leaves the stone first: the fingers fold, the arm draws back, and
    // only then do the shoulders and the head let go of the name.
    const stay=pulse(26.5,27.9,30.75,32.6,t),fold=pulse(30.2,30.62,31.7,32.5,t);
    act(L,dt,-.02,-.94,.03,3+13*stay-5*know*(1-stay)-4*s(33.6,35,t),-7*pulse(22,23.4,25.2,26.4,t));
    rotBone(L,'spine_01',X,12*stay);rotBone(L,'spine_02',X,16*stay);
    palm(L,'r',v(-.34+.40*name,1.0+.05*(1-reach),-.36),v(.12,-.16,1),v(0,-1,0),v(-.72,1.02,-1.05),reach,.95);
    fingers(L,'r',[0,1,2,3,4].map(i=>[24,28,30,30,12][i]*fold));
    S.presence.value=wake*(1-leave);
    L.root.visible=S.presence.value>.01&&t>16;
    if(!skip){S.mantle(t,0);}
    gronk(S,t,dt);

    const flick=.93+.05*Math.sin(t*9.1)+.04*Math.sin(t*14.7+1);
    const dim=1-.72*s(37,39.4,t);S.life.value=1-.8*s(37,39.3,t);
    S.ember.intensity=1.15*flick*dim;S.warm.intensity=1.25*(.93+.06*Math.sin(t*8.3+2))*dim;S.back.intensity=.62*flick*dim;
    S.halos.material.opacity=.36*flick*dim;
    S.name.uniforms.sweep.value=name;S.gleam.value=name;
    S.bloom.material.opacity=(t>=30.2?.30:0)*name*(.94+.06*Math.sin(t*3))*(1-.5*s(38,39.6,t));
    S.mint.color.setRGB(lerp(.35,1,name),lerp(1,.70,name),lerp(.86,.34,name));
    S.mint.intensity=0.55*wake*(1-name)*(1-leave)+1.0*name*(.95+.05*Math.sin(t*3));
    S.shaft.material.uniforms.power.value=1+.35*leave;
    const near=onLyra(t)+.8*(t>=17.9&&t<20.6)+.7*(t>=30.2&&t<33.9),hero=onHero(t),eye=S.eyeLight;
    if(hero)eye.position.copy(H.headPos(v())).add(t>20?v(.52,.30,-.42):v(-.42,.12,-.62));
    else eye.position.copy(L.headPos(v())).add(v(.46,.10,.62));
    const close=during(20.6,22.9,t);S.ember.intensity*=1-.60*close;S.mint.intensity*=1-.60*close;   // her close-up: let one side carry the light
    if(t<10.6)eye.position.set(-1.05,1.45,3.35);
    eye.color.setHex(t<10.6?0xffc48e:hero?0xf3f0ff:0xffe6d2);
    eye.intensity=((t<5.4?2.6:5.2)*(t<10.6?1:0)+1.15*near+({berserker:.62,ranger:.48,arcanist:.30}[S.cls]||.30)*hero)*(S.camera.aspect<1?.75:1);
    for(const m of S.mist){const {a,r,y}=m.userData,q=a+.03*Math.sin(t*.13+a*3);m.position.set(r*Math.sin(q),y+.04*Math.sin(t*.5+a),r*Math.cos(q));}
    if(skip)return;
    rise(S.dust,t,.55,(a,b,c,d)=>{const h=(b-t*.012*(.5+d)+9)%1,r=1.9*Math.sqrt(a);return [r*Math.cos(c*tau+t*.03)-.1,h*6,r*Math.sin(c*tau+t*.03)-.1];});
    const ring=pulse(15.6,17.6,20.2,22.6,t)+.22*pulse(21,22,36,37,t);
    rise(S.motesUp,t,Math.min(1,ring+pulse(36.8,37.5,39.2,40,t)),(a,b,c,d)=>{
      const w=(a+t*(.10+.16*b))%1,q=c*tau+w*2.2;
      const out=lerp(.16+.22*d,.10+.5*w,leave);
      return [-.02+Math.cos(q)*out*1.2,.35+w*lerp(1.5,4.4,leave),-1.08+Math.sin(q)*out];
    });
    rise(S.goldUp,t,.85*name*(1-s(38,39.6,t)),(a,b,c,d)=>{const w=(a+t*(.09+.12*b))%1;return [(c-.5)*1.7+.05*Math.sin(t+d*9),BED+.02+w*w*1.25,(d-.5)*.62];});
  }

  function shots(S){
    const list=[];
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(who,x,y,z,k=0)=>()=>S[who].headPos(v()).add(v(x,y+(S.camera.aspect<1?k:0),z));
    // A phone held upright needs its own distance for wide subjects.
    const tall=(a,b)=>()=>v(...(S.camera.aspect<1?b:a));
    take(0,5.4,45,[2.75,.22,8.9],[2.05,.62,7.1],[-.35,4.3,-1.6],[-.30,1.50,-1.6]);
    take(5.4,10.6,34,[-.62,.66,4.15],[-.82,.72,3.75],[-1.84,.84,1.95],[-1.86,.86,1.95]);
    take(10.6,13.9,33,at('champ',-.22,-.08,-.94),at('champ',-.15,-.06,-.82),at('champ',.02,.0,0),at('champ',.02,.02,0));
    take(13.9,17.9,40,[.10,3.45,1.05],[.02,2.72,.62],[0,.42,.02],[0,.42,.0]);
    take(17.9,20.6,33,[.92,1.62,2.35],[.80,1.60,2.05],[.10,1.46,-1.2],[.09,1.47,-1.2]);
    take(20.6,22.9,31,at('champ',.17,-.07,-.89),at('champ',.12,-.05,-.78),at('champ',-.02,-.04,0),at('champ',-.02,-.03,0));
    take(22.9,26.8,31,at('lyra',.40,-.12,.88),at('lyra',.30,-.07,.74),at('lyra',.02,.045,0),at('lyra',.02,.055,0));
    take(26.8,30.2,38,tall([-.03,2.50,.60],[.10,3.25,.50]),tall([.02,2.28,.46],[.11,2.95,.36]),tall([0,.42,-.02],[.10,.42,-.13]),tall([.02,.42,-.02],[.11,.42,-.13]));
    take(30.2,33.9,32,tall([1.42,1.72,2.45],[1.30,1.85,3.2]),tall([1.22,1.70,2.12],[1.12,1.80,2.8]),tall([0,1.30,-.45],[0,1.22,-.45]),tall([-.02,1.34,-.5],[0,1.25,-.5]));
    take(33.9,36.9,29,at('lyra',-.34,-.13,.80),at('lyra',-.24,-.08,.68),at('lyra',-.01,.05,0),at('lyra',-.01,.06,0));
    take(36.9,END,44,[2.05,1.75,3.0],[1.75,2.9,6.3],[-.10,1.22,-1.3],[-.05,1.80,-2.4]);
    return list;
  }
  function overlay(S,t){
    const f=S.UI.fade.style;f.background='#000';
    f.opacity=Math.max(1-s(.1,1.9,t),s(END-1.7,END-.12,t));
    if(t>.45&&t<3.95)return ['III   ·   THE SUNKEN CRYPT','Lady Seraph',pulse(.45,1.25,3.05,3.95,t)];
  }
  window.CR_MEMORY_LIST?.unshift(['lady_seraph','Lady Seraph']);
  C.masonry={NOISE,FAST,grainTex,stoneMat,kit};   // shared with the films that follow
  C.register('lady_seraph',{name:'Lady Seraph',END,BASE,MUSIC:{file:'score_lady_seraph.mp3'},LINES,build,shots,direct,mix,overlay,look,
    chapter:'ch2',badge:'III   ·   THE SUNKEN CRYPT',thumbnail:BASE+'lady_seraph.webp',stone:true,
    boss:'assets/models/monsters/monster_puglin_chieftain.glb'});
})();
