// VIII. Architect of Hours. Six cloaks, one empty hook, and a king who will not let go.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry,B=C?.breach;
  if(!pilot||!M||!B)return;
  const T=THREE,{V3:v,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,makeActor,canvasTex,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const {dress,BUMP,relic,rise,acting}=B;
  const END=36,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:8.27,key:'throne',text:'Every time you reach this room, you ask me the same question.'},
    {t:20.57,key:'question',text:'Does she remember me?'},
    {t:25.19,key:'answer',text:'I remember your hand, Malakor. You can let go now.'}
  ];
  const KING=6.3,CLOAKS=10.2,HERO=13.8,ACROSS=17.7,ASK=20.35,ANSWER=24.9,HAND=28.7,WAKE=31.17,READY=33.8;
  const DY=.90,CZ=-12.5,CY=7.4,CR=6.4,HZ=.9;     // dais top, clock centre and radius, where she stops
  const face=t=>during(HERO,ACROSS,t)+during(ANSWER,HAND,t)+during(READY,END,t);
  const look=t=>[1,.22+.12*face(t),.94,.76];
  // Time itself: it runs, holds its breath while she speaks, and is made to run again.
  const HOLD=25.1;
  const hours=t=>t<HOLD?t:t<WAKE?HOLD+.35*(1-Math.exp(-(t-HOLD)*2.6)):HOLD+.35+(t-WAKE)*(1+.6*s(WAKE,WAKE+1.5,t));
  const ticks=u=>{const n=Math.floor(u),f=u-n;return n+s(0,.16,f)+.10*Math.sin(f*38)*Math.exp(-f*16);};

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_architect.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(34.2,35.8,t));
        for(const l of LINES){const d=files[l.key+'.mp3']?.duration||4.3;u*=1-.58*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);}
        g.linearRampToValueAtTime(u,at(t));
      }
    }
    const air=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(air){const g=air.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};to(1,.03);to(24.9,.03);to(25.3,.004);to(31.1,.004);to(31.6,.06);to(34.5,.05);to(35.9,0);}
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    [.8,1.55,2.3,3.05,3.8,4.55,5.3].forEach((t,i)=>cue(step,t,.10,i%2?1.75:1.6,.7));
    // The clock is heard until the moment it is not.
    for(let t=1;t<HOLD;t++)cue(glass,t,t>5?.034:.05,t%2?.62:.55,1.4);
    cue(bell,.9,.42,.67);cue(bell,4.1,.30,.5);cue(step,18.9,.16,.6);
    cue(step,HOLD,.34,.55);cue(back,29.9,.30,.8);
    cue(step,WAKE,.62,.45);cue(bell,WAKE+.02,.55,.67);cue(glass,WAKE+.1,.22,.6);
    for(let t=32;t<35.4;t+=.62)cue(glass,t,.07,.6,1.2);
    cue(step,32.5,.34,.6);cue(glass,34.0,.16,.8);
  }

  // The dial, as light through glass. The floor asks for it again, upside down.
  const DIAL=`uniform sampler2D dial;uniform vec2 arms;uniform float lit,shat,dawn;float gone;
    float arm(vec2 p,float a,float len,float w){vec2 d=vec2(sin(a),cos(a));float y=dot(p,d),x=abs(dot(p,vec2(d.y,-d.x)));
      float k=w*(1.-.72*clamp(y/len,0.,1.))+w*1.7*smoothstep(.10*len,0.,abs(y-.70*len));
      return smoothstep(.006,-.003,x-k)*step(-.16,y)*smoothstep(len,len-.03,y);}
    vec3 face(vec2 p,float clock){
      float r=length(p),a=atan(p.x,p.y);vec4 m=texture2D(dial,p*.5+.5);
      float cl=fbm(vec3(p*1.5+vec2(clock*.030,0.),clock*.035));
      vec3 g=mix(vec3(.085,.105,.215),vec3(.60,.67,.92),smoothstep(.30,.74,cl))*(.42+.75*exp(-r*r*1.5));
      float pane=h3(vec3(floor((a+3.14159)*24./6.28318),floor(r*7.),2.));g*=.72+.50*pane;
      g+=vec3(1.05,.56,.20)*(exp(-r*r*22.)*.75+.10*exp(-r*r*3.));
      g*=.86+.28*n3(vec3(p*26.,3.));
      vec3 storm=mix(vec3(.020,.012,.045),vec3(.26,.12,.44),smoothstep(.45,.8,fbm(vec3(p*3.+clock*.05,clock*.08))));
      g=mix(g,storm,m.g);
      float cell=h3(vec3(floor((a+3.14159)*24./6.28318),floor(r*7.),9.));
      gone=shat>0.?step(r*.62+cell*.38,shat):0.;
      float hands=max(arm(p,arms.x,.86,.020),max(arm(p,arms.y,.56,.032),smoothstep(.062,.055,r)))*(1.-step(.0001,shat));
      float keep=max(step(.925,r),step(.79,r)*step(.60,h3(vec3(floor((a+3.14159)*24./6.28318),4.,9.))));
      float ir=max(m.r*mix(1.,keep,gone),hands);
      g=mix(g*lit,mix(vec3(.10,.08,.16),vec3(.80,.47,.24)*(1.15-.4*p.y),dawn),gone);
      gone*=1.-step(.4,ir);
      return g*(1.-.97*ir)*smoothstep(1.,.985,r);
    }
`;

  function dialTex(){
    return canvasTex(1024,1024,g=>{
      g.fillStyle='#000';g.fillRect(0,0,1024,1024);g.translate(512,512);
      // Missing panes first (green), then the ironwork over them (red).
      g.fillStyle='#0f0';
      for(const [k,r0,r1] of [[2,.43,.70],[3,.58,.70],[9,.20,.43],[15,.43,.70],[16,.43,.58],[20,.70,.80],[21,.43,.80]]){
        const a=k*tau/24-Math.PI/2,b=a+tau/24;g.beginPath();
        g.moveTo(512*r0*Math.cos(a),512*r0*Math.sin(a));
        for(let i=0;i<=6;i++){const c=lerp(a,b,i/6),r=(i%2?r1:r1-.07*rnd());g.lineTo(512*r*Math.cos(c),512*r*Math.sin(c));}
        for(let i=6;i>=0;i--){const c=lerp(a,b,i/6),r=(i%2?r0:r0+.06*rnd());g.lineTo(512*r*Math.cos(c),512*r*Math.sin(c));}
        g.fill();
      }
      g.globalCompositeOperation='source-over';g.strokeStyle='#f00';g.fillStyle='#f00';
      const ring=(r,w)=>{g.lineWidth=w;g.beginPath();g.arc(0,0,512*r,0,tau);g.stroke();};
      ring(.985,16);ring(.80,7);ring(.70,3);ring(.58,3);ring(.43,7);ring(.20,5);
      for(let i=0;i<24;i++){const a=i*tau/24,r0=i%2?.43:.10;g.lineWidth=i%2?3:6;g.beginPath();g.moveTo(512*r0*Math.cos(a),512*r0*Math.sin(a));g.lineTo(512*.80*Math.cos(a),512*.80*Math.sin(a));g.stroke();}
      for(let i=0;i<60;i++){const a=i*tau/60;g.lineWidth=i%5?3:8;g.beginPath();g.moveTo(512*.94*Math.cos(a),512*.94*Math.sin(a));g.lineTo(512*.985*Math.cos(a),512*.985*Math.sin(a));g.stroke();}
      // Pointed tracery between the spokes.
      g.lineWidth=4;for(let i=0;i<12;i++){g.save();g.rotate(i*tau/12);g.beginPath();g.moveTo(-30,-512*.44);g.quadraticCurveTo(-44,-512*.62,0,-512*.69);g.quadraticCurveTo(44,-512*.62,30,-512*.44);g.stroke();g.restore();}
      g.font='bold 58px Cinzel, Georgia, serif';g.textAlign='center';g.textBaseline='middle';
      ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'].forEach((n,i)=>{g.save();g.rotate(i*tau/12);g.translate(0,-512*.872);g.scale(1,1.12);g.fillText(n,0,2);g.restore();});
    });
  }
  function extend(m,add){const base=m.onBeforeCompile;m.onBeforeCompile=(q,r)=>{Object.assign(q.uniforms,add);base(q,r);};return m;}

  function gearGeo(teeth,r,depth){
    const o=new T.Shape(),n=teeth*4;
    for(let i=0;i<n;i++){const k=i%4,a=tau*(i+(k===1?.12:k===2?-.12:0))/n,q=k===1||k===2?r:r*(1-2.6/teeth);o[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a));}
    o.closePath();
    const spokes=6;for(let i=0;i<spokes;i++){const h=new T.Path(),a0=tau*(i+.13)/spokes,a1=tau*(i+.87)/spokes;h.absarc(0,0,r*.72,a0,a1,false);h.absarc(0,0,r*.26,a1-.12,a0+.12,true);h.closePath();o.holes.push(h);}
    return new T.ExtrudeGeometry(o,{depth,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:1,curveSegments:10}).translate(0,0,-depth/2);
  }

  function hall(S,opt={}){
    // A film may set the room further back (at), lengthen the nave (deep), keep its own sky or leave the hooks out.
    const at=opt.at||0,deep=opt.deep||0,OFF=at.toFixed(1),bays=n=>Array.from({length:deep},(_,i)=>n+4.6*i),end=4.6*deep;
    const root=at?new T.Group():S.scene;if(at){root.position.z=at;S.scene.add(root);}
    const D={dial:{value:dialTex()},arms:S.arms={value:new T.Vector2()},lit:S.lit={value:1},shat:S.shat={value:0},dawn:S.dawn={value:0}};
    D.dial.value.encoding=T.LinearEncoding;D.dial.value.anisotropy=8;
    // Beyond the glass there is only the storm.
    const dome=new T.Mesh(new T.SphereGeometry(120,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock:S.clock,dawn:D.dawn,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform float clock,dawn;${M.FAST}
        void main(){vec3 r=normalize(d);float a=fbm(r*3.+vec3(clock*.02,0.,0.)),b=fbm(r*6.+a*2.);
          vec3 c=mix(vec3(.006,.005,.014),vec3(.070,.040,.125),smoothstep(.40,.78,b))*smoothstep(-.1,.5,r.y+.2);
          if(dawn>.001){
            // First morning in four hundred years: a low sun over a sea of cloud.
            float h=r.y,az=max(0.,-r.z);vec3 sun=normalize(vec3(.075,.150+.055*dawn,-1.));float sd=max(dot(r,sun),0.);
            vec3 sky=mix(vec3(1.05,.52,.22),vec3(.74,.40,.38),smoothstep(.0,.16,h));sky=mix(sky,vec3(.24,.28,.46),smoothstep(.12,.42,h));sky=mix(sky,vec3(.075,.125,.29),smoothstep(.36,.95,h));
            sky*=.42+.58*az;
            vec2 q=r.xz/(max(h,0.)+.16);float w=fbm(vec3(q*.55+vec2(clock*.006,0.),2.)),st=fbm(vec3(q.x*.9+w,q.y*2.4,5.));
            float cl=smoothstep(.46,.76,st*.7+w*.35)*smoothstep(.03,.14,h);
            sky=mix(sky,mix(vec3(.34,.22,.30),vec3(1.25,.74,.42),pow(sd,5.)*.8+.15*az),cl*.75);
            sky+=vec3(1.3,.72,.30)*(pow(sd,900.)*3.2+pow(sd,70.)*.45+pow(sd,9.)*.20);
            float sea=fbm(vec3(r.x*7./(abs(h)+.12),clock*.01,1./(abs(h)+.05)*.5));float top=.030+.030*(sea-.5)+.022*n3(vec3(r.x*16.,2.,3.));
            vec3 sc=mix(vec3(.30,.19,.26),vec3(1.05,.60,.36),smoothstep(.35,.72,sea)*(.35+.65*pow(sd,3.)));
            sky=mix(sc,sky,smoothstep(top-.012,top+.012,h));
            c=mix(c,sky*.60,dawn);
          }
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    dome.frustumCulled=false;dome.renderOrder=-900;if(!opt.sky)root.add(dome);

    const stone=S.stone=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.7}),'\n',[
      ['#include <map_fragment>',`
        float big=fbm(vWp*.55),fine=fbm(vWp*4.1),mic=n3(vWp*31.);
        // Coursed blocks, a little out of true.
        vec2 bq=abs(vWn.y)>.6?vWp.xz:vec2(abs(vWn.x)>.6?vWp.z:vWp.x,vWp.y);
        float row=floor(bq.y/.62);vec2 bk=vec2(bq.x/1.18+.5*mod(row,2.)+.21*h3(vec3(row,1.,4.)),bq.y/.62);vec2 bf=abs(fract(bk)-.5);
        float jn=smoothstep(.0,.026,min((.5-bf.x)*1.9,.5-bf.y)-.010*fine),id=h3(vec3(floor(bk),3.));
        float wear=smoothstep(.60,.84,big+.2*fine);
        diffuseColor.rgb=mix(vec3(.040,.038,.056),vec3(.110,.102,.128),.55*id+.45*fine)*(.80+.4*mic);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.155,.165),wear*.5);diffuseColor.rgb*=mix(.30,1.,jn);
        sH=jn*.9+fine*.45+mic*.10;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(.50,.86,fine);'],
      BUMP('.040')
    ],'hours-stone');
    const iron=S.iron=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.45,metalness:.70}),'\n',[
      ['#include <map_fragment>',`
        float big=fbm(vLp*2.1),fine=fbm(vLp*9.),mic=n3(vLp*60.);float rub=smoothstep(.56,.80,fine*.7+big*.4);
        diffuseColor.rgb=mix(vec3(.050,.046,.066),vec3(.23,.16,.085),rub)*(.7+.6*mic);sH=fine*.6+mic*.12;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(.55,.30,rub);'],
      BUMP('.018')
    ],'hours-iron',true);
    const gold=S.gold=new T.MeshStandardMaterial({color:new T.Color(.42,.25,.085),metalness:.85,roughness:.36,emissive:new T.Color(.035,.016,.003)});

    // Black marble, polished by one pair of boots, over and over.
    const floor=extend(dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.4}),'\n'+DIAL,[
      ['#include <map_fragment>',`
        float up=step(.6,vWn.y);vec3 hP=vWp-vec3(0.,0.,${OFF});vec2 q=hP.xz;vec2 sl=q/1.6;vec2 sf=abs(fract(sl)-.5);float id=h3(vec3(floor(sl),7.));
        float fine=fbm(vWp*4.7),mic=n3(vWp*41.),big=fbm(vWp*.6+2.);
        float jn=mix(1.,smoothstep(.0,.010,.5-max(sf.x,sf.y)-.004*fine),up);
        float vn=1.-abs(n3(vec3(q*1.1+2.6*fbm(vec3(q*.8,id*9.)),id*7.))-.5)*2.;vn=pow(vn,34.)*smoothstep(.45,.70,big);
        diffuseColor.rgb=mix(vec3(.013,.012,.020),vec3(.032,.029,.044),id*.6+fine*.4)+vec3(.075,.066,.085)*vn*(.4+.6*fine);
        // Brass hour-rings sunk into the stone, centred on the throne.
        vec2 c=q-vec2(0.,-5.2);float rr=length(c),an=atan(c.x,c.y);float ring=0.;
        ring=max(ring,smoothstep(.030,.018,abs(rr-6.1)));ring=max(ring,smoothstep(.022,.012,abs(rr-6.42)));ring=max(ring,smoothstep(.030,.018,abs(rr-9.6)));
        float sp=abs(fract(an*12./6.28318+.5)-.5)*6.28318/12.*rr;ring=max(ring,smoothstep(.026,.014,sp)*step(6.42,rr)*step(rr,9.6));
        float mn=abs(fract(an*60./6.28318+.5)-.5)*6.28318/60.*rr;ring=max(ring,smoothstep(.016,.008,mn)*step(6.1,rr)*step(rr,6.42));
        ring*=up*smoothstep(.25,.45,fine+.3*mic);
        float dust=up*smoothstep(.50,.80,big+.25*fine)*smoothstep(.5,1.9,abs(q.x));
        diffuseColor.rgb=mix(diffuseColor.rgb*mix(.3,1.,jn),vec3(.30,.18,.065),ring);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.078,.090),dust*.6);
${at?`
        // Seen from a hand's breadth: grit, boot scuffs and hairline cracks.
        float grit=n3(vWp*150.),scuff=smoothstep(.70,.92,n3(vec3(q.x*70.+q.y*22.,q.y*7.-q.x*3.,2.)))*smoothstep(.45,.65,n3(vWp*3.1));
        float crk=pow(1.-abs(n3(vec3(q*2.3+.35*fbm(vec3(q*6.,1.)),4.))-.5)*2.,60.)*smoothstep(.42,.60,n3(vWp*1.3+5.))*up;
        diffuseColor.rgb*=.62+.55*grit+.35*fine;diffuseColor.rgb+=vec3(.030,.027,.034)*scuff*up;diffuseColor.rgb*=1.-.8*crk;`:''}
        sH=jn*.8+fine*.18+ring*.2${at?'+grit*.10-crk*.7':''};`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.62,.78,fine),.94,dust);'],
      ['#include <metalnessmap_fragment>','float metalnessFactor=ring*.7;'],
      BUMP('.014'),
      ['#include <emissivemap_fragment>',`{
        vec3 V=normalize(cameraPosition-vWp),N=normalize(vec3(0.,1.,0.)+.055*(vec3(n3(vWp*2.3),0.,n3(vWp*2.3+9.))-.5)+.02*(vec3(fine,0.,mic)-.5)),Rr=reflect(-V,N);
        float F=.055+.945*pow(1.-max(dot(V,N),0.),4.);
        if(Rr.z<-.02){float k=(${CZ.toFixed(1)}-hP.z)/Rr.z;vec3 h=hP+Rr*k;vec2 g=(h.xy-vec2(0.,${CY.toFixed(1)}))/${CR.toFixed(1)};
          // The dais and the throne stand in the way.
          float kt=(-5.4-hP.z)/Rr.z;vec3 ht=hP+Rr*kt;float shade=hP.z>-5.4?smoothstep(.0,.35,max(abs(ht.x)-1.15,ht.y-4.4)):1.;
          totalEmissiveRadiance+=face(g,clock)*F*(1.-dust*.85)*jn*up*shade*.85;}
        // Its light also falls on the floor, broken by the spokes.
        vec2 lp=(q-vec2(0.,-1.))/vec2(4.6,8.5);float sp2=.55+.45*smoothstep(.10,.30,abs(fract((atan(q.x,q.y+13.))*9.)-.5));
        totalEmissiveRadiance+=(diffuseColor.rgb+.012)*vec3(.74,.74,.90)*lit*.55*exp(-dot(lp,lp)*1.6)*sp2*up;
      }`]
    ],'hours-floor'+OFF),D);
    const plane=new T.Mesh(new T.PlaneGeometry(26,44+end),floor);plane.rotation.x=-Math.PI/2;plane.position.set(0,0,4+end/2);plane.receiveShadow=true;root.add(plane);

    const K=M.kit(root),box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,16,1),shaft=new T.CylinderGeometry(1,1.06,1,8,1),
      cone=new T.CylinderGeometry(.0,1,1,4,1),bead=new T.OctahedronGeometry(1),torus=new T.TorusGeometry(1,.045,8,72),rib=new T.TorusGeometry(1,.045,6,40,Math.PI);
    // Clustered piers down both sides, ribs overhead.
    for(const z of [13,8.4,3.8,-.8,-5.4,-10,...bays(17.6)]){
      for(const sd of [-1,1]){
        const x=sd*5.6;K.put(box,stone,x,.35,z,1.9,.7,1.9);K.put(box,stone,x,.85,z,1.6,.3,1.6);
        K.put(shaft,stone,x,6,z,.58,11,.58,0,Math.PI/8,0);
        for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])K.put(cyl,stone,x+a*.62,6,z+b*.62,.17,11,.17);
        for(const y of [4.4,9.9])K.put(cyl,stone,x,y,z,.90,.16,.90);
        K.put(box,stone,sd*9.2,6,z,.9,13,1.2);
      }
      K.put(rib,stone,0,10.2,z,5.6,5.2,7);
    }
    for(const sd of [-1,1])for(const z of [10.7,6.1,1.5,-3.1,-7.7,...bays(15.3)]){K.put(box,stone,sd*9.4,1.4,z,.5,2.8,4);K.put(box,stone,sd*9.4,11.7,z,.5,3.4,4);}
    // End wall around the dial.
    for(let i=0;i<40;i++){const a=tau*i/40;K.put(box,stone,(CR+.42)*Math.cos(a),CY+(CR+.42)*Math.sin(a),CZ+.15,.9,1.10,1.0,0,0,a);}
    for(const sd of [-1,1]){K.put(box,stone,sd*10.2,7,CZ-.2,6.2,16,.8);K.put(box,stone,sd*6.1,1.1,CZ-.1,3,2.4,.8);K.put(box,stone,sd*6.3,13.8,CZ-.1,3,2.4,.8);}
    K.put(box,stone,0,.35,CZ-.1,14,1.0,.9);
    K.put(torus,gold,0,CY,CZ+.55,CR*.995,CR*.995,2.0);

    // The dais.
    for(let i=0;i<5;i++){const y=DY-.18*(4-i),w=6.6-i*.55,d=6.3-i*.62;K.put(box,stone,0,y-.09,-5.80+(6.3-d)*-.10,w,.18,d);K.put(box,gold,0,y-.006,-5.80+(6.3-d)*-.10+d/2,w,at?.045:.014,.03);}
    // The throne: made of the hands of stopped clocks.
    const TZ=-5.75,K0=K;S.loose=[];
    { const K=opt.loose?{put(g,m,x,y,z,w,h,d,rx=0,ry=0,rz=0){const o=new T.Mesh(g,m);o.rotation.order='YXZ';o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;root.add(o);
        S.loose.push({o,x,y,z,rx,ry,rz,r:[rnd(),rnd(),rnd(),rnd()]});}}:K0;
    K.put(box,iron,0,DY+.26,TZ,1.56,.52,1.05);K.put(box,gold,0,DY+.535,TZ+.01,1.60,.035,1.09);
    K.put(box,iron,0,DY+1.65,TZ-.58,1.42,2.1,.16);
    for(const sd of [-1,1]){
      K.put(box,iron,sd*1.02,DY+.46,TZ+.10,.22,.92,1.10);K.put(box,iron,sd*1.02,DY+.96,TZ+.14,.30,.12,1.26);K.put(box,gold,sd*1.02,DY+1.026,TZ+.14,.26,.015,1.20);
      K.put(bead,gold,sd*1.02,DY+.96,TZ+.79,.10,.10,.06);K.put(bead,iron,sd*1.02,DY+.02,TZ+.62,.17,.10,.17);
    }
    for(let i=-6;i<=6;i++){
      const a=-i*.105,len=3.7-.10*i*i+(i%2?-.55:0),x0=i*.105,y0=DY+1.0,cx=x0-Math.sin(a)*len*.5,cy=y0+Math.cos(a)*len*.5,z=TZ-.60-.012*Math.abs(i);
      K.put(box,iron,cx,cy,z,.085,len,.06,0,0,a);
      const hx=x0-Math.sin(a)*len*.78,hy=y0+Math.cos(a)*len*.78,tx=x0-Math.sin(a)*(len+.20),ty=y0+Math.cos(a)*(len+.20);
      K.put(i%2?torus:bead,i%2?gold:iron,hx,hy,z+.02,i%2?.12:.15,i%2?.12:.27,i%2?.6:.05,0,0,a);
      K.put(cone,i%2?gold:iron,tx,ty,z,.075,.52,.035,0,0,a);
    }
    K.put(torus,gold,0,DY+3.05,TZ-.52,.72,.72,1);K.put(torus,gold,0,DY+3.05,TZ-.52,.60,.60,.5);
    }

    // Seven hooks. Six are taken.
    S.cloaks=[];
    const name=(S.heroName||'Aster').slice(0,22).toUpperCase(),nums=['I','II','III','IV','V','VI','VII'];
    const spots=[[-3.7,5.2],[3.7,4.6],[-3.7,3.0],[3.7,2.0],[-3.7,.8],[3.7,-.6],[-3.7,-1.4]];
    if(!opt.bareHooks)spots.forEach(([x,z],i)=>{
      const sd=Math.sign(x),yaw=-sd*.95;
      K.put(cyl,iron,x+sd*.22,1.55,z-.12,.035,3.1,.035);K.put(cyl,iron,x+sd*.22,.05,z-.12,.26,.10,.26);
      const g=new T.Group();g.position.set(x,2.86,z);g.rotation.y=yaw;root.add(g);
      const add=(geo,m,px,py,pz,a,b,c,rz=0)=>{const o=new T.Mesh(geo,m);o.position.set(px,py,pz);o.scale.set(a,b,c);o.rotation.z=rz;o.castShadow=true;g.add(o);return o;};
      add(cyl,iron,0,.05,-.06,.020,1.0,.020,Math.PI/2);add(bead,gold,-.52,.05,-.06,.05,.05,.05);add(bead,gold,.52,.05,-.06,.05,.05,.05);
      const tag=canvasTex(256,96,q=>{q.fillStyle='#2a1c0c';q.fillRect(0,0,256,96);q.strokeStyle='#d9a650';q.lineWidth=4;q.strokeRect(7,7,242,82);q.fillStyle='#ffd48a';q.font='bold 52px Cinzel, Georgia, serif';q.textAlign='center';q.textBaseline='middle';q.fillText(nums[i],128,51);});tag.encoding=T.sRGBEncoding;
      const plate=new T.Mesh(new T.PlaneGeometry(.36,.135),new T.MeshStandardMaterial({map:tag,metalness:.4,roughness:.5,emissiveMap:tag,emissive:0xffffff,emissiveIntensity:.22}));plate.position.set(0,.24,-.03);g.add(plate);
      const back=new T.Mesh(new T.PlaneGeometry(.36,.135),iron);back.rotation.y=Math.PI;back.position.set(0,.24,-.035);g.add(back);
      if(i===6){const h=new T.Mesh(new T.TorusGeometry(.07,.013,8,20,Math.PI*1.35),iron);h.position.set(0,-.05,-.01);h.rotation.z=Math.PI*.9;g.add(h);S.hook=g;return;}
      // Oldest first: the first cloak is nearly dust, the sixth could have been hung yesterday.
      const age=1-i/5.5;
      const paint=canvasTex(512,1024,q=>{
        const c=['#4a4644','#3f4244','#33424a','#243c4b','#193650','#122f55'][i];q.fillStyle=c;q.fillRect(0,0,512,1024);
        const L=q.createLinearGradient(0,0,0,1024);L.addColorStop(0,'rgba(0,0,0,.10)');L.addColorStop(1,'rgba(0,0,0,.45)');q.fillStyle=L;q.fillRect(0,0,512,1024);
        q.strokeStyle=`rgba(214,166,84,${.9-.5*age})`;q.lineWidth=7;q.strokeRect(20,-20,472,960);q.lineWidth=2;q.strokeRect(34,-20,444,946);
        q.textAlign='center';q.fillStyle=`rgba(226,186,116,${.92-.50*age})`;let fs=84;do{q.font=`bold ${fs}px Cinzel, Georgia, serif`;fs-=4;}while(q.measureText(name).width>330&&fs>22);
        q.save();q.translate(256,430);q.scale(1,1.15);q.fillText(name,0,0);q.restore();
        // Struck out by one dragged stroke.
        q.strokeStyle='rgba(168,34,22,.92)';q.lineCap='round';for(let k=0;k<9;k++){q.lineWidth=2+5*rnd();q.beginPath();q.moveTo(84+14*rnd(),436+16*rnd());q.bezierCurveTo(190,402+12*rnd(),320,420+12*rnd(),424+20*rnd(),376+16*rnd());q.stroke();}
        q.globalAlpha=1;for(let k=0;k<2600*age+500;k++){q.fillStyle=`rgba(150,140,140,${.05+.10*rnd()})`;q.fillRect(rnd()*512,rnd()*1024,1+3*rnd(),1+6*rnd());}
        // Moth holes and a torn hem.
        q.globalCompositeOperation='destination-out';for(let k=0;k<26*age;k++){q.beginPath();q.ellipse(rnd()*512,300+720*Math.sqrt(rnd()),3+15*rnd()*age,4+26*rnd()*age,rnd()*3,0,tau);q.fill();}
        q.beginPath();q.moveTo(0,1024);let yy=1000-150*age;for(let x=0;x<=512;x+=8+rnd()*14){yy+=(rnd()-.5)*(18+50*age);yy=clamp(yy,840-120*age,1016);q.lineTo(x,yy);}q.lineTo(512,1024);q.fill();
      });
      paint.encoding=T.sRGBEncoding;paint.anisotropy=8;
      const U={gust:{value:0},ph:{value:i*1.7}},mat=new T.MeshStandardMaterial({map:paint,side:T.DoubleSide,alphaTest:.5,roughness:.93,emissiveMap:paint,emissive:0xffffff,emissiveIntensity:.07});
      const cloth=new T.PlaneGeometry(1.0,2.15,44,40),p=cloth.attributes.position;
      for(let k=0;k<p.count;k++){
        const x=p.getX(k),y=p.getY(k),d=.5-y/2.15,w=.62+.44*s(0,.55,d);   // d: 0 at the shoulders, 1 at the hem
        const fold=(.018+.060*d)*Math.sin(x*21+1.4*Math.sin(d*3+i))+.030*d*Math.sin(x*43+i*2);
        p.setXYZ(k,x*w,y-.10*Math.abs(x)*(1-d)*2,fold+.10*(1-4*x*x)*s(0,.2,d)-.04);
      }
      cloth.computeVertexNormals();
      const m=new T.Mesh(cloth,mat);m.position.set(0,-1.04,.02);m.castShadow=true;m.receiveShadow=true;g.add(m);S.cloaks.push(g);
    });

    // Wreckage of earlier visits, kept to the edges.
    for(let i=0;i<(phone?30:70);i++){const sd=i%2?1:-1,z=11-rnd()*20,x=sd*(4.0+rnd()*4.6),k=.05+.34*rnd()**3;K.put(box,stone,x,k*.35,z,k*1.5,k,k,rnd(),rnd()*6,rnd());}
    // A chandelier of gears long since fallen dark, and chains into the vault.
    S.chains=[];for(const [x,z] of [[-2.7,-7.2],[2.7,-7.2],[-3.4,-9.6],[3.4,-9.6]]){
      if(!opt.loose){K.put(cyl,iron,x,9.5,z,.028,9,.028);continue;}
      const c=new T.Mesh(cyl,iron);c.position.set(x,9.5,z);c.scale.set(.028,9,.028);c.castShadow=c.receiveShadow=true;root.add(c);S.chains.push(c);
    }
    // The door she came in by, still burning from the other side.
    for(const sd of [-1,1]){K.put(box,stone,sd*6.6,6.5,17.5+end,8,13,1);K.put(cyl,stone,sd*2.7,3,17+end,.3,6,.3);}
    K.put(box,stone,0,10.2,17.5+end,6,6,1);
    K.done(new Set([box,shaft]));

    const door=new T.Mesh(new T.PlaneGeometry(5.6,7.6),new T.ShaderMaterial({uniforms:{clock:S.clock,dawn:D.dawn,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float clock,dawn;${M.FAST}
        void main(){float n=fbm(vec3(q*vec2(3.,2.2)-vec2(0.,clock*.16),clock*.1)),m=fbm(vec3(q*6.-vec2(0.,clock*.3),n*3.));
          vec3 c=mix(vec3(.10,.018,.008),vec3(1.0,.34,.08),smoothstep(.35,.75,m*.7+n*.4))*(1.05-.75*q.y);
          c=mix(c,vec3(.62,.42,.30)*(.45+.55*n+.35*q.y),dawn);
          vec2 u=vec2(abs(q.x-.5)*2.,q.y);float ar=smoothstep(.0,.04,(sqrt(4.-3.*pow(clamp((u.y-.50)/.49,0.,1.),2.))-1.)*.93-u.x);
          c=mix(vec3(.006,.005,.010),c*mix(.24,.50,dawn)*(.35+.65*smoothstep(1.,.2,u.x)),ar);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    door.rotation.y=Math.PI;door.position.set(0,3.6,17.9+end);root.add(door);

    // Lancets on both sides, cold with the storm.
    const pane=new T.ShaderMaterial({uniforms:{clock:S.clock,dawn:D.dawn,grain:{value:M.grainTex(S)}},side:T.DoubleSide,
      vertexShader:'varying vec2 q;varying vec3 p;void main(){q=uv;p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;varying vec3 p;uniform float clock,dawn;${M.FAST}
        void main(){vec2 u=vec2(fract(q.x*2.)-.5,q.y);float top=.80+.18*(1.-pow(abs(u.x)*2.2,1.7)),in_=smoothstep(.0,.02,.41-abs(u.x))*smoothstep(.0,.02,top-u.y)*step(.02,u.y);
          vec2 l=abs(fract(vec2(u.x*5.+u.y*18.,u.x*5.-u.y*18.))-.5);float lead=smoothstep(.02,.06,.5-max(l.x,l.y));
          float n=fbm(vec3(p.z*.35+clock*.03,p.y*.35,clock*.04));vec3 c=mix(vec3(.030,.026,.085),vec3(.30,.26,.62),smoothstep(.32,.72,n))*(.45+.55*u.y);c=mix(c,vec3(.95,.60,.38)*(.55+.6*n),dawn*.85);
          gl_FragColor=vec4(c*in_*mix(.12,1.,lead)*.62+vec3(.004,.004,.008),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    for(const sd of [-1,1])for(const z of [10.7,6.1,1.5,-3.1,-7.7,...bays(15.3)]){const w=new T.Mesh(new T.PlaneGeometry(3.4,7.2),pane);w.rotation.y=-sd*Math.PI/2;w.position.set(sd*9.3,6.4,z);root.add(w);}

    const glass=new T.Mesh(new T.CircleGeometry(CR,96),new T.ShaderMaterial({uniforms:{...D,clock:S.clock,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec2 q;void main(){q=position.xy/'+CR.toFixed(1)+';gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float clock;${M.FAST}${DIAL}
        void main(){vec3 c=face(q,clock)*1.12;if(gone>.5)discard;gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    glass.position.set(0,CY,CZ);root.add(glass);
    // Dusty light standing in the air in front of the dial.
    S.beam=new T.Mesh(new T.PlaneGeometry(26,20),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:S.clock,lit:S.lit,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;uniform float clock,lit;${M.FAST}
        void main(){float r=length(q)/${CR.toFixed(1)};vec2 d=normalize(q+1e-4);
          float ray=smoothstep(.40,.80,n3(vec3(d*4.2,clock*.05))*.65+n3(vec3(d*11.,clock*.08+4.))*.35);
          float haze=fbm(vec3(q*.22+clock*.02,clock*.03));
          float k=(exp(-r*r*.9)*.16+ray*exp(-r*1.35)*.30)*(.5+haze)*smoothstep(1.55,.9,r*.75);
          gl_FragColor=vec4(vec3(.56,.64,1.)*k*lit,1.);
        }`}));
    S.beam.position.set(0,CY-.6,-8.6);S.beam.renderOrder=6;root.add(S.beam);

    // The works. Everything turns the wrong way.
    S.gears=[[2.5,28,-6.9,3.6,-11.6,1],[1.55,18,-4.35,1.35,-11.4,-28/18],[1.9,22,6.6,11.6,-11.6,-1],[2.9,32,7.3,4.2,-11.8,.8],[1.3,16,3.75,1.2,-11.3,-1.6],[1.6,18,-6.7,10.9,-11.5,-1.2]].map(([r,n,x,y,z,w])=>{
      const m=new T.Mesh(gearGeo(n,r,.24),iron);m.position.set(x,y,z);m.castShadow=true;root.add(m);return [m,w];});
    const pend=S.pend=new T.Group();pend.position.set(0,15.5,-10.6);root.add(pend);
    const rod=new T.Mesh(new T.CylinderGeometry(.04,.04,9,8),iron);rod.position.y=-4.5;pend.add(rod);
    const bob=new T.Mesh(new T.CylinderGeometry(.62,.62,.16,40),gold);bob.rotation.x=Math.PI/2;bob.position.y=-9;pend.add(bob);
    const rim=new T.Mesh(new T.TorusGeometry(.62,.06,8,40),iron);rim.position.set(0,-9,.02);pend.add(rim);
  }

  // Two-bone reach for a skeleton the engine's hands do not know.
  const _a=v(),_b=v(),_c=v(),_d=v(),_e=v(),_q=new T.Quaternion(),_r=new T.Quaternion(),_i=new T.Quaternion();
  function aim(bone,from,to,w){
    _q.setFromUnitVectors(from.normalize(),to.normalize());if(w<1)_q.slerp(_i.identity(),1-w);
    bone.parent.getWorldQuaternion(_r);bone.quaternion.premultiply(_i.copy(_r).invert().multiply(_q).multiply(_r));bone.updateMatrixWorld(true);
  }
  function reach(A,n0,n1,n2,target,pole,w,keep){
    if(w<=0)return;const a=A.bones[n0],b=A.bones[n1],c=A.bones[n2],hold=keep?c.getWorldQuaternion(new T.Quaternion()):null;
    a.getWorldPosition(_a);b.getWorldPosition(_b);c.getWorldPosition(_c);
    const goal=_c.clone().lerp(target,w),l1=_a.distanceTo(_b),l2=_b.distanceTo(_c),dir=goal.clone().sub(_a),d=clamp(dir.length(),.05,(l1+l2)*.998);dir.normalize();
    const x=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=pole.clone().sub(_a);p.addScaledVector(dir,-p.dot(dir)).normalize();
    const natural=_b.clone().sub(_a);natural.addScaledVector(dir,-natural.dot(dir)).normalize();p.lerp(natural,1-w).normalize();
    const el=_a.clone().addScaledVector(dir,x).addScaledVector(p,h);
    aim(a,_b.clone().sub(_a),el.sub(_a),1);
    b.getWorldPosition(_b);c.getWorldPosition(_c);aim(b,_c.clone().sub(_b),_a.clone().addScaledVector(dir,d).sub(_b),1);
    if(hold){c.parent.getWorldQuaternion(_r);c.quaternion.copy(_r.invert().multiply(hold));c.updateMatrixWorld(true);}
  }
  const K_='mixamorig';
  function king(S,t,dt){
    const A=S.king;if(!A)return;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone(),b.position.clone()]);
    else for(const [b,q,p] of A.clean){b.quaternion.copy(q);b.position.copy(p);}
    A.play('Idle',{speed:.45});if(A.cur)A.cur.timeScale=t>HOLD&&t<WAKE?.10:.45;A.mixer.update(dt);
    for(const [b,q,p] of A.clean){q.copy(b.quaternion);p.copy(b.position);}
    const up=s(WAKE+.25,WAKE+2.0,t),sit=1-up,rock=pulse(WAKE+.2,WAKE+.75,WAKE+1.0,WAKE+1.9,t);
    A.root.position.set(0,DY,lerp(-4.62,-4.30,up));A.root.rotation.y=0;A.root.updateMatrixWorld(true);
    const B_=n=>A.bones[K_+n],hips=B_('Hips').getWorldPosition(v()),feet=['Left','Right'].map(n=>B_(n+'Foot').getWorldPosition(v()));
    const seat=v(0,DY+.86,-5.46),to=hips.clone().lerp(seat,sit);to.z+=.24*rock;
    A.root.position.add(to.sub(hips));A.root.updateMatrixWorld(true);
    // Bowed until he is spoken to; bowed again when she answers. The eyes behind the visor kindle first.
    const wake=s(7.0,8.7,t)*.45+s(18.4,20.2,t)*.55,grief=pulse(26.3,28.4,WAKE,WAKE+.6,t);
    rotBone(A,K_+'Spine',X,sit*2+26*rock);rotBone(A,K_+'Spine2',X,sit*(7-5*wake)+5*grief);
    rotBone(A,K_+'Neck',X,sit*9*(1-wake)+7*grief-6*up);rotBone(A,K_+'Head',X,sit*13*(1-wake)+11*grief+2*wake*sit);
    // He asks, and then he listens: the helm leans, one pauldron drops, and the breath he took is not let go.
    const listen=s(23.0,24.2,t)*(1-s(WAKE-.1,WAKE+.4,t)),told=s(29.1,30.2,t)*(1-s(WAKE-.1,WAKE+.4,t)),hold=.55*pulse(7.3,8.2,9.1,10.1,t)+pulse(22.7,23.8,29.6,30.8,t);
    rotBone(A,K_+'Spine1',Z,-1.6*listen);rotBone(A,K_+'Spine2',Y,2.2*listen);rotBone(A,K_+'Spine2',X,-2.0*hold+3*told);
    rotBone(A,K_+'LeftShoulder',Z,3.0*hold-5*told);rotBone(A,K_+'RightShoulder',Z,-3.0*hold+3.5*listen);
    rotBone(A,K_+'Neck',Z,-2.4*listen);rotBone(A,K_+'Head',Z,-5.2*listen);rotBone(A,K_+'Head',Y,3.5*listen);
    feet[0].x=Math.max(feet[0].x,.27)+.05*sit;feet[1].x=Math.min(feet[1].x,-.27)-.05*sit;
    ['Left','Right'].forEach((n,i)=>reach(A,K_+n+'UpLeg',K_+n+'Leg',K_+n+'Foot',feet[i],v((i?-1:1)*.75,DY+1.2,-2.6),s(0,.12,sit),true));
    // Left hand on the arm of the throne, right hand on the sword.
    // The gauntlet bears down on the arm of the throne before he speaks, and once more before it opens.
    const press=pulse(6.75,7.35,8.5,9.5,t)+pulse(HAND-.4,HAND-.1,29.15,29.75,t);
    const L=v(1.00,DY+1.16-.028*press,-5.00+.012*press),R=v(-1.04,DY+1.36,-4.80);
    reach(A,K_+'LeftArm',K_+'LeftForeArm',K_+'LeftHand',L,v(1.5,DY+.5,-6.9),s(0,.45,sit));
    reach(A,K_+'RightArm',K_+'RightForeArm',K_+'RightHand',R,v(-1.5,DY+.5,-6.9),s(0,.45,sit));
    const hand=B_('RightHand'),blade=S.knightSword;
    if(blade){const from=v(0,1,0).applyQuaternion(blade.getWorldQuaternion(new T.Quaternion()));aim(hand,from,v(-.10,-1,.24).lerp(v(-.55,.62,.75),up),1);}
    const lh=B_('LeftHand'),mid=B_('LeftHandMiddle1');
    if(mid){const w=lh.getWorldPosition(v());aim(lh,mid.getWorldPosition(v()).sub(w),v(.05,-.10,1),s(0,.5,sit));}
    // The fist: it loosens finger by finger while the clock holds, then closes.
    const open=s(28.9,30.6,t)*(1-s(WAKE-.12,WAKE+.12,t));
    S.fist=open;
    ['Index','Middle','Ring','Pinky'].forEach((f,i)=>{for(let j=1;j<=3;j++){const b=B_('LeftHand'+f+j);if(b){const o=clamp(open*1.5-i*.13,0,1),slack=sit*.34*(1-clamp(press*1.35-i*.11,0,1))*(1-s(28,28.3,t)),c=lerp([1.05,1.25,.85][j-1],[.12,.20,.12][j-1],Math.max(o,slack))+[.10,.14,.10][j-1]*press*(1-o);b.quaternion.setFromAxisAngle(_e.set(1,0,0),c*(sit>.2?1:1));}}});
    A.root.updateMatrixWorld(true);
  }

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.clock={value:0};S.warm={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;S.lyra.root.visible=false;
    scene.fog.color.setRGB(.014,.013,.026);scene.fog.density=.026;
    hall(S);relic(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    let k=0;S.vein=new T.MeshStandardMaterial({color:0x9a7a48,metalness:.5,roughness:.35,emissive:new T.Color(1.,.55,.18),emissiveIntensity:0});
    S.blade.traverse(o=>{if(o.isMesh){if(k===2||k===3)o.material=S.vein;k++;}});
    if(data.malG){
      const A=S.king=makeActor(data.malG,data.malG.animations,2.80);scene.add(A.root);
      A.model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(m.map&&m.color){m.color.setRGB(.42,.36,.40);m.metalness=.55;}});
      pilot.knightSword(S,A,data.swordG);S.knightSword?.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material)){m.color.setRGB(.24,.24,.32);m.metalness=.75;m.roughness=.34;m.emissiveIntensity=.10;}});
      A.play('Idle');A.mixer.update(0);A.root.updateMatrixWorld(true);S.headRest=A.bones.mixamorigHead.getWorldQuaternion(new T.Quaternion()).invert();
      // Something still burns behind the visor.
      S.gaze=[-1,1].map(()=>{const e=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{power:{value:1}},
        vertexShader:'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 q;uniform float power;void main(){float r=length(q*vec2(1.,2.1));gl_FragColor=vec4((vec3(1.,.86,.62)*exp(-r*r*60.)*1.6+vec3(1.,.42,.12)*exp(-r*7.)*.8)*power*smoothstep(1.,.6,length(q)),1.);}'}));e.renderOrder=8;scene.add(e);return e;});
    }
    S.dust=makeMotes(scene,S.disp,phone?200:460,0xb9c4ff);S.dust.m.size=.018;
    S.gild=makeMotes(scene,S.disp,phone?60:130,0xffb562);S.gild.m.size=.020;
    S.basis=new T.Matrix4();
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0,walk=0){
    A.root.visible=true;A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.33,speed:walk||.6});
    if(walk&&A.cur){A.cur.timeScale=0;A.cur.time=(((12-z)/1.16+.034)%1)*A.cur.getClip().duration;}
    A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }

  function direct(S,t,dt,skip){
    const A=S.champ,small=S.camera.aspect<1?.8:1,u=hours(t);
    S.clock.value=u;
    // The dial wakes once the title has gone, and answers him at the end.
    const lit=(.17+.68*s(3.7,5.6,t))*(1+.30*pulse(HOLD,HOLD+.5,WAKE,WAKE+.4,t))+.55*Math.exp(-Math.max(0,t-WAKE)*1.5)*during(WAKE,END,t);
    S.lit.value=lit;
    const tk=ticks(u);S.arms.value.set(-tk*tau/60-.52,-tk*tau/720-1.02);
    for(const [m,w] of S.gears)m.rotation.z=tk*.085*w;
    S.pend.rotation.z=.20*Math.sin(u*Math.PI/2);
    S.cloaks.forEach((g,i)=>{g.rotation.x=.018*Math.sin(u*.9+i*1.3);g.rotation.z=.014*Math.sin(u*.7+i*2.1);});

    let z=HZ,walk=0;const ox=t<KING?(S.camera.aspect<1?.45:-.95):0;
    if(t<KING){z=lerp(9.4,4.6,clamp(t/6.3,0,1));walk=1;}
    // The voice in the relic takes her eyes first; the head follows late, and is slow to come back to him.
    const heed=(.35+.65*s(ANSWER+.35,ANSWER+1.5,t))*(1-.30*s(27.5,28.6,t))*during(ANSWER,HAND,t),ready=during(READY,END,t);
    const heard=pulse(15.35,16.2,16.75,17.6,t);
    act(A,dt,ox,z,Math.PI,(t<KING?-4:-7)+16*heed+5*heard+9*ready*(1-.62*s(34.35,35.2,t)),-9*heed-3*heard,walk);
    acting.breathe(A,acting.breath(t,14.2,15.0,15.3)+acting.breath(t,16.3,17.1,17.4)+acting.breath(t,25.7,26.5,27.0,.9,1.3)+.9*acting.breath(t,33.9,34.5,34.8,.5,.9));
    acting.tilt(A,3.4*heard-4.2*heed);
    A.root.visible=!(during(KING,HERO,t)||during(ASK,ANSWER,t)||during(HAND,WAKE,t));
    const up_=t<ANSWER?0:t<HAND?s(ANSWER-.6,ANSWER+.7,t):t<READY?.62:.86;
    const dir=v(.12,-.52,-.85).lerp(v(.26,.95,-.10),up_).normalize(),left=v(-1,0,0);left.addScaledVector(dir,-left.dot(dir)).normalize();
    const along=v().crossVectors(left,dir).normalize();
    const h=v(ox+.31,.90,z-.12).lerp(v(ox+.185,1.135+.006*Math.sin(t*1.4),z-.335),up_);
    const gem=v(0,.1,-1).lerp(v(.9,.3,-.2),1-up_);gem.addScaledVector(dir,-gem.dot(dir)).normalize();const side=v().crossVectors(gem,dir).normalize();
    palm(A,'r',h,along,left,v(ox+lerp(.50,.46,up_),lerp(1.0,.92,up_),z+.10),1,.03);
    S.blade.visible=A.root.visible;S.blade.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,gem,dir));
    S.blade.position.copy(h).addScaledVector(dir,.052);S.blade.updateMatrixWorld(true);
    const at=S.blade.localToWorld(v(0,.046,.067));
    S.seal.position.copy(at);S.seal.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,dir.clone().negate(),gem));S.seal.scale.setScalar(.80);
    const says=pulse(25.0,25.5,30.0,30.9,t),power=.24+.62*says*(.75+.25*Math.sin(t*9)*Math.sin(t*5.3))+.10*(.5+.5*Math.sin(t*2.3));
    S.seal.visible=S.core.visible=A.root.visible;
    S.core.position.copy(at).addScaledVector(gem,.012);S.core.quaternion.copy(S.camera.quaternion);S.core.scale.setScalar(.66);S.core.material.uniforms.power.value=power;
    S.vein.emissiveIntensity=.3+.9*says;S.relicBrass.emissive.setRGB(.24+.3*says,.10+.12*says,.02);

    king(S,t,dt);
    const hd=A.headPos(v());
    if(S.king){
      const H=S.king.bones.mixamorigHead,q=H.getWorldQuaternion(new T.Quaternion()),c=H.getWorldPosition(v());
      const burn=(.35+.35*pulse(6.5,6.95,9.6,10.4,t)+.65*s(18.4,20.3,t))*(1-.55*pulse(26.4,28.4,WAKE,WAKE+.3,t))+.7*during(WAKE,END,t)*s(WAKE,WAKE+.3,t);
      S.gaze.forEach((e,i)=>{e.position.copy(v((i?1:-1)*S.eyeAt[0],S.eyeAt[1],S.eyeAt[2]).applyQuaternion(q.clone().multiply(S.headRest)).add(c));e.quaternion.copy(S.camera.quaternion);e.scale.setScalar(.10);e.material.uniforms.power.value=burn*(.92+.08*Math.sin(t*7));});
      S.mint.position.copy(c).add(v(.0,-.62,.75));S.mint.color.setRGB(1,.46,.16);S.mint.distance=3.0;S.mint.intensity=(.5+.55*burn);if(t>=HAND&&t<WAKE){S.mint.position.set(1.35,DY+2.0,-3.3);S.mint.distance=6;S.mint.color.setRGB(1,.76,.56);S.mint.intensity=2.6;}
    }
    // Moonlight through the dial for everyone who faces it; a colder fill for the one who does not.
    const onKing=during(KING,CLOAKS,t)+during(ASK,ANSWER,t)+during(HAND,WAKE,t);
    S.rift.position.set(-2.6,9.5,-12);S.rift.color.setRGB(.80,.86,1);S.rift.intensity=(.30+.80*Math.min(lit,1.2))*(face(t)?.52:1);
    S.riftV.position.set(-5,6.5,8);S.riftV.color.setRGB(.70,.72,1);S.riftV.intensity=.50+.50*onKing+.35*during(CLOAKS,HERO,t);
    S.hemi.color.setRGB(.34,.36,.54);S.hemi.groundColor.setRGB(.20,.15,.17);S.hemi.intensity=.60;
    S.ember.color.setRGB(1,.66,.32);S.ember.distance=4.2;S.ember.position.copy(at).add(v(0,.03,-.10));S.ember.intensity=A.root.visible?power*.34*small:0;
    if(t>=CLOAKS&&t<HERO){S.ember.distance=7;S.ember.position.set(-1.6,2.9,S.camera.position.z);S.ember.color.setRGB(.95,.80,.66);S.ember.intensity=.95;}
    const eye=S.eyeLight;eye.position.copy(hd).add(v(-.44,.26,-.80));eye.color.setRGB(1,.92,.88);eye.intensity=(face(t)?.36:.10)*small;
    S.flash=.10*pulse(WAKE,WAKE+.06,WAKE+.10,WAKE+.7,t);
    if(skip)return;
    const cp=S.camera.position,fw=S.camera.getWorldDirection(v());
    // Dust in the beam. It hangs perfectly still while the clock does.
    rise(S.dust,.55,(a,b,c,d)=>{const k=.6+9*d*d,w=.5+k*.62,x=(((a+u*.006*(1+b))%1)-.5)*2*w,y=(((c-u*.012*(.4+b))%1+1)%1-.5)*1.3*w;
      return [cp.x+fw.x*k+x*-fw.z+.05*Math.sin(u*.8+a*40),cp.y+fw.y*k+y+.04*Math.sin(u*.6+b*30),cp.z+fw.z*k+x*fw.x];});
    rise(S.gild,.7*says,(a,b,c,d)=>{const e=(a+t*.10*(.6+b))%1,q=c*tau+e*2.4;return [at.x+Math.cos(q)*(.05+.26*e*d),at.y-.04+.55*e,at.z+Math.sin(q)*(.05+.18*e)];});
  }

  function shots(S){
    const list=[],tall=S.camera.aspect<1;
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(x,y,z)=>()=>S.champ.headPos(v()).add(v(x,y,z)),him=(x,y,z)=>()=>(S.king?S.king.headPos(v()):v(0,2.9,-5)).add(v(x,y,z));
    take(0,KING,47,[2.0,.85,13.0],[1.3,1.15,8.4],[0,tall?8.6:5.0,CZ],[0,tall?6.4:4.3,CZ]);
    take(KING,CLOAKS,36,[1.15,2.0,-.3],[.65,2.1,-1.15],[0,2.75,-5.4],[0,2.75,-5.4]);
    take(CLOAKS,HERO,48,[-.75,1.60,6.5],[-1.0,1.75,.65],[-3.7,1.62,5.0],[-3.7,2.0,-1.35]);
    take(HERO,ACROSS,31,at(-.16,-.04,-1.30),at(-.09,-.02,-1.08),at(.02,-.05,0),at(.01,-.04,0));
    take(ACROSS,ASK,33,[1.75,3.05,-5.1],[1.60,2.95,-4.8],[-.02,1.25,HZ],[-.02,1.28,HZ]);
    take(ASK,ANSWER,30,him(-.34,-.22,2.35),him(-.20,-.12,1.75),him(0,-.10,0),him(0,-.04,0));
    take(ANSWER,HAND,33,at(-.14,-.05,-1.28),at(-.08,-.05,-1.10),at(.05,-.09,0),at(.04,-.08,0));
    take(HAND,WAKE,36,[1.35,2.45,-2.15],[1.20,2.40,-2.65],[.45,2.42,-5.0],[.55,2.36,-5.0]);
    take(WAKE,READY,42,[tall?-.55:-1.55,1.0,2.9],[tall?-.65:-1.75,1.05,3.3],[.05,2.8,-6],[.05,3.2,-6]);
    take(READY,END,31,at(-.12,-.05,-1.22),at(-.05,-.03,-.98),at(.04,-.07,0),at(.02,-.05,0));
    return list;
  }
  // Where she looks, a moment before the head agrees.
  function eyes(S,t){
    acting.gaze(S,-.10*pulse(14.95,15.1,16.5,16.64,t)-.16*pulse(24.95,25.08,27.55,27.7,t),
      .13*during(HERO,ACROSS,t)-.34*pulse(14.95,15.1,16.5,16.64,t)-.22*pulse(24.95,25.08,25.3,25.65,t)-.04*pulse(25.3,25.65,27.55,27.7,t)+.16*s(27.55,27.7,t)*during(ANSWER,HAND,t)+.15*s(34.02,34.16,t));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(34.9,35.85,t));
    f.background=flash>black?'#dfe4ff':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['VIII   ·   THE CHRONO CITADEL','Architect of Hours',pulse(.45,1.25,3.05,3.95,t)];
  }
  C.citadel={hall,act,extend,reach,DY,CZ,CY,CR};
  window.CR_MEMORY_LIST?.splice(5,0,['architect','Architect of Hours']);
  C.register('architect',{name:'Architect of Hours',END,BASE,MUSIC:{file:'score_architect.mp3'},LINES,build(S,d){S.eyeAt=[.042,.055,.235];build(S,d);},shots,direct,mix,overlay,look,detail:pilot.detail,
    boss:pilot.boss,bossSword:pilot.bossSword,chapter:'ch4',badge:'VIII   ·   THE CHRONO CITADEL',thumbnail:BASE+'architect.webp',stone:true});
})();
