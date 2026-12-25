// VI. Take My Light. At the edge of the Breach, Lyra's shield breaks and she gives away the last of her light.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry;
  if(!pilot||!M)return;
  const T=THREE,{V3:v,softDot,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const END=31,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:8.03,file:'../../../assets/audio/voice/arc_breach.mp3',text:'Take my light. When the relic grows warm, you’ll know I’m close.'},
    {t:20.93,file:'../../../assets/cine/moonwell/{cls}.mp3',hero:true,text:'Then I’ll remember for both of us.'}
  ];
  // Cuts, and the beats inside them.
  const HERO1=4.4,LYRA1=7.3,BREAK=12.15,GIVE=15.3,LYRA2=18.3,HERO2=20.85,ALONE=26,LAND=17.35;
  const face=t=>during(HERO1,BREAK,t)+during(LYRA2,ALONE,t);
  const look=t=>[1,.22+.12*face(t),.92,.8];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_take_my_light.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(28.4,30,t));
        for(const l of LINES){
          const d=files[l.file]?.duration||4.3;
          u*=1-.6*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);
        }
        g.linearRampToValueAtTime(u,at(t));
      }
    }
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){
      const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};
      to(1,.035);to(12,.04);to(12.5,.10);to(15,.04);to(26,.03);to(28,.05);to(30.8,0);
    }
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    cue(bell,1,.25);cue(bell,3.4,.12,.7);cue(step,4.7,.16,.7);cue(step,5.9,.14,.62);cue(glass,9.4,.10,1.8);cue(glass,11.1,.16,1.5);
    cue(step,BREAK,.46,.7);cue(glass,BREAK,.55,.77);cue(glass,BREAK+.18,.29,1.36);cue(glass,BREAK+.6,.14,1.9);
    cue(back,15.2,.32);cue(bell,LAND,.40,1.39);cue(bell,LAND+.05,.16,2.09);cue(glass,20.0,.08,2.2);cue(bell,26.6,.20,1.39);cue(bell,28.4,.12,1.04);
  }

  // World noise and a small bump, on top of the engine's own lighting.
  function dress(S,m,head,edits,key,local){
    m.extensions={derivatives:true};m.customProgramCacheKey=()=>'breach-'+key;
    m.onBeforeCompile=q=>{
      Object.assign(q.uniforms,{grain:{value:M.grainTex(S)},clock:S.clock,sparkAt:S.sparkAt,warm:S.warm});
      q.vertexShader='varying vec3 vWp,vWn,vLp;\n'+q.vertexShader.replace('#include <project_vertex>',`
        vec4 wp4=vec4(transformed,1.);vec3 wn3=objectNormal;vLp=transformed;
        #ifdef USE_INSTANCING
          vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          vLp=transformed*sc+sc.zxy*37.;
          wp4=instanceMatrix*wp4;wn3=mat3(instanceMatrix)*(wn3/(sc*sc));
        #endif
        vWp=(modelMatrix*wp4).xyz;vWn=normalize(mat3(modelMatrix)*wn3);
        #include <project_vertex>`);
      q.fragmentShader='varying vec3 vWp,vWn,vLp;uniform float clock,warm;uniform vec3 sparkAt;float sH;\n'+M.FAST+(head||'')+q.fragmentShader;
      for(const [a,b] of edits)q.fragmentShader=q.fragmentShader.replace(a,b);
    };
    return m;
  }
  const BUMP=amt=>['#include <normal_fragment_maps>',`
    {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
     float nr=1.-smoothstep(6.,20.,length(vViewPosition));vec2 dh=clamp(vec2(dFdx(sH),dFdy(sH)),-.4,.4)*${amt}*nr;
     normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}`];

  // The gravity well, seen in the direction (-.20,.30,-1). Everything here falls toward it.
  const WELL=`
    vec3 well(vec3 d,float clock){
      vec3 ax=normalize(vec3(-.06,.30,-1.)),ux=normalize(cross(vec3(0.,1.,0.),ax)),uy=cross(ax,ux);
      float z=dot(d,ax);if(z<.05)return vec3(0.);
      vec2 p=vec2(-dot(d,ux),dot(d,uy))/z;float ca=cos(.30),sa=sin(.30);p=mat2(ca,-sa,sa,ca)*p;p*=1.12;
      float r=length(p),hole=.185;
      vec2 q=vec2(p.x,p.y/.17);float R=length(q),a=atan(q.y,q.x);
      float str=n3(vec3(R*13.,1.,2.+.15*sin(a+clock*.05)))*.55+n3(vec3(R*5.-clock*.02,cos(a+clock*.10+3./(R+.2))*2.2,sin(a+clock*.10+3./(R+.2))*2.2))*.7;
      float disk=smoothstep(.235,.30,R)*(1.-smoothstep(.45,1.15,R))*pow(clamp(str,0.,1.),2.4)*2.6;
      float front=step(p.y,0.);
      float over=max(front,smoothstep(hole*.98,hole*1.04,r));
      // Light from behind the well, bent up over its shoulder.
      float ang=atan(p.y,p.x),arc=exp(-pow((r-.232)*26.,2.))*(.35+.65*smoothstep(-.4,.6,sin(ang)))*(.7+.5*n3(vec3(ang*3.,clock*.1,4.)));
      float thin=exp(-pow((r-.192)*150.,2.));
      vec3 hot=mix(vec3(1.,.42,.12),vec3(1.,.86,.62),smoothstep(.95,.30,R));
      float beam=1.+.55*clamp(-p.x*2.2,-1.,1.);
      vec3 c=hot*disk*over*beam*.46+vec3(1.,.66,.36)*arc*.34*beam+vec3(1.,.86,.68)*thin*.55;
      c+=vec3(.42,.20,.10)*exp(-r*3.4)*.07*smoothstep(hole*.98,hole*1.1,r);
      return c;
    }
    float shade(vec3 d){vec3 ax=normalize(vec3(-.06,.30,-1.)),ux=normalize(cross(vec3(0.,1.,0.),ax)),uy=cross(ax,ux);float z=max(dot(d,ax),.05);
      return smoothstep(.14,.19,length(vec2(dot(d,ux),dot(d,uy))/z)*1.12);}`;

  function heavens(S){
    const dome=new T.Mesh(new T.SphereGeometry(300,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock:S.clock,flare:S.flare,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform float clock,flare;${M.FAST}${WELL}
        void main(){vec3 r=normalize(d);
          float a=fbm(r*2.1+vec3(1.,3.,clock*.004)),b=fbm(r*4.7+a*1.6+9.),c=fbm(r*3.1-a*1.1+21.);
          vec3 col=mix(vec3(.004,.006,.014),vec3(.012,.026,.052),smoothstep(-.6,.7,r.y));
          float cloud=smoothstep(.46,.78,a*.6+b*.45),dust=smoothstep(.44,.66,c);
          col+=mix(vec3(.030,.075,.135),vec3(.175,.085,.075),smoothstep(.40,.68,c))*cloud*(1.-.75*dust)*1.7;
          col+=vec3(.42,.22,.14)*pow(cloud,3.)*pow(1.-dust,2.)*.35;
          // Two sizes of star, dimmed where dust lies in front.
          vec3 g1=r*170.,g2=r*74.;float h1=h3(floor(g1)),h2=h3(floor(g2)+5.);
          float s1=step(.9950,h1)*smoothstep(.5,.1,length(fract(g1)-.5))*(.35+.65*h3(floor(g1)+3.));
          float s2=step(.9965,h2)*smoothstep(.32,.0,length(fract(g2)-.5))*(.7+.3*sin(clock*1.3+h2*900.));
          float sh=shade(r);
          col+=(vec3(.70,.82,1.)*s1*.8+mix(vec3(1.,.82,.62),vec3(.74,.86,1.),h3(floor(g2)+8.))*s2*1.5)*(1.-.7*dust)*sh;
          col*=mix(.12,1.,sh);
          col+=well(r,clock)*flare;
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    dome.frustumCulled=false;dome.renderOrder=-900;S.scene.add(dome);
  }

  function island(S){
    const root=S.scene;
    const rock=S.rock=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.9}),'',[
      ['#include <map_fragment>',`
        float big=fbm(vLp*.8),fine=fbm(vLp*4.7),mic=n3(vLp*23.);
        float strata=n3(vec3(vLp.y*3.2+big*2.4,2.,1.));
        diffuseColor.rgb=mix(vec3(.050,.050,.064),vec3(.165,.150,.158),smoothstep(.22,.78,big*.6+fine*.5))*(.72+.5*strata)*(.86+.28*mic);
        float vein=smoothstep(.030,.0,abs(fbm(vLp*1.35+4.)-.50))*smoothstep(.42,.62,fine);
        sH=fine*1.1+strata*.4+mic*.12-vein*.2;`],
      BUMP('.055'),
      ['#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(1.,.42,.12)*vein*(.16+.10*sin(clock*.8+big*20.));']
    ],'rock',true);
    // What is left of the paving: slabs lifting along the broken edge.
    const slab=S.slab=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.72}),'',[
      ['#include <map_fragment>',`
        float up=step(.6,vWn.y);vec2 q=vWp.xz;float rr=length(q),an=atan(q.y,q.x);
        float ring=floor(rr/.62),cnt=max(5.,floor(ring*6.+3.)),id=floor((an/6.28318+.5)*cnt+.37*ring);
        float f1=fract(rr/.62)*.62,f2=fract((an/6.28318+.5)*cnt+.37*ring)*6.28318*max(rr,.3)/cnt;
        float ed=min(min(f1,.62-f1),min(f2,6.28318*max(rr,.3)/cnt-f2));
        float fine=fbm(vWp*4.1),mic=n3(vWp*31.),big=fbm(vWp*.7+2.);
        float joint=mix(1.,smoothstep(.004,.030,ed-.010*fine),up),tone=mix(1.,.72+.5*h3(vec3(ring,id,3.)),up);
        float crack=smoothstep(.028,.0,abs(fbm(vWp*vec3(1.1,1.,1.1)+7.)-.49))*up;
        diffuseColor.rgb=mix(vec3(.052,.054,.070),vec3(.135,.124,.130),smoothstep(.2,.8,big*.5+fine*.6))*tone*mix(.28,1.,joint)*(1.-.65*crack)*(.88+.24*mic);
        // An inlaid ring, worn almost away.
        float band=(smoothstep(.022,.012,abs(rr-1.86))+smoothstep(.014,.006,abs(rr-2.0)))*up*smoothstep(.34,.60,fine);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.27,.10),band*.8);
        sH=joint*.7+fine*.6+mic*.1-crack*.5;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(.62+.25*fine,.36,band);'],
      BUMP('.030'),
      ['#include <emissivemap_fragment>','{float ds=distance(vWp,sparkAt);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.6,.95,.42)*warm*exp(-ds*1.1)*2.2;}']
    ],'slab');
    const top=new T.CylinderGeometry(1,.94,1,72,4);{
      const p=top.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),y=p.getY(i),r=Math.hypot(x,z);if(r<.01)continue;
        const a=Math.atan2(z,x),k=1+.10*Math.sin(a*3+1)+.07*Math.sin(a*7+y*2)+.045*Math.sin(a*17+y*5);
        p.setX(i,x*k);p.setZ(i,z*k);
      }
      top.computeVertexNormals();
    }
    const disc=new T.Mesh(top,slab);disc.scale.set(3.7,.34,3.7);disc.position.y=-.17;disc.receiveShadow=true;root.add(disc);
    // The root of the island, hanging in nothing.
    const under=new T.CylinderGeometry(1,.04,1,54,22,true);{
      const p=under.attributes.position;
      for(let i=0;i<p.count;i++){
        const y=p.getY(i),d=.5-y,x=p.getX(i),z=p.getZ(i),a=Math.atan2(z,x);
        const r=(1-Math.pow(d,1.25))*(1+.10*Math.sin(a*3+1)+.17*Math.sin(a*5+d*7)+.10*Math.sin(a*11-d*13)+.05*Math.sin(a*23+d*31))+.02;
        p.setXYZ(i,Math.cos(a)*r+.16*d*Math.sin(d*5),y+.05*Math.sin(a*9+d*20),Math.sin(a)*r);
      }
      under.computeVertexNormals();
    }
    const deep=new T.Mesh(under,rock);deep.scale.set(3.62,4.6,3.62);deep.position.y=-2.55;root.add(deep);

    const K=M.kit(root),chunk=new T.IcosahedronGeometry(1,5);{
      const p=chunk.attributes.position,cuts=[...Array(15)].map((_,i)=>{const y=1-2*(i+.5)/15,a=i*2.4+.4*Math.sin(i*7),q=Math.sqrt(1-y*y);return [v(q*Math.cos(a),y,q*Math.sin(a)),.60+.24*Math.abs(Math.sin(i*5.3))];});
      for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i);for(const [n,d] of cuts){const e=a.dot(n)-d;if(e>0)a.addScaledVector(n,-e);}
        const k=1+.03*Math.sin(a.x*9+a.y*13)*Math.cos(a.z*11);p.setXYZ(i,a.x*k*1.2,a.y*k*.95,a.z*k*1.1);}
      chunk.computeVertexNormals();
    }
    const flat=chunk;
    const box=new T.BoxGeometry(1,1,1,2,2,2),drum=new T.CylinderGeometry(.92,1,1,20,3),arch=new T.TorusGeometry(1,.13,8,22,1.25);
    // Rubble along the rim, kept out of the players' space.
    for(let i=0;i<(phone?26:54);i++){const a=rnd()*tau,r=2.55+rnd()*.95,k=.05+.20*rnd()**3;K.put(flat,rock,r*Math.cos(a),k*.35,r*Math.sin(a),k*1.3,k,k,rnd(),a*3,0);}
    // The sanctuary that stood here, in pieces that no longer fall.
    const ruin=[[-2.65,.9,-1.75,.30,1.8,.05],[2.75,.55,-1.55,.30,1.1,-.06],[-2.9,.35,1.35,.28,.7,.04]];
    for(const [x,y,z,r,h,l] of ruin){K.put(drum,rock,x,y,z,r,h,r,l,x,l);K.put(box,rock,x,.07,z,r*2.7,.16,r*2.7,0,x*.4,0);}
    for(const [x,y,z,r,h,rx,rz] of [[-3.1,2.75,-2.35,.29,.95,.35,.5],[-3.9,4.15,-3.1,.27,.8,.8,-.7],[3.5,2.35,-2.2,.29,.9,-.4,-.6],[4.6,3.9,-3.4,.28,1.2,.5,1.1],[4.1,3.1,3.6,.30,1.5,.6,.9],[-4.6,2.7,4.2,.32,1.3,-.7,.8]])K.put(drum,rock,x,y,z,r,h,r,rx,x,rz);
    for(const [x,y,z,k,ry,rz] of [[-3.5,3.6,-4.6,1.9,.5,.5],[4.4,4.7,-6.0,2.3,-.6,1.5],[-5.2,3.5,6.2,2.2,.8,.7],[3.6,3.9,7.4,2.0,-.4,1.3]])K.put(arch,rock,x,y,z,k,k,k*1.2,0,ry,rz);
    // Other islands, further out.
    for(let i=0;i<(phone?22:40);i++){
      const a=i*2.4+.5,r=11+rnd()*30,k=.5+2.6*rnd()**2,y=-7+rnd()*15;
      if(Math.sin(a)>.5&&r<24)continue;
      if(Math.sin(a)<-.72&&Math.abs(y-r*.3)<5)continue;
      K.put(chunk,rock,r*Math.cos(a),y,r*Math.sin(a),k*1.3,k*(.8+rnd()),k,rnd(),a,rnd()*.6);
    }
    K.done(new Set([drum]));

    // Loose stones, falling up.
    const n=phone?70:130,falling=S.falling=new T.InstancedMesh(flat,rock,n);falling.frustumCulled=false;root.add(falling);
    S.stones=[...Array(n)].map(()=>{const a=rnd()*tau,r=2.5+7*rnd()**1.4;return {x:r*Math.cos(a),z:r*Math.sin(a),o:rnd(),v:.022+.035*rnd(),k:.025+.15*rnd()**3,a:rnd()*6,b:rnd()*6,w:.2+.6*rnd()};});
    S.dummy=new T.Object3D();
  }

  // Lyra's shield: a thin shell of light. It cracks from where the Breach strikes it, then parts down the middle.
  function shield(S){
    S.ward=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,extensions:{derivatives:true},
      uniforms:{clock:S.clock,grain:{value:M.grainTex(S)},life:{value:0},crack:{value:0},split:{value:0},hit:{value:new T.Vector4()}},
      vertexShader:`varying vec3 l,p,n;varying float sv;uniform float split;
        void main(){l=normalize(position);float sd=l.x*.94+l.z*.10+.06*sin(l.y*3.+1.)+.018*sin(l.y*13.)>0.?1.:-1.;sv=sd;
          vec3 q=position;float a=-sd*split*1.05,c=cos(a),s=sin(a);
          q.y+=1.72;q.xy=mat2(c,s,-s,c)*q.xy;q.y-=1.72;q.x+=sd*split*.45;q.y+=split*split*.9;vec3 nn=l;nn.xy=mat2(c,s,-s,c)*nn.xy;
          vec4 w=modelMatrix*vec4(q,1.);p=w.xyz;n=normalize(mat3(modelMatrix)*nn);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`varying vec3 l,p,n;varying float sv;uniform float clock,life,crack,split;uniform vec4 hit;${M.FAST}
        float seam(vec3 a,vec3 k,float o){return abs(dot(a,k)+o+.16*(n3(a*4.3+o*9.)-.5));}
        void main(){if(split>.001&&abs(sv)<.999)discard;vec3 V=normalize(cameraPosition-p);
          float F=pow(1.-abs(dot(normalize(n),V)),3.2);
          float w=fbm(l*2.3+vec3(0.,clock*.12,0.));
          // Engraved orbits: the same rings as the dial on her blade.
          float lat=asin(clamp(l.y,-1.,1.)),fwx=fwidth(lat)*1.2+.0015;
          float eng=smoothstep(fwx*1.6,fwx*.4,abs(lat-.42))+smoothstep(fwx*1.6,fwx*.4,abs(lat-.50))*.6+smoothstep(fwx*1.6,fwx*.4,abs(dot(l,normalize(vec3(.5,.62,-.4)))-.35))*.45;
          float tick=step(.86,fract(atan(l.z,l.x)*19.0986+clock*.05))*step(abs(lat-.46),.028);
          vec3 at=normalize(vec3(.42,.62,.50));float reach=distance(l,at);
          float g=smoothstep(crack*2.3,crack*2.3-.5,reach);
          float th=.0016+.0022*crack;
          float cr=0.;
          cr+=smoothstep(th,th*.2,seam(l,normalize(vec3(.9,.2,-.7)),.02));cr+=smoothstep(th,th*.2,seam(l,normalize(vec3(-.3,.8,-.45)),-.18));
          cr+=smoothstep(th,th*.2,seam(l,normalize(vec3(.15,-.55,.8)),-.12));cr+=smoothstep(th,th*.2,seam(l,normalize(vec3(.8,-.6,.1)),.06));
          cr+=smoothstep(th,th*.2,seam(l,normalize(vec3(-.6,.2,.75)),-.09));cr=min(cr,1.4)*g;
          float main=smoothstep(.010,.002,abs(l.x*.94+l.z*.10+.06*sin(l.y*3.+1.)+.018*sin(l.y*13.)))*smoothstep(.35,.95,crack);
          float rp=exp(-pow((distance(l,normalize(hit.xyz))-hit.w)*9.,2.))*step(.001,hit.w)*exp(-hit.w*1.6);
          float bite=smoothstep(split*1.7-.75,split*1.7-.45,fbm(l*3.7+11.)-.05);
          float edge=1.-smoothstep(0.,.022,abs(fbm(l*3.7+11.)-.05-(split*1.7-.52)));
          vec3 gold=vec3(1.,.66,.26);
          vec3 c=gold*(F*(.55+.5*w)+.010+eng*.20+tick*.16)+vec3(1.,.84,.56)*(cr*.62+main*.9+rp*.40)+vec3(1.,.72,.34)*edge*step(.30,split)*.40;
          float low=smoothstep(-.62,-.40,l.y);
          gl_FragColor=vec4(c*life*bite*mix(low,1.,step(.05,split))*(1.-smoothstep(.75,1.,split)),1.);
        }`});
    const o=S.shell=new T.Mesh(new T.IcosahedronGeometry(1.72,phone?5:6),S.ward);o.position.set(0,1.02,-.02);o.renderOrder=8;o.frustumCulled=false;S.scene.add(o);
  }

  // Her own colours, with light where the edges begin to go.
  function presence(S){
    const u=S.presence={value:1},seen=new Set();
    S.lyra.root.traverse(o=>{if(!o.isMesh)return;
      for(const m of [].concat(o.material)){
        if(seen.has(m))continue;seen.add(m);
        m.onBeforeCompile=q=>{
          q.uniforms.presence=u;q.uniforms.clock=S.clock;q.uniforms.grain={value:M.grainTex(S)};
          q.vertexShader='varying vec3 vWp;\n'+q.vertexShader.replace('#include <project_vertex>','vWp=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
          q.fragmentShader='varying vec3 vWp;uniform float presence,clock;\n'+M.FAST+q.fragmentShader.replace('#include <tonemapping_fragment>',`
            // First she becomes the light, then the light thins from the feet up.
            float gone=1.-presence,turnL=smoothstep(0.,.55,gone+.10*n3(vWp*5.)*step(.001,gone));
            float dith=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
            float veil=1.-smoothstep(.30,1.,gone+.16*(1.-smoothstep(.3,1.7,vWp.y))*step(.001,gone)+.10*(n3(vWp*7.+vec3(0.,-clock,0.))-.5)*step(.001,gone));
            if(gone>.001&&dith>veil)discard;
            float rim=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2);
            float lumL=dot(gl_FragColor.rgb,vec3(.3,.59,.11));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.60,.25)*(.10+1.15*smoothstep(.015,.34,lumL)*(.35+1.5*lumL)+rim*1.35),turnL*.90);
            gl_FragColor.rgb+=vec3(1.,.62,.26)*rim*.16;
            #include <tonemapping_fragment>`);
        };
        m.customProgramCacheKey=()=>'breach-lyra';
      }});
  }

  // The relic: a broken ring with seven settings, and the light it carries.
  function relic(S){
    const o=S.seal=new T.Group(),brass=new T.MeshStandardMaterial({color:0xc98f42,metalness:.75,roughness:.28,emissive:0x5a2a06});
    S.relicBrass=brass;
    const add=(g,x=0,y=0,z=0)=>{const m=new T.Mesh(g,brass);m.position.set(x,y,z);o.add(m);return m;};
    const a=add(new T.TorusGeometry(.062,.0062,10,72,tau*.90));a.rotation.z=.5;
    const b=add(new T.TorusGeometry(.049,.0022,8,72));b.rotation.z=1;
    const claw=new T.ConeGeometry(.0052,.020,5),gem=new T.OctahedronGeometry(.0075);
    const lit=S.relicGem=new T.MeshBasicMaterial({color:new T.Color(1.3,.80,.34)});
    for(let i=0;i<7;i++){const k=tau*i/7;const c=add(claw,Math.cos(k)*.073,Math.sin(k)*.073,0);c.rotation.z=k-Math.PI/2;const m=new T.Mesh(gem,lit);m.position.set(Math.cos(k)*.0555,Math.sin(k)*.0555,.003);o.add(m);}
    S.scene.add(o);
    // A small living flame of light rather than a bulb.
    S.core=new T.Mesh(new T.PlaneGeometry(.42,.42),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:S.clock,grain:{value:M.grainTex(S)},power:{value:1},flat_:{value:0}},
      vertexShader:'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float clock,power,flat_;${M.FAST}
        void main(){float r=length(q);vec2 w=q+.10*vec2(n3(vec3(q*3.,clock*.9))-.5,n3(vec3(q*3.+7.,clock*.9))-.5);
          float R=length(w*vec2(1.,mix(.80,1.,flat_))),a=atan(w.y,w.x);
          float core=exp(-R*R*210.)*1.6,body=exp(-R*13.)*.8;
          float ray=pow(n3(vec3(cos(a)*2.6,sin(a)*2.6,clock*.35)),3.)*exp(-R*5.5)*.9;
          float wisp=smoothstep(.55,.8,n3(vec3(w*7.-vec2(0.,clock*.9),clock*.3)))*exp(-R*6.)*.5;
          vec3 c=vec3(1.,.93,.80)*core+vec3(1.,.62,.24)*(body+ray+wisp);
          gl_FragColor=vec4(c*power*smoothstep(1.,.55,r),1.);}`}));
    S.core.renderOrder=9;S.scene.add(S.core);
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.clock={value:0};S.flare={value:1};S.gleam={value:0};S.warm={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;
    scene.fog.color.setRGB(.010,.014,.026);scene.fog.density=.016;
    acting.loosen(S);
    heavens(S);island(S);shield(S);presence(S);relic(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    // The blade takes the light along its fuller.
    let k=0;S.vein=new T.MeshStandardMaterial({color:0x9a7a48,metalness:.5,roughness:.35,emissive:new T.Color(1.,.55,.18),emissiveIntensity:0});
    S.blade.traverse(o=>{if(o.isMesh){if(k===2||k===3)o.material=S.vein;k++;}});
    S.dust=makeMotes(scene,S.disp,phone?150:320,0xffc56e);S.dust.m.size=.024;
    S.haze=makeMotes(scene,S.disp,phone?120:260,0xcdd6ea);S.haze.m.size=.016;
    S.basis=new T.Matrix4();
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0){
    A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play('Idle_Loop',{fade:.33,speed:.6});A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }
  function rise(m,strength,place){
    m.m.opacity=strength;m.pts.visible=strength>.004;if(!m.pts.visible)return;
    for(let i=0;i<m.count;i++){const k=i*4,p=place(m.seed[k],m.seed[k+1],m.seed[k+2],m.seed[k+3]);m.p[i*3]=p[0];m.p[i*3+1]=p[1];m.p[i*3+2]=p[2];}
    m.pts.geometry.attributes.position.needsUpdate=true;
  }
  // Small choices laid over the shared pose and expression tracks. Eyes are moved after the faces have been
  // set for the frame and before the camera draws it, so lids and lip-sync keep their own timing.
  const acting={
    // One breath: it fills, is held, and is let go. b is how full the ribs are; the chin gives a little back.
    breath:(t,a,hold,out,fill=.8,spill=1.1)=>s(a,a+fill,t)*(1-s(out,out+spill,t))*(t<hold?1:1-.08*s(hold,out,t)),
    breathe(A,b){
      if(Math.abs(b)<.002)return;
      rotBone(A,'spine_02',X,-1.3*b);rotBone(A,'spine_03',X,-1.7*b);rotBone(A,'neck_01',X,2.5*b);
      rotBone(A,'clavicle_l',[0,0,1],2.6*b);rotBone(A,'clavicle_r',[0,0,1],-2.6*b);
    },
    // Ear toward a shoulder. Positive leans to the actor's own right.
    tilt(A,deg){rotBone(A,'neck_01',[0,0,1],deg*.4);rotBone(A,'Head',[0,0,1],deg*.6);},
    // Offsets to where the heroine already looks. x is her own left, y is up.
    gaze(S,x,y,lid=0){
      let u=S.heroEyes;
      if(!u)S.champ.model.traverse(o=>{if(o.isMesh&&!u)for(const m of [].concat(o.material)){const q=S.renderer.properties.get(m).uniforms;if(q?.fmAim&&q.hfA){u=S.heroEyes=q;break;}}});
      if(!u)return;
      u.fmAim.value.x+=x;u.fmAim.value.y+=y;
      if(lid){const a=u.hfA.value;a.x=Math.max(a.x,lid);a.y=Math.max(a.y,lid);}
    },
    // The same for Lyra, whose irises are painted on her eye texture.
    lyraGaze(S,x,y,lid=0){
      if(!S.lyraEyes){S.lyraEyes=[];S.lyra.model.traverse(o=>{if(!o.isMesh)return;if(o.name==='Eyes')S.lyraMap=o.material.map;
        const d=o.morphTargetDictionary;if(d&&'eyeBlink_L' in d)S.lyraEyes.push([o.morphTargetInfluences,d.eyeBlink_L,d.eyeBlink_R]);});}
      S.lyraMap?.offset.set(-.1*x,.1*y);
      if(lid)for(const [w,l,r] of S.lyraEyes){w[l]=Math.max(w[l],lid);w[r]=Math.max(w[r],lid);}
    },
    blink:(t,a,d=.3)=>s(a,a+d*.3,t)*(1-s(a+d*.46,a+d,t)),
    // The heroines have no bones for hair or coat. Weigh the loose parts once, by where they hang at rest, and let
    // a single vector push them. The weights fade smoothly to nothing at the scalp, the waist and the boots.
    loosen(S){
      const drift=S.drift={value:new T.Vector4()},p=v();S.champ.root.updateMatrixWorld(true);
      const neck=S.champ.bones.neck_01.getWorldPosition(v()),hip=S.champ.bones.pelvis.getWorldPosition(v());
      S.champ.model.traverse(o=>{
        if(!o.isSkinnedMesh||S.coat)return;S.coat=o;
        const P=o.geometry.attributes.position,w=new Float32Array(P.count);
        for(let i=0;i<P.count;i++){
          p.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);const x=Math.abs(p.x),z=p.z-neck.z;
          const hair=s(-.055,-.17,z)*s(neck.y+.06,neck.y-.42,p.y)*s(hip.y-.42,hip.y-.18,p.y)*(1-s(.24,.40,x));
          const leg=Math.hypot(x-.10,p.z-hip.z),coat=s(.10,.25,leg)*s(hip.y+.04,hip.y-.34,p.y)*s(.30,.48,p.y)*(1-s(.36,.44,x))*(p.z>hip.z?.35:1);
          w[i]=Math.max(hair,coat);
        }
        o.geometry.setAttribute('loose',new T.BufferAttribute(w,1));
        for(const m of [].concat(o.material)){
          const was=m.onBeforeCompile,key=m.customProgramCacheKey();
          m.customProgramCacheKey=()=>key+'|loose';
          m.onBeforeCompile=function(q,r){was.call(this,q,r);q.uniforms.drift=drift;
            q.vertexShader='attribute float loose;uniform vec4 drift;\n'+q.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
              transformed+=drift.xyz*loose*(1.+.22*sin(drift.w-position.y*7.+position.x*9.));`);};
        }
      });
    },
    // dir: a world vector in metres, as far as the loosest tip should travel.
    trail(S,t,x,y,z){
      if(!S.coat)return;const q=S.drift.value,m=(S._coatInv||(S._coatInv=new T.Matrix4())).copy(S.coat.matrixWorld).invert().elements;
      q.set(m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z,t*5.2);
    }
  };
  const HZ=.62,LZ=-.60;
  function direct(S,t,dt,skip){
    const A=S.champ,L=S.lyra,small=S.camera.aspect<1?.8:1,U=S.ward.uniforms;
    S.clock.value=t;S.flare.value=.20+.80*s(2.9,4.3,t)+.35*pulse(BREAK-.1,BREAK+.2,BREAK+.5,BREAK+2.4,t);
    const broke=s(BREAK,BREAK+3.4,t),jolt=Math.exp(-Math.max(0,t-BREAK)*3.2)*(t>=BREAK?1:0);
    const offer=s(7.6,9.6,t),give=s(GIVE,LAND,t),leave=clamp((t-LYRA2-.35)/2.15,0,1),warm=s(LAND-.1,LAND+.7,t);
    // Hers is the one light in this place.
    act(L,dt,0,LZ,0,5+6*pulse(8.6,9.6,10.4,11.6,t)+7*give*(1-s(LAND,LYRA2,t))-3*jolt,0);
    act(A,dt,0,HZ,Math.PI,8*(1-s(5.0,6.0,t))+3+11*pulse(GIVE,LAND,HERO2+.75,HERO2+2.1,t)+9*pulse(ALONE,ALONE+1,28.1,29.4,t)-5*s(28.4,29.8,t),0);
    const line=S.lines?.[1],said=Math.min(24.95,line?.dur?line.t+line.dur-.15:24.4);   // her own voice, whichever class she is
    // The receiver goes still while the light is in the air. The breath comes only once she has its weight.
    acting.breathe(A,1.25*acting.breath(t,17.62,18.3,18.6,.62,1)-.35*pulse(16.2,17.2,17.5,17.8,t)+acting.breath(t,said,said+.55,said+.7,.55,.75)+acting.breath(t,27.9,28.8,29.0));
    acting.breathe(L,acting.breath(t,14.6,15.4,17.0,.8,1.2)+.8*acting.breath(t,18.35,18.95,19.05,.6,.7));
    acting.tilt(L,-3.4*s(18.45,19.5,t));acting.tilt(A,2.6*pulse(23.6,24.7,ALONE,ALONE+.1,t));
    {const u=Math.max(0,t-BREAK),k=u>0?s(0,.22,u)*Math.exp(-u*.85)*(.75+.25*Math.cos(u*2.6)):0;acting.trail(S,t,.02*k,.075*k,.15*k);}
    const singleL=during(LYRA1,BREAK,t)+during(LYRA2,HERO2,t),singleH=during(HERO2,END,t);
    S.presence.value=1-leave;L.root.visible=!singleH;A.root.visible=!singleL;
    if(!skip)S.mantle(t,0);

    // The sword lies across the hero's open hands.
    const lift=.05*s(4.6,6.4,t)+.004*Math.sin(t*1.5),by=1.075+lift-.03*jolt-.045*s(ALONE,ALONE+1.2,t)-.020*s(LAND-.22,LAND+.08,t)*(1-.7*s(LAND+.35,LAND+1.0,t))*(1-s(HERO2-1,HERO2,t)),bz=.215;
    // Her fingers close as the relic comes down and loosen again after it has settled.
    const bear=pulse(LAND-.45,LAND,LAND+.32,LAND+.85,t),ease=pulse(LAND+.32,LAND+.85,HERO2-1,HERO2,t);
    const tip=v(-1,.05,0).normalize(),up=v(.045,.97,-.26).normalize(),side=v().crossVectors(up,tip).normalize();up.crossVectors(tip,side);
    S.blade.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,up,tip));S.blade.position.set(.10,by,bz);S.blade.visible=!singleL;
    S.blade.updateMatrixWorld(true);
    const on=(x,y,z)=>S.blade.localToWorld(v(x,y,z));
    palm(A,'r',on(0,-.019,-.045),v(-.12,.10,-1),up,v(.52,.86,.80),1,.10-.09*bear+.12*ease);
    palm(A,'l',on(0,-.007,.33),v(.16,.06,-1),up,v(-.52,.86,.80),1,.90-.24*bear+.08*ease);
    const guard=on(0,.040,.067);

    // Her left hand carries the relic over, lays it down and stays a moment.
    const hold=v(.17,1.315+.012*Math.sin(t*1.3),-.20),over=guard.clone().add(v(.05,.045,-.10));
    const pt=hold.clone().lerp(over,give);pt.y+=.06*Math.sin(give*Math.PI);
    palm(L,'l',pt,v(-.22-.1*give,.10-.12*give,.95),v(-.10,1,.05),v(.52,.92,-.72),Math.max(offer,.001)*(1-.0*leave),.92-.09*pulse(GIVE,GIVE+.6,LAND+.05,LAND+.5,t)+.08*s(LAND+.15,LAND+.7,t));
    // The other keeps the shield up until it goes.
    const guardUp=(1-s(BREAK+.1,BREAK+1.4,t));
    palm(L,'r',v(-.40,1.56-.05*jolt,-.36),v(-.15,.95,.15),v(-.35,.05,.93),v(-.62,1.05,-.70),guardUp,.93);

    const born=s(7.7,9.2,t),seat=s(GIVE+.7,LAND,t),C0=pt.clone().add(v(0,.098,.01));
    const at=C0.lerp(guard.clone().addScaledVector(up,.006),seat);
    S.seal.visible=S.core.visible=t>7.6&&!(singleL&&t>LYRA2);
    S.seal.position.copy(at);
    // It turns in her palm, then settles flat around the stone in the guard.
    const spin=new T.Quaternion().setFromEuler(new T.Euler(.35*Math.sin(t*.8),t*.7,.2*Math.sin(t*.6))),flat=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,tip.clone().negate(),up));
    S.seal.quaternion.copy(spin).slerp(flat,seat);S.seal.scale.setScalar(Math.max(.001,born)*lerp(1,.80,seat));
    const beat=.5+.5*Math.sin((t-LAND)*2.3),power=born*(1-.55*warm)+.75*Math.exp(-Math.pow((t-LAND)*2.4,2))+.16*warm*beat;
    S.core.position.copy(at).addScaledVector(up,.012*seat);S.core.quaternion.copy(S.camera.quaternion);S.core.scale.setScalar(lerp(.9,.72,seat));S.core.material.uniforms.power.value=power;
    S.vein.emissiveIntensity=1.5*s(LAND,LAND+1.6,t)*(.72+.28*beat);
    S.relicBrass.emissive.setRGB(.20+.35*warm*(.6+.4*beat),.08+.15*warm,.015);
    S.sparkAt.value.copy(at);S.warm.value=power*.8;

    // The shell.
    S.shell.visible=t<BREAK+4;
    U.life.value=s(3.3,4.35,t)*(1-.16*(.5+.5*Math.sin(t*7.3)*Math.sin(t*2.9))*s(8,12,t));
    U.crack.value=.24*s(9.35,9.55,t)+.30*s(11.05,11.25,t)+.75*s(BREAK-.12,BREAK+.1,t);
    U.split.value=1-Math.pow(1-clamp((t-BREAK-.1)/3.9,0,1),1.6);
    const hits=[4.7,5.9,9.4,11.1],hit=hits.filter(x=>x<=t).pop();
    U.hit.value.set(...(hit===4.7?[.75,.55,.35]:hit===5.9?[-.35,.75,-.5]:[.42,.62,.50]),hit?Math.min(3,(t-hit)*1.5):0);
    S.flash=.34*pulse(BREAK-.05,BREAK+.04,BREAK+.08,BREAK+.7,t);

    // Light: the well behind, cool void in front, and the gold between them.
    S.rift.position.set(-1.6,5.4,-11);S.rift.color.setRGB(1,.80,.62);S.rift.intensity=singleH?.55:.80;
    S.riftV.position.set(4.5,5,singleL?6:8);S.riftV.color.setRGB(.52,.68,1);S.riftV.intensity=singleL?.70:.85;
    S.hemi.color.setRGB(.34,.42,.62);S.hemi.groundColor.setRGB(.13,.11,.14);S.hemi.intensity=.62;
    S.ember.color.setRGB(1,.66,.32);S.ember.position.copy(at).add(v(0,.10,singleH?-.06:.02));S.ember.distance=4.5;S.ember.intensity=power*(singleH?.26:singleL?.60:during(BREAK,GIVE,t)?.22:.42)*small;
    S.mint.color.setRGB(1,.72,.38);S.mint.distance=5;S.mint.position.set(0,2.35,-.1);S.mint.intensity=.20*U.life.value*(1-broke);
    const eye=S.eyeLight,who=singleL?L:A,h=who.headPos(v());
    eye.position.copy(h).add(singleL?v(.42,.26,.80):v(-.42,.26,-.80));eye.color.setRGB(1,.92,.86);
    eye.intensity=(singleL?1.25:during(HERO1,LYRA1,t)+during(HERO2,ALONE,t)?.34:.14)*small;
    if(skip)return;

    const run=t+2.2*broke;
    S.stones.forEach((o,i)=>{const u=(o.o+run*o.v)%1,q=S.dummy,e=Math.min(1,Math.min(u,1-u)*9);q.position.set(o.x,-3+u*11,o.z);q.rotation.set(o.a+run*o.w*.5,o.b+run*o.w*.4,o.a);q.scale.setScalar(Math.max(.0001,o.k*e));q.updateMatrix();S.falling.setMatrixAt(i,q.matrix);});
    S.falling.instanceMatrix.needsUpdate=true;
    rise(S.haze,.26,(a,b,c,d)=>{const u=(a+run*(.018+.02*b))%1;return [(c-.5)*9+.3*Math.sin(t*.3+a*30),-.4+u*5,(d-.5)*9];});
    // Three passes of the same dust: her palm, the crossing, and what she leaves.
    const lh=L.headPos(v());
    if(t<LYRA2)rise(S.dust,.75*born*(1-s(LAND+.2,LYRA2,t)),(a,b,c,d)=>{const u=(a+t*(.16+.14*b))%1,q=c*tau+u*4,r=.03+.13*u*(.4+d);return [at.x+Math.sin(q)*r,at.y-.03+u*(.22+.25*b),at.z+Math.cos(q)*r];});
    else if(t<HERO2)rise(S.dust,.95*s(LYRA2+.4,LYRA2+1.2,t),(a,b,c,d)=>{const u=(a+t*(.13+.15*b))%1,y=.35+1.35*c,w=.24*(y<1.4?1:.55),q=d*tau;return [Math.sin(q)*w+.18*u*Math.sin(t+a*9),y+u*.75,LZ+Math.cos(q)*w*.8+.1+.3*u*b];});
    else rise(S.dust,.80*(1-s(28.6,30.4,t)),(a,b,c,d)=>{const u=(a+t*(.05+.06*b))%1,q=c*tau+u*2,r=.35+1.0*d;return [Math.sin(q)*r,.5+u*2.3,-.15+Math.cos(q)*r*.8];});
  }

  function shots(S){
    const list=[];
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(who,x,y,z)=>()=>S[who].headPos(v()).add(v(x,y,z));
    take(0,HERO1,44,[4.9,.80,7.4],[3.7,1.05,5.5],[.2,3.35,-1.6],[.05,1.75,-1.0]);
    take(HERO1,LYRA1,35,at('champ',.44,.10,-1.52),at('champ',.36,.06,-1.34),at('champ',.02,-.13,0),at('champ',.02,-.10,0));
    take(LYRA1,BREAK,33,at('lyra',.20,-.04,1.34),at('lyra',.14,-.03,1.10),at('lyra',.02,-.03,0),at('lyra',.03,-.03,0));
    take(BREAK,GIVE,46,[2.35,1.10,3.55],[2.15,1.25,3.85],[0,1.25,-.2],[0,1.75,-.4]);
    take(GIVE,LYRA2,32,[.86,1.62,-.52],[.62,1.50,-.36],[.03,1.24,.12],[.02,1.17,.20]);
    take(LYRA2,HERO2,31,at('lyra',.10,-.02,1.12),at('lyra',.06,.0,1.02),at('lyra',.0,-.01,0),at('lyra',.0,.02,0));
    take(HERO2,ALONE,32,at('champ',-.18,-.03,-1.16),at('champ',-.12,-.02,-.92),at('champ',.0,-.06,0),at('champ',.0,-.03,0));
    take(ALONE,END,42,[-.50,1.30,-2.0],[-1.0,1.75,-5.2],[.05,1.22,.4],[.1,1.75,.6]);
    return list;
  }
  function eyes(S,t){
    // The heroine's eyes come up to where Lyra stood before her chin does, and go back to the light in her hands.
    acting.gaze(S,.05*pulse(21.0,21.14,25.05,25.2,t),.22*pulse(21.0,21.14,21.5,22.0,t)-.20*s(25.05,25.2,t)*(1-s(ALONE,ALONE+.2,t)));
    // Lyra has been watching the hands. She looks up once, as herself, before the light takes her.
    acting.lyraGaze(S,0,-.26*pulse(12.5,12.8,18.52,18.66,t)+.05*s(18.52,18.66,t),.72*acting.blink(t,18.46,.34));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(29.4,30.8,t));
    f.background=flash>black?'#fff2d6':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['VI   ·   THE ASTRAL BREACH','Take My Light',pulse(.45,1.25,3.05,3.95,t)];
  }
  C.breach={dress,BUMP,relic,rise,presence,acting};
  window.CR_MEMORY_LIST?.splice(3,0,['take_my_light','Take My Light']);
  C.register('take_my_light',{name:'Take My Light',END,BASE,MUSIC:{file:'score_take_my_light.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch3',badge:'VI   ·   THE ASTRAL BREACH',thumbnail:BASE+'take_my_light.webp',stone:true});
})();
