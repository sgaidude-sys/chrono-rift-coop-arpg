// GATHER ALL SEVEN FRAGMENTS. The broken ring closes, and what steps out of it is her.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry,B=C?.breach,H=C?.citadel,coast=C?.coast;
  if(!pilot||!M||!B?.presence||!H||!coast)return;
  const T=THREE,{V3:v,lerp,smooth:s,clamp,phone,rnd,rotBone,palm,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const {relic,rise,presence,acting}=B,{hall,CZ}=H;
  const END=35,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:5.14,file:'../../../assets/cine/pilot/cp_{cls}_forget.mp3',hero:true,text:'You’ll forget me… again.'},
    {t:16.32,key:'home',text:'You found every piece of me… I’m home. Let’s go see the dawn.'}];
  const FACE=5.01,GATHER=8.74,BORN=13.98,SEEN=18.75,HANDS=21.25,SHORE=24.83,WIDE=30.2;
  const RING=[0,1.38,-.30],R=.46;
  const close=t=>during(FACE,GATHER,t)+during(BORN,SHORE,t);
  const look=t=>[1,.22+.12*close(t)+.04*during(SHORE,WIDE,t),.94,.76];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_revive.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(END-2.2,END,t));
        for(const l of LINES){const d=files[l.file||l.key+'.mp3']?.duration||3.2;u*=1-.6*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);}
        g.linearRampToValueAtTime(u,at(t));
      }
      g.linearRampToValueAtTime(0,at(END));
    }
    // A cold room, and then the sea.
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};to(1,.02);to(24.2,.016);to(25,.06);to(27,.028);to(29,.062);to(31,.03);to(33,.055);to(34.8,0);}
    const glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true),step=thudBuffer(ctx);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    cue(bell,1.48,.29,.76);cue(back,7.9,.42);
    for(let i=0;i<7;i++)cue(glass,9.36+i*.66,.19,.68+i*.13);
    cue(bell,13.94,.45,1.32);cue(glass,22.1,.10,1.7);cue(bell,24.44,.28,1.61);
    for(let i=0;i<9;i++)cue(step,25.0+i*.60,.05,i%2?2.3:2.05,.3);
    cue(bell,29.1,.13,2.1);
  }

  // Seven arcs of one gold ring, each with its own stone.
  function fragments(S){
    const g=S.ring=new T.Group();S.scene.add(g);S.frag=[];
    const metal=S.ringMetal=new T.MeshStandardMaterial({color:new T.Color(.80,.52,.20),metalness:.85,roughness:.26,emissive:new T.Color(.40,.17,.03)});
    const fire=S.fire=new T.MeshBasicMaterial({color:new T.Color(1.5,.92,.40)});
    const span=tau/7,arc=(r,w,d,gap)=>{const q=new T.Shape();q.absarc(0,0,r+w,gap,span-gap,false);q.absarc(0,0,r-w,span-gap,gap,true);q.closePath();
      return new T.ExtrudeGeometry(q,{depth:d,bevelEnabled:true,bevelThickness:.005,bevelSize:.005,bevelSegments:2,curveSegments:14}).translate(0,0,-d/2);};
    const outer=arc(R,.015,.022,.012),inner=arc(R-.052,.005,.008,.05),vein=arc(R,.0035,.034,.05),claw=new T.ConeGeometry(.013,.062,5),gem=new T.OctahedronGeometry(.030);
    for(let i=0;i<7;i++){
      const o=new T.Group(),q=new T.Group(),mid=span/2,c=v(Math.cos(mid)*R,Math.sin(mid)*R,0);o.add(q);
      const put=(geo,m,x=0,y=0,z=0,rz=0)=>{const n=new T.Mesh(geo,m);n.position.set(x,y,z);n.rotation.z=rz;n.castShadow=true;q.add(n);return n;};
      put(outer,metal);put(inner,metal);put(vein,fire);
      put(gem,fire,c.x*1.10,c.y*1.10,0,mid).scale.set(1.7,.72,.72);
      for(const d of [-.13,.13])put(claw,metal,Math.cos(mid+d)*R*1.085,Math.sin(mid+d)*R*1.085,0,mid+d-Math.PI/2+d*2.4);
      q.position.copy(c).negate();
      const h=new T.Group();h.rotation.z=i*span;h.add(o);g.add(h);o.position.copy(c);
      S.frag.push({o,c,r:[rnd(),rnd(),rnd(),rnd()]});
    }
  }

  // A worn coastline instead of a cut-out: one strip of rock per run, broken into headlands and gullies, cool
  // against the warm sky and paler with distance. Shaded by its own facets, so it needs no lights or textures.
  function headland(S,runs,foam){
    const p=[],id=[],far=[],wob=(x,k)=>Math.sin(x*.31+k)*.5+Math.sin(x*.83+k*2.7)*.3+Math.sin(x*2.1+k*1.3)*.2;
    for(const [z,x0,x1,top,pale,k] of runs){
      const n=Math.round(Math.abs(x1-x0)/(phone?1.7:.85)),rows=8,base=p.length/3;
      for(let i=0;i<=n;i++){
        const x=lerp(x0,x1,i/n),bench=x*.105+.35*wob(x*.4,k),step=Math.floor(bench)+s(.72,1,bench-Math.floor(bench)),h=Math.max(.05,top(x)*(.82+.13*Math.sin(step*2.4+k)+.035*wob(x*1.1,k+4)));
        for(let j=0;j<=rows;j++){const u=j/rows,g=wob(x*1.3+u*2,k+j*.35),e=Math.sin(Math.PI*u);
          p.push(x+.45*e*wob(x*2.7,k+j),h*(u<1?u:1),z+(1-u)*4.5*(.35+.65*(1-u))+2.6*g*(1-.55*u)*Math.sign(-z)*-1);far.push(pale);}
      }
      for(let i=0;i<n;i++)for(let j=0;j<rows;j++){const a=base+i*(rows+1)+j,b=a+rows+1;id.push(a,b,a+1,b,b+1,a+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('pale',new T.Float32BufferAttribute(far,1));g.setIndex(id);
    const m=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,extensions:{derivatives:true},uniforms:{clock:S.clock,grain:{value:M.grainTex(S)},foam:{value:foam}},
      vertexShader:'attribute float pale;varying vec3 p;varying float far;void main(){p=(modelMatrix*vec4(position,1.)).xyz;far=pale;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:`varying vec3 p;varying float far;uniform float clock,foam;${M.FAST}
        void main(){
          vec3 N=normalize(cross(dFdx(p),dFdy(p)));
          float bed=n3(vec3(p.x*.05,p.y*1.15+.12*p.x*.2,2.)),gully=n3(vec3(p.x*.62,p.y*.10,6.)),fine=n3(vec3(p.x*1.9,p.y*2.6,4.));
          vec3 rock=mix(vec3(.030,.048,.085),vec3(.120,.140,.195),.45*bed+.35*gully+.20*fine);
          rock*=.58+.42*smoothstep(-.6,.8,N.y)+.34*N.x*sign(N.z+.0001);
          rock=mix(rock,vec3(.17,.165,.16),.35*smoothstep(.55,.95,N.y));
          // Air gathers at the foot of the cliff and thickens with every mile.
          float air=mix(.12,.50,far)+.26*exp(-p.y*.30);
          vec3 c=mix(rock,vec3(.50,.36,.38),clamp(air,0.,.86));
          float surf=smoothstep(1.05,.25,p.y+.8*n3(vec3(p.x*.7,clock*.35,3.)))*(1.-.6*far);
          c=mix(c,vec3(.90,.84,.82),surf*foam*(.45+.45*n3(vec3(p.x*2.3,p.y*3.,clock*.5))));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    m.frustumCulled=false;S.coast.add(m);return m;
  }

  // Out at sea, for the last shot: the prologue's cliff, its strand of foam and the rigging on its broken mast.
  function seaward(S){
    let wood=null;
    for(const o of [...S.coast.children]){const c=o.material?.color;if(!o.isInstancedMesh||!c)continue;
      if(o.material.isMeshBasicMaterial)S.coast.remove(o);else if(Math.abs(c.r-.085)<1e-4)wood=o.material;}
    const near=x=>18*s(-34,-66,x)*(1-.35*s(-92,-120,x))+5*s(-29,-36,x)+4.2*pulse(-27.5,-26,-25,-23.8,x);
    headland(S,[
      [-150,-118,-20,x=>9*s(-24,-58,x)+2.4,1,1.7],[-150,36,150,x=>3+9*s(44,96,x),1,5.1],
      [-112,-124,-23,near,.15,.4],[-116,58,140,x=>15*s(62,90,x)+1.2,.35,3.3]
    ],1);
    if(wood){
      const K=M.kit(S.coast),bar=new T.CylinderGeometry(1,1,1,5),hoop=new T.TorusGeometry(1,.13,5,18),up=v(0,1,0),e=new T.Euler();
      const line=(a,b,r)=>{const d=v(...b).sub(v(...a)),l=d.length();e.setFromQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()),'YXZ');K.put(bar,wood,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,l,r,e.x,e.y,e.z);};
      // The lookout, still lashed on, and one ladder of shrouds down to the ribs.
      const c=[1.50,3.92,-8.94];K.put(hoop,wood,c[0],c[1],c[2],.30,.30,.30,Math.PI/2+.12,0,0);K.put(hoop,wood,c[0]-.13,c[1]+.34,c[2]+.02,.36,.36,.30,Math.PI/2+.12,0,0);
      for(let i=0;i<8;i++){const a=i*tau/8;line([c[0]+.29*Math.cos(a),c[1],c[2]+.29*Math.sin(a)],[c[0]-.13+.35*Math.cos(a),c[1]+.34,c[2]+.02+.35*Math.sin(a)],.014);}
      const foot=[[3.60,.55,-7.2],[4.10,.50,-7.05],[4.60,.45,-6.9]],head=[1.62,3.80,-8.92],on=(q,u)=>head.map((h,i)=>lerp(h,q[i],u));
      for(const q of foot)line(head,q,.009);
      for(let i=1;i<11;i++){const u=.14+i*.078;line(on(foot[0],u),on(foot[2],u),.0065);}
      line([1.27,4.40,-8.9],[5.55,.42,-6.6],.008);
      K.done(new Set());
    }
    // Surf drawn out along the shallows, one long strand and a broken one behind it.
    const q=new T.Mesh(new T.PlaneGeometry(74,12),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock:S.clock,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:`varying vec3 p;uniform float clock;${M.FAST}
        void main(){float x=p.x,z=p.z;
          float a=z+5.9+.5*sin(x*.21+.6)+.7*(n3(vec3(x*.33,clock*.06,1.))-.5)-.28*sin(clock*.55),b=z+11.6+.9*sin(x*.13+2.)+.9*(n3(vec3(x*.27,clock*.05,7.))-.5);
          float lace=n3(vec3(x*2.1,z*5.5-clock*.2,clock*.12)),l2=n3(vec3(x*6.3,z*15.,clock*.2+3.));
          float body=(exp(-pow(max(a,0.)*2.2,2.))*step(0.,a)+exp(-pow(min(a,0.)*.9,2.))*step(a,0.)*smoothstep(.40,.72,lace*.7+l2*.4))*smoothstep(.12,.42,n3(vec3(x*.21,2.,clock*.03)));
          body=max(body,.7*exp(-pow(b*1.6,2.))*smoothstep(.44,.68,n3(vec3(x*.4,5.,clock*.05)))*(.5+.5*lace));
          // The cool face of each small wave, turned away from the sun, sets the white off from the bright water.
          float side=smoothstep(37.,24.,abs(x)),face=(exp(-pow((a+.62)*1.5,2.))*.50+exp(-pow((b+.55)*1.3,2.))*.34)*(.55+.65*lace)*side;
          float k=clamp(1.35*body*(.70+.5*l2)*side,0.,.92),al=k+face*(1.-k);
          if(al<.01)discard;
          gl_FragColor=vec4(mix(vec3(.10,.17,.23),mix(vec3(.88,.92,.96),vec3(1.05,.93,.84),smoothstep(.3,.9,l2)),k/al),al);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    q.rotation.x=-Math.PI/2;q.position.set(0,.018,-9.4);q.renderOrder=1;S.coast.add(q);
  }

  // Inland, for the one shot that looks back: dunes, and the Rift drawing shut above them.
  function inland(S){
    const root=S.coast,K=M.kit(root),lump=new T.IcosahedronGeometry(1,4);{
      const p=lump.attributes.position;for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i),k=1+.10*Math.sin(a.x*3.3+a.z*2.1)+.06*Math.sin(a.z*6.1-a.x*4.);p.setXYZ(i,a.x*k,a.y*k,a.z*k);}
      lump.computeVertexNormals();}
    const sand=new T.MeshStandardMaterial({color:new T.Color(.40,.28,.17),roughness:1});
    for(const [x,z,w,h,d] of [[-9,17,9,1.5,5],[8,19,10,1.9,6],[-1,24,9,1.5,5],[-21,25,12,2.7,7],[21,27,13,3.0,7]])K.put(lump,sand,x,-.25,z,w,h,d,0,x*.05);
    headland(S,[[118,-130,130,x=>7+4*Math.sin(x*.045+1)+2.5*Math.sin(x*.11),1,2.2],[92,-120,-12,x=>11*s(-14,-52,x)+.8,.55,4.4],[96,26,120,x=>13*s(28,64,x)+.8,.45,.9]],0);
    const blade=new T.ConeGeometry(.016,1,3).translate(0,.5,0),green=new T.MeshStandardMaterial({color:new T.Color(.30,.27,.12),roughness:.9});
    for(let i=0;i<(phone?70:150);i++){
      const sd=i%2?1:-1,x=sd*(2.6+rnd()*9),z=9.5+rnd()*7,h=.35+.5*rnd();
      for(let k=0;k<6;k++)K.put(blade,green,x+(rnd()-.5)*.30,-.03+(z>13?.30:0),z+(rnd()-.5)*.30,1,h*(.6+.4*rnd()),1,(rnd()-.5)*.8,rnd()*6,(rnd()-.5)*.9);
    }
    K.done(new Set());
    S.scar=new T.Mesh(new T.PlaneGeometry(64,44),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{clock:S.clock,open:{value:1},grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float clock,open;${M.FAST}
        void main(){
          vec2 p=q*vec2(1.45,1.);p.x+=.10*(n3(vec3(p.y*3.,1.,clock*.05))-.5)+.05*(n3(vec3(p.y*11.,4.,clock*.1))-.5);
          float len=mix(.02,.86,open),w=(.004+.085*open*open)*sqrt(max(0.,1.-pow(p.y/len,2.))),d=abs(p.x)-w;
          float in_=smoothstep(.006,-.010,d)*step(abs(p.y),len),y=max(0.,abs(p.y)-len),r=length(vec2(max(d,0.),y));
          float fl=fbm(vec3(p*5.,clock*.2));
          vec3 c=mix(vec3(.42,.18,.85),vec3(1.,.72,.40),smoothstep(.35,.7,fl))*in_*1.1;
          c+=vec3(1.,.66,.34)*exp(-r*70.)*.9*sqrt(open)+vec3(.55,.24,.80)*exp(-r*9.)*.42*open*(.5+fl);
          float R=length(p),spark=smoothstep(.16,.03,open)*smoothstep(0.,.02,open);
          c+=vec3(1.,.90,.72)*(exp(-R*26.)*1.6+exp(-abs(p.x)*60.-abs(p.y)*7.)*.8+exp(-abs(p.y)*60.-abs(p.x)*9.)*.6)*spark;
          gl_FragColor=vec4(c*smoothstep(1.,.7,max(abs(q.x),abs(q.y))),1.);}`}));
    S.scar.scale.setScalar(.72);S.scar.position.set(1.0,18.5,120);S.scar.renderOrder=-800;root.add(S.scar);
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.slate=data.maps.slate;
    S.clock={value:0};S.warm={value:0};S.gleam={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;S.blade.visible=false;
    hall(S);presence(S);relic(S);S.seal.visible=false;fragments(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    S.hallOnly=scene.children.filter(o=>o.visible&&o!==S.champ.root&&o!==S.lyra.root&&o!==S.core&&o!==S.ring&&!o.isLight);
    coast.shore(S);seaward(S);inland(S);
    S.dust=makeMotes(scene,S.disp,phone?200:460,0xb9c4ff);S.dust.m.size=.018;
    S.glow=makeMotes(scene,S.disp,phone?160:380,0xffc56e);S.glow.m.size=.022;
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0,stride=null){
    A.root.visible=true;A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    const walk=stride!==null;A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.33,speed:.6});
    if(walk&&A.cur){A.cur.timeScale=0;A.cur.time=(((stride%1)+1)%1)*A.cur.getClip().duration;}
    A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }

  function direct(S,t,dt,skip){
    const A=S.champ,L=S.lyra,small=S.camera.aspect<1?.8:1,beach=t>=SHORE,eye=S.eyeLight;
    S.t=t;S.clock.value=t;S.coast.visible=beach;for(const o of S.hallOnly)o.visible=!beach;
    S.flash=Math.max(.80*pulse(13.55,13.96,14.0,14.9,t),.95*pulse(24.15,24.78,24.88,25.9,t));
    S.ring.visible=t<BORN;S.ground.value=beach?.011:.003;
    if(beach)return ashore(S,t,dt,skip,small);

    const day=s(BORN-.4,17.5,t),gather=s(5.8,13.77,t),lit=s(1,4.5,t);
    S.dawn.value=day;S.shat.value=t<BORN?.40:1.08;S.lit.value=(.20+.22*lit)*(1-.55*day);S.arms.value.set(-.52,-1.02);
    {const k=S.lit.value*(1-.8*day);S.beam.material.uniforms.lit.value=k;}
    for(const [m,w] of S.gears)m.rotation.z=2.1*w;
    S.pend.rotation.z=.02*Math.sin(t*.8);
    S.cloaks.forEach((g,i)=>{g.rotation.x=.018*Math.sin(t*.9+i*1.3)*(1+3*pulse(13.6,14.2,14.8,17,t));g.rotation.z=.014*Math.sin(t*.7+i*2.1);});

    // She stands before the ring; afterwards they stand a pace apart.
    const met=t>=BORN,hz=met?.44:t<GATHER?1.02:.66,raise=s(6.0,7.7,t),reach=s(HANDS+.1,HANDS+1.6,t);
    // She has stopped expecting to be answered, so her chin is still down when her eyes find Lyra.
    const seen=s(19.35,20.35,t);
    act(A,dt,t>=HANDS?-.10:0,hz,Math.PI,t<GATHER?9-13*raise:t<BORN?-4+3*Math.sin(t*.7):t<HANDS?6-9*seen:1+3*reach,0);
    acting.breathe(A,acting.breath(t,6.3,7.2,7.4)+acting.breath(t,19.5,20.2,20.6,.7,1)+acting.breath(t,21.9,22.7,23.3));
    act(L,dt,t>=HANDS?.05:0,-.44,t>=HANDS?.20:0,met?9*(1-s(14.7,15.9,t))-8*s(15,16.2,t)+9*reach*(1-s(23.1,23.9,t)):0,t>=HANDS?10*(1-s(22.0,23.0,t))+4:0);
    acting.breathe(L,acting.breath(t,14.6,15.5,15.9,.9,1)+acting.breath(t,22.6,23.4,23.8));acting.tilt(L,3.2*s(23.2,24.1,t)*during(HANDS,SHORE,t));
    S.presence.value=s(13.7,15.75,t);L.root.visible=met&&!during(SEEN,HANDS,t);
    A.root.visible=!during(BORN,SEEN,t);
    if(!skip)S.mantle(t,0);

    // Her hand held out, the other laid in it.
    let soul=v(...RING);
    if(t>=HANDS){
      const pad={vanguard:.026,berserker:.026,ranger:.018,arcanist:.020}[S.cls]||.026,p=v(.215,1.13+.010*Math.sin(t*1.6),.02),drop=.12*(1-s(HANDS+1.25,HANDS+2.0,t));
      palm(L,'l',p.clone().add(v(0,-.024,-.01)),v(-.10,.10,1),v(0,1,0),v(.52,.86,-.46),s(HANDS-.3,HANDS+.9,t),1.10);
      palm(A,'r',p.clone().add(v(.0,pad+.008+drop,-.02)),v(-.12,-.02,-1),v(0,-1,0),v(.55,.88,.48),reach,1.05);
      soul=p.clone().add(v(0,.07,0));
    }else if(met)soul=L.headPos(v()).add(v(0,-.33,.06));

    // Seven pieces, each finding the place it broke from.
    const spin=t*.10,shut=pulse(12.95,13.35,13.6,13.98,t);
    S.ring.position.set(...RING);S.ring.rotation.set(0,0,spin);S.ring.scale.setScalar(1+.05*shut);
    S.frag.forEach((f,i)=>{
      const k=1-s(4.45+i*.76,9.5+i*.64,t),a=i*tau/7+tau/14+t*.26*k+f.r[0]*.9*k,wide=t<FACE?1.35:1;
      const w=v(Math.cos(a)*(1.15+.55*f.r[1])*wide,Math.sin(a)*(.62+.25*f.r[2])*wide+.10*Math.sin(t*1.1+i*2),(.55-1.0*f.r[3])).multiplyScalar(k);
      // Undo the ring's own turn, so the drift belongs to the room.
      w.applyAxisAngle(v(0,0,1),-(i*tau/7)-spin);
      f.o.position.copy(f.c).multiplyScalar(1-.55*k).add(w);
      f.o.rotation.set(k*(1.5*Math.sin(t*.5+i)+2*f.r[1]),k*(t*.35+a),k*2.2*Math.cos(t*.4+i));
    });
    const burn=.62+.38*gather+1.2*shut;S.fire.color.setRGB(1.5*burn,.90*burn,.38*burn);S.ringMetal.emissive.setRGB(.30+.45*shut,.125+.22*shut,.02+.06*shut);
    S.core.visible=t>8&&t<17;S.core.position.copy(met?soul:v(...RING));S.core.quaternion.copy(S.camera.quaternion);
    S.core.scale.setScalar(met?lerp(2.2,1.0,s(BORN,16.0,t)):.4+.7*gather+.9*shut);S.core.material.uniforms.power.value=met?.55*(1-s(14.2,15.8,t)):.42*s(8.6,13.4,t)+.25*shut;

    const F=S.scene.fog.color;F.setRGB(lerp(.014,.20,day),lerp(.013,.115,day),lerp(.026,.095,day));S.scene.fog.density=lerp(.026,.015,day);
    S.rift.position.set(lerp(-2.6,1.6,day),lerp(9.5,6.2,day),-13);S.rift.color.setRGB(lerp(.80,1,day),lerp(.86,.74,day),lerp(1,.48,day));
    S.rift.intensity=lerp(.42,1.55,day)*(during(SEEN,HANDS,t)?.42:1);
    S.riftV.position.set(-5,6.5,8);S.riftV.color.setRGB(lerp(.72,1,day),lerp(.74,.80,day),lerp(1,.70,day));S.riftV.intensity=lerp(.52,.44,day);
    S.hemi.color.setRGB(lerp(.36,.74,day),lerp(.38,.58,day),lerp(.56,.52,day));S.hemi.groundColor.setRGB(lerp(.21,.44,day),lerp(.16,.28,day),lerp(.18,.20,day));S.hemi.intensity=lerp(.60,.76,day);
    // The ring is the only warm light in the room until she is.
    S.ember.color.setRGB(1,.68,.34);S.ember.distance=5;S.ember.position.copy(met?soul.clone().add(v(0,.1,.35)):v(RING[0],RING[1]+.04,RING[2]+.12));
    S.ember.intensity=(met?.9*(1-s(14.6,17,t))+.12:.26+.62*gather+1.5*shut)*small;
    S.mint.color.setRGB(1,.74,.44);S.mint.distance=3;S.mint.position.copy(soul).add(v(0,.15,.1));S.mint.intensity=t>=HANDS?.10*reach*small:0;
    const onL=met&&!during(SEEN,HANDS,t),h=(onL?L:A).headPos(v());
    eye.position.copy(h).add(t>=HANDS?v(.72,.20,.52):onL?v(.44,.24,.82):v(-.44,.24,-.82));eye.color.setRGB(1,.92,.85);
    eye.intensity=(t>=HANDS?.62:onL?1.0:during(SEEN,HANDS,t)?.30:t>=FACE?.34:.10)*small;
    if(skip)return;

    motes(S,t,.45+.2*day);
    const b=L.root.position;
    if(!met)rise(S.glow,.75*gather,(a,b_,c,d)=>{const u=(a+t*(.16+.12*b_))%1,q=c*tau+u*4.5,r=R*(1+2.6*(1-u)*(1-u)*(.3+d));return [Math.cos(q)*r,RING[1]+Math.sin(q)*r*.9,RING[2]+(b_-.5)*.5*(1-u)];});
    else rise(S.glow,.85*(1-s(15.6,18.4,t))+.28*during(HANDS,SHORE,t),(a,b_,c,d)=>{const u=(a+t*(.10+.12*b_))%1,q=c*tau+u*2.2,r=.16+.40*d+.25*u;return [b.x+Math.sin(q)*r,b.y+.05+2.0*u,b.z+Math.cos(q)*r];});
  }
  function motes(S,t,k0){
    const cp=S.camera.position,fw=S.camera.getWorldDirection(v());
    rise(S.dust,k0,(a,b,c,d)=>{const k=.6+9*d*d,w=.5+k*.62,x=(((a+t*.010*(1+b))%1)-.5)*2*w,y=(((c-t*.012*(.4+b))%1+1)%1-.5)*1.3*w;
      return [cp.x+fw.x*k+x*-fw.z+.05*Math.sin(t*.8+a*40),cp.y+fw.y*k+y+.04*Math.sin(t*.6+b*30),cp.z+fw.z*k+x*fw.x];});
  }

  // The beach where every cycle began. This time there are two of them on it.
  const wz=t=>t<WIDE?lerp(5.4,1.4,(t-SHORE)/(WIDE-SHORE)):.10;
  function ashore(S,t,dt,skip,small){
    const A=S.champ,L=S.lyra,z=wz(t),walk=t<WIDE,d=(6-z)/1.16,glance=pulse(26.3,27.3,28.6,29.6,t),rest=s(31.6,33.6,t);
    act(A,dt,-.335,z,Math.PI,walk?-4+2*glance:-5,(walk?-22*pulse(27.0,27.9,28.9,29.8,t):-13*rest),walk?d+.034:null);
    act(L,dt,.335,z+.03,Math.PI,walk?-5+3*glance:-5+4*rest,(walk?26*glance:16*rest),walk?d+.57:null);
    if(!walk){acting.breathe(A,acting.breath(t,30.7,31.7,31.9,1,1.3)+acting.breath(t,33.4,34.3,34.5));acting.breathe(L,acting.breath(t,31.6,32.6,32.8,1,1.3));}
    S.presence.value=1;S.core.visible=false;
    if(!skip)S.mantle(t,0);
    const sway=walk?.05*Math.sin(d*tau):0,p=v(0,.835+.006*Math.sin(t*2),z-.03+sway);
    palm(A,'r',p.clone().add(v(-.022,0,0)),v(.10,-1,-.14),v(1,.05,0),v(-.30,1.02,z+.40),1,1.15);
    palm(L,'l',p.clone().add(v(.026,.012,.012)),v(-.10,-1,-.20),v(-1,.05,0),v(.34,1.02,z+.42),1,1.20);
    S.scar.material.uniforms.open.value=1-s(SHORE+.4,29.45,t);S.scar.visible=t<WIDE&&S.scar.material.uniforms.open.value>.0005;

    S.scene.fog.color.setRGB(.95,.56,.36);S.scene.fog.density=.006;
    S.hemi.color.setRGB(.62,.60,.86);S.hemi.groundColor.setRGB(.50,.30,.18);S.hemi.intensity=walk?.50:.62;
    S.rift.position.set(-4,5.2,-19);S.rift.color.setHex(walk?0xffc8a0:0xffb072);S.rift.intensity=walk?.66:1.55;
    S.riftV.position.set(6,9,8);S.riftV.color.setHex(0x9aa9e8);S.riftV.intensity=walk?.50:.30;
    S.ember.intensity=0;S.mint.intensity=0;
    const e=S.eyeLight;e.color.setHex(0xffead8);e.position.set(.45,1.70,z-1.25);e.intensity=walk?.20*small:0;
    if(skip)return;
    S.dust.pts.visible=false;
    rise(S.glow,.45*(1-s(26.5,30,t)),(a,b,c,q)=>{const u=(a+t*(.08+.09*b))%1;return [(c-.5)*2.2+.2*Math.sin(t+a*20),.1+2.4*u,z+.5+(q-.5)*1.6+u];});
  }

  function shots(S){
    const list=[],tall=S.camera.aspect<1;
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(who,x,y,z)=>()=>S[who].headPos(v()).add(v(x,y,z)),go=(x,y,z)=>()=>v(x,y,wz(S.t)+z);
    take(0,FACE,44,[tall?.5:1.9,1.0,6.2],[tall?.35:1.2,1.25,4.3],[0,tall?5.4:3.8,CZ],[0,tall?4.2:3.1,CZ]);
    take(FACE,GATHER,33,at('champ',.20,.0,-1.42),at('champ',.10,.0,-1.14),at('champ',0,-.02,0),at('champ',0,.01,0));
    take(GATHER,BORN,tall?46:40,[.34,1.40,-2.45],[.05,1.42,-1.92],[0,1.40,.4],[0,1.42,.4]);
    take(BORN,SEEN,33,at('lyra',.24,.0,1.66),at('lyra',.10,.0,1.14),at('lyra',0,-.05,0),at('lyra',0,.01,0));
    take(SEEN,HANDS,33,at('champ',.16,.0,-1.36),at('champ',.09,.0,-1.16),at('champ',0,.0,0),at('champ',0,.02,0));
    take(HANDS,SHORE,tall?46:41,[.66,1.50,1.26],[.56,1.53,1.08],[.11,1.29,-.42],[.10,1.285,-.42]);
    take(SHORE,WIDE,tall?50:38,go(.16,1.30,-3.1),go(.04,1.42,-2.45),go(0,1.27,0),go(0,1.29,0));
    take(WIDE,END,42,[tall?.3:.85,1.35,3.3],[tall?.5:1.5,1.65,6.2],[0,1.20,-3],[.1,1.35,-6]);
    return list;
  }
  function eyes(S,t){
    const answer=pulse(26.75,26.9,29.0,29.2,t);
    acting.gaze(S,.26*answer,-.38*pulse(SEEN-.1,SEEN,19.02,19.16,t));
    const hands=pulse(HANDS,HANDS+.05,22.72,22.86,t),toward=pulse(26.1,26.24,28.75,28.95,t);
    acting.lyraGaze(S,.10*hands-.30*toward,-.26*hands+.05*s(22.72,22.86,t)*during(HANDS,SHORE,t),acting.blink(t,22.66)+acting.blink(t,26.06));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(33.2,34.85,t));
    f.background=flash>black?'#fff6da':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['GATHER ALL SEVEN FRAGMENTS','Keeper of the Signal',pulse(.45,1.25,3.05,3.95,t)];
  }
  C.register('revive',{name:'Keeper of the Signal',END,BASE,MUSIC:{file:'score_revive.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch5',badge:'GATHER ALL SEVEN FRAGMENTS',thumbnail:BASE+'revive.webp',stone:true});
})();
