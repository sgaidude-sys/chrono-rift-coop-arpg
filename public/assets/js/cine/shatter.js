// SHATTER THE THRONE. One blow, and the first morning in four hundred years.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry,B=C?.breach,H=C?.citadel;
  if(!pilot||!M||!B||!H)return;
  const T=THREE,{V3:v,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const {relic,rise,acting}=B,{hall,act,DY,CZ,CY,CR}=H;
  const END=30,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[{t:15.3,file:'../../../assets/audio/voice/arc_shatter.mp3',text:'It’s over. Look at the sky. Thank you, my friend.'}];
  const FACE=5.05,SWING=9.0,HIT=9.74,BREAK=10.15,DAWN=14.6,SKY=19.66,LAST=24.94,HZ=-1.55,CROWN=[0,1.27,-2.50];
  const face=t=>during(FACE,SWING,t)+during(DAWN,SKY,t)+during(LAST,END,t);
  const look=t=>[1,.22+.12*face(t),.95,.76+.14*s(11,16,t)];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_shatter.mp3'],0,0);
    if(music){
      const g=music.g.gain,d=files[LINES[0].file]?.duration||4.5,l=LINES[0];
      for(let t=from;t<END;t+=.1)g.linearRampToValueAtTime(.54*s(0,.9,t)*(1-s(28.4,29.8,t))*(1-.58*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t)),at(t));
    }
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};to(1,.025);to(9.6,.02);to(9.9,.12);to(13.5,.05);to(19.6,.03);to(21.4,.075);to(24.6,.05);to(29.7,0);}
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    cue(step,1.2,.40,.7);cue(bell,1.3,.16,.5);cue(back,5.41,.40);
    cue(glass,HIT,.70);cue(glass,HIT+.08,.50,.51);cue(step,HIT+.05,.78,.61);cue(bell,HIT+.02,.30,.84);
    // The dial comes down in waves.
    for(let i=0;i<20;i++)cue(glass,BREAK+.08+i*.15+.05*Math.sin(i*7),.27*(1-i/24),.75+.5*Math.abs(Math.sin(i*3.1)),1.4);
    [10.7,11.2,11.75,12.3].forEach((t,i)=>cue(step,t,.42-.07*i,.5+.06*i));
    cue(bell,14.8,.35,1.4);cue(bell,18.4,.10,2.1);
    for(let i=0;i<4;i++)cue(back,20.2+i*.55,.07,1.7+.15*i);
  }

  // Seven fragments of one crown: worked metal, with a coal in every setting.
  function crown(S){
    const g=S.crown=new T.Group();S.scene.add(g);S.frag=[];
    const metal=S.crownMetal=new T.MeshStandardMaterial({color:new T.Color(.46,.27,.085),metalness:.88,roughness:.30,emissive:new T.Color(.10,.040,.006)});
    const dark=new T.MeshStandardMaterial({color:new T.Color(.055,.045,.06),metalness:.8,roughness:.42});
    const coal=S.coal=new T.MeshBasicMaterial({color:new T.Color(1.5,.78,.26)});
    const span=tau/7,r=.33,arc=(rad,w,h)=>{
      const sh=new T.Shape();sh.absarc(0,0,rad+w,.03,span-.03,false);sh.absarc(0,0,rad,span-.03,.03,true);sh.closePath();
      return new T.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:1,curveSegments:10}).rotateX(-Math.PI/2);};
    const band=arc(r,.016,.075),lip=arc(r-.004,.026,.012),spike=new T.CylinderGeometry(0,.034,.235,4,1),thin=new T.CylinderGeometry(0,.017,.125,4,1),gem=new T.OctahedronGeometry(.021);
    for(let i=0;i<7;i++){
      const o=new T.Group(),q=new T.Group();o.add(q);
      const add=(geo,m,x=0,y=0,z=0)=>{const n=new T.Mesh(geo,m);n.position.set(x,y,z);n.castShadow=true;q.add(n);return n;};
      const put=(geo,m,a,rad,y)=>{const n=add(geo,m,Math.cos(a)*rad,y,-Math.sin(a)*rad);n.rotation.y=a;return n;};
      add(band,dark);add(lip,metal,0,-.006,0);add(lip,metal,0,.070,0);
      const mid=span/2;const sp=put(spike,metal,mid,r+.010,.195);sp.scale.z=.55;sp.scale.x=.5;
      put(thin,metal,mid-.27,r+.008,.14).scale.x=.6;put(thin,metal,mid+.27,r+.008,.14).scale.x=.6;
      const j=put(gem,coal,mid,r+.024,.040);j.scale.set(.6,1.35,1);
      // Turn each piece about its own middle once it is free.
      const c=v(Math.cos(mid)*r,.05,-Math.sin(mid)*r);q.position.copy(c).negate();o.position.copy(c);
      const h=new T.Group();h.rotation.y=i*span;h.add(o);g.add(h);
      S.frag.push({o,c,r:[rnd(),rnd(),rnd(),rnd()]});
    }
    g.scale.setScalar(1.15);
  }

  function glassfall(S){
    const n=phone?260:680,geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([0,.62,0,-.5,-.34,0,.44,-.42,0],3));geo.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));
    const m=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{dawn:S.dawn},
      vertexShader:`varying vec3 n,p;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);p=w.xyz;n=normalize(mat3(instanceMatrix)*vec3(0.,0.,1.));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:`varying vec3 n,p;uniform float dawn;
        void main(){vec3 V=normalize(p-cameraPosition),N=normalize(n),R=reflect(V,N);float f=pow(1.-abs(dot(V,N)),3.);
          vec3 key=mix(vec3(.55,.65,1.),vec3(1.5,.85,.42),dawn);
          float glint=pow(max(0.,dot(R,normalize(vec3(.1,.25,-1.)))),24.);
          vec3 c=mix(vec3(.12,.14,.24),key*.45,.35+.4*max(0.,-R.z))+key*glint*2.2;
          gl_FragColor=vec4(c,.30+.45*f+.6*glint);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    const o=S.shards=new T.InstancedMesh(geo,m,n);o.frustumCulled=false;o.renderOrder=5;S.scene.add(o);
    S.pieces=Array.from({length:n},()=>{const r=Math.sqrt(rnd())*.97,a=rnd()*tau;return {r,x:CR*r*Math.cos(a),y:CY+CR*r*Math.sin(a),t:BREAK+r*1.25+rnd()*.75,vx:(rnd()-.5)*2.4+Math.cos(a)*1.0,vy:rnd()*2.2-.2+Math.sin(a)*.9,vz:.8+4.6*rnd()*rnd()+1.2*(1-r),k:.10+.52*rnd()**2,s:[rnd()*6-3,rnd()*6-3,rnd()*4-2],o:[rnd()*6,rnd()*6,rnd()*6]};});
    S.dummy=new T.Object3D();
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.clock={value:0};S.warm={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;S.lyra.root.visible=false;
    scene.fog.density=.026;
    acting.loosen(S);hall(S,{loose:true});S.beam.material.uniforms.lit={value:0};relic(S);crown(S);glassfall(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    let k=0;S.vein=new T.MeshStandardMaterial({color:0x9a7a48,metalness:.5,roughness:.35,emissive:new T.Color(1.,.55,.18),emissiveIntensity:0});
    S.blade.traverse(o=>{if(o.isMesh){if(k===2||k===3)o.material=S.vein;k++;}});
    S.dust=makeMotes(scene,S.disp,phone?200:460,0xffd9a8);S.dust.m.size=.018;
    S.spray=makeMotes(scene,S.disp,phone?120:300,0xffb050);S.spray.m.size=.026;
    S.trail=makeMotes(scene,S.disp,phone?40:80,0xffc873);S.trail.m.size=.016;
    S.basis=new T.Matrix4();
  }

  // Sword and relic follow a hand, a direction and the way the gem faces.
  function carry(S,A,h,dir,gemTo,pole,power){
    dir.normalize();const left=v(-1,0,0);left.addScaledVector(dir,-left.dot(dir)).normalize();
    const along=v().crossVectors(left,dir).normalize(),gem=gemTo.clone();gem.addScaledVector(dir,-gem.dot(dir)).normalize();const side=v().crossVectors(gem,dir).normalize();
    palm(A,'r',h,along,left,pole,1,.03);
    S.blade.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,gem,dir));
    S.blade.position.copy(h).addScaledVector(dir,.052);S.blade.updateMatrixWorld(true);
    const at=S.blade.localToWorld(v(0,.046,.067));
    S.seal.position.copy(at);S.seal.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,dir.clone().negate(),gem));S.seal.scale.setScalar(.80);
    S.blade.visible=S.seal.visible=S.core.visible=A.root.visible;
    S.core.position.copy(at).addScaledVector(gem,.012);S.core.quaternion.copy(S.camera.quaternion);S.core.scale.setScalar(.66);S.core.material.uniforms.power.value=power;
    return at;
  }

  function direct(S,t,dt,skip){
    const A=S.champ,small=S.camera.aspect<1?.8:1,hit=t-HIT,broke=t>=HIT?1:0;
    S.clock.value=t;
    const day=s(BREAK-.1,DAWN,t);S.dawn.value=s(HIT-.2,13,t);
    S.shat.value=t<BREAK?0:.02+1.05*s(BREAK,BREAK+2.6,t);
    S.lit.value=(.17+.42*s(3.9,6.5,t))*(1-.6*day)+.8*pulse(HIT,HIT+.05,HIT+.1,HIT+1.2,t);
    S.arms.value.set(-.52,-1.02);
    // The works jolt once and never move again.
    const jolt=broke*Math.exp(-hit*3)*Math.sin(hit*34);
    for(const [m,w] of S.gears)m.rotation.z=2.1*w+.03*jolt*w;
    const fell=clamp(t-BREAK-.55,0,3);S.pend.rotation.z=.09+.10*jolt;S.pend.position.y=15.5-4.9*fell*fell;S.pend.visible=fell<1.7;
    {const k=S.lit.value*(1-s(BREAK,BREAK+1.5,t));S.beam.material.uniforms.lit.value=k;S.beam.visible=k>.002;}

    // Her blow.
    const lift=s(6.3,8.5,t),cut=t<HIT?Math.pow(clamp((t-(HIT-.34))/.34,0,1),2.2):1,rest=s(11.0,13.0,t),wrist=s(11.35,13.55,t),pt=Math.max(0,t-12.9);
    const ease=t<HIT?0:pulse(HIT,HIT+.02,HIT+.35,HIT+1.2,t);
    act(A,dt,0,HZ,Math.PI,-5+4*lift+7*cut*(1-rest)-7*during(DAWN,SKY,t)*s(16.8,18.4,t)-11*during(SKY,LAST,t),0,0);
    A.root.position.y=0;
    rotBone(A,'spine_02',Y,-13*lift*(1-cut)+17*cut*(1-rest));rotBone(A,'spine_02',X,-3*lift*(1-cut)+11*cut*(1-rest));A.root.updateMatrixWorld(true);
    // Filled before the blow, emptied long after it. The breath that follows is the first easy one.
    acting.breathe(A,1.1*acting.breath(t,7.5,8.6,9.55,1.1,.35)-.7*pulse(HIT,HIT+.3,12.2,13.4,t)+acting.breath(t,14.75,15.5,15.7,.8,1.2)+acting.breath(t,18.5,19.4,20.2,.9,1.4)+acting.breath(t,25.3,26.3,26.5,1,1.3));
    acting.tilt(A,2.6*pulse(17.6,18.7,SKY,SKY+.1,t));
    // Cold air drops from the dial, then the morning comes in through it. The cloth hears about both late.
    {const u=Math.max(0,t-HIT-.22),blow=u>0?s(0,.25,u)*Math.exp(-u*.62)*(.72+.28*Math.cos(u*2.9)):0,air=s(13.2,16,t)*(.62+.38*Math.sin(t*1.15)),k=.16*blow+.030*air;
      acting.trail(S,t,.05*blow*Math.sin(u*2.1)+.020*air+.05*s(SKY,21.4,t)*(1-s(23.5,25.5,t)),.40*k,k);}
    const z=HZ,low={h:v(.31,.90,z-.12),d:v(.12,-.52,-.85),g:v(.9,.3,-.2),p:v(.50,1.0,z+.10)},
      high={h:v(.33,1.60,z-.10),d:v(.16,.86,.42),g:v(.2,.3,-1),p:v(.72,1.28,z-.02)},
      strike={h:v(.12,1.17,z-.47),d:v(-.14,-.12,-.98),g:v(.35,1,.1),p:v(.52,1.05,z-.12)};
    const q={};for(const k of ['h','d','g','p'])q[k]=low[k].clone().lerp(high[k],lift).lerp(strike[k],cut).lerp(low[k],k==='h'||k==='p'?rest:wrist);
    // The arm comes down first. The wrist follows, dips past its rest and comes back once.
    {const w=s(0,.25,pt)*Math.exp(-pt*2.3);q.d.y-=.13*w*Math.cos(pt*5.2);q.d.x+=.05*w*Math.sin(pt*5.2);q.h.y-=.010*w*Math.cos(pt*5.2-.6);}
    if(cut>0&&cut<1)q.h.y+=.10*Math.sin(cut*Math.PI);
    q.h.y+=.012*jolt*ease;
    // Her voice leaves the relic with the last word.
    const says=pulse(15.0,15.5,18.9,19.6,t),leave=s(17.7,22.8,t),power=t<17.7?.24+.30*lift*(1-broke)+.55*says*(.75+.25*Math.sin(t*9)*Math.sin(t*5.3)):0;
    const at=carry(S,A,q.h,q.d,q.g,q.p,power);
    S.vein.emissiveIntensity=(.3+1.3*lift*(1-rest))*(1-leave);S.relicBrass.emissive.setRGB(.24*(1-leave)+.02,.10*(1-leave)+.01,.02*(1-leave));
    let soul=at.clone();
    if(t>=17.7){
      const hd=A.headPos(v()),k=s(17.6,18.7,t),a=t<SKY?at.clone().lerp(hd.clone().add(v(.30,.05,-.30)),k):hd.clone().add(v(.30,.05,-.30)).lerp(v(-2.6,8.6,CZ-5),Math.pow(clamp((t-SKY)/4.6,0,1),1.35));
      a.x+=.05*Math.sin(t*2.6);a.y+=.03*Math.sin(t*3.3);soul=a;
      S.core.visible=t<LAST;S.core.position.copy(a);S.core.scale.setScalar(t<SKY?.62:.75+2.6*s(SKY,LAST,t));S.core.material.uniforms.power.value=1.25*(1-s(23.6,24.9,t));
    }

    // The crown, whole and then not.
    S.crown.visible=!(during(FACE,SWING,t)||t>=LAST);
    if(t<FACE)S.crown.position.set(0,DY+2.05+.03*Math.sin(t*1.1),-5.35);else S.crown.position.set(CROWN[0],CROWN[1]+.022*Math.sin(t*1.1)*(1-broke),CROWN[2]);S.crown.scale.setScalar(t<FACE?1.9:.88);S.crown.rotation.set(.16,t<HIT?t*.22:HIT*.22,0);
    const burn=(.30+.70*s(3.9,5,t))*(1-.75*s(HIT+.8,HIT+3,t));S.coal.color.setRGB(1.5*burn,.78*burn,.26*burn);
    S.frag.forEach((f,i)=>{
      const e=Math.max(0,hit),k=1-Math.exp(-e*1.9),out=v().copy(f.c).setY(0).normalize();
      const land=Math.min(e,.62+.25*f.r[2]);
      f.o.position.copy(f.c).addScaledVector(out,(1.0+1.3*f.r[0])*k).add(v(0,(1.7+1.2*f.r[1])*land-4.9*land*land*1.15,0));
      f.o.rotation.set((5+6*f.r[1])*land,(3+7*f.r[2])*land,(4+5*f.r[3])*land);
    });

    // The last chains run out through the floor of the picture and leave the morning whole.
    S.chains.forEach((c,i)=>{const e=Math.max(0,t-BREAK-[1.55,1.15,1.95,1.7][i]);c.position.y=9.5-4.9*e*e;c.visible=c.position.y>-4.6;});

    // The throne comes apart from the top down.
    for(const p of S.loose){
      const top=clamp((p.y-DY)/4.6,0,1),e=Math.max(0,t-(BREAK+.35+(1-top)*1.0+p.r[0]*.35)),h=Math.max(.02,p.y-DY-.10-.18*p.r[1]),tf=Math.sqrt(h/4.9),k=Math.min(e,tf),m=k/tf,sink=0;
      p.o.position.set(p.x+(p.r[2]-.5)*2.6*k+p.x*.5*k,p.y-4.9*k*k-sink,p.z+(p.r[3]*1.9-.1)*k*(top>.05?1:.2));
      p.o.rotation.set(p.rx+(p.r[1]*1.5+.1)*m*(top>.12?1:.12),p.ry+(p.r[2]-.5)*1.6*m,p.rz+(p.r[3]-.5)*2.6*m*(top>.12?1:.15));
    }

    // Six cloaks, and nothing holding them any more.
    S.cloaks.forEach((g,i)=>{
      const c=g.children[g.children.length-1],e=Math.max(0,t-(20.4+[1.5,.7,1.0,.35,.5,0][i])),late=Math.max(0,t-BREAK-.25-.09*i),gust=.40*s(0,.7,late)*Math.exp(-late*.42)*(.70+.30*Math.cos(late*2.2+i*.4))*(1-s(DAWN+3,SKY-.2,t))+s(SKY-.2,21,t)*.6;
      g.rotation.x=0;g.rotation.z=.014*Math.sin(t*.7+i*2.1);
      c.rotation.x=-gust*(.75+.25*Math.sin(t*3.1+i*1.9))-e*.55;
      if(!c.home)c.home=c.position.clone();
      const yaw=g.rotation.y,wx=-Math.sign(g.position.x)*.75*e*e*.5+.2*Math.sin(e*2+i),wz=-2.1*e*e,wy=1.05*e*e+.5*e;
      c.position.copy(c.home).add(v(wx*Math.cos(yaw)-wz*Math.sin(yaw),wy+.55*gust,wx*Math.sin(yaw)+wz*Math.cos(yaw)));
      c.rotation.z=.5*Math.sin(e*1.7+i)*Math.min(1,e);c.rotation.y=e*.7;c.visible=e<4;
    });

    const F=S.scene.fog.color;F.setRGB(lerp(.014,.23,day),lerp(.013,.135,day),lerp(.026,.105,day));S.scene.fog.density=lerp(.026,.013,day);
    S.rift.position.set(lerp(-2.6,1.6,day),lerp(9.5,5.6,day),-13);S.rift.color.setRGB(lerp(.80,1,day),lerp(.86,.74,day),lerp(1,.48,day));
    S.rift.intensity=lerp(.30+.55*S.lit.value,1.65,day)*(face(t)?lerp(.7,.34,day):1);
    S.riftV.position.set(-5,6.5,8);S.riftV.color.setRGB(lerp(.70,1,day),lerp(.72,.74,day),lerp(1,.56,day));S.riftV.intensity=lerp(.50,.42,day);
    S.hemi.color.setRGB(lerp(.34,.78,day),lerp(.36,.60,day),lerp(.54,.50,day));S.hemi.groundColor.setRGB(lerp(.20,.46,day),lerp(.15,.29,day),lerp(.17,.20,day));S.hemi.intensity=lerp(.60,.80,day);
    // Crown-light on her face, then the ordinary light of day.
    S.ember.color.setRGB(1,.70,.34);S.ember.distance=5;S.ember.position.set(...CROWN).add(v(.18,-.02,.10));S.ember.intensity=(.75*burn+.06*Math.sin(t*5)+3.2*pulse(HIT,HIT+.03,HIT+.12,HIT+1.1,t))*(1-day)*small*(t>=FACE&&t<SWING?.62:1);
    S.mint.color.setRGB(1,.70,.36);S.mint.distance=2.6;S.mint.position.copy(soul).add(v(0,.02,-.06));S.mint.intensity=t>=17.7&&t<SKY?.42*small:A.root.visible?power*.30*small:0;
    const eye=S.eyeLight,hd=A.headPos(v());eye.position.copy(hd).add(v(-.44,.26,-.80));eye.color.setRGB(1,.92,.86);eye.intensity=(face(t)?lerp(.34,.24,day):.10)*small;
    S.flash=.88*pulse(HIT-.02,HIT+.05,HIT+.09,HIT+.55,t)*during(HIT-.03,END,t);
    if(skip)return;

    S.shards.visible=t>BREAK&&t<LAST;
    if(S.shards.visible){
      S.pieces.forEach((p,i)=>{const o=S.dummy,e=Math.max(0,t-p.t),fy=p.y+p.vy*e-4.9*e*e,down=fy<.03,te=down?(p.vy+Math.sqrt(p.vy*p.vy+19.6*(p.y-.03)))/9.8:e;
        o.position.set(p.x+p.vx*te,down?.03:fy,CZ+.1+p.vz*te);o.rotation.set(down?Math.PI/2:p.o[0]*Math.min(1,e*3)+p.s[0]*e,down?0:p.s[1]*e,p.o[2]+p.s[2]*te);o.scale.setScalar(e>0?p.k:0);o.updateMatrix();S.shards.setMatrixAt(i,o.matrix);});
      S.shards.instanceMatrix.needsUpdate=true;
    }
    const cp=S.camera.position,fw=S.camera.getWorldDirection(v());
    rise(S.dust,.45+.25*day,(a,b,c,d)=>{const k=.6+9*d*d,w=.5+k*.62,x=(((a+t*.010*(1+b)*(1+day))%1)-.5)*2*w,y=(((c+t*.012*(.4+b)*(day*2-1))%1+1)%1-.5)*1.3*w;
      return [cp.x+fw.x*k+x*-fw.z+.05*Math.sin(t*.8+a*40),cp.y+fw.y*k+y+.04*Math.sin(t*.6+b*30),cp.z+fw.z*k+x*fw.x];});
    rise(S.spray,broke*Math.max(0,1-hit*.36),(a,b,c,d)=>{const e=Math.max(0,hit),q1=a*tau,k=(1-Math.exp(-e*2.6))*(.5+2.6*b);return [CROWN[0]+Math.cos(q1)*k*(1-.5*c),CROWN[1]+(c-.35)*k*1.3+.35*e*d-.18*e*e,CROWN[2]+Math.sin(q1)*k*.8];});
    rise(S.trail,t>=17.7?.8*(1-s(22.4,24,t)):0,(a,b,c,d)=>{const e=(a+t*.42*(.6+b))%1,w=.03+.16*e;return [soul.x+(c-.5)*w,soul.y-.36*e*(t<SKY?1:2.5),soul.z+(d-.5)*w];});
  }

  function shots(S){
    const list=[],tall=S.camera.aspect<1;
    const take=(a,b,fov,p0,p1,l0,l1=l0,e='io')=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e});};
    const at=(x,y,z)=>()=>S.champ.headPos(v()).add(v(x,y,z));
    take(0,FACE,44,[tall?.55:1.75,1.0,5.6],[tall?.45:1.35,1.15,3.6],[0,tall?6.6:4.3,CZ],[0,tall?5.4:3.7,CZ]);
    take(FACE,SWING,34,at(-.18,-.05,-1.30),at(-.10,-.03,-1.16),at(.05,-.05,0),at(.07,-.02,0));
    take(SWING,BREAK,40,[1.05,1.98,-4.75],[.92,1.94,-4.45],[.03,1.40,-1.95],[.02,1.37,-1.95]);
    take(BREAK,DAWN,50,[tall?-.6:-1.9,1.25,3.8],[tall?-.5:-1.35,1.65,5.6],[0,4.0,CZ],[0,5.0,CZ]);
    take(DAWN,SKY,32,at(-.16,-.06,-1.32),at(-.08,-.02,-1.12),at(.03,-.05,0),at(.05,.0,0));
    take(SKY,LAST,52,[tall?.5:1.55,1.15,3.4],[tall?.3:.85,1.55,2.1],[0,3.9,CZ],[.1,5.3,CZ]);
    take(LAST,END,33,at(-.30,-.14,-2.05),at(-.12,-.05,-1.32),at(.02,-.16,0),at(.02,-.05,0));
    return list;
  }
  // Daylight finds her eyes before it finds her voice; then they follow the light that is leaving.
  function eyes(S,t){
    acting.gaze(S,-.24*pulse(18.05,18.2,SKY,SKY+.1,t),-.24*pulse(DAWN,DAWN+.05,14.95,15.1,t)-.10*pulse(17.3,17.44,18.05,18.2,t)+.10*pulse(18.05,18.2,SKY,SKY+.1,t));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(28.2,29.85,t));
    f.background=flash>black?'#fff0d2':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['SHATTER THE THRONE','Breaker of Cycles',pulse(.45,1.25,3.05,3.95,t)];
  }
  C.ending={carry,crown,glassfall};
  window.CR_MEMORY_LIST?.splice(6,0,['shatter','Breaker of Cycles']);
  C.register('shatter',{name:'Breaker of Cycles',END,BASE,MUSIC:{file:'score_shatter.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch5',badge:'SHATTER THE THRONE',thumbnail:BASE+'shatter.webp',stone:true});
})();
