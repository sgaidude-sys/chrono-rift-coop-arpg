// V. The Signal. Four champions in the ice, one last breath, and the shore where it was first heard.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry;
  if(!pilot||!M)return;
  const T=THREE,{V3:v,makeActor,canvasTex,softDot,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,fingers,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer,RIFT_BASE}=C.tools;
  const END=36,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:3.54,key:'ylva',text:'Four champions. Each one heard the same cry on the shore.'},
    {t:11.31,file:'../../../assets/audio/voice/arc_frostpeak.mp3',text:'Listen again. That’s your voice. How long have you been calling us?'},
    {t:17.92,file:'{cls}.mp3',hero:true,text:'Wake up… Turn back!'},
    {t:23.12,key:'breath',text:'Your last breath in the Citadel… was the first sound you heard on that beach.'}
  ];
  // The heroines' sculpted hands rest with a straight index finger. Even the row out
  // for an open palm: degrees of curl, index to little finger, then thumb.
  const HAND=[15,3,-6,-15,0];
  const FALL=15.58,SHORE=27.3,TOUCH=9.6;
  // Slot 0 belongs to the viewer's own class.
  const SLOTS=[[0,-1.62,0,0],[-2.45,-2.05,.42,0],[2.5,-2.2,-.40,0],[-1.15,-4.35,.16,.42]];
  const POSE={arcanist:['Spell_Simple_Shoot',.42],vanguard:['Sword_Regular_A',.42],ranger:['OverhandThrow',.36],berserker:['Sword_Attack',.30]};
  const face=t=>during(11.1,FALL,t)+during(19.6,29.7,t)+during(32,END,t);
  const look=t=>[1,.24+.10*face(t),.92,.8];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_the_signal.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(33,35,t));
        for(const l of LINES){
          const d=files[l.file||l.key+'.mp3']?.duration||4.3;
          u*=1-.6*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);
        }
        g.linearRampToValueAtTime(u,at(t));
      }
    }
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){
      const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};
      to(1,.05);to(15.3,.05);to(16.2,.012);to(26.6,.012);to(28,.07);to(29.6,.03);to(31,.065);to(33,.03);to(35.7,0);
    }
    // The first sound on the beach is the last one from the Citadel, heard far off.
    const hero=files[Object.keys(files).find(f=>/^(vanguard|berserker|arcanist|ranger)\.mp3$/.test(f))];
    for(const [t,gain,wet] of [[5.86,.05,1.2],[32.35,.34,1.9]]){
      const call=src(hero,t,gain,{wet});
      if(call){call.s.playbackRate.value=.93;const g=call.g.gain;if(from<t+1.6){g.setValueAtTime(gain,at(Math.max(from,t+1.5)));g.linearRampToValueAtTime(0,at(Math.max(from+.1,t+3.2)));}}
    }
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    [1.0,1.95,2.9,3.85,4.8,5.75,6.8].forEach((t,i)=>cue(step,t,.07,i%2?2.2:2.0,.4));
    cue(glass,.54,.31);cue(bell,5.86,.21,1.43);cue(glass,TOUCH+.35,.16,1.6);cue(back,11.9,.31);cue(bell,13.1,.14,1.43);
    cue(step,15.46,.49);cue(step,22.4,.19);cue(bell,26.2,.16,1.9);cue(glass,27.22,.22,.6);cue(bell,33.1,.13,1.43);
  }

  // World-space noise, shared by every surface below.
  function glsl(S,m,uniforms,head,edits){
    m.extensions={derivatives:true};
    const key='signal-'+edits.map(e=>e[1].length).join('-');m.customProgramCacheKey=()=>key;
    m.onBeforeCompile=q=>{
      Object.assign(q.uniforms,{grain:{value:M.grainTex(S)},clock:S.clock,wave:S.wave},uniforms);
      q.vertexShader='varying vec3 vWp,vWn;\n'+q.vertexShader.replace('#include <project_vertex>',`
        vec4 wp4=vec4(transformed,1.);vec3 wn3=objectNormal;
        #ifdef USE_INSTANCING
          wp4=instanceMatrix*wp4;wn3=mat3(instanceMatrix)*(wn3/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
        #endif
        vWp=(modelMatrix*wp4).xyz;vWn=normalize(mat3(modelMatrix)*wn3);
        #include <project_vertex>`);
      q.fragmentShader='varying vec3 vWp,vWn;uniform float clock;uniform vec4 wave;\n'+M.FAST+`
        // The cry, crossing the ice: a thin front and the light it leaves behind.
        float cry(vec3 p){float d=distance(p,vec3(0.,1.3,-1.6));
          float a=wave.x-d,b=wave.z-d;return wave.y*(exp(-a*a*9.)+.25*exp(-max(a,0.)*1.1)*step(0.,a))+wave.w*(exp(-b*b*9.)+.25*exp(-max(b,0.)*1.1)*step(0.,b));}
        `+(head||'')+q.fragmentShader;
      for(const [a,b] of edits)q.fragmentShader=q.fragmentShader.replace(a,b);
    };
    return m;
  }
  const BUMP=(amt)=>`#include <normal_fragment_maps>
    {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
     float nr=1.-smoothstep(6.,18.,length(vViewPosition));vec2 dh=clamp(vec2(dFdx(sH),dFdy(sH)),-.4,.4)*${amt}*nr;
     normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}`;

  function glacier(S,env){
    const root=S.cold=new T.Group();S.scene.add(root);
    const K=M.kit(root);
    // Old ice: dark and deep, striped by pressure, snow on every ledge.
    const ice=glsl(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.22,metalness:0}),{},'float sH,snow;\n',[
      ['#include <map_fragment>',`
        float big=fbm(vWp*vec3(.55,.30,.55)),fine=fbm(vWp*vec3(3.1,.8,3.1)+5.),mic=n3(vWp*17.);
        float band=n3(vec3(vWp.y*2.2+big*3.,3.,1.)),crack=0.;{vec3 u=vWp*1.5+.25*fine;vec3 pl=vec3(dot(u,vec3(.8,.5,.33)),dot(u,vec3(-.55,.62,.56)),dot(u,vec3(.2,-.75,.63)));vec3 k=abs(fract(pl+.6*floor(pl.yzx*.7))-.5);vec3 ln=smoothstep(.022,.0,k)*step(.58,vec3(n3(vWp*1.1),n3(vWp*1.1+9.),n3(vWp*1.1+21.)));crack=max(ln.x,max(ln.y,ln.z))*fine;}
        vec3 deep=vec3(.006,.030,.070),mid=vec3(.030,.150,.235),pale=vec3(.20,.42,.50);
        vec3 ic=mix(deep,mid,smoothstep(.25,.75,big+.25*(fine-.5)));ic=mix(ic,pale,smoothstep(.62,.95,fine+.35*band-.1)*.55+crack*.45);
        snow=smoothstep(.34,.62,vWn.y+.42*(fine-.5)+.18*(mic-.5));
        diffuseColor.rgb=mix(ic,vec3(.56,.66,.80),snow);sH=fine*.9+mic*.10*snow+crack*.3;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(.16+.22*fine,.92,snow);'],
      ['#include <normal_fragment_maps>',BUMP('.10')],
      ['#include <emissivemap_fragment>',`
        float rimI=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4)*(1.-snow);
        totalEmissiveRadiance+=vec3(.02,.13,.19)*rimI+ic*vec3(.4,.9,1.)*.34*(1.-snow);
        totalEmissiveRadiance+=vec3(.10,.95,.80)*cry(vWp)*(.22+.55*(1.-snow))*(.4+fine);`]
    ]);
    const snowM=glsl(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.95}),{},'float sH;\n',[
      ['#include <map_fragment>',`
        float dr=fbm(vec3(vWp.xz*vec2(.8,1.9)+vWp.y,1.)),rip=n3(vec3(vWp.x*3.+dr*5.,vWp.z*9.,2.)),gr=n3(vWp*60.);
        diffuseColor.rgb=vec3(.48,.58,.74)*(.80+.30*dr+.08*rip);sH=dr*1.2+rip*.22+gr*.05;`],
      ['#include <normal_fragment_maps>',BUMP('.075')],
      ['#include <emissivemap_fragment>',`
        vec3 V=normalize(cameraPosition-vWp);vec3 cell=floor(vWp*vec3(150.,40.,150.));float id=h3(cell);
        float sp=step(.985,id)*pow(.5+.5*sin(id*900.+dot(V,vec3(31.,17.,23.))*3.),18.)*(1.-smoothstep(2.,9.,length(vViewPosition)));
        totalEmissiveRadiance+=vec3(.75,.92,1.)*sp*.9+vec3(.08,.80,.66)*cry(vWp)*.30;`]
    ]);
    const field=new T.PlaneGeometry(34,34,150,150);field.rotateX(-Math.PI/2);{
      const p=field.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),r=Math.hypot(x,z*.8);
        p.setY(i,.012+s(1.5,8,r)*(.55+.35*Math.sin(x*.9+z*.4)*Math.cos(z*.7))+.03*Math.sin(x*2.1+Math.sin(z*1.7))*s(.6,2,Math.abs(x))+(z<-3?.10*s(-3,-5,z):0));}
      field.computeVertexNormals();
    }
    const ground=new T.Mesh(field,snowM);ground.receiveShadow=true;root.add(ground);
    // The hollow: one continuous wall of ice, folded and overhanging, open to the sky.
    const wall=new T.CylinderGeometry(1,1,1,phone?150:260,phone?26:44,true);{
      const p=wall.attributes.position;
      for(let i=0;i<p.count;i++){
        const a=Math.atan2(p.getX(i),p.getZ(i)),h=p.getY(i)+.5;
        const fold=Math.pow(Math.abs(Math.sin(a*7+1.3*Math.sin(a*3)+h*.9)),.55)*1.5+Math.pow(Math.abs(Math.sin(a*19+h*2.4)),.7)*.55+.35*Math.sin(h*11+a*5);
        const top=5.4+2.7*Math.sin(a*3+1)+1.6*Math.sin(a*8.)+.7*Math.sin(a*23),R=9.2-fold+(Math.cos(a)>0?3.6*Math.cos(a):0)-1.5*h*h;
        p.setXYZ(i,R*Math.sin(a),h*top-.4,R*Math.cos(a)-1.4);
      }
      wall.computeVertexNormals();
    }
    const cliff=new T.Mesh(wall,ice);ice.side=T.DoubleSide;cliff.receiveShadow=true;root.add(cliff);
    // Blades of ice thrown up around each of them, and teeth along the rim.
    const blade=new T.CylinderGeometry(.05,1,1,6,5);{
      const p=blade.attributes.position;
      for(let i=0;i<p.count;i++){const y=p.getY(i)+.5,a=Math.atan2(p.getZ(i),p.getX(i)),k=1+.22*Math.sin(a*2+y*5)+.12*Math.sin(y*17+a);p.setXYZ(i,p.getX(i)*k+.10*Math.sin(y*3),y,p.getZ(i)*k);}
      blade.computeVertexNormals();
    }
    const facet=blade.toNonIndexed();facet.computeVertexNormals();
    SLOTS.forEach(([x,z,,y],k)=>{
      for(let i=0;i<(phone?11:19);i++){
        const a=k*2+i*2.4,front=Math.cos(a)>.1,r=.74+.42*rnd(),h=(front?.14+.26*rnd():.35+1.25*rnd()*rnd()),w=.05+.10*rnd()+h*.035;
        K.put(facet,ice,x+r*Math.sin(a),y-.08,z+r*Math.cos(a),w,h,w,.30*Math.cos(a)+.1*rnd(),rnd()*6,-.30*Math.sin(a));
      }
    });
    for(let i=0;i<(phone?30:64);i++){const a=i*2.4,r=5.2+rnd()*2.4,h=.4+2.6*rnd()**2;if(Math.cos(a)>.55)continue;K.put(facet,ice,r*Math.sin(a),-.1,r*Math.cos(a)-1.4,.10+.16*h,h,.10+.14*h,.2*rnd(),rnd()*6,.34*(rnd()-.5));}

    // Four champions. Their own colours, gone under frost.
    const G={value:0};S.frostGlow=G;
    const order=['arcanist','vanguard','ranger','berserker'],mine=order.indexOf(S.cls);
    const queue=[mine,...[0,1,2,3].filter(i=>i!==mine)];
    S.frozen=queue.map((e,k)=>{
      const [x,z,yaw,y]=SLOTS[k],A=makeActor(env[e],S.clips,1.8,true),[clip,at]=POSE[order[e]];
      root.add(A.root);A.root.position.set(x,y,z);A.root.rotation.y=yaw;
      A.play('Idle_Loop',{fade:0});if(k&&A.acts[clip])A.play(clip,{fade:0,at,freeze:true});A.mixer.update(0);A.root.updateMatrixWorld(true);
      rotBone(A,'neck_01',X,k?-6:2);rotBone(A,'Head',X,k?-7:3);if(k)rotBone(A,'Head',Y,-yaw*20);
      const done=new Set();
      A.model.traverse(o=>{if(!o.isMesh)return;o.castShadow=false;
        for(const m of [].concat(o.material)){if(done.has(m))continue;done.add(m);
          m.roughness=.30;m.metalness=0;
          glsl(S,m,{glow:G},'uniform float glow;\n',[
            ['#include <emissivemap_fragment>',`
              float fr=fbm(vWp*7.),fi=n3(vWp*44.),up=smoothstep(.10,.85,vWn.y+.5*(fr-.5));
              float lumI=dot(diffuseColor.rgb,vec3(.3,.59,.11));
              vec3 under=mix(vec3(lumI),diffuseColor.rgb,.62)*vec3(.44,.74,.90);
              float cover=clamp(up*.75+smoothstep(.52,.80,fr+.12*fi)*.55,0.,.92);
              diffuseColor.rgb=mix(under,vec3(.46,.62,.76)*(.8+.4*fi),cover);
              float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.2);
              totalEmissiveRadiance=under*.20+vec3(.10,.42,.52)*edge*(.55+.5*fr)+vec3(.10,1.,.82)*(cry(vWp)*.20+glow*edge*.34);`]
          ]);
          m.needsUpdate=true;}
      });
      return A;
    });
    // Clear ice around each: seen mostly by its edges, bubbles and fractures.
    const shell=new T.CylinderGeometry(.50,.86,1,11,7);{
      const p=shell.attributes.position;
      for(let i=0;i<p.count;i++){const y=p.getY(i)+.5,a=Math.atan2(p.getZ(i),p.getX(i)),r=Math.hypot(p.getX(i),p.getZ(i)),k=r<.01?0:(1+.13*Math.sin(a*3+y*2.2)+.08*Math.sin(a*5-y*6));p.setXYZ(i,p.getX(i)*k+.05*Math.sin(y*4),y*(1+.10*Math.sin(a*2+1)*(y>.9?1:0)),p.getZ(i)*k);}
    }
    const block=shell.toNonIndexed();block.computeVertexNormals();
    S.clear=new T.ShaderMaterial({transparent:true,depthWrite:false,extensions:{derivatives:true},uniforms:{grain:{value:M.grainTex(S)},wave:S.wave,touch:S.touch,palmAt:S.palmAt,clock:S.clock},
      vertexShader:'varying vec3 p,n;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);p=w.xyz;n=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader:`varying vec3 p,n;uniform vec4 wave;uniform float touch,clock;uniform vec3 palmAt;${M.FAST}
        void main(){
          vec3 V=normalize(cameraPosition-p),N=normalize(n+.35*(vec3(n3(p*3.),n3(p*3.+7.),n3(p*3.+13.))-.5));
          float F=pow(1.-abs(dot(N,V)),2.6);
          // Two layers inside the block slide against the surface as the camera moves.
          vec3 a=p-V*.16,b=p-V*.34;
          float cr=pow(1.-abs(n3(a*vec3(2.3,1.1,2.3))*2.-1.),26.)+.6*pow(1.-abs(n3(b*vec3(3.1,1.7,3.1)+9.)*2.-1.),30.);cr*=smoothstep(.42,.66,n3(p*1.7+3.));
          float bub=smoothstep(.80,.90,n3(a*31.))*smoothstep(.45,.7,n3(a*3.+4.));
          float rime=smoothstep(.55,.85,fbm(p*3.3))*.45+smoothstep(.9,.0,p.y)*.35+smoothstep(1.55,2.2,p.y)*.25;
          vec3 R=reflect(-V,N);float sky=smoothstep(.1,.9,R.y)*(.45+.55*n3(R*3.));
          float h=(pow(max(dot(R,normalize(vec3(-.45,.62,-.55))),0.),90.)+pow(max(dot(R,normalize(vec3(.6,.5,.5))),0.),70.)*.5)*smoothstep(.30,.75,n3(p*vec3(5.,2.,5.)));
          vec3 c=vec3(.10,.30,.40)*rime+vec3(.55,.85,.95)*(cr*.42+bub*.30)+vec3(.12,.46,.50)*F*(.5+sky)+vec3(.60,.80,.90)*h*.55;
          float d=distance(p,vec3(0.,1.3,-1.6)),q=wave.x-d,q2=wave.z-d;
          c+=vec3(.12,1.,.82)*(wave.y*exp(-q*q*12.)+wave.w*exp(-q2*q2*12.))*(.22+cr*2.);
          // Where she lays her palm.
          float t=length((p-palmAt)*vec3(1.,1.,.5));
          c+=vec3(.16,1.,.84)*touch*(exp(-t*7.)*.55+cr*exp(-t*2.6)*1.6);
          float al=clamp(.04+rime*.34+F*.42+cr*.30+h*.5,0.,.72);
          gl_FragColor=vec4(c,al);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    SLOTS.forEach(([x,z,yaw,y],k)=>K.put(block,S.clear,x,y-.05,z,k?1.16:.98,k?2.35:2.28,k?1.06:.92,0,yaw+k*1.7,0));
    K.done(new Set([facet]));
    // Find the real surface where her palm will rest.
    root.updateMatrixWorld(true);
    const hit=new T.Raycaster(new T.Vector3(-.17,1.31,1),new T.Vector3(0,0,-1),0,3).intersectObjects(root.children.filter(o=>o.material===S.clear))[0];
    S.glass=hit?hit.point.z:-1;S.palmAt.value.set(-.17,1.31,S.glass);

    // Aurora: the same green the relic burns with.
    const dome=new T.Mesh(new T.SphereGeometry(160,48,24,0,tau,0,Math.PI*.52),new T.ShaderMaterial({side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:S.clock,grain:{value:M.grainTex(S)},call:S.call},
      vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform float clock,call;${M.FAST}
        void main(){float y=max(d.y,.02);vec2 q=d.xz/(y+.22);vec3 c=vec3(0.);
          for(int i=0;i<3;i++){float f=float(i);
            float path=q.y*(.9+f*.2)+1.1+f*1.25+1.1*(n3(vec3(q.x*.55+f*7.,clock*.035,f))-.5)*2.+.35*sin(q.x*1.7+clock*.12+f*2.);
            float cur=exp(-abs(path)*(2.6+f))*smoothstep(0.,.10,path+.25);
            float ray=.45+.75*n3(vec3(q.x*9.+path*1.3,clock*.22,f*3.))*n3(vec3(q.x*2.3,clock*.09,f+4.))*2.;
            c+=mix(vec3(.05,.85,.52),vec3(.32,.18,.85),smoothstep(0.,.55,path+.1*f))*cur*ray*(.62-.13*f);}
          float st=step(.9965,h3(floor(d*230.)))*(.4+.6*h3(floor(d*230.)+3.));
          gl_FragColor=vec4((c*(.75+.6*call)+vec3(.7,.8,1.)*st*.5)*smoothstep(.02,.28,d.y),1.);}`}));
    dome.frustumCulled=false;dome.renderOrder=-900;root.add(dome);
    S.snow=makeMotes(root,S.disp,phone?320:760,0xd6ecff);S.snow.m.size=.026;S.snow.m.blending=T.NormalBlending;
    S.puffs=[];
    for(let i=0;i<7;i++){const o=new T.Sprite(new T.SpriteMaterial({map:softDot(),color:0xbfd8e8,transparent:true,opacity:0,depthWrite:false,fog:false}));root.add(o);S.puffs.push(o);}
  }

  function shore(S){
    const coast=S.coast=new T.Group();S.scene.add(coast);
    const sun='normalize(vec3(-.16,.085,-1.))';
    const water=new T.ShaderMaterial({extensions:{derivatives:true},uniforms:{clock:S.clock,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:`varying vec3 p;uniform float clock;${M.FAST}
        float swell(vec2 q){return n3(vec3(q*vec2(.7,1.7)+vec2(0.,clock*.5),clock*.12))*.6+n3(vec3(q*vec2(2.1,4.9)+vec2(0.,clock*.8),clock*.2))*.28+n3(vec3(q*vec2(6.,12.)+vec2(0.,clock),clock*.3))*.12;}
        vec3 skyc(vec3 r){float u=clamp(r.y,0.,1.);vec3 c=mix(vec3(1.,.55,.30),vec3(.42,.36,.50),smoothstep(0.,.32,u));c=mix(c,vec3(.13,.19,.36),smoothstep(.25,.85,u));
          float k=max(dot(r,${sun}),0.);return c+vec3(1.,.62,.28)*(pow(k,9.)*.45+pow(k,90.)*1.1+pow(k,900.)*5.);}
        void main(){
          vec2 q=p.xz;float D=distance(cameraPosition,p);vec3 V=normalize(cameraPosition-p);
          // The tide breathes: the last wave has just drawn back from her hair.
          float edge=-1.66+.10*sin(q.x*.8+1.)+.16*(n3(vec3(q.x*1.3,1.,clock*.05))-.5)-.40*(.5+.5*sin(clock*.95));
          float reachM=-1.40+.12*sin(q.x*.9+.6)+.14*(n3(vec3(q.x*1.7,4.,1.))-.5);
          float d=edge-q.y;
          float g1=n3(vec3(q*420.,1.)),rip=fbm(vec3(q*vec2(3.,9.),2.)),big=fbm(vec3(q*.7,5.));
          vec3 sand=mix(vec3(.30,.205,.125),vec3(.46,.335,.215),big)*(.80+.34*g1)*(.86+.3*rip);
          float wet=smoothstep(.10,-.22,q.y-reachM);
          sand*=mix(1.,.40,wet);
          float e=.004+.003*D;
          vec3 Ns=normalize(vec3((rip-fbm(vec3((q+vec2(e*3.,0.))*vec2(3.,9.),2.)))*.6,1.,(rip-fbm(vec3((q+vec2(0.,e*3.))*vec2(3.,9.),2.)))*.6));
          float Fs=pow(1.-max(dot(V,Ns),0.),4.);
          float lam=.42+.75*max(dot(Ns,normalize(vec3(-.3,.45,-.8))),0.);
          vec3 c=sand*lam*vec3(1.12,.92,.80)+skyc(reflect(-V,Ns))*wet*(.05+.75*Fs);
          // Sea.
          float a=swell(q),am=min(1.,.35+max(d,0.)*.5);
          vec3 N=normalize(vec3((a-swell(q+vec2(e*4.,0.)))/(e*4.)*.10*am,1.,(a-swell(q+vec2(0.,e*4.)))/(e*4.)*.10*am));
          float F=.03+.97*pow(1.-max(dot(V,N),0.),4.4);
          vec3 body=mix(sand*vec3(.55,.80,.78),vec3(.035,.15,.17),smoothstep(0.,1.6,d));body=mix(body,vec3(.012,.055,.085),smoothstep(1.4,8.,d));
          vec3 R=reflect(-V,N);R.y=abs(R.y);
          vec3 sea=mix(body,skyc(R),F);
          // Foam: a bright lip, lace behind it, and one breaking line further out.
          float cell=abs(n3(vec3(q*vec2(5.,7.)+vec2(0.,clock*.12),clock*.1))-.5)*2.,c2=abs(n3(vec3(q*vec2(13.,17.),clock*.16+3.))-.5)*2.;
          float lace=smoothstep(.34,.05,cell)*.75+smoothstep(.22,.02,c2)*.5;
          float lip=exp(-pow((d-.02)*22.,2.))+exp(-max(d,0.)*2.1)*lace*step(0.,d);
          float bl=-3.7-.35*sin(q.x*.5)-.5*sin(clock*.6);float br=exp(-pow((q.y-bl)*3.2,2.))*smoothstep(.35,.62,n3(vec3(q.x*1.7,clock*.3,2.))+.3*c2);
          float residue=wet*smoothstep(.10,.0,abs(q.y-reachM-.03))*smoothstep(.42,.12,cell)*.35*(1.-smoothstep(0.,.02,d));
          c=mix(c,sea,smoothstep(-.012,.03,d));
          c=mix(c,vec3(.93,.80,.70),clamp(lip+br*.8+residue,0.,.94));
          c=mix(c,vec3(.95,.56,.36),1.-exp(-D*D*.00035));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    const sea=new T.Mesh(new T.PlaneGeometry(260,260),water);sea.rotation.x=-Math.PI/2;sea.position.set(0,.009,-60);coast.add(sea);
    // Dawn, painted by the same formula the water reflects.
    const dawn=new T.Mesh(new T.SphereGeometry(300,40,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock:S.clock,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform float clock;${M.FAST}
        void main(){vec3 r=normalize(d);float u=clamp(r.y,0.,1.);vec3 c=mix(vec3(1.,.55,.30),vec3(.42,.36,.50),smoothstep(0.,.32,u));c=mix(c,vec3(.13,.19,.36),smoothstep(.25,.85,u));
          float k=max(dot(r,${sun}),0.);c+=vec3(1.,.62,.28)*(pow(k,9.)*.45+pow(k,90.)*.9);
          vec2 q=r.xz/(u+.10);float cl=fbm(vec3(q*vec2(.55,1.5)+vec2(clock*.012,0.),clock*.01)),m=smoothstep(.40,.60,cl)*smoothstep(.02,.16,u);
          c=mix(c,mix(vec3(.30,.20,.30),vec3(1.05,.60,.40),smoothstep(.75,.45,cl)+.4*pow(k,4.)),m*.85);c*=.74;
          c+=vec3(1.,.80,.50)*smoothstep(.9994,.9997,k)*3.;
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    dawn.renderOrder=-900;dawn.frustumCulled=false;coast.add(dawn);
    const K=M.kit(coast),far=new T.MeshBasicMaterial({color:new T.Color(.115,.075,.115)}),haze=new T.MeshBasicMaterial({color:new T.Color(.46,.26,.22)}),
      wood=new T.MeshStandardMaterial({color:new T.Color(.085,.050,.042),roughness:.9}),stone=M.stoneMat(S,S.slate,0x3d3331,{dry:1,clean:1});
    const chunk=new T.IcosahedronGeometry(1,2);{
      const p=chunk.attributes.position;for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i),k=.78+.36*Math.abs(Math.sin(a.x*3.1+a.y*2.7)*Math.cos(a.z*3.3+a.x*1.2));p.setXYZ(i,a.x*k,a.y*k*.72,a.z*k);}
      chunk.computeVertexNormals();}
    const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(.8,1,1,9),rib=new T.TorusGeometry(1,.075,6,18,1.62);
    // The wreck she came from: a keel, ribs and a leaning mast in the shallows.
    const w=new T.Vector3(3.6,-.1,-9.2);
    for(let i=0;i<11;i++)for(const d of [1,-1]){
      if((i*7+(d>0?3:0))%6===0)continue;
      const k=i-5,r=1.75-.045*k*k,h=(2.0+.45*Math.sin(i*2.3+d))*(1-.012*k*k);
      K.put(rib,wood,w.x+k*.62,h-.62-.03*k,w.z+k*.23,r,h,1.5,.10,Math.PI/2-.35+(d>0?0:Math.PI),-Math.PI/2);
    }
    for(const [y,l,x] of [[.02,6.4,.1],[.30,5.0,-.5],[.58,3.6,-1.0],[.86,2.0,-1.7]])K.put(box,wood,w.x+x,y,w.z+1.62-x*.36,l,.24,.07,.12,-.35,-.02);K.put(tube,wood,w.x-1.2,1.9,w.z,.10,5.6,.10,.12,0,.42);K.put(tube,wood,w.x-2.0,3.3,w.z,.05,2.3,.05,.2,0,1.95);
    // What is left of the sail, hanging from the yard.
    const cloth=new T.PlaneGeometry(1.9,1.9,14,14);{
      const p=cloth.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),d=(.95-y)/1.9;p.setXYZ(i,x*(1-.35*d)+.12*Math.sin(y*4),.95-(.95-y)*(.62+.38*Math.abs(Math.sin(x*5.3+1))),.22*Math.sin(x*3+y*2)*d);}
      cloth.computeVertexNormals();
    }
    K.put(cloth,new T.MeshStandardMaterial({color:new T.Color(.34,.25,.21),roughness:1,side:T.DoubleSide}),w.x-1.75,2.45,w.z+.1,1,1,1,0,.15,.30);
    for(const [x,z,a,l] of [[1.55,-1.25,.5,1.3],[-1.9,.55,-.7,1.0],[2.4,.9,1.9,.7],[-2.6,-1.3,.2,.8]])K.put(box,wood,x,.045,z,.15,.055,l,.03,a,.05);
    for(let i=0;i<(phone?90:190);i++){const x=(rnd()-.5)*11,z=2.6-rnd()*4.3,k=.010+.055*rnd()**4;if(Math.hypot(x,z+.7)<1.25&&k>.013)continue;K.put(chunk,stone,x,k*.35,z,k*1.4,k,k*1.1,0,rnd()*6);}
    for(const [x,z,k] of [[-3.3,-2.3,.55],[-3.9,-1.7,.34],[4.2,-1.2,.42],[-5.2,-3.4,.95],[5.6,-2.6,.8]])K.put(chunk,stone,x,k*.12,z,k*1.2,k,k,.1,k*9);
    for(const [x,y,z,a,h] of [[-58,2,-120,30,16],[-88,2,-105,30,30],[-36,0,-130,16,8],[82,2,-120,34,24],[60,0,-140,22,11]])K.put(chunk,z<-125?haze:far,x,y,z,a,h,18,0,x);
    K.done(new Set([box,tube,rib]));
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{...data,malG:null});
    S.slate=data.maps.slate;
    S.clock={value:0};S.gleam={value:0};S.wave={value:new T.Vector4()};S.touch={value:0};S.call={value:0};S.palmAt={value:new T.Vector3()};
    S.lyra.root.visible=false;S.tear.visible=false;
    S.hallOnly=scene.children.filter(o=>o!==S.champ.root&&o!==S.lyra.root&&o!==S.sky.mesh&&!o.isLight);
    glacier(S,data.environment);shore(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    S.hall0={fog:scene.fog.color.clone(),den:scene.fog.density,rift:S.rift.color.clone(),riftP:S.rift.position.clone(),v:S.riftV.color.clone(),vi:S.riftV.intensity,vp:S.riftV.position.clone(),hi:S.hemi.intensity,hc:S.hemi.color.clone(),hg:S.hemi.groundColor.clone(),mint:S.mint.color.clone(),mind:S.mint.distance};
    // The breath itself, as light.
    S.breath=makeMotes(scene,S.disp,phone?120:260,0x8dffe4);S.breath.m.size=.024;
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0,walk=0){
    A.root.visible=true;A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.45,speed:walk||.6});
    if(walk&&A.cur){
      A.travel=(A.travel||0)+Math.hypot(x-(A.px??x),z-(A.pz??z));A.cur.timeScale=0;
      A.cur.time=((A.travel/1.16+.034)%1)*A.cur.getClip().duration;
    }
    A.px=x;A.pz=z;A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }
  function rise(m,strength,place){
    m.m.opacity=strength;m.pts.visible=strength>.004;if(!m.pts.visible)return;
    for(let i=0;i<m.count;i++){const k=i*4,p=place(m.seed[k],m.seed[k+1],m.seed[k+2],m.seed[k+3]);m.p[i*3]=p[0];m.p[i*3+1]=p[1];m.p[i*3+2]=p[2];}
    m.pts.geometry.attributes.position.needsUpdate=true;
  }
  function gameSky(S,t,open,day){
    const U=S.sky.U;U.uTime.value=t;U.uOpen.value=open;if(!S.sky.game)return;
    U.uRiftScale.value=RIFT_BASE*Math.max(.001,open);U.uRiftBolt.value=0;U.uDay.value=day;U.uNight.value=1-day;
  }

  function direct(S,t,dt,skip){
    const cold=t<FALL,beach=t>=SHORE,A=S.champ,eye=S.eyeLight,small=S.camera.aspect<1?.8:1;
    S.clock.value=t;S.cold.visible=cold;S.coast.visible=beach;S.sky.mesh.visible=!beach;
    S.flash=Math.max(pulse(15.18,15.55,15.62,16.2,t)*.82,pulse(26.7,27.24,27.34,28.5,t)*.95);
    S.glint.visible=false;
    if(cold){
      S.ground.value=.012;S.lyra.root.visible=false;for(const o of S.hallOnly)o.visible=false;S.breath.pts.visible=false;
      const walk=s(-1.6,9.0,t),touch=s(TOUCH-1.1,TOUCH+.5,t),reach=t<11.1?touch:0,know=s(11.4,13.6,t);
      act(A,dt,.03,lerp(5.0,S.glass+.63,walk),Math.PI,3-9*pulse(2.5,5,7.4,9,t)+3*touch-7*know,6*pulse(6,7,8.2,9.2,t),walk<.996?.7:0);
      // Her palm meets the ice where the other hand would be.
      palm(A,'l',v(-.17,1.31-.02*know,S.glass+.018+.16*(1-reach)),v(.05,1,-.12),v(0,-.10,-1),v(-.62,.86,.05),reach,.98);
      // The fingers hold back from the cold, then meet the ice one by one.
      if(reach)fingers(A,'l',HAND.map((a,i)=>a+[14,18,20,20,6][i]*(1-s(9.45+.09*i,9.95+.09*i,t))));
      const call=(a)=>[Math.max(0,t-a)*4.2,t<a?0:Math.exp(-(t-a)*.85)];
      const [r1,k1]=call(5.86),[r2,k2]=t<13.1?call(TOUCH+.45):call(13.1);
      S.wave.value.set(r1,k1,r2,k2);S.touch.value=touch*(.50+.15*Math.sin(t*2.1));S.call.value=Math.max(k1,k2);
      S.frostGlow.value=.25+.75*Math.max(k1,k2);
      gameSky(S,t,.02,.02);
      S.scene.fog.color.setRGB(.030,.085,.150);S.scene.fog.density=.040;
      S.hemi.color.setRGB(.50,.52,.70);S.hemi.groundColor.setRGB(.06,.13,.22);S.hemi.intensity=.62;
      S.rift.position.set(-7,13,-9);S.rift.color.setHex(0xc4d6ff);S.rift.intensity=.95;
      S.riftV.position.set(9,7,-6);S.riftV.color.setHex(0x8fb4ff);S.riftV.intensity=.30;
      S.ember.intensity=0;S.mint.color.setHex(0x4dffd8);S.mint.distance=5.5;S.mint.position.set(-.1,1.35,-.86);S.mint.intensity=(.30*reach+.6*Math.max(k1,k2))*(1-.7*during(11.1,FALL,t));
      const h=A.headPos(v());
      eye.position.copy(h).add(v(.55,.22,-.80));eye.color.setHex(0xffe6d8);eye.intensity=(.28+.34*during(11.1,FALL,t))*small;
      if(skip)return;
      rise(S.snow,.85,(a,b,c,d)=>{const y=(a-t*(.030+.035*b)+9)%1;return [(c-.5)*13+.5*Math.sin(t*.5+a*30)+t*.12*(b-.2),y*6,(d-.5)*13+.4*Math.cos(t*.4+b*20)+.5];});
      const mouth=h.clone().add(v(0,.02,-.14));
      S.puffs.forEach((o,i)=>{const u=((t*.42+i/7*1.0)%1),on=((t*.42+i/7)%3)<1.6?1:0;
        o.position.copy(mouth).add(v(.05*Math.sin(i*3+t),.10*u,-.05-.26*u));o.scale.setScalar(.06+.26*u);o.material.opacity=on*.085*Math.sin(Math.PI*u)*s(9,10,t);});
      return;
    }
    // The Citadel, and the shore: one body, one pose.
    if(!S._primed){S._primed=true;pilot.direct(S,15.51,.96,true);pilot.direct(S,16.47,.60,true);}
    const O=S.hall0;
    pilot.direct(S,beach?18.91+.17*s(29,33,t):t+1.53,dt,skip);
    S.glint.visible=false;S.hemi.color.copy(O.hc);S.hemi.groundColor.copy(O.hg);S.hemi.intensity=O.hi;S.mint.color.copy(O.mint);S.mint.distance=O.mind;
    for(const o of S.hallOnly)if(o!==S.blade&&o!==S.glint)o.visible=!beach;
    const h=A.headPos(v());
    if(!beach){
      S.ground.value=.003;S.lyra.root.visible=true;
      gameSky(S,t,1,0);
      S.scene.fog.color.copy(O.fog);S.scene.fog.density=O.den;S.rift.position.copy(O.riftP);S.rift.color.copy(O.rift);S.riftV.position.copy(O.vp);S.riftV.color.copy(O.v);S.riftV.intensity=O.vi;
      eye.color.setHex(0xffe6d2);eye.position.copy(h).add(v(-.55,.80,.30));eye.intensity=.62*during(FALL,SHORE,t)*small;
      if(!skip){
        const go=pulse(18.6,20.2,26.9,27.3,t),last=s(24.6,26.8,t),lip=h.clone().add(v(-.02,.12,.09));
        rise(S.breath,go*(.35+.6*last),(a,b,c,d)=>{const u=(a+t*(.10+.10*b+.10*last))%1,q=c*tau+u*5,r=(.012+.10*u+.20*u*u)*(.4+d);return [lip.x+Math.sin(q)*r-.20*u*u,lip.y+u*(.55+1.3*last),lip.z+Math.cos(q)*r-.35*u*u];});
      }
      return;
    }
    S.ground.value=.01;S.lyra.root.visible=false;A.root.visible=true;S.ash.pts.visible=false;S.blade.visible=false;
    // A little sand under her head turns her face to the sky.
    rotBone(A,'neck_01',X,14);rotBone(A,'Head',X,17+3*s(33,34.6,t));rotBone(A,'Head',Y,-5);
    S.scene.fog.color.setRGB(.95,.56,.36);S.scene.fog.density=.006;
    S.hemi.color.setRGB(.62,.60,.86);S.hemi.groundColor.setRGB(.50,.30,.18);S.hemi.intensity=.62;
    S.rift.position.set(-4,5.2,-19);S.rift.color.setHex(0xffb072);S.rift.intensity=1.55;
    S.riftV.position.set(6,9,8);S.riftV.color.setHex(0x9aa9e8);S.riftV.intensity=.26;
    S.ember.intensity=0;S.mint.intensity=0;
    eye.color.setHex(0xffead8);eye.position.copy(h).add(v(-.45,.85,.25));eye.intensity=.55*small;
    if(skip)return;
    const fall=pulse(27.3,28.2,33.0,33.9,t),k=s(27.3,32.6,t);
    rise(S.breath,fall*.55,(a,b,c,d)=>{const u=(a+t*(.12+.10*b))%1,w=1-u,q=c*tau+u*4,r=(.02+.34*w*w)*(.4+d);return [h.x+Math.sin(q)*r+.25*w*w,h.y+.12+w*w*lerp(2.6,1.2,k),h.z+.05+Math.cos(q)*r-.5*w*w];});
  }

  function shots(S){
    const list=[];
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(who,x,y,z)=>()=>S[who].headPos(v()).add(v(x,y,z));
    const stat=(k,x,y,z)=>()=>S.frozen[k].headPos(v()).add(v(x,y,z));
    take(0,5.7,46,[1.55,.62,7.2],[.95,.95,5.6],[0,3.0,-4],[0,1.75,-2.6]);
    take(5.7,8.5,33,stat(1,1.05,-.10,1.75),stat(1,.72,-.06,1.45),stat(1,.10,-.06,0),stat(1,.05,-.04,0));
    take(8.5,11.1,36,[-.86,1.60,.62],[-.74,1.56,.34],[-.02,1.42,-1.2],[-.03,1.43,-1.2]);
    take(11.1,FALL,33,at('champ',.17,-.06,-.95),at('champ',.12,-.04,-.78),at('champ',-.01,.0,0),at('champ',.0,.015,0));
    take(FALL,19.6,42,[3.30,1.25,.55],[1.95,.92,-.35],[0,.78,-.72],[.02,.45,-.86]);
    take(19.6,22.81,33,[-.34,1.46,-.40],[-.28,1.32,-.24],[.05,.40,-1.06],[.07,.51,-.93]);
    take(22.81,SHORE,31,[-.24,1.28,-.28],[-.15,1.13,-.38],[.07,.51,-.93],[.065,.54,-.95]);
    take(SHORE,29.7,31,at('champ',-.18,.88,.44),at('champ',-.22,.96,.50),at('champ',.0,.04,.0),at('champ',.0,.03,.02));
    take(29.7,32,46,[-2.35,.95,1.35],[-3.3,1.35,2.35],[.12,.42,-1.7],[.15,.72,-2.5]);
    take(32,END,30,at('champ',-.14,.86,.42),at('champ',-.09,.68,.33),at('champ',.0,.045,.0),at('champ',.0,.055,.0));
    return list;
  }
  function overlay(S,t){
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(34.75,35.8,t));
    f.background=flash>black?'#effdf8':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['V   ·   FROSTPEAK','The Signal',pulse(.45,1.25,3.05,3.95,t)];
  }
  C.coast={shore};
  window.CR_MEMORY_LIST?.splice(2,0,['the_signal','The Signal']);
  C.register('the_signal',{name:'The Signal',END,BASE,MUSIC:{file:'score_the_signal.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch_frost',badge:'V   ·   FROSTPEAK',thumbnail:BASE+'the_signal.webp',stone:true,
    environment:['../heroes/hero_arcanist','../heroes/hero_vanguard','../heroes/hero_ranger','../heroes/hero_berserker']});
})();
