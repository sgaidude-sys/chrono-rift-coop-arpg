// Shared by the campaign, Chronicles and the standalone viewer.
// Dialogue offsets use film seconds. The player owns GL, actor and audio lifetimes.
(function(){
  'use strict';
  const menu=window.CR_MEMORY_LIST=[];
  const C=window.CR_CINE, pilot=C?.get('last_time');
  if(!pilot)return;
  const T=THREE, {V3:v,makeActor,stepAsh,makeMotes,canvasTex,softDot,rnd,lerp,smooth:s,
    rotBone,palm,bellBuffer,clinkBuffer,thudBuffer,RIFT_BASE}=C.tools;
  const tau=2*Math.PI, gold=0xffbc57, aqua=0x61ffe1, X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t));
  const arc=(t,key,text)=>({t,file:'../../../assets/audio/voice/arc_'+key+'.mp3',text});
  const line=(t,key,text)=>({t,key,text});
  const shot=(a,b,fov,p0,p1,l0,l1=l0)=>{
    const pt=x=>typeof x==='function'?x:v(...x);
    return {a,b,fov,p0:pt(p0),p1:pt(p1),l0:pt(l0),l1:pt(l1)};
  };
  // Duck each movement under the dialogue. Foley and bells share the player's impulse.
  function audio(file,lines,cues,end){
    return ({ctx,src,files,at,from})=>{
      const music=src(files[file],0,0);
      if(music){
        const gain=music.g.gain;
        for(let t=from;t<end;t+=.1){
          let u=.54*s(0,.9,t)*(1-s(end-2.2,end,t));
          for(const l of lines){
            const dur=files[l.file||l.key+'.mp3']?.duration||3.2;
            u*=1-.6*pulse(l.t-.75,l.t-.1,l.t+dur-.1,l.t+dur+.9,t);
          }
          gain.linearRampToValueAtTime(u,at(t));
        }
        gain.linearRampToValueAtTime(0,at(end));
      }
      if(file==='score_the_signal.mp3'){
        const foam=src(C.tools.noiseBuffer(ctx,7),27,0);
        if(foam)for(const [time,g] of [[28,.073],[30,.032],[31,.064],[34,0]])foam.g.gain.linearRampToValueAtTime(g,at(time));
      }
      const get={bell:()=>bellBuffer(ctx,false),rewind:()=>bellBuffer(ctx,true),glass:()=>clinkBuffer(ctx),beat:()=>thudBuffer(ctx)};
      const bank={};
      for(const [t,id,g,rate=1] of cues){
        const sound=src(bank[id]??=get[id](),t,g,{wet:1.15});
        if(sound)sound.s.playbackRate.value=rate;
      }
    };
  }
  // Reuse each chapter's unlock and gold ledger. All endings share the
  // epilogue slot. The bridge resolves it from the current hero's decision.
  const chapters={
    lady_seraph:'ch2',the_oath:'ch_badlands',the_signal:'ch_frost',
    take_my_light:'ch3',into_the_storm:'ch_infernal',architect:'ch4',
    shatter:'ch5',anchor:'ch5',revive:'ch5'
  };
  function film(id,name,where,end,lines,cues,actions){
    menu.push([id,name]);
    const file='score_'+id+'.mp3';
    C.register(id,{name,END:end,BASE:'assets/cine/cycle/',stone:true,detail:pilot.detail,
      chapter:chapters[id],badge:where,thumbnail:'assets/cine/cycle/'+id+'.webp',
      MUSIC:{file},LINES:lines,mix:audio(file,lines,cues,end),
      overlay(S,t){
        const fade=S.UI.fade.style;
        const flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(end-2.2,end-.15,t),S.black||0);
        fade.background=flash>black?'#fff6da':'#000';
        fade.opacity=Math.max(black,flash);
        if(t>.45&&t<3.95)return [where,name,pulse(.45,1.25,3.05,3.95,t)];
      },...actions});
  }
  function add(root,o,x=0,y=0,z=0){root.add(o);o.position.set(x,y,z);return o;}
  const group=(base,...p)=>add(base,new T.Group(),...p);
  const mesh=(base,geo,m,...p)=>add(base,new T.Mesh(geo,m),...p);
  const mat=(color,extra)=>new T.MeshStandardMaterial({color,roughness:.58,...extra});
  const simple=(color,extra)=>new T.MeshBasicMaterial({color,...extra});
  const box=(base,m,x,y,z,w,h,d)=>mesh(base,new T.BoxGeometry(w,h,d),m,x,y,z);
  function rim(base,m,r,tube,x,y,z,flat=false){
    const o=mesh(base,new T.TorusGeometry(r,tube,7,80),m,x,y,z);
    if(flat)o.rotation.x=-Math.PI/2;
    return o;
  }
  function plane(base,map,w,h,x,y,z,tint=0xffffff){
    return mesh(base,new T.PlaneGeometry(w,h),simple(tint,{map,transparent:true,depthWrite:false,side:T.DoubleSide}),x,y,z);
  }
  function glow(base,color,size,...p){
    const o=add(base,new T.Sprite(new T.SpriteMaterial({color,map:softDot(),transparent:true,blending:T.AdditiveBlending,depthWrite:false})),...p);
    o.scale.setScalar(size);return o;
  }
  function sign(top,bottom){
    return canvasTex(1024,256,g=>{
      g.textAlign='center';g.fillStyle='#ffe5b0';g.strokeStyle='#c89353';g.lineWidth=3;
      g.font='600 96px Cinzel, Georgia, serif';g.fillText(top,512,111,977);
      for(const x of [20,612])g.fillRect(x,149,390,2);
      g.beginPath();g.moveTo(412,150);g.lineTo(512,137);g.lineTo(612,150);g.lineTo(512,163);g.closePath();g.stroke();
      g.font='600 42px Cinzel, Georgia, serif';g.fillText(bottom,512,221,958);
    });
  }
  // Fold repeated scenery into one draw per geometry and material.
  function batch(root,g,m,placements){
    const o=new T.InstancedMesh(g,m,placements.length), tmp=new T.Object3D();
    placements.forEach(([x,y,z,w,h,d,rx=0,ry=0,rz=0],i)=>{
      tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(rx,ry,rz);tmp.updateMatrix();o.setMatrixAt(i,tmp.matrix);
    });
    root.add(o);o.receiveShadow=true;return o;
  }
  function setup(S,data,fog,density,key,fill){
    pilot.build(S,{...data,malG:null});
    S.scene.fog.color.setHex(fog);S.scene.fog.density=density;
    S.rift.color.setHex(key);S.riftV.color.setHex(fill);S.riftV.intensity=.84;
    S.rift.intensity=1.65;
    S.blade.visible=false;S.glint.visible=false;S.ember.intensity=0;
    S.mint.intensity=0;S.lyra.root.visible=false;
    S.brass=mat(0xc38437,{metalness:.63,roughness:.32,emissive:0x301602});
    S.stone=mat(0x555363,{map:data.maps.wall,roughness:.87});
    S.dial=data.detail;
  }
  function sky(S,t,open,day=0,bolt=0){
    const U=S.sky.U;
    U.uTime.value=t;U.uOpen.value=open;
    if(!S.sky.game)return;
    U.uRiftScale.value=RIFT_BASE*Math.max(.001,open);U.uRiftBolt.value=bolt;
    U.uDay.value=day;U.uNight.value=1-day;
    U.uHorizonColor.value.setRGB(.022+day*.87,.019+day*.48,.06+day*.17);
    U.uZenithColor.value.setRGB(.002+day*.08,.003+day*.21,.009+day*.4);
    U.uSunDir.value.set(.11,day*.58-.36,-1).normalize();
  }
  function air(S,t,dt,open=1,day=0,speed=1){
    S.hall.breeze.value=t;sky(S,t,open,day);
    stepAsh(S.ash,dt,t,speed);
  }
  // Saved clip quaternions prevent procedural fingertip and neck offsets accumulating.
  function act(A,dt,x,z,yaw,tilt=0,turn=0,walk=0){
    A.root.visible=true;A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.33,speed:walk||.62});
    if(walk&&A.cur){
      // Drive the gait by distance through acceleration and the stop.
      A.travel=(A.travel||0)+Math.hypot(x-(A.prevX??x),z-(A.prevZ??z));
      A.cur.timeScale=0;
      A.cur.time=((A.travel/1.16+.034)%1)*A.cur.getClip().duration;
    }
    A.prevX=x;A.prevZ=z;
    A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    // Let the eyes lead a turn through the neck, then the upper chest.
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);
    rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }
  function sparks(M,t,pos,rise,width,strength){
    M.m.opacity=strength;if(!strength)return;
    for(let i=0;i<M.count;i++){
      const k=i*4,w=(M.seed[k]+t*(.12+.21*M.seed[k+1]))%1;
      const a=M.seed[k+2]*tau+w*2.8,rad=width*(.08+M.seed[k+3])*(.28+Math.sin(w*3));
      M.p[i*3]=pos.x+Math.sin(a)*rad;M.p[i*3+1]=pos.y+rise*w;M.p[i*3+2]=pos.z+Math.cos(a)*rad;
    }
    M.pts.geometry.attributes.position.needsUpdate=true;
  }
  // A memory of Lyra, projected from the relic. She stays at the Bastion in the present.
  function echo(A,color){
    const fade={value:1},tint={value:new T.Color(color)};
    const mats=new Set();
    A.root.traverse(o=>{if(o.isMesh){o.castShadow=false;for(const m of [].concat(o.material))mats.add(m);}});
    for(const m of mats){
      m.onBeforeCompile=shader=>{
        shader.uniforms.presence=fade;shader.uniforms.echoTint=tint;
        shader.fragmentShader='uniform float presence; uniform vec3 echoTint;\n'+shader.fragmentShader.replace('#include <tonemapping_fragment>',`
          float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
          if(grain>presence)discard;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,echoTint,.065)+echoTint*(rim*.8+.048);
          #include <tonemapping_fragment>`);
      };
      m.customProgramCacheKey=()=> 'memoryProjection';
    }
    return fade;
  }

  // III. The camera looks straight down through the open lid before the inscription is legible.
  film('lady_seraph','Lady Seraph','III   ·   THE SUNKEN CRYPT',40,[
    line(3.45,'gronk','We kept the tomb sealed for you. Every time she remembers, the world starts over.'),
    line(18,'echo','If you can hear me… you got out.'),
    line(23.25,'name','That’s my voice.'),
    arc(30.4,'catacombs','That tomb was empty. I know why now. Seraph was my name.')
  ],[[.32,'bell',.39,.73],[10.2,'beat',.23],[16.62,'glass',.33],[17.08,'bell',.24,1.87],[26.8,'bell',.31],[34.7,'glass',.22,.7]],{
    build(S,data){
      setup(S,data,0x072933,.112,0x84fef2,0x87a9f1);
      const {scene,stone,brass}=S;
      const trim=[],blocks=[];
      for(const side of [-1,1]){
        for(let k=-3;k<4;k++){
          const z=k*3.4;
          blocks.push([side*5,4,z,1,9,1],[side*6,3.9,z,1,8.9,3.36]);
          for(let i=0;i<5;i++)blocks.push([side*4.46,.24*i,z,1.4-i*.12,.22,1.48-i*.15]);
          trim.push([side*5,1.24,z,1.1,.06,1.1],[side*5,4.91,z,1.16,.16,1.16]);
          for(let i=0;i<10;i++){
            const a=(i+.5)*Math.PI/20;
            blocks.push([side*4.95*Math.cos(a),5+4.95*Math.sin(a),z,.61,.75,.82,0,0,side*a]);
          }
        }
      }
      for(const side of [-1,1]){
        blocks.push([side*1.28,.55,0,.2,.7,1.3],[0,.55,side*.56,2.45,.7,.18]);
        for(const a of [-1,1])blocks.push([side*1.28,.58,a*.56,.27,.87,.27]);
        for(const y of [.32,.85,.935]){
          trim.push([0,y,side*.572,2.83,.028,.197],[side*1.32,y,0,.18,.03,1.12]);
        }
      }
      for(let i=0;i<3;i++)blocks.push([0,.06+i*.105,0,3.24-.16*i,.103,1.8-.152*i]);
      blocks.push([0,.922,.56,2.48,.07,.23],[0,.922,-.56,2.48,.07,.23]);
      batch(scene,new T.BoxGeometry(),stone,blocks);
      batch(scene,new T.BoxGeometry(),brass,trim);
      box(scene,mat(0x100c1d),0,.32,0,2.5,.12,1.01);
      box(scene,stone,0,.2,-2.3,2.76,.34,1.31).rotation.y=-.17;
      S.sig=plane(scene,sign('LADY SERAPH','ANCHOR OF ASHENVALE'),1.88,.47,0,.588,.655);
      S.seal=plane(scene,S.dial,1,1,0,.385,0,aqua);S.seal.rotation.x=-Math.PI/2;
      S.crown=plane(scene,S.dial,4.8,4.8,0,2.2,-5.6,aqua);S.crown.material.opacity=.51;
      rim(scene,brass,2.4,.043,0,2.2,-5.62);
      // Lay the contact glow on top of the stone. A camera-facing
      // sprite cuts a moving straight line through the lid in close-up.
      S.contact=plane(scene,softDot(),.54,.22,.305,.959,.56,aqua);
      S.contact.rotation.x=-Math.PI/2;S.contact.material.blending=T.AdditiveBlending;
      S.after=echo(S.lyra,aqua);
      S.mint.position.set(.28,1.18,.36);S.mint.distance=3.3;S.mint.decay=1.2;
      S.ember.position.set(-.8,1.55,2.5);S.ember.intensity=1.48;
      const candle=[],wicks=[];
      for(let i=0;i<100;i++){
        const x=(i%2?1:-1)*(1.68+rnd()*2.23),z=(rnd()-.5)*4.42,h=.14+rnd()*.36;
        candle.push([x,h*.5,z,.04,h,.04]);wicks.push([x,h+.056,z,.024,.071,.025]);
      }
      batch(scene,new T.CylinderGeometry(1,1,1,7),mat(0xe4c79a),candle);
      batch(scene,new T.OctahedronGeometry(),simple(0xffdf84),wicks);
      const embers=makeMotes(scene,S.disp,100,0xff922f);
      wicks.forEach((a,i)=>embers.p.set(a.slice(0,3),i*3));
      embers.m.opacity=.9;embers.m.size=.43;embers.m.blending=T.AdditiveBlending;
      S.candles=embers;
    },
    shots:()=>[
      shot(0,7.8,43,[.34,3.68,9.9],[-.23,2.5,6.25],[0,1.31,.1],[0,1.02,.43]),
      shot(7.8,13.9,35,[-.73,5.3,1.38],[.18,4.54,.37],[0,.43,0]),
      shot(13.9,17.85,36,[-1.08,1.31,.29],[-.42,1.27,.21],[.34,1.22,.84],[.32,1.006,.62]),
      shot(17.85,22.6,35,[1.83,1.7,.41],[1.35,1.65,.31],[.27,1.31,1.02],[.18,1.42,1.06]),
      shot(22.6,26.8,31,[-.95,1.18,-.07],[-.68,1.25,.17],[.38,1.43,1.07]),
      shot(26.8,31,39,[-.61,.38,2.57],[.02,.48,2.48],[0,.57,.66]),
      shot(31,36.9,33,[2.31,1.51,-.08],[.73,1.48,-.26],[.02,1.4,1.17],[.3,1.43,1.16]),
      shot(36.9,40,46,[0,2.66,4.96],[0,3.6,6.87],[0,1,0])
    ],
    direct(S,t,dt,skip){
      air(S,t,dt,.06,0,-.15);
      const a=s(11,15.3,t),touch=pulse(14.34,16.78,22.7,25.44,t),light=s(16.62,17.7,t),
        turn=s(22,25,t),leave=s(36.26,39,t),L=S.lyra;
      act(S.champ,dt,-.83,1.84,2.61,23-18*turn);
      act(L,dt,.52,1.026,Math.PI+.12+.39*turn,6+22*a-15*turn,turn*29);
      rotBone(L,'spine_02',X,13*touch);
      // The stone rim tops out at .957. The open glove extends 50 mm
      // below its palm target. Arc above the near edge both ways.
      const touchY=1.011+.205*(1-touch)+.15*Math.sin(Math.PI*touch);
      palm(L,'l',v(.31,touchY,.612),v(-.32,0,-1),v(0,-1,0),v(.02,1.04,1.18),touch,.99);
      S.after.value=s(9.7,13.4,t)*(1-leave);
      const insert=t>=26.8&&t<31;
      L.root.visible=S.after.value>0&&!insert;S.champ.root.visible=!insert;
      if(!skip)S.mantle(t,0);
      S.mint.intensity=.55*a+light*(2+.16*Math.sin(t*4))+.7*touch;
      S.candles.m.opacity=.82+.12*Math.sin(t*7);
      S.sig.material.opacity=.01+.99*light;
      S.seal.material.opacity=.03+.86*light;S.seal.rotation.z=t*.18;
      S.crown.rotation.z=-.02*t;
      S.contact.material.opacity=touch*light*(.82+.17*Math.sin(t*3));
      sparks(S.motes,t,S.contact.position,1.33,.31,light*(1-leave)*.91);
    }
  });


  // IV. Recast the pilot's two-person stunt. The rescuer is human Malakor.
  // Seraph's fall, his knee plant and the support under her neck share the original motion.
  film('the_oath','The Oath','IV   ·   FOUR HUNDRED YEARS EARLIER',54,[
    arc(3.7,'badlands','I remember the fire. Malakor held my hand, and the whole world stopped.'),
    line(13.25,'last','Malakor… I can’t feel your hand.'),
    line(18.16,'hold','I’m here. I’m still holding it.'),
    line(31.76,'oath','If the sky must burn to keep you alive… let it burn.')
  ],[[4.97,'beat',.34],[10.1,'beat',.29],[11.2,'beat',.25],[17.75,'beat',.22],[19.7,'beat',.17],
    [23.78,'beat',.2],[26,'bell',.28,.73],[35.6,'rewind',.42],[40,'glass',.47],[41.8,'beat',.9,.63],[42,'bell',.66,.69],[50,'beat',.23]],{
    environment:['../npcs/npc_scholar'],
    build(S,data){
      S.champ.root.visible=false;
      S.champ=S.lyra;
      for(const o of S.champ.root.children)if(o.isMesh)o.visible=false;
      S.lyra=makeActor(data.environment[0],Object.values(S.champ.acts).map(action=>action.getClip()),1.82);
      S.lyra.model.traverse(o=>{
        if(/ScrollCase|Tome|Beard|Circlet/.test(o.name))o.visible=false;
        if(o.isMesh&&/Body|Arms_Bracer/.test(o.name))o.material.color.setHex(0x813235);
      });
      C.tools.fitActor(S.lyra,'malakor');S.scene.add(S.lyra.root);S.mantle=()=>{};
      setup(S,data,0x411c24,.063,0xffbb65,0xf88751);
      S.sig=plane(S.scene,S.dial,7.55,7.55,0,.007,-.6,0xffbf50);
      S.sig.rotation.x=-Math.PI/2;
      S.contact=glow(S.scene,0xffae45,.52);
      S.bond=rim(S.scene,mat(gold,{emissive:0x814411}),.012,.0026,0,0,0,true);
      S.rift.position.set(-7,14,-25);
      S.dust=makeMotes(S.scene,S.disp,500,gold);
    },
    shots:()=>[
      shot(0,4.35,44,[-1.8,.6,5.37],[-.34,.74,3.82],[0,2,-7],[0,1.26,-1.2]),
      shot(4.35,8.01,41,[4.2,.85,1.45],[3.45,.54,.56],[0,1,-.28],[0,.46,-.7]),
      shot(8.01,12.3,36,[-1.71,.4,-.35],[-1.5,.42,-.55],[.16,.501,-.97],[.15,.55,-1]),
      shot(12.3,17.7,33,[-1.24,.827,-2.45],[-.89,.797,-2.26],[.097,.57,-1.02],[.108,.576,-1.04]),
      shot(17.7,23.5,32,[1.01,.74,.3],[.81,.63,.1],[.26,.477,-.71],[.26,.465,-.68]),
      shot(23.5,27,34,[-.89,1.053,.159],[-.681,.863,-.1],[.117,.559,-.926],[.095,.555,-.926]),
      shot(27,31.35,43,[.76,5,1.32],[-.83,6.7,.61],[.13,.07,-.81]),
      shot(31.35,36.3,33,[-1.225,.614,-1.4],[-.958,.589,-1.243],[.126,.617,-1.012],[.117,.619,-1.009]),
      shot(36.3,39.74,30,[.55,.78,.22],[.55,.62,.1],[.26,.435,-.75]),
      shot(39.74,42.06,46,[-.36,.22,2.2],[-.43,.18,2.69],[.18,.896,-1.2],[.08,1.07,-1.3]),
      {a:42.06,b:47.6,orbit:true,fov:46},
      shot(47.6,54,52,[-.5,.87,2.78],[1.06,.6,5.85],[0,1.27,-1],[0,5.61,-12])
    ],
    rewind:t=>s(41,44,t)*.55,
    direct(S,t,dt,skip){
      const clock=t+10.97,freeze=s(23.6,25,t),burn=s(40.62,44,t),shock=pulse(41.76,41.97,42.03,42.88,t);
      pilot.direct(S,clock,dt*(1-freeze+burn),skip);
      S.blade.visible=false;S.glint.visible=false;
      const C=S.champ,L=S.lyra,hold=s(9.71,12.73,t);
      // Lyra offers her hand first. Malakor brings his palm up and over
      // before closing his grip so their thumbs never sweep through one another.
      const squeeze=s(17,21,t)*(1-s(37,42,t));
      const joint=v(.34,.454+.012*Math.sin(t*.95)*(1-freeze)+.028*squeeze,-.629);
      const arc=1-s(12.35,13.6,t);
      const depth=.0465-.002*squeeze*squeeze;
      const across=v(-.39,0,.921);
      palm(C,'l',joint.clone().addScaledVector(across,-depth).add(v(0,.012,0)),v(.05,1,0),across,v(.37,.068,-.77),hold,1.12-.045*squeeze);
      palm(L,'l',joint.clone().addScaledVector(across,depth+.088*arc).add(v(.026,.157*arc,.01)),v(-.48,-1,-.2),across.negate(),v(.74,.52,-.91),hold,1.115-.06*squeeze);
      const finger=C.bones.ring_01_l;
      if(finger){finger.getWorldPosition(S.bond.position);finger.getWorldQuaternion(S.bond.quaternion);S.bond.translateY(.012);}
      S.bond.visible=!!finger;
      S.contact.position.copy(joint);S.contact.material.opacity=hold*(.26+.62*burn+shock);
      S.mint.position.copy(joint).add(v(.24,.15,.24));S.mint.color.setHex(gold);S.mint.intensity=.46+.78*hold+burn;
      S.hall.breeze.value=Math.min(t,24.5)-burn*(t-41)*1.6;
      S.ember.intensity=1.8+shock*4;S.rift.color.setRGB(1,.49-.26*burn,.19);
      S.rift.intensity=2.08+shock*5;S.riftV.color.setRGB(.88-.65*burn,.12,.052+.75*burn);
      S.sig.rotation.z=.13*Math.min(t,24)-burn*(t-41)*1.17;
      S.sig.material.opacity=.08+freeze*.32+shock*.5;
      S.flash=shock*.69;
      sky(S,t,.01+burn*1.31,.68*(1-burn),shock);
      if(burn)stepAsh(S.ash,dt,t,-6);
      sparks(S.dust,S.hall.breeze.value,v(0,.045,-.58),3.65,2.94,.8);
    }
  });


  // V. The four frozen figures are silhouettes sculpted in ice. One live skeleton
  // continues from the last breath to the shore, matching the angle of her face.
  function iceField(S,data){
    const root=S.ice=group(S.scene),crags=[],ribs=[];
    for(let i=0;i<155;i++){
      const a=rnd()*tau,r=(Math.sin(a)>.15?12:6)+rnd()*6,h=rnd()**2*9+1;
      crags.push([Math.cos(a)*r,-.35,Math.sin(a)*r-1,.65+rnd(),h,.45+rnd(),rnd()*.45,rnd()*6,rnd()*.52-.26]);
    }
    const mountain=new T.IcosahedronGeometry(1,2),p=mountain.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=.96+.13*Math.sin(17*x+6*y)*Math.cos(z*21);
      p.setXYZ(i,x*f,y*f,z*f);
    }
    mountain.computeVertexNormals();
    batch(root,mountain,mat(0x346287,{metalness:.15,roughness:.29,emissive:0x081a38}),crags);
    const ice=mat(0x91dcff,{roughness:.24,metalness:.44,emissive:0x103658});
    const clips=[S.champ.acts.Idle_Loop.getClip()];
    for(let i=0;i<4;i++){
      const x=(i-1.5)*1.8,z=-1.96+.44*Math.abs(x);
      const A=makeActor(data.environment[i],clips,2.06);
      root.add(A.root);
      A.model.traverse(o=>{if(o.isMesh){
        o.castShadow=false;for(const m of [].concat(o.material)){
          m.color.setHex(0x9adfff);m.emissive.setHex(0x163255);m.roughness=.32;m.metalness=.45;
        }
      }});
      act(A,.55*i,x,z,-x*.29,14+i*3,(i-2)*8);
      rotBone(A,'upperarm_l',X,-29-i*11);rotBone(A,'lowerarm_l',X,-36);
      for(let n=0;n<22;n++){
        const a=n*tau/22,r=.34+rnd()*.33;
        ribs.push([x+r*Math.sin(a),0,z+r*Math.cos(a),.09+rnd()*.13,(1.42-Math.cos(a))*(.5+.65*rnd()),.14,.22*Math.cos(a),a,.16*Math.sin(a)]);
      }
      glow(root,0x86e9ff,1.9,x,.39,z+.27);
    }
    batch(root,new T.OctahedronGeometry(),ice,ribs);
    const drift=new T.PlaneGeometry(30,30,95,95);drift.rotateX(-Math.PI/2);
    const q=drift.attributes.position;
    for(let i=0;i<q.count;i++){
      const x=q.getX(i),z=q.getZ(i);
      q.setY(i,.011+s(1,6,Math.abs(x)+Math.abs(z)*.32)*(.38+.21*Math.sin(x*3+z)*Math.cos(z)+rnd()*.11));
    }
    drift.computeVertexNormals();mesh(root,drift,mat(0x94c1ec,{roughness:.75,emissive:0x152446}));
    S.frost=makeMotes(root,S.disp,560,0xb8eaff);
  }
  function shore(S){
    const coast=S.coast=group(S.scene);
    const wave=new T.ShaderMaterial({
      uniforms:{clock:{value:0}},
      vertexShader:`varying vec3 p;
        void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:`varying vec3 p;uniform float clock;
        float h(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*4254.4);}
        float field(vec2 v){vec2 a=floor(v),b=fract(v);b=b*b*(3.-2.*b);
          return mix(mix(h(a),h(a+vec2(1,0)),b.x),mix(h(a+vec2(0,1)),h(a+1.),b.x),b.y);}
        void main(){
          vec2 q=p.xz; float t=clock*1.7;
          float f=field(q*5.+t*.18),w=field(q*vec2(21.,47.)+vec2(0.,t*2.));
          float d=-p.z-2.07+sin(t+.64*p.x)*.53+f*.21+w*.09;
          vec3 sand=vec3(.68,.38,.17)*(.5+.5*h(floor(q*530.))+.23*field(q*17.));
          vec3 sea=mix(vec3(.15,.655,.64),vec3(.07,.255,.43),smoothstep(0.,4.,d));
          sea+=vec3(1.,.79,.47)*pow(w,5.)*2.3;
          vec3 surf=mix(sand,sea,smoothstep(-.042,.04,d));
          surf+=vec3(.88,.88,.79)*(1.-smoothstep(.04,.52,abs(d)))*(.35+w)*step(.21,w);
          gl_FragColor=vec4(mix(surf,vec3(1.,.68,.38),smoothstep(9.,62.,d)),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    mesh(coast,new T.PlaneGeometry(200,200),wave,0,.009,-20).rotation.x=-Math.PI/2;
    S.surf=wave.uniforms.clock;
    const pebbles=[];
    for(let i=0;i<380;i++){
      const x=(rnd()-.5)*9,z=rnd()*4-2,r=(.02+rnd()**4*.147)*Math.min(1,Math.abs(x));
      pebbles.push([x,0,z,r,.68*r,1.46*r,0,rnd()*6]);
    }
    batch(coast,new T.DodecahedronGeometry(1),mat(0x544548),pebbles);
  }
  film('the_signal','The Signal','V   ·   FROSTPEAK',34,[
    line(3.54,'ylva','Four champions. Each one heard the same cry on the shore.'),
    arc(11.31,'frostpeak','Listen again. That’s your voice. How long have you been calling us?'),
    {t:17.92,file:'{cls}.mp3',hero:true,text:'Wake up… Turn back!'},
    line(23.12,'breath','Your last breath in the Citadel… was the first sound you heard on that beach.')
  ],[[.54,'glass',.31],[5.86,'bell',.21,1.43],[11.9,'rewind',.31],[15.46,'beat',.49],[22.4,'beat',.19],[27.22,'glass',.22,.6]],{
    environment:['../heroes/hero_arcanist','../heroes/hero_vanguard','../heroes/hero_ranger','../heroes/hero_berserker'],
    build(S,data){
      setup(S,data,0x335079,.119,0x9bddff,0x6895ff);
      S.hallOnly=S.scene.children.filter(o=>o!==S.champ.root&&o!==S.lyra.root&&o!==S.ash.pts&&o!==S.sky.mesh&&!o.isLight);
      iceField(S,data);shore(S);
    },
    shots:()=>[
      shot(0,6,43,[1.37,2.84,7.5],[.1,1.64,5.99],[0,1,-1.06]),
      shot(6,11.1,32,[-3.24,1.14,1.12],[-1.77,1.56,.41],[-1.96,1.45,-1.17],[.08,1.66,-1.4]),
      shot(11.1,15.58,35,[1.59,1.27,.41],[.71,1.36,.6],[0,1.42,1.54]),
      shot(15.58,18.2,42,[3.47,.75,1.36],[2.62,.55,.4],[0,.68,-.63],[0,.45,-.77]),
      shot(18.2,22.81,32,[-1.21,.73,-.23],[-.83,1.07,-.23],[.06,.32,-1.08],[.034,.474,-1.06]),
      shot(22.81,27.29,37,[-.86,1.09,-.26],[-.56,1.04,-.35],[.044,.46,-1.01]),
      shot(27.29,34,44,[-.62,1.38,-.36],[-1.86,1.45,1.32],[.035,.15,-.96],[0,.098,-1.45])
    ],
    direct(S,t,dt,skip){
      const cold=t<15.58,beach=t>=27.29;
      S.ice.visible=cold;S.coast.visible=beach;S.ground.value=cold?.012:.003;
      S.flash=Math.max(pulse(15.18,15.55,15.62,16.12,t)*.82,pulse(26.54,27.2,27.32,28.39,t));
      if(cold){
        act(S.champ,dt,0,1.53,3.33,-6,23*s(11,15,t));air(S,t,dt,.02,.035,-1.74);
        sparks(S.frost,t,v(0,0,0),4.7,5.1,.95);
        S.mint.position.set(0,1.6,.75);S.mint.intensity=.91;
      }else{
        if(!S._fell){
          // Settle the previous fall and cross-fade once behind the flash.
          pilot.direct(S,15.51,.96,true);
          pilot.direct(S,16.47,.60,true);
        }
        pilot.direct(S,beach?18.91+.17*s(29,33,t):t+1.53,dt,skip);
        S.scene.fog.color.setHex(beach?0xf6ba86:0x211e44);S.scene.fog.density=beach?.03:.063;
        S.rift.color.setHex(beach?0xffbc72:0xff9d58);S.riftV.color.setHex(beach?0xffd8ab:0x6958ff);
        if(beach){
          S.ground.value=.01;
          S.lyra.root.visible=false;S.champ.root.visible=true;S.ash.pts.visible=false;
          S.surf.value=t;S.mint.intensity=0;S.ember.intensity=.25;S.rift.intensity=2.55;
          sky(S,t,.015,.9);
        }
      }
      for(const o of S.hallOnly)o.visible=!cold&&!beach;
      S.glint.visible=false;
    }
  });




  // VI–VII. Reuse the broken gold seal and its seven settings. The signal travels
  // along a visible curve and lands on the guard of the blade from Moonwell.
  function relic(root,m,scale){
    const o=group(root);o.scale.setScalar(scale);
    rim(o,m,.08,.009,0,0,0);rim(o,m,.065,.003,0,0,0);
    for(let i=0;i<7;i++){
      const a=tau*i/7;
      mesh(o,new T.OctahedronGeometry(.011),m,Math.cos(a)*.073,Math.sin(a)*.073,0);
    }
    mesh(o,new T.OctahedronGeometry(.034),mat(aqua,{emissive:0x198470})).scale.y=1.43;
    return o;
  }
  function arcDust(S,t,a,b,w,life){
    const M=S.motes;M.m.opacity=life;
    for(let i=0;i<M.count;i++){
      const k=i*4,u=(M.seed[k]+t*(.29+.11*M.seed[k+3]))%1,d=.2*Math.sin(Math.PI*u);
      M.p[i*3]=lerp(a.x,b.x,u)+d*(M.seed[k+1]-.5);
      M.p[i*3+1]=lerp(a.y,b.y,u)+d*(w+M.seed[k+2]);
      M.p[i*3+2]=lerp(a.z,b.z,u)+d*Math.cos(6*u+t+M.seed[k+3]*6);
    }
    M.pts.geometry.attributes.position.needsUpdate=true;
  }
  function mantleLight(S,t,dt,skip){
    const L=S.lyra,A=S.champ,offer=s(7,11,t),release=s(16.54,22.76,t),pour=pulse(13.82,16.53,21.4,23.26,t);
    air(S,t,dt,1.46,0,-.59);
    act(A,dt,-.78,.32,1.92,4+release*21);
    act(L,dt,.82,-.09,-1.29,4+offer*16+release*9);
    if(!skip)S.mantle(t,0);
    const point=v(.37,1.13+.05*Math.sin(t*1.27),.02);
    palm(L,'l',point,v(-1,.29,.25),v(0,1,0),v(.75,.92,-.3),offer,.95);
    const take=s(19.37,23.07,t);
    const h=v(-.419,.964+.248*offer-.047*take,.465);
    const tilt=.39+.14*offer-.29*take;
    const u=Math.cos(tilt),w=Math.sin(tilt);
    palm(A,'r',h,v(u,-w,-.35),v(-.35*u,.35*w,-1),v(-.69,.94,.51),1,.028);
    S.blade.position.copy(h);S.blade.visible=true;
    S.blade.rotation.set(-Math.PI/2,0,-tilt,'ZXY');
    S.blade.rotateZ(Math.PI/2);S.blade.translateZ(.052);
    S.blade.updateMatrixWorld(true);
    const dest=S.blade.localToWorld(v(0,.03,.084));
    const travel=s(14,21,t),seal=S.seal;
    seal.position.copy(point).add(v(0,.17,0)).lerp(dest,travel);
    seal.position.y+=Math.sin(travel*Math.PI)*.33;
    seal.rotation.set(.29*t,.72*t,1.21*t);seal.scale.setScalar(1-s(19,21,t)*.94);
    S.after.value=(1-.075*pour*(1+Math.sin(6*t)))*(1-release);
    L.root.visible=release<1;
    const shell=pulse(0,3,11.6,14,t);
    S.shield.material.opacity=.7*shell;S.shield.rotation.z=t*.18;
    S.shield.scale.setScalar(1+s(11.56,14,t)*.5);
    S.ward.material.opacity=.24*shell;S.ward.scale.copy(S.shield.scale);
    S.ember.position.copy(seal.position);S.ember.position.z+=.22;S.ember.intensity=1.5+pour;
    S.mint.position.set(.21,1.6,.12);S.mint.intensity=1.22*(1-release);
    S.fire.position.copy(seal.position);S.fire.material.opacity=.41+pour*.57+release*.16;
    arcDust(S,t,v(.78,1.38,-.08),dest,1.48,pour);
    S.flash=.37*pulse(11.51,11.68,11.74,12.57,t);
    for(let i=0;i<S.shards.length;i++){
      const piece=S.shards[i],a=tau*i/S.shards.length;
      const k=s(11.53+i*.018,14.26+i*.19,t);
      piece.visible=k>0&&k<1;
      piece.position.set(.76+Math.sin(a)*(.57+k),1.19+Math.cos(a)*(.57+k)+k*k*2,.45+.18*Math.cos(5*a));
      piece.rotation.set(a+k*6,k*4,a);piece.scale.setScalar(.135*(1-k));
    }
  }
  film('take_my_light','Take My Light','VI   ·   THE ASTRAL BREACH',30,[
    arc(8.03,'breach','Take my light. When the relic grows warm, you’ll know I’m close.'),
    {t:20.93,file:'../../../assets/cine/moonwell/{cls}.mp3',hero:true,text:'Then I’ll remember for both of us.'}
  ],[[1,'bell',.25],[7,'beat',.22],[11.62,'glass',.57,.77],[11.8,'glass',.29,1.36],[15,'rewind',.34],[20.67,'bell',.42,1.39]],{
    build(S,data){
      setup(S,data,0x271940,.068,0xb285ff,0x7c62ff);
      S.after=echo(S.lyra,aqua);S.seal=relic(S.scene,S.brass,1);
      S.ward=mesh(S.scene,new T.SphereGeometry(.94,48,28),simple(0xffbd6a,{transparent:true,depthWrite:false,blending:T.AdditiveBlending}),.82,1.06,-.09);
      S.shield=plane(S.scene,S.dial,1.92,1.92,.82,1.06,.68,0xffcd4e);
      S.shards=[];
      const splinter=new T.OctahedronGeometry();splinter.scale(.38,1,.21);
      const glowMat=simple(0xffcb62);
      for(let i=0;i<24;i++)S.shards.push(mesh(S.scene,splinter,glowMat));
      S.fire=glow(S.scene,gold,.55);
      S.motes.m.color.setHex(0xffc349);
    },
    direct:mantleLight,
    shots:()=>[
      shot(0,6.92,42,[-1.88,.77,5.35],[-.65,1.18,3.33],[0,1.57,-.09],[0,1.23,.1]),
      shot(6.92,11.62,34,[-.42,1.53,1.57],[-.2,1.41,1.22],[.7,1.39,-.1]),
      shot(11.62,15.33,43,[1.04,1.1,3.34],[.34,1.24,2.64],[.38,1.29,.19]),
      shot(15.33,20.69,33,[.26,1.62,2.11],[-.06,1.53,1.72],[.2,1.43,.19],[-.34,1.26,.41]),
      shot(20.69,24.98,37,[-.74,1.72,1.76],[.24,1.54,1.6],[-.58,1.43,.42]),
      shot(24.98,30,42,[-1.89,1.55,-2.84],[-1.53,1.78,-4.71],[.05,1.17,.17])
    ]
  });
  function gate(S){
    const G=S.gate=group(S.scene,0,2.04,-4.72);
    const stones=[],studs=[];
    for(let i=0;i<36;i++){
      const a=i*tau/36;
      stones.push([2.67*Math.cos(a),2.67*Math.sin(a),0,.67,.446,.76,0,0,a]);
      studs.push([2.67*Math.cos(a),2.67*Math.sin(a),.41,.084,.084,.084,0,0,a+.78]);
    }
    batch(G,new T.BoxGeometry(),S.stone,stones);batch(G,new T.OctahedronGeometry(),S.brass,studs);
    for(const r of [2.31,2.42,2.91,3.01])rim(G,S.brass,r,.047,0,0,.39);
    S.iris=plane(G,S.dial,4.68,4.68,0,0,.09,0xff9843);
    for(let i=0;i<5;i++)box(S.scene,S.stone,0,.085*i,-2.61-.43*i,5.9,.14,.44);
  }
  film('into_the_storm','Into the Storm','VII   ·   THE GATE OF CINDERS',30,[
    arc(6.42,'infernal','Last time you killed him, I forgot you. This time, break the throne’s hold on us.'),
    line(22.34,'seven','Seven.')
  ],[[1,'beat',.33],[4.75,'glass',.35],[10,'bell',.3,.8],
    ...Array.from({length:6},(_,i)=>[13.72+i*1.19,'beat',.39,.87+i*.04]),[21.7,'beat',.59],[23.74,'bell',.55,.69]],{
    build(S,data){
      setup(S,data,0x561821,.084,0xff4a19,0xef541a);gate(S);
      S.seal=relic(S.scene,S.brass,1);S.fire=glow(S.scene,0xff862c,.38);
      S.motes.m.color.setHex(0xff8718);
      S.marks=[];
      const g=new T.PlaneGeometry(.27,.42);
      const sole=canvasTex(96,160,g=>{
        g.fillStyle='#fff5b7';
        g.beginPath();g.ellipse(48,51,28,45,.06,0,tau);g.fill();
        g.beginPath();g.ellipse(48,119,21,22,0,0,tau);g.fill();
        g.globalCompositeOperation='destination-out';
        g.globalAlpha=.68;
        for(let k=0;k<1300;k++)g.fillRect(rnd()*96,rnd()*160,1+5*rnd(),1+5*rnd());
        g.globalAlpha=.5;g.fillRect(34,19,28,114);
      });
      const ink=sign('VII','');
      for(let i=0;i<7;i++){
        const z=.27-i*.44;
        const mark=group(S.scene,(i%2?.15:-.15),.03,z);
        mark.rotation.x=-Math.PI/2;mark.rotation.z=i%2?-.14:.14;
        const m=simple(0xffbb4a,{map:sole,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
        mesh(mark,g,m);S.marks.push(m);
      }
      S.seventh=plane(S.scene,ink,1.03,.257,-.15,.14,-2.65);S.seventh.rotation.x=-Math.PI/2;
    },
    direct(S,t,dt){
      const step=s(19.95,22.24,t),fire=s(22.3,24.3,t);
      air(S,t,dt,1.21,0,-1.05);
      const z=1.64-1.34*step;act(S.champ,dt,0,z,Math.PI,21-33*fire,0,step>0&&step<1?.73:0);
      const hand=v(-.23,1.19-.127*step,z-.392);
      palm(S.champ,'l',hand,v(-.03,-.12,-1),v(.08,1,-.19),v(-.31,.77,z-.12),1,.97);
      S.seal.position.copy(hand).add(v(0,.083+.015*Math.sin(2*t),0));S.seal.rotation.set(-.69,t*.87,.12*t);
      S.fire.position.copy(S.seal.position);S.fire.material.opacity=.42+.29*Math.sin(4*t);
      S.marks.forEach((m,i)=>m.opacity=.72*s(13.61+i*1.19+(i===6?.82:0),14.09+i*1.19+(i===6?.82:0),t));
      S.seventh.material.opacity=fire;
      S.ember.position.copy(hand);S.ember.position.y+=.42;S.ember.intensity=1.4+fire;
      S.iris.material.opacity=.08+fire*.91;S.iris.rotation.z=-t*.09-fire*1.58;
      S.mint.color.setHex(0xff5618);S.mint.position.set(0,1.33,-3.24);S.mint.distance=6;S.mint.intensity=3.6*fire;
      sparks(S.motes,t,v(0,.08,-3.3),5.8,2.39,.42+fire*.54);
    },
    shots:()=>[
      shot(0,5.65,46,[.91,.38,6.43],[.57,1.38,4.84],[0,1.98,-3.1]),
      shot(5.65,12.98,35,[-1.02,1.71,.3],[-.38,1.59,.48],[-.23,1.29,1.21]),
      shot(12.98,19.97,41,[.3,1.39,1.2],[.21,1.62,-.68],[0,0,.17],[0,0,-1.5]),
      shot(19.97,23.8,39,[-1.71,.6,-1.93],[-.65,1.35,-2.11],[0,.43,.31],[0,.12,-1.56]),
      shot(23.8,30,47,[-1.18,1.08,1.98],[-.26,1.82,4.03],[0,1.95,-4.72])
    ]
  });



  // Six cloaks carry the name from the fifth cloak at Moonwell.
  function throne(S,data){
    setup(S,data,0x1b1834,.057,0xffac63,0x7266ff);
    const root=S.dais=group(S.scene,0,0,-5.58),iron=mat(0x30243c,{metalness:.44});
    for(let i=0;i<5;i++){
      box(root,S.stone,0,i*.168,0,6.29-i*.43,.17,4.54-.52*i);
      box(root,S.brass,0,i*.168+.049,2.28-i*.26,6.29-i*.43,.021,.041);
    }
    const spines=[];
    for(let i=-6;i<=6;i++){
      const y=3.86-.36*Math.abs(i)+.33*Math.cos(i*3);
      spines.push([i*.184,.82+y/2,-.36-.023*i*i,.18,y,.34]);
      spines.push([i*.184,.82+y,-.36-.023*i*i,.11,.11,.44,0,0,.785]);
    }
    batch(root,new T.BoxGeometry(),iron,spines);
    for(const side of [-1,1]){
      box(root,S.brass,side*.9,1.18,.12,.18,.93,1.08);
      box(root,iron,side*.9,1.69,.12,.31,.14,1.21);
      mesh(root,new T.OctahedronGeometry(.19),S.brass,side*.9,1.83,.66);
    }
    box(root,iron,0,.95,.16,1.74,.38,1.24);
    S.mechanism=group(root,0,3.44,-1.67);
    for(const r of [2.32,2.43,2.92])rim(S.mechanism,S.brass,r,.051,0,0,0);
    S.hours=plane(S.mechanism,S.dial,5.91,5.91,0,0,0,0xffb454);
    S.hours.material.opacity=.82;
    S.cloaks=group(root);S.pins=[];
    const name=(S.heroName||'Aster').slice(0,22).toUpperCase();
    const cloth=new T.PlaneGeometry(1.21,2.71,32,24),p=cloth.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),k=s(-1.3,1.4,y);
      p.setXYZ(i,x*(1-.41*k*k),y-.31*Math.abs(x)*k+.088*Math.sin(8*x),.073*Math.sin(22*x+1.8*y));
    }
    cloth.computeVertexNormals();
    for(let i=0;i<6;i++){
      const x=(i<3?-1:1)*(2.34+i%3*1.47),y=2.29+.43*(i%3),z=-.3+i%3*.65;
      const paint=canvasTex(512,1024,g=>{
        g.fillStyle='#10474a';g.fillRect(0,0,512,1024);g.strokeStyle='#e6bd73';g.lineWidth=4;
        for(const n of [11,21])g.strokeRect(n,n,512-2*n,1024-2*n);
        g.drawImage(S.dial.image,64,97,384,384);
        g.textAlign='center';g.fillStyle='#ffe1a0';
        g.font='bold 65px Cinzel, Georgia, serif';g.fillText(name,256,652,441);
        g.font='bold 42px Cinzel, Georgia, serif';g.fillText(['I','II','III','IV','V','VI'][i],256,547);
        g.strokeStyle='#ec643a';g.lineWidth=8;
        g.beginPath();g.moveTo(59,675);g.lineTo(457,592);g.stroke();
        g.fillStyle='#0306104a';for(let n=0;n<1024;n+=3)g.fillRect(0,n,512,1);
      });
      paint.encoding=T.sRGBEncoding;
      const fabric=mat(0xffffff,{map:paint,side:T.DoubleSide,emissiveMap:paint,emissive:0xba885b,emissiveIntensity:.78});
      const hook=group(S.cloaks,x,y+1.34,z);
      mesh(hook,cloth,fabric,0,-1.34,0);
      box(hook,S.brass,0,.11,0,1.28,.07,.07);box(hook,iron,0,-2.4,-.18,.11,5.01,.1);
      S.pins.push(hook);
    }
    S.rift.position.set(-12,15,-17);S.ember.distance=5;
    S.mint.color.setHex(0x8275ff);S.mint.distance=4;
  }
  function tick(S,t,dt,open=1,day=0){
    air(S,t,dt,open,day,-.38);
    S.pins.forEach((o,i)=>{o.rotation.x=-.096+.071*Math.sin(t*1.34+i);o.rotation.z=.052*Math.sin(i*3+t);});
    S.hours.rotation.z=t*.13;
    S.ember.position.set(-.74,1.75,-.94);
    S.ember.intensity=1.34+.17*Math.sin(5*t);S.mint.position.set(1.3,2.04,-2);S.mint.intensity=1.36;
  }
  film('architect','Architect of Hours','VIII   ·   THE CHRONO CITADEL',36,[
    line(8.27,'throne','Every time you reach this room, you ask me the same question.'),
    line(20.57,'question','Does she remember me?'),
    line(25.19,'answer','I remember your hand, Malakor. You can let go now.')
  ],[[.9,'bell',.48,.67],[4.56,'beat',.33],[6.1,'beat',.22],[19.26,'glass',.19],[24.6,'beat',.23],[31.17,'bell',.55,.84]],{
    boss:pilot.boss,bossSword:pilot.bossSword,
    build(S,data){
      throne(S,data);
      const M=S.king=makeActor(data.malG,data.malG.animations,2.54);
      S.scene.add(M.root);M.play('Idle',{speed:.43});
      M.root.position.set(0,.011,-2.49);
      pilot.knightSword(S,M,data.swordG);
      S.seal=relic(S.scene,S.brass,1);S.fire=glow(S.scene,gold,.66);
      S.motes.m.color.setHex(0xff7753);
    },
    shots:()=>[
      shot(0,6.3,49,[.8,.39,7.82],[-.9,1.14,5.04],[0,2.17,-3.12],[0,1.73,-2.5]),
      shot(6.3,10.74,37,[-5.82,2.21,-1.53],[-3.04,2.07,-3.11],[-4.08,2.49,-5],[-2.34,2.02,-5.69]),
      shot(10.74,17.41,36,[-.92,1.83,2.35],[.41,1.51,.72],[0,1.85,-2.46]),
      shot(17.41,20.58,37,[1.34,1.43,-.66],[1.14,1.41,-.59],[.07,1.42,1.12]),
      shot(20.58,24.88,35,[-1.42,1.74,-.82],[-.96,1.95,-1.14],[0,2.16,-2.44]),
      shot(24.88,30.93,33,[.91,1.44,-.8],[.68,1.48,-.55],[0,1.49,1.14]),
      shot(30.93,36,45,[4.25,.65,-.85],[5.35,.61,.07],[0,1.19,-.75],[0,1.65,-1.03])
    ],
    direct(S,t,dt){
      tick(S,t,dt,1.22);
      const approach=s(.34,4.74,t),rise=s(18.6,24.71,t);
      act(S.champ,dt,0,3.43-2.29*approach,Math.PI,-9+rise*14,0,approach>0&&approach<1?.68:0);
      S.king.mixer.update(dt);
      const hand=v(-.28,.89+.45*rise,.87-.14*rise);
      palm(S.champ,'l',hand,v(.34,.05,-1),v(0,1,0),v(-.62,.96,.98),rise,.96);
      hand.lerp(S.champ.bones.middle_01_l.getWorldPosition(S._v1),1-rise);
      S.seal.position.copy(hand).add(v(0,.103+.009*Math.sin(t*2),0));S.seal.visible=rise>.1;
      S.seal.rotation.y=t;S.seal.scale.setScalar(rise);
      S.fire.position.copy(S.seal.position);S.fire.material.opacity=rise*.36;
      S.ember.position.set(-.24,1.92,-1.57);
      sparks(S.motes,t,v(0,0,-2.51),3.62,1.21,.61);
    }
  });

  // Three outcomes share an empty throne. Each ending gets its own blocking,
  // clock movement, soundscape and last image. No save data or reward calls.
  function endingSet(S,data,id){
    throne(S,data);S.outcome=id;
    const anchored=id==='anchor',home=id==='revive';
    S.fire=glow(S.scene,anchored?0xac9aff:gold,1.44);
    S.motes.m.color.setHex(anchored?0xa59bff:home?aqua:gold);
    const metal=mat(anchored?0xbb88ff:gold,{metalness:.49,emissive:anchored?0x4b2099:0xb35d11});
    S.pieces=[];S.crown=group(S.scene,0,1.49,-.61);
    // Seven separate fragments of a single crown.
    const span=tau/7,segment=new T.TorusGeometry(.53,.028,9,16,span-.019);
    for(let i=0;i<7;i++){
      const o=group(S.crown);
      mesh(o,segment,metal);
      const gem=mesh(o,new T.OctahedronGeometry(.112),metal,.47,.23,0);
      gem.scale.set(1.69,.59,.71);gem.rotation.z=span/2;
      glow(o,home?aqua:gold,.36,.47,.23,.04);
      S.pieces.push(o);
    }
    if(anchored)S.after=echo(S.lyra,aqua);
    if(home){
      shore(S);
      // Keep the dormant starter sword and its glint hidden when restoring
      // the hall. Both start at the origin, below the actors' feet.
      S.beyond=S.scene.children.filter(o=>o.visible&&o!==S.lyra.root&&o!==S.champ.root&&o!==S.sky.mesh&&o!==S.coast&&!o.isLight);
    }
  }
  function dawn(S,k){
    S.scene.fog.color.setRGB(.011+.48*k,.01+.29*k,.039+.15*k);
    S.rift.color.setRGB(1,.34+.28*k,.115+.24*k);S.rift.intensity=1.55+.86*k;
    S.riftV.color.setRGB(.15+.73*k,.09+.44*k,.92-.51*k);
    if(S.sky.game)S.sky.U.uRiftMode.value=k;
  }
  function seven(S,t,explode,twist){
    S.pieces.forEach((o,i)=>{
      const a=tau*i/7,dist=explode*(1.49+.41*Math.sin(i*5));
      o.position.set(Math.cos(a+.43+twist)*dist,Math.sin(a+.43+twist)*dist,dist*.49*Math.sin(i*11));
      o.rotation.set(explode*(2+i),explode*.5,a+twist);
    });
  }
  film('shatter','Breaker of Cycles','SHATTER THE THRONE',30,[
    arc(15.3,'shatter','It’s over. Look at the sky. Thank you, my friend.')
  ],[[1.2,'beat',.41],[5.41,'rewind',.43],[9.74,'glass',.73],[9.82,'glass',.57,.51],[10,'beat',.8,.61],[14.8,'bell',.37,1.4]],{
    build:(S,data)=>endingSet(S,data,'shatter'),
    shots:()=>[
      shot(0,5.04,41,[.89,1.16,5.06],[.27,1.26,3.43],[0,1.65,-1.18]),
      shot(5.04,9.8,34,[-2.14,1.52,-1.49],[-1.64,1.53,-1.35],[-.17,1.42,-.17]),
      shot(9.8,14.6,46,[-2.72,1.26,2.54],[-.23,2.53,4.56],[0,1.02,-1],[0,2.4,-3.3]),
      shot(14.6,19.66,36,[-1.92,1.21,-1.16],[-1.17,1.37,-.78],[-.44,1.45,.26]),
      shot(19.66,24.94,52,[.3,.61,1.86],[.41,.72,1.86],[0,1.4,-1.21],[-.11,6,-9]),
      shot(24.94,30,39,[1.08,1.17,-1.56],[2.37,1.16,-2.41],[-.6,1.21,.42])
    ],
    direct(S,t,dt){
      const hand=s(5.07,8.88,t)*(1-s(10.34,13,t)),split=s(9.72,12.81,t),day=s(10.2,23.4,t);
      tick(S,t,dt,1.18-.3*day,day*.94);dawn(S,day);
      act(S.champ,dt,-.46,.21,2.67,1-22*s(16,20,t),-13*day);
      // Follow the near edge of the crown and recoil on the crack.
      const recoil=pulse(9.64,10.18,10.53,12.64,t);
      palm(S.champ,'l',v(-.279,1.416+.09*recoil,-.274+.19*recoil),
        v(.61,.46,-.78),v(.08,-.74,-.66),v(-.54,.918,.135),hand,.94-.32*recoil);
      rotBone(S.champ,'spine_02',X,-7*recoil);
      S.crown.position.z=-.34;S.crown.scale.setScalar(.59*(1-s(11.6,13.27,t)));
      seven(S,t,split*1.68,.14*t+split*3);
      S.fire.position.copy(S.crown.position);S.fire.material.opacity=.12+.21*hand;
      S.mechanism.rotation.z=split*2.8;S.dais.position.y=-6.96*s(10.38,15.23,t);
      S.flash=.92*pulse(9.58,9.84,9.96,11.58,t);
      sparks(S.motes,t,v(0,0,-.51),4.82,2.02,pulse(9.76,10.18,17.1,27,t));
    }
  });
  film('anchor','Sovereign of the Rift','CLAIM THE THRONE',30,[
    arc(13.87,'anchor','You took his place. Then let me stay. No one should have to hold time alone.')
  ],[[.8,'bell',.38,.62],[7.26,'beat',.55],[10,'glass',.29],[13.48,'bell',.24,1.6],[23.6,'beat',.4],[26.2,'beat',.3]],{
    build:(S,data)=>endingSet(S,data,'anchor'),
    shots:()=>[
      shot(0,6.67,44,[-3.5,1.14,4],[-1.35,1.04,2.83],[0,1.58,-.62]),
      shot(6.67,11.61,36,[.8,1.29,1.76],[.26,1.26,1.54],[0,1.55,-.51]),
      shot(11.61,15.85,38,[-.38,1.56,1.87],[.19,1.42,1.71],[.32,1.35,-.42],[.68,1.32,-.1]),
      shot(15.85,20.14,35,[-.62,1.35,1.6],[.24,1.55,1.19],[.69,1.41,-.23]),
      shot(20.14,24.29,36,[.22,.97,1.57],[.61,1.31,1.98],[.43,1.17,-.14],[.42,1.48,-.25]),
      shot(24.29,30,46,[-.81,1.51,3.06],[-.54,1.25,6.89],[.32,1.68,-1.71],[0,3.65,-5])
    ],
    direct(S,t,dt,skip){
      const pull=s(5.24,9.74,t),show=s(12.06,16.5,t),touch=s(17,21.23,t);
      tick(S,t,dt,1.46,0);
      if(S.sky.game)S.sky.U.uRiftMode.value=2*pull;
      act(S.champ,dt,0,-.5,0,9*pull-7*touch,touch*41);
      act(S.lyra,dt,.855,-.054,-1.87,7+touch*6);
      S.after.value=show;S.lyra.root.visible=show>0;
      if(!skip)S.mantle(t,0);
      const pos=v(.46,1.201,-.199);
      const settle=1-s(20.9,21.92,t);
      // Clearance for each hero’s sculpted thumb and knuckles, in metres.
      const pad={vanguard:.074,berserker:.074,ranger:.057,arcanist:.061}[S.cls]||.074;
      palm(S.champ,'l',pos.clone().add(v(0,-.023,0)),v(.6,.24,1),v(0,1,0),v(.45,.88,-.64),touch,1.12);
      palm(S.lyra,'r',pos.clone().add(v(0,pad+.13*settle,0)),v(-.96,.07,-.1),v(0,-1,0),v(.74,1,-.55),touch,1.07);
      const head=S.champ.headPos(S._v1);
      S.crown.position.copy(v(0,1.35,.29)).lerp(head.add(v(0,.297,0)),pull);S.crown.rotation.x=-pull*1.44;
      S.crown.scale.setScalar(.87-.56*pull);
      seven(S,t,1-pull,t*.45);
      S.fire.position.copy(pos);S.fire.material.opacity=.41*touch;
      S.mint.intensity=2.25;S.mint.position.set(.43,1.87,.26);
      S.hours.rotation.z=-t*.35;S.hours.material.color.setHex(0xb997ff);
      sparks(S.motes,t,v(0,0,-.51),2.8,.97,pull*.91);
    }
  });



  film('revive','Keeper of the Signal','GATHER ALL SEVEN FRAGMENTS',35,[
    {t:5.14,file:'../../../assets/cine/pilot/cp_{cls}_forget.mp3',hero:true,text:'You’ll forget me… again.'},
    line(16.32,'home','You found every piece of me… I’m home. Let’s go see the dawn.')
  ],[[1.48,'bell',.29,.76],[7.9,'rewind',.42],...Array.from({length:7},(_,i)=>[9.36+i*.66,'glass',.19,.68+i*.13]),[13.94,'bell',.45,1.32],[24.44,'bell',.28,1.61]],{
    build:(S,data)=>endingSet(S,data,'revive'),
    shots:()=>[
      shot(0,5.01,44,[-1.68,1.46,5.78],[-.47,1.22,4.44],[0,1.41,-.99]),
      shot(5.01,8.74,34,[1.42,1.23,-1.12],[.87,1.48,-.49],[-.4,1.46,.15]),
      shot(8.74,13.98,42,[2.56,1.4,2.36],[.94,1.62,2.21],[.25,1.16,-.17],[.51,1.32,-.18]),
      shot(13.98,18.28,34,[-1.15,1.37,1.43],[-.51,1.53,1.11],[.48,1.34,-.15],[.56,1.39,-.15]),
      shot(18.28,21.41,35,[.09,1.14,1.37],[.19,1.12,1.04],[0,1.17,.06]),
      shot(21.41,24.83,34,[1.57,1.42,1.24],[1.34,1.39,1.08],[-.58,1.45,.1]),
      shot(24.83,30,43,[.07,1.2,2.59],[.58,1.63,3.25],[0,1.11,-.54],[0,1.21,-1.49]),
      shot(30,35,46,[1.47,1.23,3.01],[2.56,1.27,5.02],[0,1.11,-.72],[0,1.07,-1.24])
    ],
    direct(S,t,dt,skip){
      const gather=s(5.8,13.77,t),home=s(13.66,15,t),shore=t>=24.83,reach=s(15.85,19.07,t),
        turn=s(24,25.71,t),open=1-s(26,28.7,t);
      tick(S,t,dt,1.12-.25*home,shore?.91:home*.63);
      dawn(S,shore?1:home*.64);
      for(const o of S.beyond)o.visible=!shore;
      S.coast.visible=shore;S.surf.value=.45*t;S.ground.value=shore?.011:.003;
      S.crown.visible=t<15.12;
      S.crown.position.set(.482,1.24,-.19);
      S.crown.scale.setScalar(1-.72*gather-.27*home);
      S.pieces.forEach((o,i)=>{
        const k=1-s(4.45+i*.76,9.36+i*.66,t),a=tau*i/7,b=a+.43+t*.28*k;
        o.position.set(k*1.97*Math.cos(b),k*1.12*Math.sin(b),-k*.72);
        o.rotation.set(k*2,k*3,a+k*4);
      });
      S.flash=Math.max(pulse(13.55,13.99,14.04,14.98,t),pulse(24.08,24.79,24.89,25.78,t));
      act(S.champ,dt,-.365,.1,1.86+turn*1.28,9-16*turn);
      act(S.lyra,dt,.415,-.11,-1.29-turn*1.85,14-10*reach-9*turn);
      S.lyra.root.visible=t>=13.98;
      if(!skip)S.mantle(t,0);
      const hand=v(.005,1.167+.012*Math.sin(2*t)-.12*turn,.087);
      // Keep both wrists within reach throughout the breathing cycle. The
      // upper hand lifts before the turn so the fingertips part first.
      const lift=1-s(18.86,19.72,t)+s(25.5,26.3,t);
      const pad={vanguard:.016,berserker:.028,ranger:.027,arcanist:.021}[S.cls]||.042;
      palm(S.champ,'r',hand.clone().add(v(0,-.028,0)),v(.81,.13,-.51),v(.12,1,-.08),v(-.38,.87,.43),reach*open,1.26);
      palm(S.lyra,'l',hand.clone().add(v(-.026,pad+.155*lift,-.025+.22*s(26,27.24,t))),v(-.84,.03,.38),v(0,-1,0),v(.38,.92,-.34),reach*(1-s(26.98,28.9,t)),1.13);
      S.fire.position.copy(S.crown.position).lerp(hand,reach);S.ember.position.set(.19,1.81,1.15);S.ember.intensity=shore?.49:1.91;S.fire.material.opacity=.52*gather*(1-.77*reach);
      S.mint.color.setHex(aqua);S.mint.position.copy(S.fire.position).add(v(.13,.16,.33));S.mint.intensity=shore?0:.58;
      sparks(S.motes,t,v(.46,.08,-.21),2.18,.6,pulse(11,14,15.61,18.94,t));
    }
  });

})();
