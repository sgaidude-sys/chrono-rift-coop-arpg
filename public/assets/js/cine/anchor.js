// CLAIM THE THRONE. She takes the crown so the clock will not stop, and is not left alone with it.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry,B=C?.breach,H=C?.citadel,N=C?.ending;
  if(!pilot||!M||!B?.presence||!H||!N)return;
  const T=THREE,{V3:v,lerp,smooth:s,clamp,phone,rotBone,palm,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const {relic,rise,presence,acting}=B,{hall,act,DY,CZ}=H;
  const END=30,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[{t:13.87,file:'../../../assets/audio/voice/arc_anchor.mp3',text:'You took his place. Then let me stay. No one should have to hold time alone.'}];
  const FACE=5.05,LOCK=8.35,CROWNED=9.7,WAKE=10.7,LYRA=13.55,HEAR=17.1,BESIDE=19.75,LAST=25.0,HZ=-4.62;
  const close=t=>during(FACE,WAKE,t)+during(LYRA,LAST,t);
  const look=t=>[1,.22+.12*close(t),.92,.76+.10*s(10.7,12,t)];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_anchor.mp3'],0,0);
    if(music){
      const g=music.g.gain,l=LINES[0],d=files[l.file]?.duration||5.4;
      for(let t=from;t<END;t+=.1)g.linearRampToValueAtTime(.54*s(0,.9,t)*(1-s(28.2,29.8,t))*(1-.58*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t)),at(t));
    }
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};to(1,.025);to(10.6,.022);to(11.4,.06);to(13.4,.022);to(25,.03);to(29.7,0);}
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    cue(bell,.9,.24,.62);
    for(let i=0;i<7;i++)cue(glass,LOCK-1.05+i*.16,.17+.02*i,.72+.07*i);
    cue(glass,LOCK+.12,.34,.5);cue(step,CROWNED,.42,.6);cue(bell,CROWNED+.05,.28,.75);
    cue(step,WAKE+.1,.6,.5);cue(back,WAKE-.6,.2,.8);cue(bell,LYRA-.35,.18,1.6);
    // From here on the clock keeps time, because she does.
    for(let i=0;i<18;i++){const t=11.4+i,said=pulse(13.4,13.9,19.1,19.6,t);cue(step,t,(.15-.10*said)*(1-s(28,29.6,t)),i%2?1.15:1.0,.8);}
    cue(bell,21.7,.20,1.25);cue(bell,26.2,.16,.62);
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.clock={value:0};S.warm={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;
    scene.fog.density=.026;
    hall(S);presence(S);relic(S);N.crown(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    let k=0;S.vein=new T.MeshStandardMaterial({color:0x9a7a48,metalness:.5,roughness:.35,emissive:new T.Color(1.,.55,.18),emissiveIntensity:0});
    S.blade.traverse(o=>{if(o.isMesh){if(k===2||k===3)o.material=S.vein;k++;}});
    S.dust=makeMotes(scene,S.disp,phone?200:460,0xb9c4ff);S.dust.m.size=.018;
    S.glow=makeMotes(scene,S.disp,phone?100:240,0xffc56e);S.glow.m.size=.020;
    S.basis=new T.Matrix4();
  }

  // The sword rests point-down at her right side; she faces the hall.
  function rest(S,A,z,power){
    const h=v(-.34,DY+.92,z+.13),dir=v(-.13,-.86,.50).normalize(),left=v(1,0,0);left.addScaledVector(dir,-left.dot(dir)).normalize();
    const along=v().crossVectors(left,dir).normalize(),gem=v(-.30,.35,.9);gem.addScaledVector(dir,-gem.dot(dir)).normalize();const side=v().crossVectors(gem,dir).normalize();
    palm(A,'r',h,along,left,v(-.62,DY+1.0,z-.25),1,.03);
    S.blade.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,gem,dir));
    S.blade.position.copy(h).addScaledVector(dir,.052);S.blade.updateMatrixWorld(true);
    const at=S.blade.localToWorld(v(0,.046,.067));
    S.seal.position.copy(at);S.seal.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,dir.clone().negate(),gem));S.seal.scale.setScalar(.80);
    S.core.position.copy(at).addScaledVector(gem,.012);S.core.quaternion.copy(S.camera.quaternion);S.core.scale.setScalar(.6);S.core.material.uniforms.power.value=power;
    return at;
  }
  const stand=(A,dt,x,y,z,...r)=>{act(A,dt,x,z,...r);A.root.position.y=y;A.root.updateMatrixWorld(true);};

  function direct(S,t,dt,skip){
    const A=S.champ,L=S.lyra,small=S.camera.aspect<1?.8:1;
    S.clock.value=t;S.dawn.value=0;S.shat.value=0;
    const wake=s(WAKE-.1,WAKE+1.3,t),beside=t>=BESIDE,touch=s(BESIDE+.5,BESIDE+2.4,t);
    S.lit.value=.27+.04*s(LOCK-.2,CROWNED,t)+.62*wake;
    // Dead, then a lurch, then one steady second after another.
    const n=Math.max(0,t-11.4),tick=Math.floor(n)+s(0,.16,n%1)*(n>0?1:0),spin=3.2*s(WAKE,11.4,t)+tick;
    S.arms.value.set(-.52-spin*tau/60,-1.02-spin*tau/720);
    for(const [m,w] of S.gears)m.rotation.z=2.1*w+spin*.085*w;
    S.pend.rotation.z=.20*Math.sin((t-11.4)*Math.PI/2)*s(11,13.4,t);
    S.cloaks.forEach((g,i)=>{g.rotation.x=.018*Math.sin(t*.9+i*1.3)*(1+2.5*pulse(WAKE,11.2,11.6,13.4,t));g.rotation.z=.014*Math.sin(t*.7+i*2.1);});

    const weight=pulse(CROWNED-.1,CROWNED+.22,CROWNED+.5,WAKE+1.2,t);
    // Two people, never in step. One takes a breath, the other lets hers go; one looks, and is looked at a moment later.
    const down=pulse(22.45,23.0,23.55,24.3,t),lyra=s(23.35,24.35,t),lift=s(18.0,19.1,t)*during(HEAR,BESIDE,t);
    stand(A,dt,0,DY,HZ,.10*touch,4*(1-s(6,7.4,t))+8*weight+(5-7*lift)*during(HEAR,BESIDE,t)+2*touch+6*down,beside?16*touch*(1-.35*down):0);
    acting.breathe(A,acting.breath(t,8.15,9.0,9.95,.7,1.3)+acting.breath(t,18.05,18.75,19.0)+acting.breath(t,20.6,21.6,22.4,.9,1.2)+acting.breath(t,24.2,25.1,25.4,.9,1.3)+acting.breath(t,27.4,28.3,28.5));
    acting.tilt(A,-2.6*lift-3.2*lyra*during(BESIDE,LAST,t));
    // She waits at the foot of the steps, then climbs them.
    const born=s(12.7,14.3,t);
    if(beside){
      stand(L,dt,.70,DY,HZ+.10,-.12,2+8*pulse(20.75,21.6,22.6,23.5,t),-9-9*lyra);
      acting.breathe(L,acting.breath(t,21.9,22.8,23.3,1,1.4)+acting.breath(t,25.8,26.6,26.9));acting.tilt(L,2.8*lyra);
    }
    else stand(L,dt,.10,0,-2.05,Math.PI,-9,0);
    S.presence.value=beside?1:born;L.root.visible=born>.002&&!during(HEAR,BESIDE,t);
    A.root.visible=!during(LYRA,HEAR,t);
    if(!skip)S.mantle(t,0);

    const says=pulse(13.6,14.2,18.9,19.7,t),gone=s(11.5,12.4,t);
    const at=rest(S,A,HZ,(.30+.12*Math.sin(t*1.7))*(1-gone));
    S.blade.visible=S.seal.visible=A.root.visible;S.vein.emissiveIntensity=.35*(1-.6*gone);
    let soul=at.clone();
    const k=s(11.5,12.95,t);
    if(t>=11.5&&!beside){soul=at.clone().lerp(v(.10,1.25,-2.05),k);soul.y+=.55*Math.sin(k*Math.PI);
      S.core.position.copy(soul);S.core.scale.setScalar(.8+1.9*k);S.core.material.uniforms.power.value=1.5*(1-s(12.9,13.9,t));}
    S.core.visible=t<LYRA+.4&&(A.root.visible||t>=11.5);

    // Her palm up, Lyra's laid in it.
    if(beside){
      const pad={vanguard:.074,berserker:.074,ranger:.057,arcanist:.061}[S.cls]||.074,p=v(.36,DY+1.10+.02*touch,HZ+.36),drop=.13*(1-s(BESIDE+1.7,BESIDE+2.6,t));
      palm(A,'l',p.clone().add(v(0,-.023,0)),v(.42,.16,1),v(0,1,0),v(.55,DY+.85,HZ-.35),touch,1.12);
      palm(L,'r',p.clone().add(v(.02,pad+drop,0)),v(-.75,.05,.55),v(0,-1,0),v(.45,DY+.9,HZ-.35),touch,1.07);
      soul=p.clone().add(v(0,.06,.03));
    }

    // Seven fragments come back to one ring.
    const hd=A.headPos(v()),scale=t<FACE?.80:.36,seat=s(LOCK+.45,CROWNED,t),worn=hd.clone().add(v(0,lerp(.32,{vanguard:.165,arcanist:.154,ranger:.154,berserker:.156}[S.cls]||.165,seat),.0));
    const hair=window.CR_TOON?.picOn?.(S.cls)?[S.cls==='vanguard'?.05:.04,0]:null;if(hair){worn.y+=hair[0]*seat;worn.z+=hair[1]*seat;}   // the picture heroines have fuller hair
    S.crown.visible=A.root.visible;S.crown.scale.setScalar(scale);
    S.crown.position.copy(t<FACE?v(0,DY+1.55,HZ+.30):worn);S.crown.rotation.set(.06,t<LOCK?(t-LOCK)*.35:0,0);
    S.frag.forEach((f,i)=>{
      const m=t<FACE?.30*s(1.5,FACE,t):.30+.70*s(FACE+.2+i*.16,LOCK-.9+i*.16,t),o=1-m,a=i*tau/7+.3*Math.sin(t*.4+i),up=(f.r[1]-.35)*1.5*o+.05*Math.sin(t*1.1+i*2)*Math.min(1,o*4);
      const out=v().copy(f.c).setY(0).normalize();
      f.o.position.copy(f.c).addScaledVector(out,(t<FACE?1.9:1.25)*(1+.5*f.r[0])*o/scale*.8).add(v(0,up/scale*.55,0));
      f.o.rotation.set(o*(1.6*Math.sin(t*.5+i)+f.r[1]*2),o*(t*.3+a),o*(1.4*Math.cos(t*.43+i*2)));
    });
    const lock=pulse(LOCK-.05,LOCK+.1,LOCK+.2,LOCK+1.1,t),burn=.55+.35*s(LOCK-.2,LOCK+.2,t)+1.1*lock,cold=s(LOCK,CROWNED+.4,t);
    S.coal.color.setRGB(lerp(1.4,.92,cold)*burn,lerp(.72,.86,cold)*burn,lerp(.24,1.45,cold)*burn);

    const F=S.scene.fog.color;F.setRGB(.014+.012*wake,.013+.013*wake,.026+.022*wake);
    S.rift.position.set(-2.6,9.5,-13);S.rift.color.setRGB(.80,.86,1);S.rift.intensity=(.34+.62*S.lit.value)*(close(t)?.75:1);
    S.riftV.position.set(-5,6.5,8);S.riftV.color.setRGB(.80,.78,1);S.riftV.intensity=during(LYRA,HEAR,t)?.30:.58;
    S.hemi.color.setRGB(.36,.38,.56);S.hemi.groundColor.setRGB(.21,.16,.18);S.hemi.intensity=.62;
    // Cold light from the crown; the only warm light in the room is hers.
    S.ember.color.setRGB(.74,.74,1);S.ember.distance=4;S.ember.position.copy(S.crown.position).add(v(0,.10,.42));S.ember.intensity=(.16+.10*cold+1.2*lock)*small*(A.root.visible?1:0);
    S.mint.color.setRGB(1,.70,.38);S.mint.distance=3.6;
    S.mint.position.copy(beside?v(.60,DY+1.50,HZ+1.0):during(HEAR,BESIDE,t)?hd.clone().add(v(.55,-.15,.75)):soul.clone().add(v(0,.25,t>=12.9?-.75:.1)));
    S.mint.intensity=small*(t>=LAST?.95:beside?.40*touch+.50:during(HEAR,BESIDE,t)?.34:.10+.40*k);
    const eye=S.eyeLight,onL=during(LYRA,HEAR,t),lh=L.headPos(v());
    if(onL)eye.position.copy(lh).add(v(-.42,.26,-.80));else eye.position.copy(hd).add(v(beside?.55:-.44,.26,beside?1.05:.80));
    eye.color.setRGB(1,.93,.88);eye.intensity=(onL?1.25:beside&&t<LAST?.42:close(t)?.38:.12)*small;
    S.flash=.20*pulse(LOCK-.03,LOCK+.05,LOCK+.1,LOCK+.55,t);
    if(skip)return;

    const cp=S.camera.position,fw=S.camera.getWorldDirection(v());
    rise(S.dust,.45,(a,b,c,d)=>{const k=.6+9*d*d,w=.5+k*.62,x=(((a+t*.010*(1+b))%1)-.5)*2*w,y=(((c-t*.012*(.4+b))%1+1)%1-.5)*1.3*w;
      return [cp.x+fw.x*k+x*-fw.z+.05*Math.sin(t*.8+a*40),cp.y+fw.y*k+y+.04*Math.sin(t*.6+b*30),cp.z+fw.z*k+x*fw.x];});
    const body=L.root.position;
    rise(S.glow,L.root.visible||t>=11.5&&t<LYRA?.75*(t<LYRA?k:beside?.45:1-.55*s(14.2,15.5,t)):0,(a,b,c,d)=>{const u=(a+t*(.07+.08*b))%1,q=c*tau+u*2.4,r=.20+.34*d;
      return [body.x+Math.sin(q)*r,body.y+.15+1.7*u,body.z+Math.cos(q)*r];});
  }

  function shots(S){
    const list=[],tall=S.camera.aspect<1;
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(x,y,z,who='champ')=>()=>S[who].headPos(v()).add(v(x,y,z));
    take(0,FACE,44,[tall?-.5:-1.7,1.25,4.6],[tall?-.3:-1.1,1.55,1.2],[0,tall?6.4:5.7,CZ],[0,tall?4.6:3.6,CZ]);
    take(FACE,WAKE,34,at(.20,.0,1.95),at(.10,.05,1.48),at(.0,.06,0),at(0,.07,0));
    take(WAKE,LYRA,50,[tall?.6:1.75,1.35,1.6],[tall?.7:2.1,1.6,3.6],[0,2.9,CZ],[.0,3.5,CZ]);
    take(LYRA,HEAR,32,at(-.16,.10,-1.42,'lyra'),at(-.08,.05,-1.14,'lyra'),at(.03,-.04,0,'lyra'),at(.02,-.01,0,'lyra'));
    take(HEAR,BESIDE,32,at(.16,.0,1.62),at(.08,.02,1.40),at(0,.06,0),at(0,.065,0));
    take(BESIDE,LAST,tall?44:36,[.62,DY+1.50,HZ+(tall?3.0:2.55)],[.46,DY+1.48,HZ+(tall?2.6:2.05)],[.34,DY+1.30,HZ],[.34,DY+1.38,HZ]);
    take(LAST,END,48,[.35,DY+1.5,-.6],[.10,2.9,6.6],[.2,DY+1.7,HZ],[0,5.2,CZ]);
    return list;
  }
  // Eyes first, then heads. She finds Lyra; their hands meet; she looks down at them; Lyra looks up; she answers.
  function eyes(S,t){
    acting.gaze(S,
      .10*pulse(17.75,17.9,19.6,19.75,t)-.20*pulse(22.2,22.36,23.7,23.86,t)+.12*s(23.7,23.86,t),
      -.16*pulse(17.1,17.2,17.72,17.88,t)+.18*pulse(17.72,17.88,19.6,19.75,t)-.24*pulse(22.2,22.36,23.7,23.86,t)+.06*s(23.7,23.86,t));
    const hands=pulse(20.35,20.5,22.95,23.1,t),meet=s(22.95,23.1,t);
    acting.lyraGaze(S,-.34*hands-.36*meet,-.22*hands+.04*meet,acting.blink(t,22.9));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(28.2,29.85,t));
    f.background=flash>black?'#e6e2ff':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['CLAIM THE THRONE','Sovereign of the Rift',pulse(.45,1.25,3.05,3.95,t)];
  }
  window.CR_MEMORY_LIST?.splice(7,0,['anchor','Sovereign of the Rift']);
  C.register('anchor',{name:'Sovereign of the Rift',END,BASE,MUSIC:{file:'score_anchor.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch5',badge:'CLAIM THE THRONE',thumbnail:BASE+'anchor.webp',stone:true});
})();
