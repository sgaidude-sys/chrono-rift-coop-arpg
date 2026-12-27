// IV. The Oath. The citadel while it was still whole: Seraph dies, and Malakor stops the world.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry;
  if(!pilot||!M)return;
  const T=THREE,{V3:v,makeActor,canvasTex,softDot,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,fingers,stepAsh,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer,RIFT_BASE}=C.tools;
  const END=54,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:3.7,file:'../../../assets/audio/voice/arc_badlands.mp3',text:'I remember the fire. Malakor held my hand, and the whole world stopped.'},
    {t:13.25,key:'last',text:'Malakor… I can’t feel your hand.'},
    {t:18.16,key:'hold',text:'I’m here. I’m still holding it.'},
    {t:31.76,key:'oath',text:'If the sky must burn to keep you alive… let it burn.'}
  ];
  // The clock window at the head of the court, in line with the Rift behind it.
  const WZ=-13.2,WY=6.9,WR=4.3,STOP=24.15,BREAK=41.86;
  // World time. Fire, cloth, embers and falling stone all read this clock, so
  // they stop together, and later run backward together.
  function world(t){
    const u=clamp((t-23.3)/1.7,0,1),w=Math.min(t,23.3)+1.7*(u-u*u*u+.5*u*u*u*u);
    return w-1.25*Math.max(0,t-41)*s(41,43.4,t);
  }
  const onLyra=t=>during(12.3,17.1,t)+during(23.5,25.9,t)+during(36.4,39.6,t);
  const onKing=t=>during(20.35,23.5,t)+during(31.4,36.4,t)+during(39.6,41.8,t)+during(45,47.7,t);
  const look=t=>[1,.24+.12*(onLyra(t)+onKing(t)),.95,.8];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_the_oath.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(END-2.2,END,t));
        for(const l of LINES){
          const d=files[l.file||l.key+'.mp3']?.duration||3.2;
          u*=1-.6*pulse(l.t-.75,l.t-.1,l.t+d-.1,l.t+d+.9,t);
        }
        g.linearRampToValueAtTime(u,at(t));
      }
      g.linearRampToValueAtTime(0,at(END));
    }
    // The fire has a sound until the world stops, and then it does not.
    const fire=src(noiseBuffer(ctx,7),0,0,{loop:true,stopAt:END});
    if(fire){
      const g=fire.g.gain,to=(t,x)=>{if(t>=from)g.linearRampToValueAtTime(x,at(t));};
      to(1.5,.05);to(23,.05);to(24.6,0);to(40.6,0);to(42.1,.09);to(47,.045);to(END-.3,0);
    }
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    for(const [t,g,r] of [[4.97,.34,1],[10.1,.29,1],[11.2,.25,1],[17.75,.22,1],[20.9,.2,.55],[22.1,.24,.5],[23.78,.2,1],[41.8,.9,.63],[50,.23,1]])cue(step,t,g,r);
    cue(bell,26,.28,.73);cue(back,35.6,.42);cue(bell,42,.66,.69);cue(glass,40,.47);
    [41.88,41.95,42.04,42.17,42.33,42.6,43.1,43.9].forEach((t,i)=>cue(glass,t,.42-.045*i,.8+.27*(i%4),1.5));
  }

  // The window: every pane its own piece of coloured glass, in one draw.
  function windowGlass(S){
    const P=[],Col=[],Ce=[],Se=[],c=new T.Color(),
      tint=[0xffc65e,0xf2892e,0xc8322f,0x8a1f3c,0x2f5fa8,0xffe2a0];
    const rings=[[.62,1.25,12,[0,1]],[1.31,2.02,12,[2,3]],[2.08,2.86,24,[1,0,4]],[2.92,3.46,24,[2,5,3]],[3.52,4.22,36,[4,1,2]]];
    const tri=(a,b,d,col,sd)=>{
      const m=[(a[0]+b[0]+d[0])/3,(a[1]+b[1]+d[1])/3];
      for(const q of [a,b,d]){P.push(q[0],q[1],0);Col.push(col.r,col.g,col.b);Ce.push(m[0],m[1],0);Se.push(...sd);}
    };
    for(const [r0,r1,n,pal] of rings)for(let i=0;i<n;i++){
      const g=.004/r0,a0=i*tau/n+g,a1=(i+1)*tau/n-g,split=phone?1:2;
      c.setHex(tint[pal[i%pal.length]]).convertSRGBToLinear().multiplyScalar(.72+.5*rnd());
      const pt=(r,a)=>[r*Math.sin(a),r*Math.cos(a)];
      for(let k=0;k<split;k++){
        const b0=lerp(a0,a1,k/split),b1=lerp(a0,a1,(k+1)/split),col=c.clone().multiplyScalar(.9+.2*rnd());
        const A=pt(r0,b0),B=pt(r0,b1),D=pt(r1,b1),E=pt(r1,b0),sd=()=>[rnd(),rnd(),rnd()];
        if(rnd()<.5){tri(A,D,E,col,sd());tri(A,B,D,col,sd());}else{tri(A,B,E,col,sd());tri(B,D,E,col,sd());}
      }
    }
    const g=new T.BufferGeometry();
    for(const [n,a] of [['position',P],['tint',Col],['mid',Ce],['seed',Se]])g.setAttribute(n,new T.Float32BufferAttribute(a,3));
    const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{burst:S.burst,drift:S.drift,burn:S.burn,clock:S.clock,lit:S.lit},
      vertexShader:`attribute vec3 tint,mid,seed;uniform float burst,drift,burn;varying vec3 c,n,p;varying vec2 u;
        vec3 spin(vec3 q,vec3 a,float w){return q*cos(w)+cross(a,q)*sin(w)+a*dot(a,q)*(1.-cos(w));}
        void main(){
          vec3 ax=normalize(seed*2.-1.+.01);float far=burst*(.35+.65*seed.x);
          vec3 q=spin((position-mid)*(1.-.25*step(.001,burst)),ax,burst*(5.+9.*seed.y)+drift*(seed.z-.5)*1.6);
          vec3 w=mid;w.xy*=1.+far*(.35+.9*seed.y);w.z+=far*(1.5+15.5*seed.z*seed.z);w.y-=far*far*1.6*seed.z;
          float tw=drift*.10*(.4+seed.x);w.xy=mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*w.xy;
          c=tint;u=position.xy;n=normalize(mat3(modelMatrix)*spin(vec3(0.,0.,1.),ax,burst*(5.+9.*seed.y)+drift*(seed.z-.5)*1.6));
          vec4 k=modelMatrix*vec4(w+q,1.);p=k.xyz;gl_Position=projectionMatrix*viewMatrix*k;}`,
      fragmentShader:`varying vec3 c,n,p;varying vec2 u;uniform float burst,burn,clock,lit;
        float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
        float nz(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){
          float seedy=.78+.34*nz(u*7.)+.16*nz(u*31.);
          vec3 sun=mix(vec3(1.5,1.12,.80),vec3(1.10,.80,1.15),burn);
          float hot=1.+1.5*exp(-dot(u-vec2(-.5,-2.1),u-vec2(-.5,-2.1))*.16)*(1.-burn);
          // A rose of twelve petals, leaded, inside a ring of roundels.
          float r=length(u)/4.22,th=atan(u.x,u.y)*1.90986,k=abs(fract(th)-.5)*2.,q=clamp((r-.14)/.60,0.,1.);
          float w=sin(3.1416*pow(q,.72))*.80,k2=abs(fract(th+.5)-.5)*2.,q2=clamp((r-.40)/.38,0.,1.),w2=sin(3.1416*q2)*.42;
          float pet=smoothstep(.02,-.02,(k-w)*r)*step(.14,r)*step(r,.74),pet2=smoothstep(.02,-.02,(k2-w2)*r)*step(.40,r)*step(r,.78);
          vec2 e=vec2((fract(th*2.)-.5)*r*3.29,(r-.87)*4.22);float rd=length(e);
          vec3 glass=mix(vec3(.050,.040,.17),vec3(.22,.020,.055),smoothstep(.25,.75,r+.2*nz(u*1.7)));
          glass=mix(glass,vec3(.30,.05,.10),pet2);
          glass=mix(glass,mix(vec3(1.,.55,.16),vec3(.80,.16,.035),smoothstep(.12,.70,r+.35*k)),pet);
          glass=mix(glass,mix(vec3(.95,.45,.10),vec3(.42,.03,.05),smoothstep(.10,.30,rd)),smoothstep(.02,-.02,rd-.33));
          glass*=.70+1.1*dot(c,vec3(.33));
          float ld=min(min(abs(k-w)*r*(step(.14,r)*step(r,.74)+20.*step(.74,r)),abs(rd-.35)*.24),abs(k2-w2)*r*(step(.40,r)*step(r,.78)+20.*step(r,.40)+20.*step(.78,r)));
          float fine=min(abs(fract(r*17.)-.5)*.12,abs(fract(th*4.+floor(r*17.)*.5)-.5)*r*.24);
          float lead=smoothstep(.006,.014,ld)*mix(.35,1.,smoothstep(.0015,.0045,fine));
          vec3 a=glass*seedy*sun*hot*lead*1.05*lit;
          vec3 V=normalize(cameraPosition-p);
          float g=pow(abs(dot(reflect(-V,normalize(n)),normalize(vec3(.1,.45,-1.)))),18.);
          vec3 loose=glass*(.55+.6*seedy)*sun+vec3(1.,.86,.72)*g*1.5;
          gl_FragColor=vec4(mix(a,loose,smoothstep(0.,.08,burst)),1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`});
    const o=new T.Mesh(g,m);o.position.set(0,WY,WZ);o.frustumCulled=false;return o;
  }

  // Polished marble. It mirrors the window, the colonnade and the sky without a second render.
  function floorMat(S){
    const m=new T.MeshStandardMaterial({color:0x8d8078,roughness:.5,metalness:0});
    m.extensions={derivatives:true};
    m.onBeforeCompile=q=>{
      Object.assign(q.uniforms,{grain:{value:M.grainTex(S)},burn:S.burn,burst:S.burst,photo:{value:S.slate}});
      q.vertexShader='varying vec3 vWp;\n'+q.vertexShader.replace('#include <project_vertex>','vWp=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      q.fragmentShader='varying vec3 vWp;uniform sampler2D photo;uniform float burn,burst;float fF;\n'+M.FAST+q.fragmentShader
        .replace('#include <map_fragment>',`
          vec2 p=vWp.xz;float r=length(p-vec2(0.,-.6)),big=fbm(vec3(p*.7,1.)),fine=fbm(vec3(p*5.,3.));
          vec2 k=p/1.15,id=floor(k),e=abs(fract(k)-.5);
          float joint=smoothstep(.497,.488,max(e.x,e.y)),odd=mod(id.x+id.y,2.),tone=h3(vec3(id,5.));
          float warp=fbm(vec3(p*1.4+tone*9.,2.)),vein=pow(1.-abs(sin((p.x+p.y*.6)*2.3+warp*9.+tone*20.)),14.);
          vec3 pale=vec3(.30,.245,.225),dark=vec3(.060,.042,.062);
          vec3 st=mix(dark,pale,step(.5,odd));
          if(r<3.86){float a=atan(p.x,p.y+.6);joint=1.;st=mix(dark,pale,.10+.08*step(.5,fract(a*1.9099)));}
          if(abs(r-3.93)<.07){st=vec3(.55,.33,.12);joint=1.;}
          st*=.72+.38*tone+.35*(big-.5);st=mix(st,st*1.7+.03,vein*.45);
          st*=.80+.55*(texture2D(photo,p*.31).g-.25);
          float dust=smoothstep(.46,.74,fbm(vec3(p*.55+7.,4.))+.10*fine);
          st=mix(st,vec3(.115,.088,.082)*(.7+.6*fine),dust*.62);
          st*=mix(.28,1.,joint);
          diffuseColor.rgb=st;fF=(1.-.82*dust)*mix(.25,1.,joint)*(.80+.35*fine);`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.86,.42,fF);')
        .replace('#include <emissivemap_fragment>',`
          vec3 I=normalize(vWp-cameraPosition);vec2 rip=vec2(n3(vec3(vWp.xz*2.3,1.)),n3(vec3(vWp.xz*2.3+31.,1.)))-.5;
          vec3 N=normalize(vec3(rip.x*.022,1.,rip.y*.022)),R=reflect(I,N);
          float F=.045+.955*pow(1.-clamp(dot(-I,N),0.,1.),3.6);
          vec3 low=mix(vec3(.86,.40,.20),vec3(.24,.10,.44),burn),high=mix(vec3(.13,.10,.20),vec3(.020,.014,.06),burn);
          vec3 c=mix(low,high,smoothstep(.0,.55,R.y));
          float tz=R.z<-.001?(${WZ.toFixed(2)}-vWp.z)/R.z:1e4,tx=abs(R.x)>.001?(sign(R.x)*5.55-vWp.x)/R.x:1e4;
          if(tx<tz){float z=vWp.z+R.z*tx,y=R.y*tx,w=.012*tx;
            float col=1.-smoothstep(.46-w,.62+w,abs(mod(z+1.75,3.5)-1.75));
            c=mix(c,mix(vec3(.10,.055,.06),vec3(.03,.02,.05),burn),max(col*step(y,8.5),smoothstep(6.9,7.3,y)*step(y,8.9)));
            c+=vec3(1.3,.48,.12)*exp(-pow(abs(mod(z,3.5)-1.75)*2.6,2.)-pow((y-1.7)*1.7,2.));
          }else{
            vec2 q=(vWp+R*tz).xy-vec2(0.,${WY.toFixed(2)});float d=length(q)/${WR.toFixed(2)};
            vec3 gl=mix(vec3(1.35,.62,.22),vec3(.95,.22,.14),.5+.5*sin(d*17.))*(.7+.45*n3(vec3(q*1.6,3.)));
            gl=mix(gl,vec3(.95,.62,1.5)*exp(-q.x*q.x*.8),burn);
            c=mix(vec3(.06,.035,.045),gl,(1.-smoothstep(.93,1.03,d))*(1.-smoothstep(.0,.06,abs(sin(atan(q.x,q.y)*6.))-.94)*.6));
          }
          totalEmissiveRadiance+=c*F*fF*.80;`);
    };
    return m;
  }

  function build(S,{maps,detail,environment}){
    const {scene}=S;
    // Two casts swap roles: Lyra takes the fall, the scholar's rig plays Malakor.
    S.champ.root.visible=false;S.champ=S.lyra;
    for(const o of S.champ.root.children)if(o.isMesh)o.visible=false;
    const K0=S.lyra=makeActor(environment[0],Object.values(S.champ.acts).map(a=>a.getClip()),1.82);
    K0.model.traverse(o=>{
      if(/ScrollCase|Tome|Beard|Circlet/.test(o.name))o.visible=false;
      if(o.isMesh&&/Body|Arms_Bracer/.test(o.name))o.material.color.setHex(0x8a3a3a);
    });
    C.tools.fitActor(K0,'malakor');scene.add(K0.root);S.mantle=()=>{};
    pilot.build(S,{maps,detail,malG:null,bare:true});
    S.blade.visible=S.glint.visible=false;
    S.clock={value:0};S.gleam={value:0};S.burn={value:0};S.burst={value:0};S.drift={value:0};S.lit={value:1};
    maps.slate.repeat.set(1,1);S.slate=maps.slate;
    scene.fog.color.setHex(0x4a2230);scene.fog.density=.026;

    const floor=new T.Mesh(new T.PlaneGeometry(13.4,70),floorMat(S));
    floor.rotation.x=-Math.PI/2;floor.position.z=-6;floor.receiveShadow=true;scene.add(floor);
    const below=new T.Mesh(new T.PlaneGeometry(240,240),new T.MeshBasicMaterial({color:new T.Color(.030,.012,.022)}));
    below.rotation.x=-Math.PI/2;below.position.y=-5;scene.add(below);
    const dial=S.sig=new T.Mesh(new T.PlaneGeometry(7.55,7.55),new T.MeshStandardMaterial({map:detail,color:0x9a6a34,metalness:.35,roughness:.6,
      emissive:0xffa63c,emissiveMap:detail,emissiveIntensity:0,transparent:true,depthWrite:false}));
    dial.rotation.x=-Math.PI/2;dial.position.set(0,.004,-.6);dial.receiveShadow=true;scene.add(dial);

    const opt={dry:1,clean:1};
    const ash=M.stoneMat(S,maps.slate,0x8f7a72,opt),block=M.stoneMat(S,maps.slate,0x74605c,{...opt,blocks:1}),
      shade=M.stoneMat(S,maps.slate,0x4e4048,{...opt,blocks:1});
    const gold=new T.MeshStandardMaterial({color:0xd49a48,metalness:.72,roughness:.34,emissive:0x1f0f02});
    const iron=new T.MeshStandardMaterial({color:0x2c2430,metalness:.55,roughness:.5});
    const K=M.kit(scene),box=new T.BoxGeometry(),drum=new T.CylinderGeometry(1,1,1,28),oct=new T.CylinderGeometry(1,1.04,1,8),
      taper=new T.CylinderGeometry(.03,1,1,8),bowl=new T.CylinderGeometry(1,.45,1,20);
    const chunk=new T.IcosahedronGeometry(1,1);{
      const p=chunk.attributes.position;
      for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i),k=.74+.44*Math.abs(Math.sin(a.x*5.1+a.y*3.7)*Math.cos(a.z*4.3+a.x*2.2));p.setXYZ(i,a.x*k,a.y*k*.8,a.z*k);}
      chunk.computeVertexNormals();
    }
    // Fluted shaft.
    const flute=new T.CylinderGeometry(.86,1,1,72,1);{
      const p=flute.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),a=Math.atan2(z,x),k=1-.065*Math.pow(Math.abs(Math.sin(a*9)),.6);p.setX(i,x*k);p.setZ(i,z*k);}
      flute.computeVertexNormals();
    }
    const arch=new T.TorusGeometry(1,.075,10,36,Math.PI);
    // The colonnade. Both sides stand open to the sunset and the burning city.
    const card=new T.PlaneGeometry(1,1),flames=[],spots=[];
    const zs=[];for(let i=0;i<8;i++)zs.push(12.25-3.5*i);
    for(const d of [-1,1])zs.forEach((z,i)=>{
      const x=d*5.75;
      K.put(box,ash,x,.11,z,1.62,.22,1.62);K.put(oct,ash,x,.32,z,.74,.2,.74,0,Math.PI/8);K.put(drum,gold,x,.45,z,.66,.06,.66);
      K.put(flute,ash,x,3.55,z,.53,6.15,.53);
      K.put(drum,gold,x,6.55,z,.52,.09,.52);
      for(const [y,r,h] of [[6.72,.60,.26],[6.94,.74,.18]])K.put(oct,ash,x,y,z,r,h,r,0,Math.PI/8);
      for(let j=0;j<8;j++){const a=j*tau/8;K.put(taper,gold,x+.55*Math.sin(a),6.72,z+.55*Math.cos(a),.085,.36,.085,.35*Math.cos(a),0,-.35*Math.sin(a));}
      if(i<7){
        K.put(arch,ash,x,7.0,z-1.75,1.48,1.35,4.2,0,Math.PI/2);
        K.put(box,ash,x,.42,z-1.75,.30,.10,2.0);K.put(box,ash,x,1.02,z-1.75,.36,.12,2.1);
        for(let j=0;j<5;j++)K.put(bowl,ash,x,.72,z-1.75+(j-2)*.42,.10,.50,.10);
      }
      K.put(box,block,x,8.9,z-1.75,.92,.86,3.5);K.put(box,gold,x-d*.47,8.6,z-1.75,.03,.07,3.5);K.put(box,ash,x,9.42,z-1.75,1.2,.2,3.5);
      K.put(taper,ash,x,10.3,z,.34,1.7,.34);K.put(drum,gold,x,9.62,z,.30,.12,.30);
      // Braziers stand between the columns.
      if(i<7&&i%2===0){
        const bx=d*4.55,bz=z-1.75;
        for(let k=0;k<3;k++){const a=k*tau/3;K.put(box,iron,bx+.17*Math.sin(a),.52,bz+.17*Math.cos(a),.04,1.06,.04,-.2*Math.cos(a),0,.2*Math.sin(a));}
        K.put(bowl,iron,bx,1.17,bz,.44,.30,.44);K.put(drum,gold,bx,1.32,bz,.46,.045,.46);
        flames.push([bx,1.92,bz,1.0,1.35]);flames.push([bx+.12,1.78,bz+.1,.7,1.0]);spots.push([bx,1.75,bz,3.4]);
      }
    });
    // The wall of the great window.
    const ww=new T.Shape();ww.moveTo(-6.6,0);ww.lineTo(6.6,0);ww.lineTo(6.6,10.4);ww.lineTo(0,14.2);ww.lineTo(-6.6,10.4);ww.lineTo(-6.6,0);
    const hole=new T.Path();hole.absarc(0,WY,WR,0,tau,true);ww.holes.push(hole);
    const wall=new T.Mesh(new T.ExtrudeGeometry(ww,{depth:.9,bevelEnabled:false,curveSegments:64}),shade);wall.position.z=WZ-.9;wall.receiveShadow=true;scene.add(wall);
    for(const [r,w,m] of [[WR+.12,.20,ash],[WR+.38,.09,gold],[WR-.04,.05,gold]]){const o=new T.Mesh(new T.TorusGeometry(r,w,10,120),m);o.position.set(0,WY,WZ+.06);scene.add(o);}
    for(let i=0;i<60;i++){const a=i*tau/60,b=i%5===0;K.put(box,gold,(WR+.62)*Math.sin(a),WY+(WR+.62)*Math.cos(a),WZ+.05,b?.10:.045,b?.40:.17,.07,0,0,-a);}
    for(const d of [-1,1]){K.put(flute,ash,d*5.5,5.1,WZ+.35,.46,10,.46);K.put(taper,ash,d*5.5,11.6,WZ+.1,.55,3.2,.55);
      for(let j=0;j<11;j++)K.put(chunk,ash,d*(6.0-j*.55),10.9+j*.33,WZ+.05,.2,.17,.2,0,0,j);}
    K.put(taper,gold,0,15.4,WZ-.3,.34,2.6,.34);
    for(let j=0;j<4;j++)K.put(box,ash,0,.12+j*.22,WZ+2.5-j*.5,7.4-j*.7,.24,2.6-j*.6);
    // Tracery between the panes stays behind when the glass goes.
    S.lead=new T.Group();S.lead.position.set(0,WY,WZ);scene.add(S.lead);
    for(const r of [.58,1.28,2.05,2.89,3.49])S.lead.add(new T.Mesh(new T.TorusGeometry(r,.032,7,72),gold));
    for(let i=0;i<12;i++){const o=new T.Mesh(box,gold),a=i*tau/12;o.scale.set(.05,WR-.6,.07);o.position.set((WR+.58)/2*Math.sin(a),(WR+.58)/2*Math.cos(a),0);o.rotation.z=-a;S.lead.add(o);}
    const hub=new T.Mesh(drum,gold);hub.rotation.x=Math.PI/2;hub.scale.set(.56,.14,.56);S.lead.add(hub);
    S.hands=[[3.5,.13],[2.35,.19]].map(([l,w],i)=>{
      const h=new T.Shape();h.moveTo(-w*.5,-.5);h.lineTo(w*.5,-.5);h.lineTo(w,l*.62);h.lineTo(0,l);h.lineTo(-w,l*.62);
      const o=new T.Mesh(new T.ExtrudeGeometry(h,{depth:.05,bevelEnabled:false}),iron);o.position.set(0,WY,WZ+.16+.08*i);scene.add(o);return o;
    });
    S.panes=windowGlass(S);scene.add(S.panes);

    // Banners between the columns.
    const cloth=canvasTex(256,512,g=>{
      const q=g.createLinearGradient(0,0,256,0);['#4d0f19','#a82a30','#7a1a26','#b03034','#4a0f1a'].forEach((c,i)=>q.addColorStop(i/4,c));
      g.fillStyle=q;g.fillRect(0,0,256,512);g.strokeStyle='#e0ab58';g.lineWidth=7;g.strokeRect(14,-10,228,488);g.lineWidth=2;g.strokeRect(26,-10,204,476);
      g.save();g.translate(128,190);g.lineWidth=5;g.beginPath();g.arc(0,0,62,0,7);g.stroke();g.beginPath();for(let i=0;i<=16;i++){const a=i*Math.PI/8,k=i%2?20:54;g.lineTo(k*Math.sin(a),-k*Math.cos(a));}g.fillStyle='#e0ab58';g.fill();g.restore();
      g.globalCompositeOperation='destination-out';for(let i=0;i<30;i++){const x=rnd()*256;g.beginPath();g.moveTo(x-9,512);g.lineTo(x+3,492-rnd()*rnd()*70);g.lineTo(x+13,512);g.fill();}
    });
    cloth.encoding=T.sRGBEncoding;
    const silk=new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide,alphaTest:.5,roughness:.9,emissive:0xffffff,emissiveMap:cloth,emissiveIntensity:.16});
    silk.onBeforeCompile=q=>{q.uniforms.wind=S.hall.breeze;
      q.vertexShader='uniform float wind;\n'+q.vertexShader.replace('#include <begin_vertex>',
        'vec3 transformed=position;transformed.z+=(1.-uv.y)*(.12*sin(uv.x*9.+uv.y*5.+wind*2.1+instanceMatrix[3].z)+.20*sin(wind*1.3+uv.y*4.+instanceMatrix[3].z*2.));');};
    const sheet=new T.PlaneGeometry(1,1,14,22);
    for(const d of [-1,1])for(let i=0;i<7;i++)if(i%2){K.put(sheet,silk,d*5.15,5.0,zs[i]-1.75,1.25,3.7,1,0,-d*Math.PI/2);K.put(box,gold,d*5.15,6.87,zs[i]-1.75,.07,.07,1.5);}

    // What the siege has already done.
    const near=(x,z)=>Math.hypot(x-.15,z+.7)<1.75||Math.abs(x)<1.1&&z<0;
    for(let i=0;i<(phone?70:150);i++){
      const x=(rnd()-.5)*10.4,z=6.5-rnd()*18,k=.03+.22*rnd()**3.2;if(near(x,z)||z>1.6&&Math.abs(x)<1.7)continue;
      K.put(chunk,i%3?ash:block,x,k*.3,z,k*1.4,k,k*1.1,rnd()*.5,rnd()*6,rnd()*.5);
    }
    for(const [x,z,a] of [[-3.3,-4.7,.5],[3.35,2.6,-.35]]){K.put(flute,ash,x,.42,z,.44,2.5,.44,Math.PI/2-.03,a);K.put(chunk,ash,x+1.5*Math.sin(a),.3,z+1.5*Math.cos(a),.5,.42,.4,.4,1);}
    const shield=new T.SphereGeometry(1,24,8,0,tau,0,.62);
    for(const [x,z,a,l] of [[-2.7,-2.2,.4,.1],[2.65,-2.5,2,.16],[-1.95,-4.6,1,.05]]){K.put(shield,iron,x,-.24+l,z,.62,.40,.62,l,a);K.put(drum,gold,x,.16+l,z,.07,.04,.07,l,a);}
    for(const [x,z,a,b] of [[-2.6,-1.9,.22,-.2],[2.35,-4.1,-.16,.24],[3.0,.5,.12,-.3],[-3.5,1.7,-.2,.14]]){
      K.put(drum,iron,x,.92,z,.018,2.1,.018,a,0,b);K.put(taper,gold,x-2.1*.5*Math.sin(b)*1.05,.92+1.1,z+Math.sin(a)*1.1,.05,.30,.05,a,0,b);}
    for(const [x,z,k] of [[-3.7,-3.7,.8],[3.9,1.7,.7],[-4.1,3.0,.65],[2.9,-7.4,1]]){flames.push([x,k*.42,z,k*1.15,k*.95]);flames.push([x+.33*k,k*.3,z+.2,k*.75,k*.7]);spots.push([x,k*.4,z,2.8*k]);
      for(let j=0;j<5;j++)K.put(box,iron,x+(rnd()-.5)*.8*k,.05,z+(rnd()-.5)*.6*k,.07,.07,.7*k,.1,rnd()*6);}

    // The city beyond, and its fires.
    const roof=new T.MeshBasicMaterial({color:new T.Color(.050,.018,.030)}),lamp=new T.MeshBasicMaterial({color:0xffa248,fog:false});
    for(let i=0;i<(phone?60:110);i++){
      const a=i*2.4,r=24+rnd()*26,x=Math.sin(a)*r,z=Math.cos(a)*r-6,h=2+Math.pow(rnd(),2.4)*9*(Math.abs(x)<9?.4:1),w=.8+rnd()*1.2;
      K.put(box,roof,x,h/2-3,z,w*2,h+6,w*2);K.put(taper,roof,x,h+w*1.5,z,w*1.45,w*3,w*1.45);
      if(i%2)for(let j=0;j<3;j++)K.put(box,lamp,x-(w+.03)*Math.sign(x||1),h-.9-j*1.1,z+(rnd()-.5)*w,.05,.36,.16);
      if(i%9===0)spots.push([x*.92,h*.6,z*.92,9]);
    }

    S.fireMat=new T.ShaderMaterial({uniforms:{clock:S.clock,burn:S.burn,grain:{value:M.grainTex(S)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`varying vec2 u;varying float ph;void main(){u=uv;vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        ph=instanceMatrix[3].x*3.+instanceMatrix[3].z*5.;c.xy+=position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));gl_Position=projectionMatrix*c;}`,
      fragmentShader:`varying vec2 u;varying float ph;uniform float clock,burn;${M.FAST}
        void main(){float y=u.y,x=(u.x-.5)*2.,t=clock*1.6+ph;
          x+=(n3(vec3(x*1.3,y*2.2-t*1.7,ph))-.5)*1.15*y;
          float f=fbm(vec3(x*2.1,y*2.4-t*2.,t*.35+ph)),w=(1.-y)*(.35+1.2*sqrt(max(y,0.)))*.95;
          float d=w-abs(x)*.92+(f-.52)*1.05*(.25+y);
          float a=smoothstep(.0,.34,d)*smoothstep(0.,.07,y)*(1.-smoothstep(.72,1.,y));
          vec3 c=mix(vec3(.75,.10,.015),vec3(1.,.40,.06),smoothstep(.05,.38,d));c=mix(c,vec3(1.,.86,.50),smoothstep(.36,.80,d));
          c=mix(c,c.bgr*vec3(.9,.6,1.),burn*.55);
          gl_FragColor=vec4(c*1.15,a);}`});
    for(const [x,y,z,w,h] of flames)K.put(card,S.fireMat,x,y,z,w,h,1);
    const hg=new T.BufferGeometry(),hs=[];hg.setAttribute('position',new T.Float32BufferAttribute(spots.flatMap(p=>p.slice(0,3)),3));
    S.halos=[];
    for(const [x,y,z,k] of spots){const o=new T.Sprite(S.haloMat||(S.haloMat=new T.SpriteMaterial({map:softDot(),color:0xff7a28,transparent:true,opacity:.30,depthWrite:false,blending:T.AdditiveBlending,fog:false})));o.position.set(x,y,z);o.scale.set(k,k,1);scene.add(o);}
    hg.dispose();
    K.done(new Set([box,drum,oct,flute,chunk,taper,bowl,shield]));

    // Sunlight standing in the dust.
    S.ray=new T.Mesh(new T.CylinderGeometry(WR*.96,WR*1.12,16,64,1,true),new T.ShaderMaterial({uniforms:{clock:S.clock,burn:S.burn,grain:{value:M.grainTex(S)}},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:'varying vec3 n,e,w;varying vec2 u;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;n=normalize(normalMatrix*normal);e=-m.xyz;gl_Position=projectionMatrix*m;}',
      fragmentShader:`varying vec3 n,e,w;varying vec2 u;uniform float clock,burn;${M.FAST}
        void main(){float f=pow(abs(dot(normalize(n),normalize(e))),1.6);
          float st=n3(vec3(u.x*34.,1.,clock*.05))*n3(vec3(u.x*11.+4.,.3,clock*.04));
          float d=.6+.7*n3(w*.9+vec3(0.,clock*.1,0.));
          vec3 c=mix(vec3(1.,.58,.28),vec3(.55,.32,1.),burn);
          gl_FragColor=vec4(c*f*st*d*smoothstep(0.,.5,u.y)*smoothstep(1.,.86,u.y)*smoothstep(1.2,3.6,length(e))*.42,1.);}`}));
    const dir=v(0,-.42,.91).normalize();S.ray.quaternion.setFromUnitVectors(v(0,-1,0),dir);S.ray.position.set(0,WY,WZ+.4).addScaledVector(dir,8);scene.add(S.ray);

    // Masonry coming down when the world stops. Each stone knows where it will hang.
    S.stones=[];const n=phone?26:54;
    S.fall=new T.InstancedMesh(chunk,block,n);S.fall.frustumCulled=false;S.fall.castShadow=true;scene.add(S.fall);
    for(let i=0;i<n;i++){
      let x,z;do{x=(rnd()-.5)*8.6;z=3.4-rnd()*11;}while(Math.hypot(x-.15,z+.9)<1.35);
      S.stones.push({x,z,h:.7+5.4*rnd(),top:8.6+rnd()*1.6,k:.05+.30*rnd()**2.6,sx:rnd()*6,sy:rnd()*6,w:1+3*rnd()});
    }
    S.embers=makeMotes(scene,S.disp,phone?220:560,0xffa040);S.embers.m.size=.034;
    S.haze=makeMotes(scene,S.disp,phone?100:240,0xffdcb4);S.haze.m.size=.016;
    S.bond=new T.Mesh(new T.TorusGeometry(.012,.0026,7,40),new T.MeshStandardMaterial({color:0xffbc57,metalness:.6,roughness:.3,emissive:0x814411}));scene.add(S.bond);
    S.contact=new T.Sprite(new T.SpriteMaterial({map:softDot(),color:0xffae45,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));S.contact.scale.setScalar(.52);scene.add(S.contact);

    // A travelling scarf closes the collar.
    const wrap=new T.TorusGeometry(.082,.026,28,110);{
      const p=wrap.attributes.position;
      for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(y,x),b=Math.atan2(z,Math.hypot(x,y)-.082),k=1+.20*Math.pow(Math.abs(Math.sin(b*2.5+a*1.5+.6*Math.sin(a*3))),.7)-.10*Math.pow(Math.abs(Math.sin(b*4-a*2)),6)+.05*Math.sin(a*11+b*3);
        p.setXYZ(i,Math.cos(a)*(.082+(Math.hypot(x,y)-.082)*k),Math.sin(a)*(.082+(Math.hypot(x,y)-.082)*k),z*k*1.25+.010*Math.sin(a*2+1));}
      wrap.computeVertexNormals();
    }
    S.scarf=new T.Mesh(wrap,new T.MeshStandardMaterial({color:new T.Color(.060,.006,.010),roughness:1}));S.scarf.castShadow=true;scene.add(S.scarf);
    // And a short mantle lies over his shoulders and back.
    const drape=new T.CylinderGeometry(1,1,1,72,16,true,.80,tau-1.60),q0=drape.attributes.position,line=[[.064,.088],[.098,.044],[.150,.005],[.190,-.040],[.214,-.110],[.226,-.200],[.236,-.300]];
    for(let i=0;i<q0.count;i++){
      const a=Math.atan2(q0.getX(i),q0.getZ(i)),u=(.5-q0.getY(i))*(line.length-1),k=Math.min(line.length-2,Math.floor(u)),f=u-k,
        R=lerp(line[k][0],line[k+1][0],f)*(1+.055*(u/6)*Math.sin(a*13+.8*Math.sin(a*3)));
      q0.setXYZ(i,R*Math.sin(a)*1.12,lerp(line[k][1],line[k+1][1],f)-.012*(u/6)*Math.sin(a*5),R*Math.cos(a)*.86-.012);
    }
    drape.computeVertexNormals();
    S.cape=new T.Mesh(drape,new T.MeshStandardMaterial({color:new T.Color(.060,.006,.010),roughness:1,side:T.DoubleSide}));S.cape.castShadow=true;scene.add(S.cape);
    // The sky itself, split from the roofline up.
    S.tear2=new T.Mesh(new T.PlaneGeometry(22,34),new T.ShaderMaterial({uniforms:{burn:S.burn,clock:{value:0},grain:{value:M.grainTex(S)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:'varying vec2 u;void main(){u=(uv-.5)*vec2(22.,34.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 u;uniform float burn,clock;${M.FAST}
        void main(){float y=u.y,o=smoothstep(0.,1.,burn),cap=smoothstep(17.,5.,abs(y));
          float mid=(fbm(vec3(y*.22,3.,clock*.03))-.5)*6.+(fbm(vec3(y*1.1,8.,clock*.05))-.5)*1.7+(n3(vec3(y*5.,1.,2.))-.5)*.34;
          float w=o*cap*(.10+.85*n3(vec3(y*.55,5.,clock*.05))),d=abs(u.x-mid)-w;
          float core=smoothstep(.10,-.10,d),lip=exp(-max(d,0.)*3.4),far=exp(-max(d,0.)*.62);
          float smoke=fbm(vec3(u*.5+vec2(0.,clock*.2),clock*.1));
          float vein=pow(1.-abs(n3(vec3(u*vec2(1.1,.8)+3.,clock*.07))*2.-1.),16.)*far;
          vec3 c=vec3(1.,.90,.72)*core*(.75+.5*smoke)+vec3(1.,.50,.20)*lip*.75*o+vec3(.42,.18,.95)*far*(.18+.75*smoke*smoke)*o+vec3(.7,.5,1.)*vein*1.4*o;
          gl_FragColor=vec4(c*cap*step(.001,burn),1.);}`}));
    S.tear2.position.set(.4,13,-24);S.tear2.rotation.z=.10;scene.add(S.tear2);

    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    S.rift.position.set(-3.4,11.5,-21);Object.assign(S.rift.shadow.camera,{left:-7,right:7,top:8,bottom:-7,near:2,far:46});S.rift.shadow.camera.updateProjectionMatrix();
    S.riftV.position.set(-9,8,9);
    S.ember.position.set(2.6,1.5,.9);S.ember.distance=7;
    S.eyeLight.distance=3.4;
  }

  function rise(m,strength,place){
    m.m.opacity=strength;
    for(let i=0;i<m.count;i++){const k=i*4,p=place(m.seed[k],m.seed[k+1],m.seed[k+2],m.seed[k+3]);m.p[i*3]=p[0];m.p[i*3+1]=p[1];m.p[i*3+2]=p[2];}
    m.pts.geometry.attributes.position.needsUpdate=true;
  }
  const obj=new T.Object3D(),warm=new T.Color(),cool=new T.Color();
  const tint=(c,a,b,k)=>c.copy(warm.setHex(a)).lerp(cool.setHex(b),k);
  function sky(S,t,open,day,bolt){
    const U=S.sky.U;U.uTime.value=t;U.uOpen.value=open;if(!S.sky.game)return;
    U.uRiftScale.value=RIFT_BASE*Math.max(.001,open);U.uRiftBolt.value=bolt;U.uRiftDir.value.set(0,.36,-1).normalize();U.uDay.value=day;U.uNight.value=1-day;
    U.uHorizonColor.value.setRGB(.022+day*.87,.019+day*.48,.06+day*.17);U.uZenithColor.value.setRGB(.002+day*.10,.003+day*.10,.009+day*.27);
    U.uSunDir.value.set(-.10,day*.58-.30,-1).normalize();
  }

  function direct(S,t,dt,skip){
    const freeze=s(23.6,25,t),burn=s(40.9,43.4,t),shock=pulse(41.74,41.92,42.0,42.7,t),w=world(t);
    S.ownLook=true;   // his head has its own timing below, not the one The Last Time gives Lyra
    pilot.direct(S,t+10.97,dt*(1-freeze+burn),skip);
    S.blade.visible=S.glint.visible=false;S.tear.material.opacity=0;
    const A=S.champ,L=S.lyra,hold=s(9.71,12.73,t);
    // He bends to her, then lifts his face: to answer, and to swear it at the sky.
    const up=30*pulse(18.6,20.3,24,26,t)+34*pulse(28.5,31.3,36.6,38,t)+26*pulse(33,35.4,36.6,38,t)+62*s(37.6,39.5,t)-14*s(45,53,t);
    // Up from her face to answer, bowed again when the words are out. Raised to the
    // sky for the vow, and slowly back down to her once the sky has broken.
    const face=pulse(19.2,20.1,22.72,23.6,t)+s(36.9,38.3,t)*(1-s(46.42,47.9,t));
    rotBone(L,'neck_01',X,-58*.42*face);rotBone(L,'Head',X,-58*.58*face);
    // One hard breath in before the vow, let go after it.
    const air=pulse(39.6,40.0,40.2,41.5,t)-.8*pulse(45.7,46.5,46.7,47.7,t);
    rotBone(L,'neck_01',X,-.42*up);rotBone(L,'Head',X,-.58*up);
    rotBone(L,'Head',Y,14*pulse(33,35.4,36.6,38,t)+12*s(37.6,39.5,t));
    // Her hand lies open. His comes down over it and closes across her fingers.
    const G={J:[.31,.50,-.60],n:[-.1,.86,-.5],a:[0,.5,.86],b:[-.6,.1,.75],gA:.018,gB:.022,oA:.9,oB:.45,sx:.02,pa:[.40,.10,-.80],pb:[.76,.62,-.80]};
    const grasp=pulse(36.55,36.95,37.45,38.75,t),squeeze=s(17,20,t)+.55*grasp,reach=1-s(12.1,13.7,t),J=v(...G.J).add(v(0,.010*Math.sin(t*.95)*(1-freeze)+.022*squeeze,0)),n=v(...G.n).normalize();
    palm(A,'l',J.clone().addScaledVector(n,-G.gA),v(...G.a),n,v(...G.pa),hold,G.oA-.10*squeeze*(1-freeze));
    palm(L,'l',J.clone().addScaledVector(n,G.gB+.15*reach).add(v(G.sx+.06*reach,0,0)),v(...G.b),n.clone().negate(),v(...G.pb),hold,lerp(G.oB,.95,reach)-.06*s(17,20,t));
    // His fingers wait above hers, then close one after another, the thumb last.
    // For the vow they tighten the same way and let go unevenly.
    const wait=pulse(12.2,12.55,12.95,13.4,t),shut=i=>pulse(36.5+.07*i,36.86+.07*i,37.5+.16*((i*2)%5),38.3+.2*((i*2)%5),t);
    fingers(L,'l',[0,1,2,3,4].map(i=>-11*wait*(1-.15*i)+[7,9,9,8,10][i]*shut(i)));
    if(air){rotBone(L,'neck_01',X,-1.6*air);rotBone(L,'Head',X,1.1*air);}
    const joint=J;
    const ring=A.bones.ring_01_l;
    if(ring){ring.getWorldPosition(S.bond.position);ring.getWorldQuaternion(S.bond.quaternion);S.bond.translateY(.012);}
    S.bond.visible=!!ring;
    const nk=L.bones.neck_01,hd=L.bones.Head;
    nk.getWorldPosition(S.scarf.position).lerp(hd.getWorldPosition(v()),.10);nk.parent.getWorldQuaternion(S.scarf.quaternion);S.scarf.rotateX(Math.PI/2-.12);
    nk.getWorldPosition(S.cape.position);nk.parent.getWorldQuaternion(S.cape.quaternion);
    S.tear2.material.uniforms.clock.value=t;S.tear2.visible=burn>0;
    S.clock.value=w;S.hall.breeze.value=w;S.burn.value=burn;
    // The window goes in one instant, hangs, then drifts home.
    const b=t<BREAK?0:1-Math.pow(1-clamp((t-BREAK)/1.5,0,1),3);
    S.burst.value=b*(.86-.34*s(44,54,t));S.drift.value=Math.max(0,t-BREAK);
    const turn=-(w*.05+.9)-Math.max(0,t-41)*s(41,43,t)*1.5;
    S.lit.value=.09+.91*s(3.3,5.2,t);
    S.hands[0].rotation.z=turn*3;S.hands[1].rotation.z=turn*.25+2.2;
    sky(S,t,.01+burn*.85,.55*(1-burn),shock);

    tint(S.scene.fog.color,0x4a2230,0x1a1036,burn);S.scene.fog.density=.026;
    tint(S.rift.color,0xffb877,0xa27cff,burn);S.rift.intensity=1.32+shock*4-.15*burn;
    tint(S.riftV.color,0x93a4e8,0x5a4fd0,burn);S.riftV.intensity=.24;
    tint(S.hemi.color,0x8a6f96,0x5a4fb0,burn);tint(S.hemi.groundColor,0x4a2a24,0x1a1030,burn);S.hemi.intensity=.34;
    const flick=1+.07*Math.sin(w*9)+.05*Math.sin(w*14.7);
    tint(S.ember.color,0xff8a45,0xb06cff,burn*.7);S.ember.intensity=.85*flick+shock*3;
    S.haloMat.opacity=.24*flick;
    const beat=.5+.5*Math.sin(t*2.6),vow=s(31.4,40.6,t);
    S.sig.material.emissiveIntensity=(.03+.08*freeze+.34*vow*(.8+.2*beat)+shock*1.2+.3*burn)*(1-.75*onLyra(t));
    S.sig.rotation.z=.05*w-Math.max(0,t-41)*s(41,43,t)*.8;
    S.contact.position.copy(joint);S.contact.material.opacity=hold*(.03+.22*vow+.3*burn);
    S.mint.position.copy(joint).add(v(.10,.12,.22));S.mint.color.setHex(0xffb35c);S.mint.intensity=hold*(.30+.45*vow+.5*burn);

    // One soft light on whoever carries the shot, from beside the lens.
    const eye=S.eyeLight,lyra=onLyra(t),king=onKing(t);
    if(king){eye.position.copy(L.headPos(v())).add(v(-.70,.16,.62));tint(eye.color,0xffe3cc,0xd9c8ff,burn);}
    else{eye.position.copy(A.headPos(v())).add(t>12.3?v(-.50,.72,.42):v(-.5,.35,1.1));eye.color.setHex(0xffecdc);}
    eye.intensity=(king?1.0:lyra?.85:.55)*(S.camera.aspect<1?.8:1);

    S.flash=shock*.62;
    if(skip)return;
    S.stones.forEach((p,i)=>{
      const fall=Math.max(0,w-(STOP-Math.sqrt((p.top-p.h)/4.9))),y=Math.max(p.k*.4,p.top-4.9*fall*fall);
      obj.position.set(p.x,y,p.z);obj.rotation.set(p.sx+p.w*fall,p.sy+p.w*.7*fall,0);obj.scale.setScalar(fall>0?p.k:.0001);obj.updateMatrix();S.fall.setMatrixAt(i,obj.matrix);
    });
    S.fall.instanceMatrix.needsUpdate=true;
    rise(S.embers,.95,(a,b2,c,d)=>{const h=(a+w*(.05+.09*b2)+9)%1,q=c*tau+h*3,r=.9+4.3*Math.sqrt(d);return [r*Math.sin(q)+.2*Math.sin(w+a*40),h*h*6.2+.03,-1.2+r*1.25*Math.cos(q)];});
    rise(S.haze,.5,(a,b2,c,d)=>[(c-.5)*8+.3*Math.sin(w*.2+a*20),(b2+w*.008*(d-.3)+9)%1*5,(d-.5)*13-3]);
    if(burn)stepAsh(S.ash,dt,t,-6);
  }

  function shots(S){
    const list=[];
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(who,x,y,z,k=0)=>()=>S[who].headPos(v()).add(v(x,y+(S.camera.aspect<1?k:0),z));
    const tall=(a,b)=>()=>v(...(S.camera.aspect<1?b:a));
    take(0,4.35,50,[-1.5,.42,6.6],[-.55,.62,4.3],[0,2.75,-9],[0,1.72,-3.2]);
    take(4.35,8.01,40,[1.75,.72,3.05],[1.32,.50,2.35],[.05,.95,-.35],[.06,.48,-.75]);
    take(8.01,12.3,36,[-1.28,.62,.95],[-1.05,.72,.55],[.16,.68,-.95],[.16,.70,-.98]);
    take(12.3,17.1,33,[-.24,1.37,-.18],[-.18,1.27,-.25],[.14,.535,-.88],[.15,.535,-.90]);
    take(17.1,20.35,34,[-.50,.95,.14],[-.36,.86,.02],[.20,.52,-.74],[.22,.51,-.70]);
    take(20.35,23.5,34,at('lyra',-.74,-.26,.34),at('lyra',-.64,-.22,.30),at('lyra',.0,.05,.0),at('lyra',.0,.055,.0));
    take(23.5,25.9,31,[-.20,1.33,-.20],[-.17,1.27,-.25],[.15,.535,-.90],[.15,.535,-.90]);
    take(25.9,31.4,43,[2.9,4.2,4.3],[-1.55,1.25,2.6],[.3,1.7,-2.6],[.15,1.05,-1.6]);
    take(31.4,36.4,34,at('lyra',-.80,-.20,.36),at('lyra',-.66,-.14,.30),at('lyra',.0,.05,0),at('lyra',.0,.06,0));
    take(36.4,39.6,31,[-.22,1.36,-.16],[-.17,1.25,-.25],[.15,.53,-.88],[.15,.535,-.90]);
    take(39.6,41.8,30,at('lyra',-.72,-.04,.30),at('lyra',-.63,-.02,.26),at('lyra',.0,.06,0),at('lyra',.0,.065,0));
    take(41.8,45,46,[-.42,.30,3.0],[-.62,.24,3.9],[.05,2.3,-5],[.02,3.6,-8]);
    take(45,47.7,34,at('lyra',-.74,-.04,.34),at('lyra',-.64,-.02,.30),at('lyra',.0,.06,0),at('lyra',.0,.06,0));
    take(47.7,END,50,[-.9,1.3,3.6],[.5,2.3,8.8],[0,1.9,-5],[0,4.0,-13]);
    return list;
  }
  function overlay(S,t){
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(END-2.2,END-.15,t));
    f.background=flash>black?'#fff0dc':'#000';f.opacity=Math.max(black,flash);
    if(t>.45&&t<3.95)return ['IV   ·   FOUR HUNDRED YEARS EARLIER','The Oath',pulse(.45,1.25,3.05,3.95,t)];
  }
  window.CR_MEMORY_LIST?.splice(1,0,['the_oath','The Oath']);
  C.register('the_oath',{name:'The Oath',skinCap:[.30,.10],END,BASE,MUSIC:{file:'score_the_oath.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch_badlands',badge:'IV   ·   FOUR HUNDRED YEARS EARLIER',thumbnail:BASE+'the_oath.webp',stone:true,
    environment:['../npcs/npc_scholar'],rewind:t=>s(41,44,t)*.35});
})();
