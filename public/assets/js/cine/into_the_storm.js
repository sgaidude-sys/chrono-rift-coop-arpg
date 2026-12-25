// VII. Into the Storm. Six burned footprints lead to the Gate of Cinders. The seventh is hers.
(function(){
  'use strict';
  const C=window.CR_CINE,pilot=C?.get('last_time'),M=C?.masonry,B=C?.breach;
  if(!pilot||!M||!B)return;
  const T=THREE,{V3:v,rnd,lerp,smooth:s,clamp,phone,rotBone,palm,
    makeMotes,bellBuffer,clinkBuffer,thudBuffer,noiseBuffer}=C.tools;
  const {dress,BUMP,relic,rise,acting}=B;
  const END=31,BASE='assets/cine/cycle/',tau=Math.PI*2,X=[1,0,0],Y=[0,1,0];
  const pulse=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t)),during=(a,b,t)=>t>=a&&t<b?1:0;
  const LINES=[
    {t:6.42,file:'../../../assets/audio/voice/arc_infernal.mp3',text:'Last time you killed him, I forgot you. This time, break the throne’s hold on us.'},
    {t:22.34,key:'seven',text:'Seven.'}
  ];
  const LISTEN=5.4,RELIC=9.2,LOOK=11.2,PRINTS=13.0,STEP=19.9,PLANT=21.7,SEVEN=22.15,GATE=24.1,ENTER=27.2;
  const GZ=-10.5,GY=3.9,R=5.1;
  const burnAt=i=>i<6?13.6+i*1.0:PLANT;
  const printAt=i=>[i%2?-.13:.13,2.1-i*.62];
  const face=t=>during(LISTEN,PRINTS,t)+during(SEVEN,GATE,t);
  const look=t=>[1,.22+.12*face(t),.92,.8];

  function mix({ctx,files,src,at,from}){
    const music=src(files['score_into_the_storm.mp3'],0,0);
    if(music){
      const g=music.g.gain;
      for(let t=from;t<END;t+=.1){
        let u=.54*s(0,.9,t)*(1-s(28.8,30,t));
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
      to(1,.06);to(5.2,.05);to(6.2,.022);to(12.2,.022);to(13,.05);to(22,.035);to(23.6,.05);to(24.6,.13);to(29.5,.16);to(30.9,0);
    }
    const step=thudBuffer(ctx),glass=clinkBuffer(ctx),bell=bellBuffer(ctx,false),back=bellBuffer(ctx,true);
    const cue=(b,t,g,rate=1,wet=1.15)=>{const n=src(b,t,g,{wet});if(n)n.s.playbackRate.value=rate;};
    [.7,1.45,2.2,2.95,3.7,4.45].forEach((t,i)=>cue(step,t,.10,i%2?1.75:1.6,.4));
    cue(step,1,.26,.6);cue(bell,5.9,.16,1.39);cue(bell,9.4,.20,1.39);
    for(let i=0;i<6;i++){cue(step,burnAt(i),.36,.87+i*.04);cue(bell,burnAt(i)+.03,.09,.70+i*.09);}
    cue(step,PLANT,.60,.8);cue(glass,PLANT,.22,.7);cue(bell,PLANT+.05,.30,1.39);
    cue(back,23.0,.30);cue(step,GATE+.1,.62,.5);cue(bell,GATE+.12,.55,.69);cue(step,25.4,.26,.55);cue(step,26.8,.24,.6);
    [27.6,28.35,29.1].forEach((t,i)=>cue(step,t,.12,i%2?1.75:1.6,.4));
  }

  // The storm inside the ring. Shared by the gate itself and by every surface that reflects it.
  const STORM=`
    vec3 storm(vec2 p,float clock,float open){
      float r=length(p),a=atan(p.y,p.x);vec3 wq=vec3(p*2.3,clock*.22);float wx=n3(wq)-.5,wy=n3(wq*2.7+5.)-.5;
      r*=1.+.15*wx+.09*wy;float tw=a+1.9*log(r+.13)-clock*(.20+.62*open)+.62*wx+.34*wy;
      vec2 d=vec2(cos(tw),sin(tw));
      float n=n3(vec3(d*2.1,r*2.2-clock*.35)),m=n3(vec3(d*5.3,r*4.6-clock*.8+7.)),f=n3(vec3(d*13.,r*7.-clock*1.7+3.));
      float gap=smoothstep(.34,.62,n3(vec3(d*1.3+3.,r*1.7-clock*.2+11.)));
      float arm=smoothstep(.34,.84,n*.40+m*.36+f*.30)*(.25+.95*gap);
      float core=exp(-r*r*(13.-6.*open)),lip=exp(-pow((r-.97)*7.,2.));
      float heat=arm*(.20+.92*open)*(1.10-.50*r)+core*open*.85*(.6+.7*m)+lip*(.05+.42*open)*(.5+m);
      vec3 c=mix(vec3(.10,.012,.006),vec3(.95,.20,.03),smoothstep(.08,.55,heat));
      c=mix(c,vec3(1.35,.68,.20),smoothstep(.55,1.15,heat));c=mix(c,vec3(1.5,1.15,.70),smoothstep(1.2,2.0,heat));
      c*=.22+heat*.72;c+=vec3(1.6,.75,.25)*smoothstep(.86,.97,n3(vec3(d*31.,r*19.-clock*3.4)))*(.15+open)*smoothstep(.1,.5,r);
      return c*(1.-.55*(1.-open)*smoothstep(.2,.9,r));
    }
`;

  function skies(S){
    const dome=new T.Mesh(new T.SphereGeometry(260,48,28),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{clock:S.clock,open:S.open,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform float clock,open;${M.FAST}
        void main(){vec3 r=normalize(d);float u=max(r.y,0.);
          vec2 q=r.xz/(u+.24);vec3 w=vec3(q*.75+vec2(clock*.030,clock*.012),clock*.018);
          float a=fbm(w),b=fbm(w*2.3+a*2.4+4.),c=fbm(vec3(q*2.6-a*1.6,clock*.03+9.));
          float cl=smoothstep(.30,.74,a*.55+b*.5),under=smoothstep(.42,.75,b-.28*a+.22);
          vec3 col=mix(vec3(.010,.009,.013),vec3(.062,.054,.062),cl*(.45+.9*c));
          // Lit from below by the lake, and from the front by the gate.
          col+=vec3(.95,.22,.045)*under*exp(-u*5.2)*(.11+.10*sin(clock*.6+a*9.));
          col+=vec3(.85,.17,.03)*exp(-u*13.)*.15;
          float k=max(dot(r,normalize(vec3(0.,.24,-1.))),0.);
          col+=vec3(1.,.34,.08)*pow(k,5.)*open*(.08+.30*under);
          float fl=pow(max(0.,sin(clock*.83+1.)*sin(clock*2.17)),14.)+pow(max(0.,sin(clock*.61+4.)*sin(clock*1.71+2.)),16.);
          col+=vec3(.75,.50,.44)*fl*under*smoothstep(.62,.95,n3(vec3(q*.9,floor(clock*.4))))*.8;
          // Far cones, each with its own thread of fire.
          float an=atan(r.x,-r.z),h=0.,vein=0.;
          for(int i=0;i<3;i++){float f=float(i),ce=mix(-1.05,1.25,f*.5)+.13*sin(f*5.),x=an-ce,hh=(.21-.045*f)-abs(x)*(.62+.1*f)+.018*n3(vec3(an*34.,f,1.));
            hh=min(hh,.165-.03*f);h=max(h,hh);vein=max(vein,smoothstep(.010,.0,abs(x+.022*sin(r.y*60.+f*3.)+.012*n3(vec3(r.y*50.,f,2.))))*smoothstep(-.02,.13,r.y)*step(r.y,hh));}
          float mt=smoothstep(h+.004,h-.004,r.y);
          col=mix(col,vec3(.022,.012,.014)+vec3(.30,.06,.015)*exp(-max(r.y,0.)*22.)*.55,mt);col+=vec3(1.3,.38,.07)*vein*mt*.8;
          col=mix(vec3(.105,.030,.016),col,smoothstep(-.012,.055,r.y+.02*(a-.5)));
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    dome.frustumCulled=false;dome.renderOrder=-900;S.scene.add(dome);
  }

  function ground(S){
    const root=S.scene;
    // The lake of fire, far below: slow plates of crust and the seams between them.
    const lava=new T.Mesh(new T.PlaneGeometry(420,420),new T.ShaderMaterial({uniforms:{clock:S.clock,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:`varying vec3 p;uniform float clock;${M.FAST}
        void main(){vec2 q=p.xz*.16+vec2(clock*.012,clock*.03);float D=distance(cameraPosition,p);
          vec2 w=vec2(fbm(vec3(q,clock*.02)),fbm(vec3(q+7.,clock*.02)));q+=1.7*w;
          float a=abs(n3(vec3(q*1.7,2.))-.5)*2.,b=abs(n3(vec3(q*4.3+3.,5.))-.5)*2.,pool=smoothstep(.62,.84,fbm(vec3(q*.7,8.)));
          float heat=pow(1.-a,22.)*1.2+pow(1.-b,26.)*.7+pool*(.55+.5*n3(vec3(q*6.,clock*.3)));
          vec3 c=vec3(.018,.010,.010)*(.6+n3(vec3(q*12.,1.)));
          c+=mix(vec3(.70,.075,.010),vec3(1.35,.50,.10),smoothstep(.45,1.2,heat))*heat*heat*.9;
          c=mix(c,mix(vec3(.036,.014,.011),vec3(.105,.030,.016),smoothstep(60.,230.,D)),1.-exp(-D*D*.00030));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    lava.rotation.x=-Math.PI/2;lava.position.set(0,-9,-60);root.add(lava);

    // Obsidian: black glass where it broke, grey ash where it lies flat.
    const glass=S.glass=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.5}),'uniform float open;\n',[
      ['#include <map_fragment>',`
        float big=fbm(vLp*.9),fine=fbm(vLp*5.1),mic=n3(vLp*29.);
        float flow=n3(vec3(vLp.y*5.+big*4.,vLp.x*.6,vLp.z*.6));
        float ashy=smoothstep(.45,.85,vWn.y+.5*(fine-.5));
        diffuseColor.rgb=mix(vec3(.017,.015,.019)*(.6+flow),vec3(.120,.102,.100)*(.7+.5*mic),ashy);
        float seam=smoothstep(.011,.0,abs(fbm(vLp*.8+4.)-.49))*smoothstep(.50,.66,big+.15*fine)*(1.-ashy);
        sH=fine*.7+flow*.3+mic*.08*ashy;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(.26+.22*fine,.95,ashy);'],
      BUMP('.045'),
      ['#include <emissivemap_fragment>',`totalEmissiveRadiance+=vec3(1.3,.30,.05)*seam*(.45+.25*sin(clock*.9+big*20.));
        {float rimO=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=vec3(.55,.12,.03)*rimO*(1.-ashy)*(.12+.18*smoothstep(1.,-4.,vWp.y));}`]
    ],'glass',true);
    extend(glass,{open:S.open});

    // The causeway. Hexagonal basalt, dusted with ash; the prints have burned through to what is underneath.
    const marks=S.marks=Array.from({length:7},(_,i)=>new T.Vector4(printAt(i)[0],printAt(i)[1],0,0));
    const way=dress(S,new T.MeshStandardMaterial({color:0xffffff,roughness:.6}),`uniform float open;uniform vec4 marks[7];uniform vec4 soles[4];
      ${STORM}
      vec4 hexa(vec2 p){vec2 sz=vec2(1.,1.7320508);vec4 hC=floor(vec4(p,p-vec2(.5,1.))/sz.xyxy)+.5;vec4 h=vec4(p-hC.xy*sz,p-(hC.zw+.5)*sz);
        return dot(h.xy,h.xy)<dot(h.zw,h.zw)?vec4(h.xy,hC.xy):vec4(h.zw,hC.zw+.5);}
      float hexd(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.8660254)),p.x);}
      // One boot: ball and heel, with the tread still in it.
      float boot(vec2 q){float w=mix(.030,.050,smoothstep(-.06,.05,q.y))*(1.-.45*smoothstep(.06,.16,q.y));w=mix(w,.034,smoothstep(-.07,-.10,q.y));return max(abs(q.x)/w,abs(q.y-.003)/.150)*.45+.62*length(vec2(q.x/w,(q.y-.003)/.150))*.90;}
      float burn,char_,tread,under;
      `,[
      ['#include <map_fragment>',`
        float up=step(.6,vWn.y);vec2 q=vWp.xz;
        vec2 qw=q+.085*(vec2(n3(vec3(q*1.9,3.)),n3(vec3(q*1.9,8.)))-.5)+.03*(vec2(n3(vec3(q*7.,5.)),n3(vec3(q*7.,2.)))-.5);vec4 hx=hexa(qw*2.15);float id=h3(vec3(hx.zw,1.7)),ed=.5-hexd(hx.xy);
        float fine=fbm(vWp*4.3),mic=n3(vWp*37.),big=fbm(vWp*.75+3.);
        ed-=.075*(fine-.5)+.05*step(.72,id)*n3(vWp*6.);
        float joint=mix(1.,smoothstep(.006,.050,ed),up);
        float ashy=up*smoothstep(.40,.68,big*.75+fine*.35+.12*id);
        // Ash is swept thin where people have walked.
        ashy*=mix(.55,1.,smoothstep(.25,1.2,abs(q.x)));
        vec3 st=mix(vec3(.020,.018,.022),vec3(.064,.055,.057),id*.7+fine*.4);
        burn=0.;char_=0.;tread=0.;
        for(int i=0;i<7;i++){vec2 o=q-marks[i].xy;if(dot(o,o)<.30){float sg=marks[i].x>0.?1.:-1.,ca=cos(.10*sg),sa=sin(.10*sg);o=mat2(ca,-sa,sa,ca)*vec2(o.x,-o.y);
          float b=boot(o),wob=.22*(fine-.5)+.14*(mic-.5);float in_=smoothstep(1.06,.90,b+wob);
          float coal=n3(vec3(o*95.,float(i)*3.)),bar=smoothstep(.30,.66,coal*.62+.24*fine+.20*(.5+.5*sin(o.y*150.+coal*5.)))*smoothstep(1.02,.62,b+wob);
          burn=max(burn,in_*marks[i].z);tread=max(tread,in_*bar);char_=max(char_,smoothstep(2.0,.9,b+wob*2.)*marks[i].w);}}
        diffuseColor.rgb=mix(st*mix(.22,1.,joint),vec3(.150,.128,.124)*(.75+.45*mic),ashy*.85*(1.-char_));
        diffuseColor.rgb*=1.-.75*char_;
        // Under each sole the stone goes dark, and the dark spreads and thins as the boot leaves it. z height, w reach.
        under=0.;
        for(int i=0;i<4;i+=2){vec2 a=soles[i].xy,b=soles[i+1].xy-a;float k=clamp(dot(q-a,b)/max(dot(b,b),1e-5),0.,1.),hgt=mix(soles[i].z,soles[i+1].z,k),rad=mix(soles[i].w,soles[i+1].w,k);
          under=max(under,up*smoothstep(rad*1.75+hgt*1.1,rad*.45,distance(q,a+b*k))/(1.+hgt*hgt*420.));}
        sH=joint*.8+fine*.5+mic*.10*ashy+.25*ashy-.45*tread*char_;`],
      ['#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.34,.52,fine),.97,max(ashy,char_*.8));'],
      BUMP('.032'),
      ['#include <emissivemap_fragment>',`{
        vec3 V=normalize(cameraPosition-vWp),N=normalize(vec3(0.,1.,0.)+.10*(vec3(n3(vWp*3.),0.,n3(vWp*3.+9.))-.5)),Rr=reflect(-V,N);
        // The storm, seen again in the black glass between the drifts of ash.
        float F=.05+.95*pow(1.-max(dot(V,N),0.),4.);
        if(Rr.z<-.02&&vWp.z>${GZ.toFixed(1)}){float k=(${GZ.toFixed(1)}-vWp.z)/Rr.z;vec3 hp=vWp+Rr*k;vec2 g=(hp.xy-vec2(0.,${GY.toFixed(1)}))/${(R*.86).toFixed(2)};float rr=length(g);
          vec3 mir=storm(g,clock,open)*smoothstep(1.06,.94,rr);totalEmissiveRadiance+=mir*F*(1.-ashy)*(1.-.8*char_)*joint*up*.55;}
        float gd=length(vWp-vec3(0.,2.6,${GZ.toFixed(1)}));
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.4,.46,.13)*open*3.4/(1.+gd*gd*.08);
        float deepg=(1.-joint)*smoothstep(.52,.80,big+.2*id)*up;totalEmissiveRadiance+=vec3(1.1,.22,.035)*deepg*(.12+.10*sin(clock*.7+id*30.)+.35*open);
        float cool=.72+.28*sin(clock*2.1+mic*7.);
        vec3 em=mix(vec3(.90,.10,.012),vec3(1.7,.80,.24),smoothstep(.25,1.,burn*(.45+.75*tread*fine)));
        totalEmissiveRadiance+=em*burn*(1.-.35*under)*cool*(.16+1.05*tread)*(.25+1.5*fine*fine+.5*mic)*1.15+vec3(.75,.15,.03)*char_*smoothstep(.62,.80,mic*.6+fine*.6)*(.10+.5*step(.01,burn));
      }`],
      ['#include <tonemapping_fragment>','gl_FragColor.rgb*=1.-.80*under*(1.-.75*burn);\n#include <tonemapping_fragment>']
    ],'way');
    S.soles=Array.from({length:4},()=>new T.Vector4(0,0,9,.04));
    extend(way,{open:S.open,marks:{value:marks},soles:{value:S.soles}});
    const slab=new T.BoxGeometry(1,1,1,60,3,80);{
      const p=slab.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
        if(Math.abs(x)>.499){const k=.07*Math.sin(z*23)+.035*Math.sin(z*47+1);p.setX(i,x+Math.sign(x)*(k*.5-.16*(.5-y)));}
      }
      slab.computeVertexNormals();
    }
    const road=new T.Mesh(slab,way);road.scale.set(7.4,1.1,25);road.position.set(0,-.55,-1.5);road.receiveShadow=true;root.add(road);

    const K=M.kit(root),shard=new T.IcosahedronGeometry(1,4);{
      const p=shard.attributes.position,cuts=Array.from({length:13},(_,i)=>{const y=1-2*(i+.5)/13,a=i*2.4+.5*Math.sin(i*5),q=Math.sqrt(1-y*y);return [v(q*Math.cos(a),y,q*Math.sin(a)),.50+.30*Math.abs(Math.sin(i*4.1))];});
      for(let i=0;i<p.count;i++){const a=v().fromBufferAttribute(p,i);for(const [n,d] of cuts){const e=a.dot(n)-d;if(e>0)a.addScaledVector(n,-e);}p.setXYZ(i,a.x*1.15,a.y*1.15,a.z);}
      shard.computeVertexNormals();
    }
    const column=new T.CylinderGeometry(1,1,1,6,1),spike=new T.CylinderGeometry(.04,1,1,6,5);{
      const p=spike.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)+.5,a=Math.atan2(p.getZ(i),p.getX(i)),k=1+.25*Math.sin(a*2+y*4);p.setXYZ(i,p.getX(i)*k+.18*y*y,y,p.getZ(i)*k);}
      spike.computeVertexNormals();
    }
    // Organ-pipe basalt under and beside the road.
    for(let i=0;i<(phone?70:150);i++){const sd=i%2?1:-1,z=8-rnd()*21,x=sd*(3.55+rnd()*1.7),h=5+rnd()*2,t=-.05-rnd()*1.9-(Math.abs(x)-3.5)*.9;K.put(column,glass,x,t-h/2,z,.30+.16*rnd(),h,.30+.16*rnd(),0,rnd()*2,0);}
    for(let i=0;i<(phone?18:36);i++){const sd=i%2?1:-1,z=6.5-rnd()*15,x=sd*(3.2+rnd()*1.1);K.put(spike,glass,x,-.4,z,.10+.20*rnd(),.7+2.3*rnd()**2,.10+.2*rnd(),.25*rnd(),rnd()*6,-sd*(.10+.3*rnd()));}
    for(let i=0;i<(phone?40:90);i++){const sd=i%2?1:-1,z=7-rnd()*16,x=sd*(1.4+2.1*Math.sqrt(rnd())),k=.02+.16*rnd()**3;K.put(shard,glass,x,k*.4,z,k*1.4,k,k,0,rnd()*6,0);}
    // Fangs of rock out in the lake.
    for(let i=0;i<(phone?14:26);i++){const a=i*2.4,r=16+rnd()*36,x=r*Math.cos(a),z=r*Math.sin(a)-12;if(Math.abs(x)<8)continue;K.put(spike,glass,x,-10,z,1.2+2.2*rnd(),5+13*rnd(),1.2+2*rnd(),.1,i,.2*(rnd()-.5));}

    // The gate: thirty voussoirs of basalt, half swallowed by the causeway.
    const wedge=new T.BoxGeometry(1,1,1,3,3,3),n=30,w=tau*R/n;
    for(let i=0;i<n;i++){const a=tau*(i+.5)/n,y=GY+R*Math.sin(a);if(y<-1.6)continue;const j=.05*Math.sin(i*7.3);
      K.put(wedge,glass,(R+j)*Math.cos(a),y+j*Math.sin(a),GZ+.04*Math.sin(i*3),1.36+.16*Math.sin(i*5),w*.965,1.55+.2*Math.sin(i*9),0,0,a);
      if(i%3===0)K.put(spike,glass,(R+.6)*Math.cos(a),GY+(R+.6)*Math.sin(a),GZ-.1,.34,1.1+.5*Math.sin(i),.34,0,0,a-Math.PI/2);}
    const iron=S.iron=new T.MeshStandardMaterial({color:new T.Color(.17,.10,.055),metalness:.8,roughness:.42,emissive:new T.Color(.05,.010,.002)});
    const band=new T.TorusGeometry(1,.018,8,120),stud=new T.CylinderGeometry(.5,.62,1,6);
    K.put(band,iron,0,GY,GZ+.80,R*.885,R*.885,R*2.2);K.put(band,iron,0,GY,GZ+.78,R*1.115,R*1.115,R*2);
    for(let i=0;i<60;i++){const a=tau*i/60;K.put(stud,iron,R*.885*Math.cos(a),GY+R*.885*Math.sin(a),GZ+.86,.11,.10,.11,Math.PI/2,0,0);}
    // Chains that once held it shut.
    const link=new T.TorusGeometry(1,.23,7,14);
    for(const [x0,y0,z0,x1,y1,z1,sag] of [[-4.2,7.5,GZ+.4,-13,13,-3,2.2],[4.4,7.2,GZ+.4,13.5,12,-2,2.4],[-5.6,3.2,GZ+.4,-10,-1.5,-4,1.0],[5.7,2.9,GZ+.4,10.5,-2,-5,1.0]]){
      const a=v(x0,y0,z0),b=v(x1,y1,z1),m=Math.round(a.distanceTo(b)/.40),dir=b.clone().sub(a).normalize();
      const yaw=Math.atan2(dir.x,dir.z),pit=-Math.asin(dir.y);
      for(let i=0;i<=m;i++){const k=i/m,p=a.clone().lerp(b,k);p.y-=sag*4*k*(1-k);K.put(link,iron,p.x,p.y,p.z,.17,.17,.27,pit+Math.atan(sag*4*(1-2*k)/a.distanceTo(b)),yaw,i%2?Math.PI/2:0);}
    }
    for(const sd of [-1,1]){K.put(column,glass,sd*6.6,1.4,GZ+.2,1.15,9,1.15,0,.4,sd*.05);K.put(column,glass,sd*7.8,.2,GZ-.6,1.0,8,1.0,0,1,sd*.09);K.put(column,glass,sd*5.9,-.4,GZ+1.5,.7,4.2,.7,0,.2,sd*.03);}
    K.done(new Set([spike,wedge]));

    // Seven brands around the crown of the gate.
    S.brands=Array.from({length:7},(_,i)=>{
      const a=Math.PI*(.86-.12*i),m=new T.MeshStandardMaterial({color:new T.Color(.10,.055,.030),metalness:.6,roughness:.45,emissive:new T.Color(1.,.34,.06),emissiveIntensity:0});
      const g=new T.Group();g.position.set(R*Math.cos(a),GY+R*Math.sin(a),GZ+.92);g.rotation.z=a-Math.PI/2;root.add(g);
      const ring=new T.Mesh(new T.TorusGeometry(.34,.035,8,40),m);g.add(ring);
      const stroke=(x0,y0,x1,y1)=>{const L=Math.hypot(x1-x0,y1-y0),b=new T.Mesh(new T.BoxGeometry(.045,L,.05),m);b.position.set((x0+x1)/2,(y0+y1)/2,0);b.rotation.z=Math.atan2(y1-y0,x1-x0)-Math.PI/2;g.add(b);};
      const V=x=>{stroke(x-.075,.15,x,-.15);stroke(x+.075,.15,x,-.15);},I=x=>stroke(x,.15,x,-.15);
      [()=>I(0),()=>{I(-.05);I(.05);},()=>{I(-.09);I(0);I(.09);},()=>{I(-.12);V(.05);},()=>V(0),()=>{V(-.05);I(.12);},()=>{V(-.09);I(.07);I(.15);}][i]();
      return m;
    });

    const disc=new T.Mesh(new T.CircleGeometry(R*.93,80),new T.ShaderMaterial({side:T.DoubleSide,uniforms:{clock:S.clock,open:S.open,grain:{value:M.grainTex(S)}},
      vertexShader:'varying vec2 q;varying vec3 p;void main(){q=position.xy/'+(R*.86).toFixed(3)+';p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 q;varying vec3 p;uniform float clock,open;${M.FAST}${STORM}
        void main(){vec3 V=normalize(p-cameraPosition);
          // Three sheets of the storm, each deeper than the last.
          vec3 c=storm(q,clock,open);vec2 par=V.xy/max(abs(V.z),.2);
          c=max(c*.80,storm((q+par*.22)*1.25,clock*1.2+9.,open)*.72);c=max(c,storm((q+par*.50)*1.7,clock*1.45+31.,open)*.55);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`}));
    disc.position.set(0,GY,GZ);root.add(disc);

    // Splinters of the old doors, still in orbit.
    const m=phone?60:120,orbit=S.orbit=new T.InstancedMesh(shard,glass,m);orbit.frustumCulled=false;root.add(orbit);
    S.bits=Array.from({length:m},()=>({r:1.4+5.8*Math.sqrt(rnd()),a:rnd()*tau,z:.4+2.6*rnd(),k:.04+.20*rnd()**2.5,x:rnd()*6,y:rnd()*6}));
    S.dummy=new T.Object3D();
  }
  // Extra uniforms on top of the shared dressing.
  function extend(m,add){const base=m.onBeforeCompile;m.onBeforeCompile=(q,r)=>{Object.assign(q.uniforms,add);base(q,r);};}

  function build(S,data){
    const {scene}=S;
    pilot.build(S,{maps:data.maps,detail:data.detail,malG:null,bare:true});
    S.clock={value:0};S.open={value:0};S.warm={value:0};S.sparkAt={value:new T.Vector3()};
    S.sky.mesh.visible=false;S.tear.visible=false;S.glint.visible=false;S.ash.pts.visible=false;S.lyra.root.visible=false;
    scene.fog.color.setRGB(.050,.020,.017);scene.fog.density=.022;
    acting.loosen(S);skies(S);ground(S);relic(S);
    S.hemi=scene.children.find(o=>o.isHemisphereLight);
    let k=0;S.vein=new T.MeshStandardMaterial({color:0x9a7a48,metalness:.5,roughness:.35,emissive:new T.Color(1.,.55,.18),emissiveIntensity:0});
    S.blade.traverse(o=>{if(o.isMesh){if(k===2||k===3)o.material=S.vein;k++;}});
    S.cinder=makeMotes(scene,S.disp,phone?220:520,0xff8a35);S.cinder.m.size=.032;
    S.flake=makeMotes(scene,S.disp,phone?200:460,0x8d8280);S.flake.m.size=.024;S.flake.m.blending=T.NormalBlending;
    S.spray=makeMotes(scene,S.disp,phone?60:130,0xffa548);S.spray.m.size=.020;
    S.basis=new T.Matrix4();
  }

  function act(A,dt,x,z,yaw,tilt=0,turn=0,walk=0){
    A.root.visible=true;A.root.position.set(x,0,z);A.root.rotation.y=yaw;
    if(!A.clean)A.clean=Object.values(A.bones).map(b=>[b,b.quaternion.clone()]);
    else for(const [b,q] of A.clean)b.quaternion.copy(q);
    A.play(walk?'Walk_Loop':'Idle_Loop',{fade:.33,speed:walk||.6});
    if(walk&&A.cur){A.cur.timeScale=0;A.cur.time=(((8-z)/1.16+.034)%1)*A.cur.getClip().duration;}
    A.mixer.update(dt);
    for(const [b,q] of A.clean)q.copy(b.quaternion);
    A.root.updateMatrixWorld(true);
    rotBone(A,'spine_03',Y,turn*.22);rotBone(A,'neck_01',Y,turn*.27);rotBone(A,'neck_01',X,tilt*.54);rotBone(A,'Head',X,tilt*.46);rotBone(A,'Head',Y,turn*.51);
  }

  // Toe tip, ball and heel of each sole, remembered in their own bones from the way she stands at rest.
  function soles(S,A){
    const w=[];if(!A.sole){
      act(A,0,0,0,Math.PI);A.sole=[];
      for(const sd of 'lr'){const b=A.bones['ball_'+sd],f=A.bones['foot_'+sd];if(!b||!f)continue;
        const p=b.getWorldPosition(v()),q=f.getWorldPosition(v()),d=p.clone().sub(q).setY(0).normalize();
        for(const [n,o,k] of [[b,p,.075],[b,p,0],[f,q,-.03]])A.sole.push([n,n.worldToLocal(v(o.x+d.x*k,0,o.z+d.z*k))]);}
      return w;
    }
    for(const [n,p] of A.sole)w.push(n.localToWorld(p.clone()));
    return w;
  }

  const PZ=-1.55;                                  // where she stops, on the seventh stride
  function direct(S,t,dt,skip){
    const A=S.champ,small=S.camera.aspect<1?.8:1;
    S.clock.value=t;
    const seventh=s(PLANT,PLANT+.35,t),open=.10+.05*Math.sin(t*.9)+.10*s(PLANT,GATE,t)+.80*s(GATE-.1,GATE+1.6,t);
    S.open.value=open;
    let z,walk=0;
    if(t<LISTEN){z=lerp(7.0,3.0,clamp(t/5.6,0,1));walk=1;}
    else if(t<STEP)z=2.75;
    else if(t<ENTER){z=lerp(PZ+1.75,PZ,s(STEP-.7,PLANT+.05,t));walk=t<PLANT-.12?1:0;}
    else{z=PZ-.1-(t-ENTER)*1.02;walk=1;}
    const heed=s(LISTEN-.4,LISTEN+.6,t)*(1-s(LOOK,LOOK+1.1,t))*during(0,PRINTS,t);
    const down=pulse(LOOK+.5,LOOK+1.3,99,100,t)*during(0,PRINTS,t);
    if(!A.sole)soles(S,A);
    const ox=t<LISTEN?(S.camera.aspect<1?1.0:-.85):0;act(A,dt,ox,z,Math.PI,4+13*heed+15*down-6*during(SEVEN,GATE,t)*s(SEVEN,SEVEN+1.2,t),-11*heed,walk);
    A.root.visible=!(t>=PRINTS&&t<STEP);
    // The stride was made for softer ground. Where the picture is all boot, let her down until the lower one carries her.
    if(t>=STEP&&t<SEVEN){const low=Math.min(...soles(S,A).map(p=>p.y));if(isFinite(low)){A.root.position.y=-clamp(low,-.01,.05);A.root.updateMatrixWorld(true);}}
    // A breath before the word, held through it. Another at the gate, let go only as she moves.
    acting.breathe(A,acting.breath(t,LOOK+.35,LOOK+1.1,LOOK+1.3)+acting.breath(t,21.75,22.3,23.1,.55,1.1)+acting.breath(t,GATE+1.7,GATE+2.6,ENTER-.1,1,1));
    acting.tilt(A,2.4*pulse(6.2,7.6,LOOK-1.2,LOOK,t));
    // The gate breathes out. Hair and coat lift after the light has reached her, and lag behind her once she walks.
    {const g=t-GATE-.25,blast=g>0?s(0,.9,g)*(.62+.38*Math.exp(-g*.8)*Math.cos(g*3.1))*(t<ENTER?1:0):0,go=during(ENTER,END,t)*(.45+.55*s(ENTER,ENTER+1.1,t)),k=.13*blast+.12*go+.030*walk*(t<LISTEN?1:0);
      acting.trail(S,t,.10*k*Math.sin(t*1.7),.42*k,k);}
    // Ball and heel of each boot, and how far they are off the stone.
    {const w=A.root.visible?soles(S,A):[];for(let i=0;i<2;i++){const a=w[i*3],b=w[i*3+1],h=w[i*3+2],toe=S.soles[i*2],heel=S.soles[i*2+1];
      if(!h){toe.z=heel.z=9;continue;}
      toe.set(lerp(b.x,a.x,.75),lerp(b.z,a.z,.75),Math.max(0,Math.min(a.y,b.y)),.052);heel.set(h.x,h.z,Math.max(0,h.y)+.01,.026);}}

    // The sword: raised to listen, lowered to walk.
    const up_=t<PRINTS?s(LISTEN-1.0,LISTEN,t)*(1-.45*s(LOOK+.3,LOOK+1.3,t)):t>=SEVEN&&t<GATE?.55:0;
    const dir=v(.12,-.52,-.85).lerp(v(.26,.95,-.10),up_).normalize(),left=v(-1,0,0);left.addScaledVector(dir,-left.dot(dir)).normalize();
    const along=v().crossVectors(left,dir).normalize();
    const h=v(ox+.31,.90,z-.12).lerp(v(ox+.185,1.135+.006*Math.sin(t*1.4),z-.335),up_);
    // The gem looks toward the lens whenever the sword is up.
    const gem=v(0,.1,-1).lerp(v(.9,.3,-.2),1-up_);gem.addScaledVector(dir,-gem.dot(dir)).normalize();const side=v().crossVectors(gem,dir).normalize();
    palm(A,'r',h,along,left,v(ox+lerp(.50,.46,up_),lerp(1.0,.92,up_),z+.10),1,.03);
    S.blade.visible=A.root.visible;S.blade.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,gem,dir));
    S.blade.position.copy(h).addScaledVector(dir,.052);S.blade.updateMatrixWorld(true);
    const at=S.blade.localToWorld(v(0,.046,.067));
    S.seal.position.copy(at);S.seal.quaternion.setFromRotationMatrix(S.basis.makeBasis(side,dir.clone().negate(),gem));S.seal.scale.setScalar(.80);
    // It warms when she speaks.
    const voiceT=pulse(6.3,6.8,12.1,12.9,t),beat=.5+.5*Math.sin(t*2.3),power=(.30+.55*voiceT*(.75+.25*Math.sin(t*9.)*Math.sin(t*5.3))+.12*beat+.4*Math.exp(-Math.pow((t-PLANT)*2.2,2)));
    S.seal.visible=S.core.visible=A.root.visible;
    S.core.position.copy(at).addScaledVector(gem,.012);S.core.quaternion.copy(S.camera.quaternion);S.core.scale.setScalar(.66);S.core.material.uniforms.power.value=power;
    S.vein.emissiveIntensity=.25+.75*voiceT+.25*beat;S.relicBrass.emissive.setRGB(.24+.3*voiceT,.10+.12*voiceT,.02);

    // Seven prints, seven brands.
    for(let i=0;i<7;i++){
      const b=burnAt(i),on=s(b-.05,b+.22,t),hot=Math.exp(-Math.max(0,t-b)*1.1);
      S.marks[i].z=on*(.86+.45*hot);S.marks[i].w=i<6?1:s(b-.05,b+.6,t);
      S.brands[i].emissiveIntensity=on*(1.5+2.2*hot)*(.9+.1*Math.sin(t*3+i));
    }
    if(t>PLANT-.4&&t<ENTER){const f=A.bones.ball_l||A.bones.foot_l;if(f){const p=f.getWorldPosition(v());S.marks[6].x=p.x;S.marks[6].y=p.z+.045;}}

    // Light comes from the gate, so it always finds her face.
    S.rift.position.set(-2.2,5.6,-13);S.rift.color.setRGB(1,.70,.50);S.rift.intensity=(.50+.42*open)*(t>=ENTER?.72:1);
    S.riftV.position.set(5,6,10);S.riftV.color.setRGB(.55,.62,.85);S.riftV.intensity=.80;
    S.hemi.color.setRGB(.36,.34,.40);S.hemi.groundColor.setRGB(.34,.15,.10);S.hemi.intensity=.55;
    const mk=clamp(Math.floor((t-13.6)/1.0),0,5),pm=S.marks[t>=PLANT-.1?6:mk];
    S.ember.color.setRGB(1,.42,.13);S.ember.distance=4.2;
    if(t>=PRINTS&&t<SEVEN){S.ember.position.set(pm.x,.28,pm.y);S.ember.intensity=1.15*pm.z;}
    else{S.ember.color.setRGB(1,.66,.32);S.ember.position.copy(at).add(v(0,.03,-.10));S.ember.intensity=power*.30*small;}
    S.mint.color.setRGB(1,.36,.10);S.mint.distance=16;S.mint.position.set(0,2.6,GZ+2.2);S.mint.intensity=.85*open;
    const eye=S.eyeLight,hd=A.headPos(v());eye.position.copy(hd).add(v(-.44,.26,-.80));eye.color.setRGB(1,.93,.88);eye.intensity=(face(t)?.42:.12)*small;
    S.flash=.22*pulse(GATE,GATE+.09,GATE+.14,GATE+.8,t);
    if(skip)return;

    const spin=t*.10+1.6*s(GATE,END,t)*(t-GATE);
    S.bits.forEach((o,i)=>{const q=S.dummy,a=o.a+spin*(1.9/(.6+o.r*.5)),r=o.r*(1-.10*open*Math.sin(a*2+o.x));q.position.set(r*Math.cos(a),GY+r*Math.sin(a),GZ+o.z);q.rotation.set(o.x+t*.5,o.y+t*.4,a);q.scale.set(o.k*1.6,o.k*.55,o.k*.7);q.updateMatrix();S.orbit.setMatrixAt(i,q.matrix);});
    S.orbit.instanceMatrix.needsUpdate=true;
    const pull=s(GATE,GATE+1.4,t),cz=S.camera.position.z;
    const sg=cz<z?1:-1,cx=S.camera.position.x,low=t>=PRINTS&&t<SEVEN;
    rise(S.cinder,low?.55:.95,(a,b,c,d)=>{const u=(a+t*(.07+.08*b))%1,k=.5+((d*8+pull*(t-GATE)*(2.2+2*b))%8),w=.9+k*.95;
      return [cx+(c-.5)*2*w+.18*Math.sin(t*1.1+a*40+u*5),S.camera.position.y-w*.62+u*w*1.35+.05*Math.sin(t*2+b*20),cz+sg*k];});
    rise(S.flake,.55*(1-.5*pull),(a,b,c,d)=>{const u=(a+t*(.035+.03*b))%1;return [(c-.5)*11+.6*Math.sin(t*.5+a*30)+t*.05,5.5-u*6,cz-6+(d*11+t*.12)%11];});
    // Embers off the newest print.
    const age=t-burnAt(t>=PLANT-.1?6:mk);
    rise(S.spray,t>13.5?Math.max(0,1-age*.85):0,(a,b,c,d)=>{const q=a*tau,w=(.25+.9*b)*age;return [pm.x+Math.cos(q)*(.05+w*.35),.02+w*(1.1+.9*c)-age*age*.5*c,pm.y+Math.sin(q)*(.09+w*.35)];});
  }

  function shots(S){
    const list=[],tall=S.camera.aspect<1;
    const take=(a,b,fov,p0,p1,l0,l1=l0)=>{const f=x=>typeof x==='function'?x:v(...x);list.push({a,b,fov,p0:f(p0),p1:f(p1),l0:f(l0),l1:f(l1),e:'io'});};
    const at=(x,y,z)=>()=>S.champ.headPos(v()).add(v(x,y,z));
    take(0,LISTEN,48,[2.6,.55,10.6],[1.5,1.0,7.6],[0,tall?8.4:4.6,GZ],[0,tall?6.9:3.1,GZ]);
    take(LISTEN,RELIC,33,at(-.16,-.05,-1.32),at(-.10,-.05,-1.14),at(.05,-.09,0),at(.04,-.08,0));
    take(RELIC,LOOK,30,at(-.02,-.20,-1.05),at(.03,-.18,-.92),at(.15,-.23,-.28),at(.14,-.20,-.28));
    take(LOOK,PRINTS,32,at(-.20,-.12,-1.12),at(-.16,-.14,-1.04),at(.0,-.03,0),at(.0,-.04,0));
    take(PRINTS,STEP,40,[.50,.62,3.15],[.30,1.22,3.55],[.06,.0,1.75],[0,0,.15]);
    take(STEP,SEVEN,34,[-.95,.30,PZ-1.05],[-.80,.24,PZ-.90],[.02,.13,PZ-.02],[.02,.10,PZ-.10]);
    take(SEVEN,GATE,31,at(-.12,-.05,-1.10),at(-.06,-.03,-.90),at(.0,-.02,0),at(.0,.0,0));
    take(GATE,ENTER,50,[-1.25,.55,1.9],[-1.75,.95,3.6],[0,2.6,GZ],[0,3.3,GZ]);
    take(ENTER,END,40,[.55,1.25,PZ-4.9],[.30,1.38,PZ-5.3],[0,1.35,PZ],[0,1.40,PZ-2]);
    return list;
  }
  // The relic first, then the road. On the seventh print her eyes stay down for one beat longer than her chin.
  function eyes(S,t){
    acting.gaze(S,-.14*pulse(LISTEN,LISTEN+.14,LOOK+.1,LOOK+.24,t),-.30*pulse(LOOK+.1,LOOK+.24,PRINTS,PRINTS+.1,t)-.30*during(SEVEN,GATE,t)*(1-s(22.95,23.1,t))+.08*during(SEVEN,GATE,t)*s(22.95,23.1,t));
  }
  function overlay(S,t){
    eyes(S,t);
    const f=S.UI.fade.style,flash=S.flash||0,black=Math.max(1-s(.1,1.8,t),s(30.2,30.95,t));
    // The gate's glow takes the frame, then cools to black without a snap.
    if(t>29){const k=1-s(30.05,30.85,t);f.background=`rgb(${255*k|0},${217*k*k|0},${160*k*k*k|0})`;f.opacity=s(29.2,30.1,t);}
    else{f.background=flash>black?'#ffd9a0':'#000';f.opacity=Math.max(black,flash);}
    if(t>.45&&t<3.95)return ['VII   ·   THE GATE OF CINDERS','Into the Storm',pulse(.45,1.25,3.05,3.95,t)];
  }
  window.CR_MEMORY_LIST?.splice(4,0,['into_the_storm','Into the Storm']);
  C.register('into_the_storm',{name:'Into the Storm',END,BASE,MUSIC:{file:'score_into_the_storm.mp3'},LINES,build,shots,direct,mix,overlay,look,detail:pilot.detail,
    chapter:'ch_infernal',badge:'VII   ·   THE GATE OF CINDERS',thumbnail:BASE+'into_the_storm.webp',stone:true});
})();
