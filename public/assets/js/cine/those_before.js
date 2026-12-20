// Whisperwood. The cloak at Grimtooth’s vault brings back an earlier cycle.
(function(){
  'use strict';
  const C=window.CR_CINE;
  if(!C)return;
  const {V3,canvasTex,softDot,rnd,lerp,smooth,phone,applyKneel,palm,rotBone,stepAsh,clinkBuffer,bellBuffer,noiseBuffer}=C.tools;
  const END=60, BASE='assets/cine/moonwell/', MUSIC={file:'score.mp3'};
  const LINES=[
    {t:11.1,key:'blade',text:'A starter blade. Just like yours… And this writing… that’s my hand.'},
    {t:19.7,key:'warning',text:'If I forget again… do not let me open the Citadel.'},
    {t:31.8,key:'howmany',text:'How many times… have I written this to myself?'},
    {t:39.2,hero:true,file:'{cls}.mp3',text:'Then I’ll remember for both of us.'},
    {t:50.5,key:'stitch',text:'A fifth cloak… with your name on it. …That’s my stitching.'}
  ];
  function mix({ctx,files,src,at}){
    const cue=src(files[MUSIC.file],0,.61);
    if(cue){
      const gain=cue.g.gain;
      for(const [t,g] of [[0,0],[3,.75],[9,.72],[11,.42],[27,.4],[29,.62],[31,.34],[40,.45],[44,.98],[47,.46],[50,.36],[56,.53],[59.9,0]])
        gain.linearRampToValueAtTime(g,at(t));
    }
    const water=src(noiseBuffer(ctx,7),0,.052,{loop:true,stopAt:46});
    if(water)water.g.gain.linearRampToValueAtTime(.005,at(45.9));
    src(bellBuffer(ctx,true),22.7,.24,{wet:.54});
    src(clinkBuffer(ctx),28.7,.44,{wet:.7});
    src(bellBuffer(ctx,false),46,.14,{wet:.64});
  }

  const gold=0xfad184;
  function prop(group,geo,mat,x,y,z){
    const mesh=new THREE.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.receiveShadow=true;group.add(mesh);
    return mesh;
  }
  function runeTexture(text,cloak){
    const tex=canvasTex(1024,cloak?512:96,g=>{
      if(cloak){
        g.fillStyle='#164947';g.fillRect(0,0,1024,512);
        for(let i=0;i<1024;i++){
          g.fillStyle='rgba(0,0,14,'+(.17+.12*Math.sin(i*.039)+.09*Math.sin(i*.081))+')';
          g.fillRect(i,0,1,512);
        }
        g.strokeStyle='#c39849';g.lineWidth=4;
        for(const n of [23,33])g.strokeRect(n,n,1024-2*n,512-2*n);
        for(let i=0;i<2;i++){
          g.save();g.translate(512,142);g.rotate(i*Math.PI/4);
          g.beginPath();
          for(let n=0;n<=8;n++){
            const a=n*Math.PI/4,r=n%2?25:72;
            g.lineTo(r*Math.cos(a),r*Math.sin(a));
          }
          g.stroke();g.restore();
        }
        g.setLineDash([7,5]);g.strokeRect(45,45,934,422);
      }
      g.textAlign='center';g.textBaseline='middle';
      g.font='bold '+(cloak?88:43)+'px Cinzel,Georgia,serif';
      g.shadowColor='#130c0c';g.shadowBlur=4;g.shadowOffsetY=4;
      g.fillStyle='#ffe3a2';g.fillText(text,512,cloak?325:47,cloak?848:994);
      if(cloak)for(let i=0;i<512;i+=3){g.fillStyle='#0c081736';g.fillRect(0,i,1024,1);}
    });
    tex.encoding=THREE.sRGBEncoding;tex.anisotropy=4;return tex;
  }
  function build(S,{environment,maps}){
    const {scene,sky,lyra:L,champ:H,blade}=S;
    const pool=S.pool=new THREE.Group(), vault=S.vault=new THREE.Group();
    scene.add(pool,vault);
    const [tree,rocks,flowers]=environment.map(e=>e.scene);
    const stamp=(obj,x,y,z,h,w=1)=>{
      const clone=obj.clone(),box=new THREE.Box3().setFromObject(clone),center=box.getCenter(V3());
      const k=h/Math.max(.01,box.max.y-box.min.y);
      clone.scale.multiplyScalar(k);clone.scale.x*=w;clone.scale.z*=w;
      clone.position.set(x-center.x*k*w,y-box.min.y*k,z-center.z*k*w);pool.add(clone);
      return clone;
    };
    const stone=new THREE.MeshStandardMaterial({map:maps.wall,color:0x373448,roughness:.75});
    const moss=new THREE.MeshStandardMaterial({map:maps.slate,normalMap:maps.normal,normalScale:new THREE.Vector2(.21,.21),color:0x0a161a,roughness:.81});
    const ring=new THREE.MeshStandardMaterial({color:0xae995d,roughness:.43,metalness:.47,emissive:0x201400});
    maps.slate.repeat.set(4,4);maps.normal?.repeat.set(4,4);
    const ledge=new THREE.CylinderGeometry(1,1.1,1,48);
    prop(pool,ledge,stone,0,-.21,-1.52).scale.set(2.6,.64,2.02);
    prop(pool,ledge,moss,0,.086,-1.52).scale.set(2.58,.074,2);
    for(const r of [1.74,1.85,2.35]){
      const edge=prop(pool,new THREE.TorusGeometry(r,.014,5,80),ring,0,.129,-1.52);
      edge.rotation.x=-Math.PI/2;edge.scale.y=.77;
    }
    for(let i=0;i<(phone?13:24);i++){
      const a=i*2.4,r=5.1+rnd()*4,x=Math.sin(a)*r,z=1+Math.cos(a)*r;
      if((z<0&&Math.abs(x)<5.8)||(z>0&&Math.abs(x)<2.1))continue;
      stamp(tree,x,-.25,z,5+rnd()*8);
    }
    for(let i=0;i<41;i++){
      const a=i*2.4,r=4+rnd()*2;
      if(Math.cos(a)<-.17 || (Math.cos(a)>.48 && Math.abs(Math.sin(a))<.43))continue;
      const rock=rocks.children[i%rocks.children.length];
      const copy=rock.clone();copy.position.set(0,0,0);
      stamp(copy,Math.sin(a)*r,-.41,Math.cos(a)*r, .55+.71*rnd(),.88);
    }
    // Receding colonnade and causeway, bisected by the moon's reflection.
    const far=new THREE.CylinderGeometry(.34,.45,1,14);
    for(const side of [-1,1])for(let j=0;j<6;j++){
      const h=2.35+.82*Math.cos(j*2.5)+rnd();
      const x=side*(2.2+j*.41),z=3.1+j*1.9;
      prop(pool,far,stone,x,h/2,z).scale.y=h;
      for(const y of [.28,h-.21,h])prop(pool,far,stone,x,y,z).scale.set(1.32,.15,1.32);
      const aureole=prop(pool,new THREE.TorusGeometry(.39,.015,5,36),ring,x,h-.26,z);
      aureole.rotation.x=Math.PI/2;
    }
    for(let i=0;i<12;i++){
      const a=i*2.4,x=Math.sin(a)*2,z=-1.52+Math.cos(a)*1.5;
      if(Math.abs(x)<1.3)continue;
      stamp(flowers,x,.1,z,.28+rnd()*.21);
    }
    // Moon path, fresnel and concentric waves from the floating blade.
    // A stepped far bank closes the horizon. Distant conifers and cliff
    // silhouettes use one draw per shape, beyond the scanned foreground trees.
    const silhouette=(geo,count,mat,place)=>{
      const group=new THREE.InstancedMesh(geo,mat,count),node=new THREE.Object3D();
      for(let i=0;i<count;i++){place(node,i);node.updateMatrix();group.setMatrixAt(i,node.matrix);}
      pool.add(group);
    };
    const hill=new THREE.MeshStandardMaterial({color:0x090f20,flatShading:true});
    silhouette(new THREE.IcosahedronGeometry(1,1),130,hill,(o,i)=>{
      const a=i*2.39996,r=7+rnd()*4;
      o.position.set(r*Math.sin(a),-.36,r*Math.cos(a));
      o.rotation.set(.09*rnd(),a,.15*rnd());
      o.scale.set(1+rnd(),1+1.35*rnd()+.68*Math.cos(a*5),2+rnd());
    });
    const fir=new THREE.MeshBasicMaterial({color:0x030e1b});
    silhouette(new THREE.ConeGeometry(1,1,8),510,fir,(o,i)=>{
      const a=Math.floor(i/3)*2.39996,r=7+3*Math.sin(a*52)**2;
      const h=3+2*Math.cos(a*11)+1.7*Math.sin(a*32);
      const k=i%3;
      o.position.set(r*Math.sin(a),h*(.58+.22*k),r*Math.cos(a));
      o.rotation.y=i;
      o.scale.set(1-.2*k,h*.89,1-.2*k);
    });
    const shaftTex=canvasTex(128,256,g=>{
      const grad=g.createLinearGradient(0,0,128,0);grad.addColorStop(0,'transparent');
      grad.addColorStop(.5,'#88daff');grad.addColorStop(1,'transparent');
      g.fillStyle=grad;g.fillRect(0,0,128,256);
      g.globalCompositeOperation='destination-in';
      const v=g.createLinearGradient(0,0,0,256);
      v.addColorStop(0,'transparent');v.addColorStop(.35,'white');v.addColorStop(1,'transparent');
      g.fillStyle=v;g.fillRect(0,0,128,256);
    });
    const ray=new THREE.MeshBasicMaterial({map:shaftTex,side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.16});
    for(let i=0;i<13;i++){
      const s=prop(pool,new THREE.PlaneGeometry(.14+rnd()*1.6,10),ray,-3+rnd()*6,3.8,1.7+rnd()*4.5);
      s.rotation.set(0,-.7,.46);
    }
    const water=S.water=new THREE.ShaderMaterial({
      uniforms:{time:{value:0},reveal:{value:0}},transparent:true,depthWrite:false,
      vertexShader:`varying vec3 v;
       void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
      fragmentShader:`varying vec3 v;uniform float time,reveal;
       void main(){
        vec2 p=v.xz-vec2(.015,.737); float r=length(p);
        float w=sin(31.*r-3.*time+sin(p.y*27.+time))*exp(-r*1.2);
        float wave=.017*sin(37.*p.y+sin(p.x*9.+time))+w*.08+.02*sin(4.*p.y+time);
        float sheen=pow(1.-abs(normalize(cameraPosition-v).y),3.);
        float beam=exp(-abs(p.x+wave*5.)*2.);
        vec3 color=mix(vec3(.012,.082,.13),vec3(.035,.205,.225),beam*.75+wave);
        color+=vec3(.19,.28,.46)*sheen+beam*vec3(.25,.46,.6)*smoothstep(.023,.102,wave+.013*sin(p.y*85.+time));
        color+=vec3(.9,.63,.22)*exp(-r*3.)*(1.-reveal)*(.54+.41*w);
        float haze=smoothstep(1.1,8.,r);
        float breakUp=.09*sin(20.*r+time)+.04*cos(25.*v.x);
        color*=1.-.54*haze;
        color+=vec3(.03,.12,.17)*smoothstep(.82,1.,sin(9.*atan(p.x,p.y)+breakUp))*haze;
        color+=vec3(.045,.14,.145)*smoothstep(.46,.93,sin(8.*r+1.9*breakUp-time))*exp(-r*.92);
        gl_FragColor=vec4(color,.52+.44*smoothstep(.04,.96,r));
       }`});
    prop(pool,new THREE.PlaneGeometry(80,80),water,0,.013,0).rotation.x=-Math.PI/2;
    prop(pool,new THREE.PlaneGeometry(80,80),stone,0,-.28,0).rotation.x=-Math.PI/2;
    S.glow=new THREE.PointLight(0xffc362,.9,2.4,2);scene.add(S.glow);
    S.glow.position.set(.1,.39,.82);
    S.ember.position.set(-1,2.5,-2.2);S.ember.color.setHex(0x68c5ff);S.ember.intensity=.94;
    S.rift.position.set(-3,9,5);S.rift.color.setHex(0x95d6ff);S.rift.intensity=.82;
    S.riftV.color.setHex(0x7a75ef);S.riftV.intensity=.35;
    scene.fog.color.setHex(0x102846);scene.fog.density=.071;
    if(sky.game){sky.U.uRiftDir.value.set(-.24,.35,1).normalize();sky.U.uRiftScale.value=1.35;}
    L.root.position.set(.207,.13,.174);L.root.rotation.y=-.14;
    H.root.position.set(-1.12,.123,-.74);H.root.rotation.y=.42;
    H.play('Idle_Loop',{speed:.59}); L.play('Idle_Loop',{freeze:true,at:.12});L.mixer.update(0);
    S.idle={};for(const key in L.bones)S.idle[key]=L.bones[key].quaternion.clone();
    const ink=new THREE.MeshBasicMaterial({map:runeTexture('IF I FORGET AGAIN…',false),transparent:true,depthWrite:false});
    const letters=prop(blade,new THREE.PlaneGeometry(.30,.031),ink,0,.016,.31);
    letters.rotation.set(-Math.PI/2,0,Math.PI/2);S.ink=ink;
    // Gold embroidery over four folded layers, revealed only after the vault.
    const stack=new THREE.Group();vault.add(stack);stack.rotation.y=-.1;
    const slab=new THREE.BoxGeometry(1,1,1);
    const flashFloor=S.flashFloor=prop(scene,new THREE.PlaneGeometry(4,4),moss,0,.14,.87);
    flashFloor.rotation.x=-Math.PI/2;
    const relic=new THREE.MeshBasicMaterial({color:0xcc9649});
    for(const r of [1.01,1.04,1.22,1.55]){
      prop(flashFloor,new THREE.RingGeometry(r,r+.007,80),relic,-.32,.29,.005);
    }
    const candles=new THREE.Group();vault.add(candles);
    const wax=new THREE.MeshStandardMaterial({color:0x9a6949,roughness:.78});
    const flame=new THREE.MeshBasicMaterial({color:0xffdd8c});
    const halo=new THREE.SpriteMaterial({map:softDot(),color:0xff8120,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.69});
    const candle=new THREE.CylinderGeometry(.042,.046,1,14);
    const tip=new THREE.SphereGeometry(.02,8,7);
    for(let i=0;i<21;i++){
      const h=.07+.33*rnd(),x=(i%2?-1:1)*(.74+.27*rnd()),z=rnd()*.95-.56;
      prop(candles,candle,wax,x,.46+h*.5,z).scale.y=h;
      prop(candles,tip,flame,x,.51+h,z).scale.y=2.7;
      const light=new THREE.Sprite(halo);light.position.set(x,.53+h,z);light.scale.set(.32,.31,1);candles.add(light);
    }
    const fabricEdge=prop(vault,slab,ring,0,.391,.08);
    fabricEdge.scale.set(2.212,.01,1.25);
    prop(vault,slab,stone,0,.29,.08).scale.set(2.28,.08,1.33);
    prop(vault,slab,stone,0,.16,.08).scale.set(2.2,.6,1.24);
    const cloth=new THREE.MeshStandardMaterial({color:0x06191f,roughness:.97});
    for(let i=0;i<4;i++){
      const bias=(i%2-.5)*.052;
      const fold=prop(stack,new THREE.CylinderGeometry(.035,.035,1.27,18),cloth,bias,.5+i*.07,.3+.016*Math.sin(2*i));
      fold.rotation.z=Math.PI/2;
      prop(stack,slab,cloth,bias,.5+i*.07,0).scale.set(1.26,.069,.648);
    }
    const label=runeTexture((S.heroName||'Aster').slice(0,22).toUpperCase(),true);
    const fabric=new THREE.MeshStandardMaterial({map:label,emissiveMap:label,emissive:0xddae75,emissiveIntensity:.44});
    const top=prop(stack,new THREE.PlaneGeometry(1.27,.648,80,12),fabric,0,.754,0);
    top.rotation.x=-Math.PI/2;
    const pos=top.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,.004*Math.sin(pos.getX(i)*30)+.003*Math.cos(pos.getX(i)*41+pos.getY(i)*4));
    top.geometry.computeVertexNormals();
    for(let i=0;i<13;i++){
      const a=2*Math.PI*i/13;
      prop(vault,new THREE.CylinderGeometry(.23,.3,5,12),stone,3*Math.cos(a),2,3*Math.sin(a));
    }
    const sparks=new Float32Array(370*3);
    for(let i=0;i<sparks.length;i+=3){sparks[i]=rnd()*10-5;sparks[i+1]=rnd()*3;sparks[i+2]=rnd()*9-3;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(sparks,3));
    S.fireflies=new THREE.Points(g,new THREE.PointsMaterial({map:softDot(),size:.064,color:gold,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(S.fireflies);
  }

  function direct(S,t,dt,noRender){
    const {champ:H,lyra:L,blade:B,glint:G}=S;
    const vault=t>=46,flash=t>=28.6&&t<30.3;
    S.pool.visible=!vault&&!flash;S.vault.visible=vault;S.flashFloor.visible=flash;
    S.rift.intensity=vault?.14:flash?.64:.82; S.ember.intensity=vault?.07:.94;
    S.sky.mesh.visible=!vault;S.ash.pts.visible=!vault;
    S.scene.background=vault?dark:null;
    S.sky.U.uTime.value=t;
    S.water.uniforms.time.value=t;
    // Lyra reaches the pommel before the lift. The other glove comes
    // underneath the flat once it clears the lip of the pool.
    const reach=smooth(7.35,10.58,t),close=smooth(10.52,11.38,t);
    const k=smooth(11.42,17.28,t),lean=reach*(1-k);
    S.water.uniforms.reveal.value=k;
    H.root.visible=L.root.visible=!vault&&!flash;
    if(S.heroNeck)H.bones.neck_01.quaternion.copy(S.heroNeck);
    H.mixer.update(dt);
    for(const n in S.idle)L.bones[n].quaternion.copy(S.idle[n]);
    const read=smooth(17.52,20.6,t)*(1-smooth(26.9,28.5,t));
    const flinch=smooth(30.3,31.14,t)*(1-smooth(31.22,33.68,t));
    const answer=smooth(38.42,42.04,t);
    applyKneel(L,1,{lean:3+65*lean+Math.sin(t*1.83)*.84+5*read-6*flinch,
      head:-9-37*lean+4*read-9*flinch-12*answer,reach:4});
    rotBone(L,'Head',[0,1,0],-23*answer);
    if(!S.heroNeck)S.heroNeck=H.bones.neck_01.quaternion.clone();
    else S.heroNeck.copy(H.bones.neck_01.quaternion);
    rotBone(H,'neck_01',[1,0,0],14-8*answer);
    // Keep the blade flat on the ripple, outside the flared stone lip.
    // Start drawing it towards her only after the guard clears the rim.
    const draw=smooth(8.61,10.62,t);
    const floatY=.063+.077*draw+.004*Math.sin(t*1.63)*(1-close);
    L.root.position.z=.174+.035*lean;
    const height=lerp(floatY,.805,k)+.006*k*Math.sin(t*1.68)+.046*read-.032*flinch-.058*answer;
    B.visible=!vault;
    B.position.set(.173-.052*k,height,lerp(.737-.027*draw,.575,smooth(.15,.94,k))+.015*flinch);
    B.rotation.set(.023*(1-k)+.03*Math.sin(t)*k,-Math.PI/2+.09*Math.sin(t*.46)*k,-.05*k-.085*read+.046*flinch,'YXZ');
    const point=(x,y,z)=>V3(x,y,z).applyQuaternion(B.quaternion).add(B.position);
    const axis=(x,y,z)=>V3(x,y,z).applyQuaternion(B.quaternion);
    const roll=lerp(-1.36,.68,k);
    const hilt=point(0,0,-.054);
    hilt.lerp(V3(.46,.55,.413),1-reach);
    hilt.y+=.045*reach*(1-close);
    palm(L,'l',hilt,axis(Math.cos(roll),Math.sin(roll),0),
      axis(Math.sin(roll),-Math.cos(roll),0),V3(.64,.55,.26),1,.9*(1-close));
    const brace=smooth(12.32,16.28,t);
    const flat=point(.014,-.021,.169);
    // She bears her weight on the stone, releases the edge and turns
    // the free palm up to meet the rising blade.
    const ready=V3(-.119,.454-.271*lean,.497);
    flat.lerp(ready,1-brace);
    const scoop=Math.sin(brace*Math.PI);
    flat.z+=.085*scoop;
    // Let the elbow come forward before turning the forearm palm-up.
    const turn=smooth(14.22,16.55,t),rollIn=Math.sin(turn*Math.PI);
    const along=axis(.51+.42*turn,-.94*(1-turn)-.52*rollIn,.27+.23*rollIn);
    const under=axis(-.27*(1-turn),.87*turn-.26*rollIn,-1+.89*turn-.27*rollIn);
    palm(L,'r',flat,along,under,V3(-.44,.45-.18*scoop,.259-.18*scoop),1,.78+.22*brace);
    // Keep the thumb at the ricasso, clear of the inscription.
    rotBone(L,'thumb_01_r',[0,1,0],22*brace);
    if(flash){B.position.set(-.126,.177,.84);B.rotation.set(0,-1.3,0);}
    S.ink.opacity=smooth(16.9,20,t)*(1-smooth(27.9,28.5,t));
    S.mint.position.set(.18,.81,.35);
    S.mint.intensity=vault?0:.14*(1-smooth(25,28,t)*.88);
    S.glow.position.set(vault?-.16:-.17,vault?1.63:height+.21,vault?.27:B.position.z+.05);
    S.glow.intensity=vault?.68:.28-.126*k+.057*Math.sin(2.5*t)**2;
    G.position.copy(B.position);G.position.y+=.04;
    G.material.opacity=vault?0:.85*(1-k)*(.66+.33*Math.sin(t*2));
    G.scale.setScalar(.18+.09*Math.sin(2*t));
    S.fireflies.rotation.y=t*.025;S.fireflies.position.y=.12*Math.sin(t*.7);
    if(!noRender&&!vault)S.mantle(t+20);
    stepAsh(S.ash,dt,t,.22);
  }
  const dark=new THREE.Color(0x04060d);
  function shots(S){
    const list=[];
    function take(a,b,fov,p,q,l,m=l){
      list.push({a,b,fov,p0:V3(...p),p1:V3(...q),l0:V3(...l),l1:V3(...m),e:'io'});
    }
    take(0,6,49,[1.6,1.12,-5.02],[1.25,1.4,-4.28],[0,1.89,1],[0,1.45,1]);
    take(6,11,31,[-.43,1.37,2.13],[-.32,1.05,1.94],[-.053,.058,.737]);
    take(11,18.8,39,[-1.37,.51,1.65],[-1.04,1.09,1.49],[.09,.234,.56],[.1,.915,.53]);
    take(18.8,28.6,31,[-.201,1.34,1.22],[-.26,1.219,1.013],[-.128,.867,.575]);
    take(28.6,30.3,35,[.43,.64,1.56],[.36,.55,1.46],[-.271,.18,.8]);
    take(30.3,38.2,31,[1.87,1.09,-.07],[1.58,1.15,-.12],[.07,.855,.26]);
    take(38.2,46,39,[-.20,1.23,-3.93],[-.46,1.38,-3.46],[-.32,1.19,-.033]);
    take(46,51.1,40,[.87,1.37,3.2],[.37,1.52,2.18],[0,.72,.07]);
    take(51.1,END,35,[.23,2.005,1.31],[-.085,1.73,1.02],[0,.76,.028]);
    return list;
  }
  function overlay(S,t){
    const u=S.UI;
    const flash=smooth(28.28,28.6,t)*(1-smooth(28.61,29,t));
    u.fade.style.background=flash?'#e7faff':'#000';
    u.fade.style.opacity=Math.max(1-smooth(.18,3.4,t),flash,
      smooth(44.55,46,t)*(1-smooth(46,48.36,t)),smooth(56.7,59.75,t));
    if(t>.5&&t<5.4)return ['MOONWELL GLADE','A memory from an earlier cycle',smooth(.5,1.64,t)*(1-smooth(4.2,5.4,t))];
  }
  C.register('those_before',{END,BASE,MUSIC,LINES,build,shots,direct,mix,overlay,
    chapter:'ch_whisper',badge:'WHISPERWOOD',thumbnail:BASE+'cover.webp',
    stone:true,environment:['real_pine','real_rocks','real_flowers'],name:'Those Before You',
    rewind:t=>smooth(28.3,28.62,t)*(1-smooth(30,30.3,t))});
})();
