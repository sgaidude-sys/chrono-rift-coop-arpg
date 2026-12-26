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
  function mix({ctx,files,src,at,dur}){
    const cue=src(files[MUSIC.file],0,.61);
    if(cue){
      const gain=cue.g.gain;
      // Don't let the swell cover the longer Vanguard response or Lyra's
      // final recognition. Release into the closing chord after each line.
      const replyEnd=39.2+dur[39.2], lastEnd=50.5+dur[50.5];
      for(const [t,g] of [[0,0],[3,.75],[9,.72],[11,.42],[27,.4],[29,.62],[31,.34],[39,.45],[replyEnd,.45],[replyEnd+.72,.98],[47,.46],[50,.18],[lastEnd,.18],[lastEnd+1.35,.53],[59.9,0]])
        gain.linearRampToValueAtTime(g,at(t));
    }
    const water=src(noiseBuffer(ctx,7),0,.052,{loop:true,stopAt:46});
    if(water)water.g.gain.linearRampToValueAtTime(.005,at(45.9));
    src(bellBuffer(ctx,true),22.7,.24,{wet:.54});
    src(clinkBuffer(ctx),28.7,.44,{wet:.7});
    src(bellBuffer(ctx,false),46,.14,{wet:.64});
  }

  // 1 through the passages where a face carries the line.
  const onLyra=t=>smooth(15,15.2,t)*(1-smooth(18.7,18.8,t))+smooth(22.8,22.9,t)*(1-smooth(28.5,28.6,t))+smooth(30.2,30.3,t)*(1-smooth(35.3,35.4,t));
  const onHero=t=>smooth(38.5,38.6,t)*(1-smooth(42.9,43,t));
  // Highlight roll-off, vignette, halation and softer shadows, as in The Last Time.
  const look=t=>{const near=onLyra(t)+onHero(t);return t>=46?[1,.34,1,.8]:[1,.22+.12*near,.8,.75];};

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
    // Cut-out needles instead of blended ones: half the cost, and focus blur reads their depth.
    tree.traverse(o=>{if(o.isMesh){o.material=o.material.clone();Object.assign(o.material,{transparent:false,depthWrite:true,alphaTest:.42,side:THREE.FrontSide});}});
    const stamp=(obj,x,y,z,h,w=1)=>{
      const clone=obj.clone(),box=new THREE.Box3().setFromObject(clone),center=box.getCenter(V3());
      const k=h/Math.max(.01,box.max.y-box.min.y);
      clone.scale.multiplyScalar(k);clone.scale.x*=w;clone.scale.z*=w;
      clone.position.set(x-center.x*k*w,y-box.min.y*k,z-center.z*k*w);pool.add(clone);
      return clone;
    };
    // The shared photographed stone: wet and mossy here, dry in the vault.
    const M=C.masonry;S.disp=S.disp||[];S.clock={value:0};S.gleam={value:0};
    const stone=M.stoneMat(S,maps.slate,0x4a5a58),paving=M.stoneMat(S,maps.slate,0x46535a,{blocks:1}),
      dry=M.stoneMat(S,maps.slate,0x5c463a,{dry:1,clean:1}),ashlar=M.stoneMat(S,maps.slate,0x47362f,{dry:1,clean:1,blocks:1});
    // Worn block: a cube with soft, uneven arrises.
    const block=new THREE.BoxGeometry(1,1,1,7,7,7);{
      const a=block.attributes.position;
      for(let i=0;i<a.count;i++){
        const v=V3().fromBufferAttribute(a,i).multiplyScalar(2),k=Math.pow(Math.pow(Math.abs(v.x),13)+Math.pow(Math.abs(v.y),13)+Math.pow(Math.abs(v.z),13),-1/13);
        v.multiplyScalar(.5*k*(1+.012*Math.sin(v.x*7+v.y*3)+.010*Math.sin(v.z*9-v.y*5)));a.setXYZ(i,v.x,v.y,v.z);
      }
      block.computeVertexNormals();
    }
    const K=M.kit(pool),VK=M.kit(vault);
    const moss=new THREE.MeshStandardMaterial({map:maps.slate,normalMap:maps.normal,normalScale:new THREE.Vector2(.21,.21),color:0x0a161a,roughness:.81});
    const ring=new THREE.MeshStandardMaterial({color:0xae995d,roughness:.43,metalness:.47,emissive:0x201400});
    maps.slate.repeat.set(4,4);maps.normal?.repeat.set(4,4);
    const ledge=new THREE.CylinderGeometry(1,1.1,1,48);
    prop(pool,ledge,stone,0,-.21,-1.52).scale.set(2.6,.64,2.02);
    prop(pool,ledge,paving,0,.086,-1.52).scale.set(2.36,.074,1.83);
    for(let i=0;i<34;i++){                                    // the kerb: separate stones, each settled its own way
      const a=(i+.5)/34*Math.PI*2,j=Math.sin(i*7.3);
      K.put(block,stone,2.44*Math.sin(a),.03+.008*j,-1.52+1.86*Math.cos(a),.43,.19,.27,.012*j,Math.atan2(Math.sin(a)*1.86,Math.cos(a)*2.44)+.03*j,.02*Math.sin(i*3.1));
    }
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
    const shaft=new THREE.CylinderGeometry(.33,.42,1,64,6);{
      const a=shaft.attributes.position;
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),z=a.getZ(i),n=Math.atan2(x,z),k=1-.055*Math.pow(Math.abs(Math.sin(n*8)),.7);
        a.setXYZ(i,x*k,a.getY(i),z*k);
      }
      shaft.computeVertexNormals();
    }
    for(const side of [-1,1])for(let j=0;j<6;j++){
      const broken=(j+(side>0?1:0))%3===1,h=broken?1.35+.5*rnd():2.75+.35*Math.cos(j*2.5);
      const x=side*(2.35+j*.52),z=3.1+j*1.9,a=.3*Math.sin(j*5+side);
      K.put(block,stone,x,.06,z,1.12,.34,1.12,0,a,0);
      K.put(block,stone,x,.30,z,.96,.17,.96,0,a+.05,0);
      K.put(shaft,stone,x,.36+h/2,z,1,h,1,0,a,0);
      if(broken){K.put(block,stone,x+.03,.40+h,z,.60,.22,.56,.16,a,.22);K.put(shaft,stone,x+side*.95,.10,z-.5,.9,1.5,.9,1.5,a+side,.2);}
      else {
        K.put(block,stone,x,.42+h,z,.86,.15,.86,0,a,0);K.put(block,stone,x,.58+h,z,1.08,.20,1.08,0,a+.03,0);
        const aureole=prop(pool,new THREE.TorusGeometry(.36,.013,5,36),ring,x,h+.18,z);aureole.rotation.x=Math.PI/2;
      }
    }
    // The moon gate: a broken ring of stone that holds the moon it was built for.
    for(let i=0;i<30;i++){
      const a=(i+.5)/30*Math.PI*2,gone=a>.42&&a<.98;           // the stones that fell out
      if(gone)continue;
      const R=3.35,j=Math.sin(i*5.7);
      K.put(block,stone,-.35+R*Math.sin(a),2.35+R*Math.cos(a),8.4,.69,.62+.05*j,.78,0,.03*j,-a+.015*j);
    }
    for(const [x,z,w,q] of [[1.5,6.9,.62,.5],[2.05,7.5,.7,1.3],[.75,7.3,.5,2.2]])K.put(block,stone,x,.10,z,w,.46,.55,.25,q,.18);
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
    // Wet grass round the kerb, sedge and reeds along the banks.
    const tuft=(blades,h,spread,wide)=>{
      const p=[],n=[],u=[],ix=[];
      for(let b=0;b<blades;b++){
        const a=b*2.4,l=h*(.55+.45*Math.abs(Math.sin(b*3.7))),ox=spread*.4*Math.sin(a)*(b/blades),oz=spread*.4*Math.cos(a)*(b/blades),q=p.length/3;
        for(let k=0;k<=4;k++){
          const v=k/4,bend=spread*v*v*(.4+.6*Math.abs(Math.cos(b*1.9))),w=wide*(1-Math.pow(v,1.6))+.0008;
          for(const d of [-1,1]){
            p.push(ox+Math.sin(a)*bend+Math.cos(a)*w*d,l*v*(1-.16*v),oz+Math.cos(a)*bend-Math.sin(a)*w*d);
            n.push(Math.sin(a)*.45,.82,Math.cos(a)*.45);u.push(b/blades,v);
          }
          if(k<4){const e=q+k*2;ix.push(e,e+1,e+2,e+1,e+3,e+2);}
        }
      }
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setIndex(ix);return g;
    };
    const blade_=color=>{
      const m=new THREE.MeshStandardMaterial({color,roughness:.55,side:THREE.DoubleSide});m.defines={...m.defines,USE_UV:''};
      m.onBeforeCompile=q=>{
        q.uniforms.clock=S.clock;
        q.vertexShader='uniform float clock;\n'+q.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          #ifdef USE_INSTANCING
            float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z*1.1;
            transformed.x+=uv.y*uv.y*position.y*(.09*sin(clock*1.1+ph)+.04*sin(clock*2.7+ph*2.+uv.x*6.));
          #endif`);
        q.fragmentShader=q.fragmentShader.replace('#include <map_fragment>','diffuseColor.rgb*=mix(.18,1.25,vUv.y)*(.72+.5*fract(vUv.x*7.3));');
      };
      return m;
    };
    silhouette(tuft(16,.30,.20,.0055),phone?46:84,blade_(0x3f6a45),(o,i)=>{
      const a=i*2.39996,k=.97+.16*rnd();let x=2.44*Math.sin(a)*k,z=-1.52+1.86*Math.cos(a)*k;
      if(z>-.5&&Math.abs(x)<1.55)o.scale.setScalar(.0001);else o.scale.setScalar(.55+.75*rnd());
      o.position.set(x,.05,z);o.rotation.set(0,a*3,0);
    });
    silhouette(tuft(18,1.25,.34,.010),phone?46:90,blade_(0x2c5550),(o,i)=>{
      const a=i*2.39996+.3*rnd(),r=4.5+rnd()*1.9;
      o.position.set(r*Math.sin(a),-.1,r*Math.cos(a));o.rotation.set(0,a*5,0);
      const open=Math.abs(Math.sin(a))<.42&&Math.cos(a)>0||Math.cos(a)<-.55&&Math.abs(Math.sin(a))<.6;
      o.scale.setScalar(open?.0001:.5+.6*rnd());
    });
    // Banks: rounded, mossy, lost in the dark at the foot of the trees.
    const bank=new THREE.IcosahedronGeometry(1,3),bp=bank.attributes.position;
    for(let i=0;i<bp.count;i++){
      const v=V3().fromBufferAttribute(bp,i),n=1+.10*Math.sin(v.x*4.1+v.y*2.3)+.08*Math.sin(v.z*5.3-v.x*2.7)+.04*Math.sin(v.y*11+v.z*9);
      bp.setXYZ(i,v.x*n,v.y*n,v.z*n);
    }
    bank.computeVertexNormals();
    const hill=new THREE.MeshStandardMaterial({color:0x060d0e,roughness:1});
    silhouette(bank,phone?60:96,hill,(o,i)=>{
      const a=i*2.39996,r=6.6+rnd()*4;
      o.position.set(r*Math.sin(a),-.42,r*Math.cos(a));
      o.rotation.set(.09*rnd(),a,.15*rnd());
      o.scale.set(1.3+rnd()*1.2,.55+.6*rnd(),1.5+rnd()*1.4);
    });
    // The forest: painted conifers in receding rings. Each ring is paler, so
    // the glade has depth in every direction the camera turns.
    let seed=71;const pr=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const pine=()=>canvasTex(256,512,g=>{
      g.strokeStyle=g.fillStyle='#fff';g.lineCap='round';
      g.beginPath();g.moveTo(125,6);g.lineTo(131,6);g.lineTo(136,512);g.lineTo(120,512);g.fill();
      for(let y=14;y<492;y+=4+pr()*5){
        const u=y/500,w=(8+104*Math.pow(u,.86))*(.62+.5*pr());
        if(pr()<.07)continue;
        for(const d of [-1,1]){
          const len=w*(.7+.35*pr()),drop=len*(.20+.22*u)+4;
          g.lineWidth=2.2+u*2.4;g.beginPath();g.moveTo(128,y);
          g.quadraticCurveTo(128+d*len*.55,y+drop*.25,128+d*len,y+drop);g.stroke();
          g.lineWidth=1.2+u*.7;
          for(let q=.2;q<1;q+=.09){
            const x=128+d*len*q,b=y+drop*q*q*.9,h=5+13*u*(1.1-q)+4*pr();
            g.beginPath();g.moveTo(x,b);g.lineTo(x+d*(2+4*pr()),b+h);g.stroke();
          }
        }
      }
    });
    const card=new THREE.PlaneGeometry(1,1);card.translate(0,.5,0);
    const trees=[pine(),pine(),pine()];
    for(const [r0,spread,count,h0,tint] of [[7.4,1.5,phone?40:60,4.6,0x03090e],[10.4,2,phone?44:66,6.4,0x0a1c27],[14.5,3,phone?36:54,9,0x173644]]){
      trees.forEach((map,k)=>{
        const leaf=new THREE.MeshBasicMaterial({map,color:tint,alphaTest:.42,side:THREE.DoubleSide,fog:false});
        silhouette(card,Math.round(count/3),leaf,(o,i)=>{
          const a=(i*3+k)/count*Math.PI*2+.09*pr(),r=r0+spread*pr(),h=h0*(.62+.62*pr());
          o.position.set(r*Math.sin(a),-.5,r*Math.cos(a));o.rotation.set(0,a+Math.PI,0);
          o.scale.set(h*.52*(pr()<.5?-1:1),h,1);
        });
      });
    }
    // Low mist lying on the water between the banks.
    const haze=canvasTex(256,128,g=>{
      for(let i=0;i<26;i++){
        const x=40+176*pr(),y=44+40*pr(),r=16+26*pr(),c=g.createRadialGradient(x,y,0,x,y,r);
        c.addColorStop(0,'rgba(255,255,255,.16)');c.addColorStop(1,'rgba(255,255,255,0)');
        g.fillStyle=c;g.fillRect(0,0,256,128);
      }
    });
    S.mist=[];
    for(let i=0;i<(phone?10:20);i++){
      const m=new THREE.Sprite(new THREE.SpriteMaterial({map:haze,color:0x6fa9c4,transparent:true,depthWrite:false,opacity:.30,fog:false}));
      const a=i*2.39996,r=4.7+(i%5)*1.25;
      m.userData={a,r,y:.35+.3*pr()};m.scale.set(4.6+2*pr(),1.3+.8*pr(),1);
      pool.add(m);S.mist.push(m);
    }
    // The moon the well is named for, low over the far causeway.
    const moonTex=canvasTex(256,256,g=>{
      const c=g.createRadialGradient(128,128,20,128,128,128);
      c.addColorStop(0,'rgba(190,226,255,.50)');c.addColorStop(.30,'rgba(130,190,240,.20)');c.addColorStop(1,'rgba(90,150,220,0)');
      g.fillStyle=c;g.fillRect(0,0,256,256);
      g.save();g.beginPath();g.arc(128,128,30,0,7);g.clip();
      g.fillStyle='#eef6ff';g.fillRect(90,90,80,80);
      for(let i=0;i<16;i++){g.fillStyle='rgba(120,150,190,'+(.10+.14*pr())+')';g.beginPath();g.arc(100+56*pr(),100+56*pr(),2+8*pr(),0,7);g.fill();}
      g.restore();
    });
    const moon=new THREE.Sprite(new THREE.SpriteMaterial({map:moonTex,transparent:true,depthWrite:false,fog:false,color:0xffffff}));
    moon.position.set(-2.9,6.9,17);moon.scale.set(9,9,1);pool.add(moon);
    const shaftTex=canvasTex(128,256,g=>{
      const grad=g.createLinearGradient(0,0,128,0);grad.addColorStop(0,'transparent');
      grad.addColorStop(.5,'#88daff');grad.addColorStop(1,'transparent');
      g.fillStyle=grad;g.fillRect(0,0,128,256);
      g.globalCompositeOperation='destination-in';
      const v=g.createLinearGradient(0,0,0,256);
      v.addColorStop(0,'transparent');v.addColorStop(.35,'white');v.addColorStop(1,'transparent');
      g.fillStyle=v;g.fillRect(0,0,128,256);
    });
    const ray=new THREE.MeshBasicMaterial({map:shaftTex,side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.11});
    for(let i=0;i<13;i++){
      const s=prop(pool,new THREE.PlaneGeometry(.14+rnd()*1.6,10),ray,-3+rnd()*6,3.8,1.7+rnd()*4.5);
      s.rotation.set(0,-.7,.46);
    }
    const water=S.water=new THREE.ShaderMaterial({
      uniforms:{time:{value:0},reveal:{value:0}},transparent:true,depthWrite:false,
      vertexShader:`varying vec3 v;
       void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
      fragmentShader:`varying vec3 v;uniform float time,reveal;
       float h(vec2 p){p=fract(p*vec2(127.31,311.7));p+=dot(p,p+34.53);return fract(p.x*p.y);}
       float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
       float surf(vec2 p){
        float r=length(p-vec2(.015,.737));
        float s=n(p*2.3+vec2(time*.10,-time*.16))*.55+n(p*5.7+vec2(-time*.21,time*.13))*.26+n(p*14.+time*.3)*.09;
        return s*.05+.0065*sin(34.*r-3.*time)*exp(-r*1.5);
       }
       void main(){
        vec2 p=v.xz;float r=length(p-vec2(.015,.737)),d=distance(cameraPosition,v);
        float e=.012+.004*d,a=surf(p);
        vec3 N=normalize(vec3((a-surf(p+vec2(e,0.)))/e,1.,(a-surf(p+vec2(0.,e)))/e));
        vec3 V=normalize(cameraPosition-v),R=reflect(-V,N);
        float F=.03+.97*pow(1.-max(dot(N,V),0.),4.);
        // What it mirrors: black firs, a pale band of mist, then night.
        float up=clamp(R.y,0.,1.);
        vec3 sky=mix(vec3(.050,.150,.205),vec3(.018,.050,.105),smoothstep(.06,.62,up));
        float fir=.20+.13*n(vec2(atan(R.x,R.z)*9.,1.))+.07*n(vec2(atan(R.x,R.z)*31.,4.));
        sky=mix(vec3(.006,.021,.030),sky,smoothstep(fir-.05,fir+.05,up));
        vec3 M=normalize(vec3(-.155,.36,.92));
        float m=max(dot(R,M),0.);
        sky+=vec3(.62,.80,1.)*(pow(m,26.)*.34+pow(m,420.)*3.2);
        vec3 deep=mix(vec3(.006,.044,.056),vec3(.016,.085,.088),exp(-r*.55));
        vec3 c=mix(deep,sky,clamp(F*1.25,0.,1.));
        c+=vec3(.95,.64,.24)*exp(-r*3.4)*(1.-reveal)*(.20+7.*max(N.x*V.x+N.z*V.z,0.));     // the blade's gold on the ripples
        c=mix(c,vec3(.055,.150,.195),smoothstep(3.5,9.5,d)*.55);
        gl_FragColor=vec4(c,.80+.18*smoothstep(.04,.96,r));
       }`});
    prop(pool,new THREE.PlaneGeometry(80,80),water,0,.013,0).rotation.x=-Math.PI/2;
    prop(pool,new THREE.PlaneGeometry(80,80),stone,0,-.28,0).rotation.x=-Math.PI/2;
    S.glow=new THREE.PointLight(0xffc362,.9,2.4,2);scene.add(S.glow);
    S.glow.position.set(.1,.39,.82);
    // A soft key from the lens side for the faces; zero elsewhere, never added mid-film.
    S.eyeLight=new THREE.PointLight(0xffdcba,0,3.4,2);scene.add(S.eyeLight);
    S.ember.position.set(-1,2.5,-2.2);S.ember.color.setHex(0x68c5ff);S.ember.intensity=.94;
    S.rift.position.set(-3,9,5);S.rift.color.setHex(0x95d6ff);S.rift.intensity=.82;
    S.riftV.color.setHex(0x7a75ef);S.riftV.intensity=.35;
    scene.fog.color.setHex(0x102846);scene.fog.density=.071;
    if(sky.game){sky.U.uRiftDir.value.set(-.24,.35,1).normalize();sky.U.uRiftScale.value=1.35;sky.U.uMoonDir?.value.set(-4.25,5.6,21.6).normalize();   // the sky's own moon sits behind the glade's
}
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
    const flashFloor=S.flashFloor=prop(scene,new THREE.PlaneGeometry(4,4),ashlar,0,.14,.87);
    flashFloor.rotation.x=-Math.PI/2;
    const relic=new THREE.MeshBasicMaterial({color:0xcc9649});
    for(const r of [1.01,1.04,1.22,1.55]){
      prop(flashFloor,new THREE.RingGeometry(r,r+.007,80),relic,-.32,.29,.005);
    }
    const candles=new THREE.Group();vault.add(candles);
    // Wax lights up from the flame down.
    const waxLit=canvasTex(8,128,g=>{const c=g.createLinearGradient(0,0,0,128);c.addColorStop(0,'#ffb060');c.addColorStop(.22,'#a8501c');c.addColorStop(.7,'#200a03');c.addColorStop(1,'#080201');g.fillStyle=c;g.fillRect(0,0,8,128);});
    const wax=new THREE.MeshStandardMaterial({color:0x94684c,roughness:.5,emissive:0xffffff,emissiveMap:waxLit,emissiveIntensity:.85});
    const flame=new THREE.MeshBasicMaterial({color:0xffdd8c});
    const halo=new THREE.SpriteMaterial({map:softDot(),color:0xff8120,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.33});
    const candle=new THREE.CylinderGeometry(.042,.046,1,14);
    const tip=new THREE.SphereGeometry(.02,8,7);
    for(let i=0;i<21;i++){
      const h=.07+.33*rnd(),x=(i%2?-1:1)*(.74+.27*rnd()),z=rnd()*.95-.56;
      prop(candles,candle,wax,x,.46+h*.5,z).scale.y=h;
      prop(candles,tip,flame,x,.51+h,z).scale.y=2.7;
      const light=new THREE.Sprite(halo);light.position.set(x,.53+h,z);light.scale.set(.32,.31,1);candles.add(light);
    }
    for(let i=0;i<(phone?8:16);i++){                          // and on the sills of the niches
      const h=.08+.18*rnd(),x=-2.55+1.7*(i%4)+(rnd()-.5)*.8,z=-3.22-.2*rnd();
      prop(candles,candle,wax,x,.68+h*.5,z).scale.y=h;prop(candles,tip,flame,x,.73+h,z).scale.y=2.7;
      const light=new THREE.Sprite(halo);light.position.set(x,.75+h,z);light.scale.set(.5,.48,1);candles.add(light);
    }
    // More candles on the floor behind: other vigils, out of focus.
    for(let i=0;i<(phone?12:22);i++){
      const h=.10+.25*rnd(),x=(i%2?-1:1)*(.35+2.4*rnd()),z=-1.7-.9*rnd();
      prop(candles,candle,wax,x,h*.5,z).scale.y=h;prop(candles,tip,flame,x,h+.05,z).scale.y=2.7;
      const light=new THREE.Sprite(halo);light.position.set(x,h+.07,z);light.scale.set(.42,.40,1);candles.add(light);
    }
    prop(vault,new THREE.PlaneGeometry(12,12),ashlar,0,-.01,0).rotation.x=-Math.PI/2;
    VK.put(block,dry,0,.29,.08,2.32,.10,1.37);VK.put(block,dry,0,.16,.08,2.22,.606,1.26);VK.put(block,dry,0,.03,.08,2.62,.14,1.66);
    const weave=canvasTex(128,128,g=>{                         // woven wool, over and under
      for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){const v=((x+y)/4%2?120:190)+40*rnd()|0;g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(x,y,4,4);}
    });weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(9,5);weave.encoding=THREE.LinearEncoding;
    const cloth=new THREE.MeshStandardMaterial({color:0x0b2a2f,roughness:.95,bumpMap:weave,bumpScale:.0016});
    for(let i=0;i<4;i++){
      const bias=(i%2-.5)*.052;
      const fold=prop(stack,new THREE.CylinderGeometry(.035,.035,1.27,18),cloth,bias,.5+i*.07,.3+.016*Math.sin(2*i));
      fold.rotation.z=Math.PI/2;
      prop(stack,block,cloth,bias,.5+i*.07,0).scale.set(1.26,.069,.648);
    }
    const label=runeTexture((S.heroName||'Aster').slice(0,22).toUpperCase(),true);
    const fabric=new THREE.MeshStandardMaterial({map:label,emissiveMap:label,emissive:0xddae75,emissiveIntensity:.30,roughness:.82,bumpMap:label,bumpScale:.003});
    const top=prop(stack,new THREE.PlaneGeometry(1.27,.648,80,12),fabric,0,.754,0);
    top.rotation.x=-Math.PI/2;
    const pos=top.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,.004*Math.sin(pos.getX(i)*30)+.003*Math.cos(pos.getX(i)*41+pos.getY(i)*4));
    top.geometry.computeVertexNormals();
    // The vault wall: piers, round arches, and a niche behind each.
    prop(vault,new THREE.PlaneGeometry(14,7),ashlar,0,3,-3.7);
    for(const side of [-1,1]){const w=prop(vault,new THREE.PlaneGeometry(9,7),ashlar,side*3.9,3,0);w.rotation.y=-side*Math.PI/2;}
    for(let i=-2;i<=2;i++){
      const x=i*1.7;
      for(let k=0;k<4;k++)VK.put(block,dry,x+.01*Math.sin(k*5+i),.24+k*.44,-3.0,.50-.02*(k%2),.43,.60,0,.02*Math.sin(k*3+i*2),0);
      VK.put(block,dry,x,1.90,-3.0,.66,.15,.72);
      if(i<2)for(let k=0;k<9;k++){
        const a=(k+.5)/9*Math.PI;
        VK.put(block,dry,x+.85-Math.cos(a)*.74,1.98+Math.sin(a)*.74,-3.0,.36,.285,.58,0,0,Math.PI-a);
      }
      if(i<2)VK.put(block,dry,x+.85,.62,-3.35,1.24,.12,.62);
    }
    K.done(new Set([block,shaft]));VK.done(new Set([block]));
    const sparks=new Float32Array(370*3);
    for(let i=0;i<sparks.length;i+=3){sparks[i]=rnd()*10-5;sparks[i+1]=rnd()*3;sparks[i+2]=rnd()*9-3;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(sparks,3));
    S.fireflies=new THREE.Points(g,new THREE.PointsMaterial({map:softDot(),size:.064,color:gold,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(S.fireflies);
  }

  const lift=t=>t>=11&&t<15.2?24:t>=15.2&&t<18.8?34:t>=22.9&&t<28.6?42:t>=30.3&&t<35.4?54:t>=35.4&&t<38.6?34:0;
  function direct(S,t,dt,noRender){
    const {champ:H,lyra:L,blade:B,glint:G}=S;
    const vault=t>=46,flash=t>=28.6&&t<30.3;
    S.pool.visible=!vault&&!flash;S.vault.visible=vault;S.flashFloor.visible=flash;
    S.rift.intensity=vault?.14:flash?.64:.82; S.ember.intensity=vault?.07:.94;
    S.sky.mesh.visible=!vault;S.ash.pts.visible=!vault;
    S.scene.background=vault?dark:null;
    S.sky.U.uTime.value=t;
    S.t=t;S.water.uniforms.time.value=S.clock.value=t;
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
    const facing=smooth(13.6,16.2,t)*(1-smooth(36.4,38.4,t));
    applyKneel(L,1,{lean:3+65*lean+Math.sin(t*1.83)*.84+5*read-6*flinch,
      head:-9-37*lean+4*read-9*flinch-12*answer-8*facing,reach:4});
    rotBone(L,'Head',[0,1,0],-23*answer);
    // Her eyes come up from the steel when the lens is on her face.
    const up=lift(t);
    if(up){rotBone(L,'neck_01',[1,0,0],-up*.4);rotBone(L,'Head',[1,0,0],-up*.6);L.root.updateMatrixWorld(true);}
    if(!S.heroNeck)S.heroNeck=H.bones.neck_01.quaternion.clone();
    else S.heroNeck.copy(H.bones.neck_01.quaternion);
    rotBone(H,'neck_01',[1,0,0],14-13*answer);
    // Keep the blade flat on the ripple, outside the flared stone lip.
    // Start drawing it towards her only after the guard clears the rim.
    const draw=smooth(8.61,10.62,t);
    const floatY=.063+.077*draw+.004*Math.sin(t*1.63)*(1-close);
    L.root.position.z=.174+.035*lean;
    const height=lerp(floatY,.805,k)+.006*k*Math.sin(t*1.68)+.046*read-.032*flinch-.058*answer;
    B.visible=!vault;
    B.position.set(.173-.052*k,height,lerp(.737-.027*draw,.575,smooth(.15,.94,k))+.015*flinch);
    // One hand has the whole weight at first, so the point hangs back. It levels
    // only when the other palm comes up underneath, and both give a little.
    const sag=smooth(11.7,13.1,t)*(1-smooth(15.5,16.55,t)),load=smooth(16.1,16.5,t)*(1-smooth(16.55,17.3,t));
    B.position.y-=.011*load;
    B.rotation.set(.023*(1-k)+.03*Math.sin(t)*k+.085*sag-.018*load,-Math.PI/2+.09*Math.sin(t*.46)*k,-.05*k-.085*read+.046*flinch,'YXZ');
    const point=(x,y,z)=>V3(x,y,z).applyQuaternion(B.quaternion).add(B.position);
    const axis=(x,y,z)=>V3(x,y,z).applyQuaternion(B.quaternion);
    const roll=lerp(-1.36,.68,k);
    const hilt=point(0,0,-.054);
    hilt.lerp(V3(.46,.55,.413),1-reach);
    hilt.y+=.045*reach*(1-close);
    palm(L,'l',hilt,axis(Math.cos(roll),Math.sin(roll),0),
      axis(Math.sin(roll),-Math.cos(roll),0),V3(.64,.55,.26),1,.9*(1-close));
    // The free hand never crosses the steel. It leaves the stone on her side of
    // the blade, turns palm-up while it is clear, slides in under the flat with
    // the fingers leading, and only then rises to take the weight.
    const turn=smooth(12.5,14.5,t),slide=smooth(14.35,15.75,t),take=smooth(15.35,16.5,t);
    const rest=V3(-.119,.454-.271*lean,.497);
    const clear=V3(-.075,B.position.y-.115,B.position.z-.185);
    const flat=rest.lerp(clear,turn);
    const under=point(.016,lerp(-.085,-.0305,take),.169);
    flat.lerp(under,slide);
    const along=V3(-.27,-.94,.51).lerp(V3(-.20,-.16,.95),turn).lerp(axis(.93,-.10+.21*take,.27),slide);
    const palmUp=V3(1,0,-.27).lerp(V3(.12,.99,.10),turn).lerp(axis(-.11*take,.87,-.11),slide);
    palm(L,'r',flat,along,palmUp,V3(-.44,.45-.10*Math.sin(turn*Math.PI)*(1-slide),.259-.10*Math.sin(slide*Math.PI)),1,.78+.22*turn);
    // Palm open under the flat, the thumb resting along the near edge.
    rotBone(L,'thumb_01_r',[1,0,0],-28*slide);
    rotBone(L,'thumb_01_r',[0,1,0],-30*slide*(1-smooth(16.3,17.1,t)));
    if(flash){B.position.set(-.126,.177,.84);B.rotation.set(0,-1.3,0);}
    S.ink.opacity=smooth(16.9,20,t)*(1-smooth(27.9,28.5,t));
    S.mint.position.set(.18,.81,.35);
    S.mint.intensity=vault?0:.14*(1-smooth(25,28,t)*.88);
    S.glow.position.set(vault?-.16:-.17,vault?1.63:height+.21,vault?.27:B.position.z+.05);
    S.glow.distance=vault?7:2.4;
    S.glow.intensity=vault?1.15+.07*Math.sin(t*7.3)*Math.sin(t*3.1):.28-.126*k+.057*Math.sin(2.5*t)**2;
    G.position.copy(B.position);G.position.y+=.04;
    G.material.opacity=vault?0:.85*(1-k)*(.66+.33*Math.sin(t*2));
    G.scale.setScalar(.18+.09*Math.sin(2*t));
    const near=onLyra(t),hero=onHero(t),eye=S.eyeLight;
    // Placed from the head, never from the lens, so nothing jumps on a cut.
    if(hero)eye.position.copy(H.headPos(V3())).add(V3(.46,.10,.66));
    else eye.position.copy(L.headPos(V3())).add(V3(.34,.02,.62));
    eye.color.setHex(hero?0xf2e6dc:0xffd9b4);
    eye.intensity=((t<29?1.9:1.35)*near+({berserker:.95,ranger:.72}[S.cls]||.60)*hero+(t>=11&&t<15.2||t>=35.4&&t<38.6?1.25:0))*(S.camera.aspect<1?.7:1);
    for(const m of S.mist){
      const {a,r,y}=m.userData,q=a+.035*Math.sin(t*.11+a*3);
      m.position.set(r*Math.sin(q),y+.05*Math.sin(t*.4+a),r*Math.cos(q));
    }
    S.fireflies.rotation.y=t*.025;S.fireflies.position.y=.12*Math.sin(t*.7);
    if(!noRender&&!vault)S.mantle(t+20);
    stepAsh(S.ash,dt,t,.22);
  }
  const dark=new THREE.Color(0x04060d);
  function shots(S){
    const list=[];
    function take(a,b,fov,p,q,l,m=l){
      const v=x=>typeof x==='function'?x:V3(...x);
      list.push({a,b,fov,p0:v(p),p1:v(q),l0:v(l),l1:v(m),e:'io'});
    }
    take(0,6,49,[1.6,1.12,-5.02],[1.25,1.4,-4.28],[0,1.89,1],[0,1.45,1]);
    take(6,11,31,[-.43,1.37,2.13],[-.32,1.05,1.94],[-.053,.058,.737]);
    // Measured once per shot from the bones of her face, then held still while she acts.
    const face=(x,y,z)=>{let p=null,at=-9;return ()=>{
      if(!p||S.t<at||S.t-at>.5){
        const q=S.lyra.bones.Head.getWorldQuaternion(new THREE.Quaternion()),f=V3(0,0,1).applyQuaternion(q),h=S.lyra.headPos(V3());
        const right=V3(0,1,0).cross(f).normalize(),top=V3().crossVectors(f,right);
        p=h.addScaledVector(right,x).addScaledVector(top,y).addScaledVector(f,z);
      }
      at=S.t;return p;};};
    // Every line now belongs to a face. Offsets ride on the head bones, so all
    // four heroines keep the same framing whatever their height.
    const at=(who,x,y,z,k=0)=>()=>S[who].headPos(V3()).add(V3(x,y+(S.camera.aspect<1?k:0),z));
    take(11,15.2,30,[-.74,.44,2.25],[-.56,.74,2.05],[.20,.24,.55],[.15,.76,.45]);
    // The handwriting: from the waterline, the champion watching over her shoulder.
    take(15.2,18.8,35,face(.30,.0,1.12),face(.22,.0,1.0),face(-.05,-.04,0),face(-.04,-.02,0));
    take(18.8,22.9,31,[-.215,1.32,1.19],[-.26,1.219,1.013],[-.128,.867,.575]);
    // The warning: the blade's light on her face as she reads.
    list[list.length-1].portraitBlade=true;
    take(22.9,28.6,33,face(-.16,.0,1.0),face(-.09,.0,.84),face(.01,-.01,0),face(.0,.01,0));
    take(28.6,30.3,35,[.43,.64,1.56],[.36,.55,1.46],[-.271,.18,.8]);
    take(30.3,35.4,33,face(-.16,.0,.98),face(-.10,.0,.84),face(.02,.02,0),face(.01,.025,0));
    take(35.4,38.6,36,[.62,.98,3.05],[.42,1.08,2.85],[-.42,1.06,0],[-.46,1.16,0]);
    // The promise.
    take(38.6,43,33,at('champ',.34,-.16,.92),at('champ',.26,-.12,.74),at('champ',.02,-.04,0),at('champ',.01,-.015,0));
    take(43,46,41,[-.20,1.23,-3.93],[-.36,1.36,-3.60],[-.32,1.29,-.033],[-.32,1.36,-.033]);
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
    chapter:'ch_whisper',badge:'WHISPERWOOD',thumbnail:BASE+'cover.webp',look,
    stone:true,environment:['real_pine','real_rocks','real_flowers'],name:'Those Before You',
    rewind:t=>smooth(28.3,28.62,t)*(1-smooth(30,30.3,t))});
})();
