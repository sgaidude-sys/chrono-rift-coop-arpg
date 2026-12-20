// The Last Time — fourth anchor, recalled in the Fairy Ring.
(function () {
  'use strict';
  const player=window.CR_CINE;
  if(!player)return;
  const {makeActor,V3,clamp,smooth,ease,lerp,phone,canvasTex,rnd,softDot,ashFlake,stepAsh,makeMotes,rel,bellBuffer,noiseBuffer,clinkBuffer,thudBuffer,rotBone,applyKneel,support,palm,RIFT_BASE}=player.tools;
  const BASE = 'assets/cine/pilot/';
  const END = 77.9;
  const LINES = [
    { t: 28.0, key: 'win', hero: true, text: 'Did we… win?' },
    { t: 31.2, key: 'cp_lyra_won', text: 'We did. We won… Rest now. I’ve got you.' },
    { t: 40.0, key: 'forget', hero: true, text: 'You’ll forget me… again.' },
    { t: 50.0, key: 'cp_lyra_promise', text: 'No. Not this time. I’ll remember you… I promise.' },
    { t: 62.4, key: 'cp_lyra_name', text: 'Your name… your name was… it was…' },
    { t: 72.0, key: 'cp_lyra_who', text: '…Who are you?' }
  ];
  const MUSIC = { file: 'score_main.mp3', at: 3.0, gain: 0.62, fadeFrom: 65.0, fadeTo: 70.0 };
  const STRIKES = [[5.2, .6], [13.4, .7], [33.8, 1], [34.0, .6], [41.2, .7]];
  // The floor and the broken clock behind the throne share the same chapter ring.
  function chapterRing() {
    return canvasTex(1024,1024,g=>{
      g.translate(512,512);
      g.strokeStyle='#d7a965'; g.fillStyle='#d7a965';
      for(const r of [103,108,142,300,310,316,364,368,433,442,478,484]){
        g.lineWidth=r===310||r===442?5:1.8;
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
      }
      for(let i=0;i<120;i++){
        g.rotate(Math.PI/60);
        g.fillRect(-1.2,444,2.4,i%5===0?31:11);
        if(i%10!==0)continue;
        g.beginPath();
        for(const [x,y] of [[0,95],[-18,187],[0,290],[18,187],[0,95],[0,287]])g.lineTo(x,y);
        g.stroke();
        g.beginPath();g.moveTo(0,316);g.bezierCurveTo(-60,377,-101,283,-160,277);g.stroke();
        g.font='32px Georgia,serif';g.textAlign='center';
        g.fillText(['XII','XI','X','IX','VIII','VII','VI','V','IV','III','II','I'][i/10],0,411);
      }
      // Worn inlay. Mask scuffs and whole lengths with one offline canvas pass.
      g.globalCompositeOperation='destination-out';
      for(let i=0;i<5400;i++){
        g.fillStyle='rgba(0,0,0,'+(.12+rnd()*.74)+')';
        g.fillRect(rnd()*1000-500,rnd()*1000-500,2+rnd()*9,1+rnd()*3);
      }
    });
  }

  function makeHall(scene,disp,maps,face) {
    const {slate,normal,wall}=maps;
    const floorMat=new THREE.MeshStandardMaterial({map:slate,normalMap:normal,
      color:0x22253e,roughness:.80,metalness:.04,normalScale:new THREE.Vector2(.36,.36)});
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(42,60),floorMat);
    floor.rotation.x=-Math.PI/2;floor.position.z=-6;floor.receiveShadow=true;scene.add(floor);
    const dial=new THREE.Mesh(new THREE.PlaneGeometry(7.6,7.6),new THREE.MeshStandardMaterial({
      map:face,color:0xe7b168,metalness:.45,roughness:.57,transparent:true,opacity:.76,depthWrite:false}));
    dial.rotation.x=-Math.PI/2;dial.position.set(0,.003,-.6);dial.receiveShadow=true;scene.add(dial);
    const stone=new THREE.MeshStandardMaterial({map:wall,color:0x47465e,roughness:.79});
    const iron=new THREE.MeshStandardMaterial({color:0x28243b,roughness:.55,metalness:.45});
    const gold=new THREE.MeshStandardMaterial({color:0xc18c48,roughness:.39,metalness:.64});
    const skyline=new THREE.MeshBasicMaterial({color:0x080c1a});
    const lit=new THREE.MeshBasicMaterial({color:0xa13108,fog:false});
    const sets=new Map();
    const q=new THREE.Object3D();
    function part(shape,mat,x,y,z,w,h,d,rz=0,ry=0,rx=0) {
      let batch=sets.get(mat);if(!batch)sets.set(mat,batch=new Map());
      let transforms=batch.get(shape);if(!transforms)batch.set(shape,transforms=[]);
      q.position.set(x,y,z);q.rotation.set(rx,ry,rz,'YXZ');q.scale.set(w,h,d);q.updateMatrix();
      transforms.push(q.matrix.clone());
    }
    const box=new THREE.BoxGeometry(), shaft=new THREE.CylinderGeometry(.90,1,1,12),
      taper=new THREE.CylinderGeometry(.03,1,1,8),rim=new THREE.CylinderGeometry(1,1,1,16),
      chunk=new THREE.DodecahedronGeometry(1,0);
    // Two pointed vault ribs spring from each pier. Missing bays expose the skyline.
    const arc=new THREE.CubicBezierCurve3(V3(0,0,0),V3(0,2.1,0),V3(1.1,3.5,0),V3(3.5,5,0));
    const arch=new THREE.TubeGeometry(arc,14,.31,7);
    const t=new THREE.TorusGeometry(4.7,.16,8,72,Math.PI*1.64);
    const clothTex=canvasTex(256,512,g=>{
      const grad=g.createLinearGradient(0,0,245,0);
      ['#260e1b','#8a2330','#4b1123','#741d30','#240e1f'].forEach((c,i)=>grad.addColorStop(i/4,c));
      g.fillStyle=grad;g.fillRect(0,0,256,512);g.strokeStyle='#c38a47';g.lineWidth=4;
      g.strokeRect(12,-10,232,506);
      g.drawImage(face.image,24,90,208,208);
      g.beginPath();g.moveTo(128,53);g.lineTo(147,198);g.lineTo(128,434);g.lineTo(109,198);g.closePath();g.stroke();
      g.globalCompositeOperation='destination-out';
      for(let i=0;i<50;i++){
        const x=rnd()*256;g.beginPath();g.moveTo(x-8,512);g.lineTo(x+3,480-rnd()*rnd()*140);g.lineTo(x+13,512);g.fill();
      }
    });
    const textile=new THREE.MeshStandardMaterial({map:clothTex,side:THREE.DoubleSide,alphaTest:.55,roughness:1});
    const breeze={value:0};
    textile.onBeforeCompile=s=>{
      s.uniforms.filmTime=breeze;
      s.vertexShader='uniform float filmTime;\n'+s.vertexShader.replace('#include <begin_vertex>',
        'vec3 transformed=position; transformed.z += (1.-uv.y)*(.21*sin(uv.x*12.+uv.y*4.+filmTime*1.5)+.26*sin(filmTime+uv.y*6.+instanceMatrix[3].z));');
    };
    const cloth=new THREE.PlaneGeometry(1,1,18,20);
    const halo=canvasTex(128,128,g=>{
      const d=g.createRadialGradient(64,64,0,64,64,64);
      d.addColorStop(0,'rgba(255,243,178,.95)');d.addColorStop(.14,'rgba(255,152,55,.45)');
      d.addColorStop(.45,'rgba(255,96,13,.09)');d.addColorStop(1,'rgba(230,60,10,0)');
      g.fillStyle=d;g.fillRect(0,0,128,128);
    });
    const lamp=new THREE.SpriteMaterial({color:0xff6717,map:halo,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const flare=(x,y,z,s)=>{
      const a=new THREE.Sprite(lamp);a.position.set(x,y,z);a.scale.set(s,s,1);scene.add(a);
    };
    // A low, wind-bent flame core surrounded by the bloom at the lip of
    // each bowl. All the fire shares one shader and one instanced draw.
    const flame=new THREE.ShaderMaterial({
      uniforms:{clock:breeze},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`varying vec2 v;varying float phase;
        void main(){
          v=uv;
          vec4 centre=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          phase=instanceMatrix[3].z+instanceMatrix[3].x;
          centre.xy+=position.xy*vec2(1.21,1.45);
          gl_Position=projectionMatrix*centre;
        }`,
      fragmentShader:`varying vec2 v;varying float phase;uniform float clock;
        void main(){
          float t=clock*3.4+phase,x=v.x*2.-1.,y=v.y;
          float u=x-.17*y*sin(5.*y-t)-.08*sin(12.*y+2.*t);
          float f=.59-.52*abs(u)+.15*sin(16.*u-1.6*t+3.*y)+.11*sin(24.*u+t)+.087*sin(47.*u+6.*t+9.*y)+.044*sin(92.*u-5.*t);
          float fire=(1.-smoothstep(f-.32,f+.095,y))*(1.-smoothstep(.58,.94,abs(u)));
          vec3 hot=mix(vec3(1.,.15,.016),vec3(1.,.87,.41),fire*fire);
          gl_FragColor=vec4(hot,fire*smoothstep(.01,.08,y));
        }`
    });
    const wick=new THREE.PlaneGeometry();
    for(const sign of [-1,1]){
      const x=sign*6.5;
      for(let i=0;i<=6;i++){
        const z=12-7*i;
        const broken=(sign<0&&i===3)||(sign>0&&i===1);
        const h=broken?2.7:8.5;
        part(shaft,stone,x,h*.5,z,.89,h,.89);
        for(const dx of [-.42,.42]){
          part(shaft,iron,x-sign*.61,h*.5,z+dx,.18,h,.18);
          part(shaft,gold,x-sign*.79,h*.5,z+dx,.032,h,.032);
        }
        for(const [y,r,H,m] of [[.23,1.35,.46,iron],[.6,1.11,.29,stone],[.79,1.06,.07,gold],[1,1,.29,iron],
          [h-.6,1,.12,gold],[h-.28,1.17,.45,iron],[h,1.15,.12,gold]])part(rim,m,x,y,z,r,H,r);
        if(!broken){
          for(const side of [-1,1]){
            part(arch,stone,x,h,z,1,1,1,0,side*Math.PI/2);
            part(arch,gold,x-sign*.27,h,z,.99,.95,.2,0,side*Math.PI/2);
          }
          part(taper,iron,x,h+2,z,1.1,4,1.1);
          part(cloth,textile,x-sign*1.6,5.45,z,1.36,5.1,1,0,sign*.25);
          part(box,gold,x-sign*1.55,8.03,z,1.9,.07,.08);
        }else{
          for(let j=0;j<6;j++)part(chunk,stone,x+rnd()-.5,h,z+rnd()-.5,.45,.18+rnd()*.8,.5,rnd());
        }
        // Pools of furnace light reach the damp stone from the edges of the nave.
        const bx=x-sign*1.7,bz=z+1.3;
        part(shaft,iron,bx,.6,bz,.22,1.2,.22);
        part(shaft,gold,bx,1.18,bz,.58,.15,.58);
        part(taper,iron,bx,1,bz,.62,.54,.62,Math.PI);
        part(wick,flame,bx,1.88,bz,1,1,1);
        flare(bx,1.45,bz,5.7);
        const pool=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshBasicMaterial({
          map:halo,color:0xff7332,transparent:true,opacity:.26,blending:THREE.AdditiveBlending,depthWrite:false}));
        pool.position.set(bx,.006,bz);pool.rotation.x=-Math.PI/2;scene.add(pool);
      }
    }
    for(let j=0;j<6;j++)part(box,stone,0,.16+j*.29,-21.8,11-j,.30,7-j*.8);
    part(box,iron,0,2,-21.6,2.5,1.1,1.9);
    for(let j=-4;j<=4;j++){
      const h=3.7-Math.abs(j)*.48+(j===1?-1.2:0);
      part(box,iron,j*.29,2+h*.5,-22.25,.28,h,.52,-.035*j);
      part(taper,gold,j*.33,2+h,-22.25,.19,.98,.19);
    }
    for(let j=0;j<3;j++)part(t,j===1?iron:gold,0,5.55,-23.5,1+j*.112,1+j*.112,1,.08+j*.42,.1*j);
    for(let j=0;j<60;j++){
      if(j>36&&j<43)continue;
      const a=j*Math.PI/30;
      part(box,gold,5.35*Math.sin(a),5.55+5.35*Math.cos(a),-23.5,.095,j%5?.48:1.3,.19,-a);
    }
    for(let i=0;i<100;i++){
      const a=i*2.4, r=31+rnd()*22,x=Math.sin(a)*r,z=Math.cos(a)*r;
      const h=(.17+Math.pow(rnd(),3)*8)*(Math.abs(x)<11?.36:1);
      part(box,skyline,x,h/2-3,z,2.1,h+6,2.1);
      part(box,skyline,x,h,z,2.3,.4,2.3);
      part(taper,skyline,x,h+1.3,z,.91,3,.91);
      part(taper,skyline,x+.9,h+.6,z+.9,.24,2.5,.24);
      part(taper,skyline,x-.9,h+.6,z-.9,.24,2.5,.24);
      if(i%2===0)for(let j=0;j<3;j++)part(box,lit,x-1.53*Math.sin(a),h-1-j*1.1,z-1.53*Math.cos(a),.15,.54,.15);
      part(box,skyline,x,h-.55,z,2.55,.26,2.55);
      part(box,skyline,x,h*.5-1,z,4,h,3);
    }
    for(let i=0;i<(phone?155:330);i++){
      const x=(i%2?1:-1)*(2.25+rnd()*6),z=rnd()*31-19,r=.04+Math.pow(rnd(),3)*.58;
      if(Math.hypot(x-3,z+11)<3)continue;
      part(i%3?chunk:box,i%4?stone:iron,x,r*.19,z,r*1.4,r*.53,r*.88,rnd()-.5,rnd()*5);
    }
    // The far gallery catches the last light. Break the tower silhouettes
    // with a continuous parapet and individual slit windows.
    for(let i=0;i<42;i++){
      const a=i*2*Math.PI/42,x=15*Math.sin(a),z=15*Math.cos(a);
      if(z<-11&&Math.abs(x)<6)continue;
      const h=1.3+1.4*rnd(),r=-a;
      part(box,stone,x,.31,z,2.38,.68,1,0,a);
      part(box,iron,x,.76,z,2.38,.23,1.1,0,a);
      part(shaft,stone,x,h*.5,z,.37,h,.37);
      part(taper,iron,x,h+.6,z,.36,1.55,.36);
      for(let j=0;j<3;j++){
        if(Math.sin(37*i+9*j)>.32)continue;
        const b=a+.06*j;
        part(box,lit,14.5*Math.sin(b),.36,14.5*Math.cos(b),.038,.38,.08,0,b);
      }
    }
    // A short curtain of light below each shattered arch, with a soft base
    // so it dissolves into the floor instead of showing a clipped plane.
    const hazeTex=canvasTex(128,128,(g)=>{
      const gr=g.createRadialGradient(64,64,1,64,64,63);
      gr.addColorStop(0,'white');gr.addColorStop(.56,'rgba(255,255,255,.38)');gr.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=gr;g.fillRect(0,0,128,128);
    });
    const haze=new THREE.SpriteMaterial({map:hazeTex,depthWrite:false,transparent:true,
      blending:THREE.AdditiveBlending,opacity:.20,color:0x5979cc});
    const dust=new THREE.SpriteMaterial({map:hazeTex,depthWrite:false,transparent:true,
      blending:THREE.AdditiveBlending,opacity:.23,color:0xff7032});
    for(const sign of [-1,1]){
      for(const z of [-17,-10,-3,4,11]){
        const m=new THREE.Sprite(haze);
        m.position.set(sign*9,2.3,z);m.scale.set(13,6,1);scene.add(m);
      }
      const m=new THREE.Sprite(dust);
      m.position.set(sign*2.85,3.2,-19.7);m.scale.set(10,15,1);scene.add(m);
    }
    // Static masonry, entablatures and fallen stone share one draw per material and shape.
    sets.forEach((batch,mat)=>batch.forEach((list,geo)=>{
      const mesh=new THREE.InstancedMesh(geo,mat,list.length);
      list.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.receiveShadow=mat===stone||mat===iron;
      scene.add(mesh);
    }));
    return {breeze,lamp};
  }

  // Lyra's hands and the empty space between them carry the dialogue.
  function buildShots(S) {
    const shots=[];
    function take(a,b,fov,p0,p1,l0,l1){
      const at=p=>typeof p==='function'?p:V3(...p);
      shots.push({a,b,p0:at(p0),p1:at(p1),l0:at(l0),l1:at(l1||l0),fov});
    }
    const follow=(x,y,z)=>()=>S.champ.root.position.clone().add(V3(x,y,z));
    const back=(x,y,z)=>()=>S.blade.position.clone().add(V3(x,y,z));
    take(0,3.65,48,[.3,1.7,6.9],[.12,1.36,5.9],[0,5.7,-16],[0,4.45,-15]);
    take(3.65,7.3,41,[4.5,.95,-12.35],[4.1,.82,-11.81],[1.23,.69,-8.57],[1.16,.77,-8]);
    take(7.3,11.2,38,follow(2.8,.7,-.64),follow(2.72,.76,-.89),follow(0,.91,.05),follow(0,.86,.23));
    take(11.2,14.45,49,[.12,.31,5.17],[-.1,.32,4.75],[0,2.45,-4],[0,1.82,-3.5]);
    take(14.45,18.6,42,[3.98,.81,1.69],[3.31,.65,.99],[0,1,-.28],[0,.57,-.7]);
    take(18.6,21.7,36,[-1.71,.40,-.35],[-1.50,.42,-.55],[.16,.501,-.97],[.15,.55,-1]);
    take(21.7,26,34,back(.46,.64,.41),back(.394,.49,.327),back(.135,.008,-.121),back(.113,.01,-.09));
    take(26,33,33,[-1.24,.827,-2.45],[-.89,.797,-2.26],[.097,.57,-1.02],[.108,.576,-1.04]);
    take(33,36.6,47,[-.36,.22,2.2],[-.43,.18,2.69],[.18,.896,-1.2],[.08,1.07,-1.3]);
    take(36.6,43.9,34,[-.89,1.053,.159],[-.681,.863,-.1],[.117,.559,-.926],[.095,.555,-.926]);
    take(43.9,48.3,33,[-.562,.989,-.132],[-.537,.863,-.277],[.14,.47,-.907],[.12,.46,-.854]);
    take(48.3,57.8,32,[-1.225,.614,-1.4],[-.958,.589,-1.243],[.126,.617,-1.012],[.117,.619,-1.009]);
    take(57.8,61,47,[.05,.35,1.95],[.06,.25,2.46],[.02,1.08,-1.38],[.08,1.37,-1.1]);
    shots.push({a:61,b:68.6,orbit:true,fov:40});
    take(68.6,73.85,35,[.045,.845,-2.7],[.22,.782,-3.22],[.136,.655,-1.08],[.17,.675,-1.1]);
    take(73.85,END,42,[.94,.53,1.4],[1.62,.73,3.6],[.18,.55,-.92],[.11,.81,-.8]);
    shots.find(s=>s.a===21.7).portraitBlade=true;
    return shots;
  }

  function mix({ctx,files,src,at,from,comp,verb,sources}){
    // wind bed: band-limited noise that swells in the rewind and drops away for the last silence
    const wind = src(noiseBuffer(ctx, 8), 0, 0, { loop: true, wet: .2, stopAt: END });
    if (wind) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      wind.s.disconnect(); wind.s.connect(lp); lp.connect(wind.g);
      const G = wind.g.gain;
      G.setValueAtTime(0, at(0)); G.linearRampToValueAtTime(.16, at(2.5)); G.setValueAtTime(.16, at(58));
      G.linearRampToValueAtTime(.34, at(66)); G.linearRampToValueAtTime(.025, at(70.5)); G.setValueAtTime(.025, at(75)); G.linearRampToValueAtTime(0, at(78));
      lp.frequency.setValueAtTime(520, at(58)); lp.frequency.linearRampToValueAtTime(1500, at(66)); lp.frequency.linearRampToValueAtTime(380, at(70.5));
    }
    src(bellBuffer(ctx, false), .6, .55, { wet: .9 });
    src(bellBuffer(ctx, true), 54.2, .5, { wet: .9 });            // the bell, reversed, rolls into the rewind
    // Reuse one stone impact for uneven steps and a second, quieter
    // cadence for Lyra closing the distance. Leave the promise unscored
    // by effects apart from the reversed bell.
    const step=thudBuffer(ctx);
    [3.73,4.69,5.45,6.52,7.19,9.96,10.84,11.94,12.82,13.96,14.81,15.38].forEach((t,i)=>{
      const hit=src(step,t,i%2?.09:.135,{wet:.48});
      if(hit)hit.s.playbackRate.value=i%2?1.8:1.52;
    });
    for(let i=0;i<13;i++){
      const hit=src(step,12.6+i*.348,.018+.007*i,{wet:.5});
      if(hit)hit.s.playbackRate.value=2.11+.13*(i%2);
    }
    const thunder=src(step,34.23,.31,{wet:1.32});
    if(thunder)thunder.s.playbackRate.value=.61;
    src(step,17.05,.36,{wet:.52});
    src(step,18.35,.18,{wet:.42});
    src(thudBuffer(ctx), 7.74, .42, { wet: .4 });
    src(clinkBuffer(ctx), 7.82, .18, { wet: .65 });
    src(thudBuffer(ctx), 16.83, .83, { wet: .38 });
    src(clinkBuffer(ctx), 16.25, .55, { wet: .6 });
    src(clinkBuffer(ctx), 16.62, .22, { wet: .6 });
    // the score
    const mus = src(files[MUSIC.file], MUSIC.at, MUSIC.gain, { wet: .08 });
    if (mus) {
      const G = mus.g.gain;
      G.setValueAtTime(MUSIC.gain, at(Math.max(MUSIC.at, from)));
      G.setValueAtTime(MUSIC.gain, at(24.4)); G.linearRampToValueAtTime(MUSIC.gain * .62, at(27.5));                // make room under the first words
      G.linearRampToValueAtTime(MUSIC.gain * .62, at(43));
      G.linearRampToValueAtTime(MUSIC.gain * .90, at(48));
      G.linearRampToValueAtTime(MUSIC.gain * .64, at(50));
      G.linearRampToValueAtTime(MUSIC.gain * 1.07, at(57.9));
      G.linearRampToValueAtTime(MUSIC.gain * .65, at(62));
      G.setValueAtTime(MUSIC.gain*.65, at(MUSIC.fadeFrom)); G.linearRampToValueAtTime(0.0001, at(MUSIC.fadeTo));
    }
    // white-out: a single held high note
    const tone = (f, g, a, b) => {
      if (b < from) return;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const gg = ctx.createGain(); gg.gain.setValueAtTime(0, at(Math.max(a, from))); gg.gain.linearRampToValueAtTime(g, at(a + 2.2)); gg.gain.setValueAtTime(g, at(b - 2.5)); gg.gain.linearRampToValueAtTime(0, at(b));
      o.connect(gg); gg.connect(comp); const w = ctx.createGain(); w.gain.value = .8; gg.connect(w); w.connect(verb);
      sources.push(o); o.start(at(Math.max(a, from))); o.stop(at(b + .1));
    };
    tone(1174.7, .035, 74.6, 77.8); tone(587.3, .03, 74.6, 77.8);
  }
  // Same sword, dimensions and knuckle axes as giantKnightSword in
  // mmo_giants.js. This instance belongs to the film and is disposed with it.
  function knightSword(S,actor,asset,fallen=false){
    const old=actor.model.getObjectByName('Scythe');
    if(old)old.visible=false;
    const hand=actor.bones.mixamorigRightHand;
    if(!asset||!hand)return;
    const blade=asset.scene,holder=new THREE.Group();
    holder.name='crKnightSword';
    const bounds=new THREE.Box3().setFromObject(blade);
    const k=.6/Math.max(.001,bounds.max.y-bounds.min.y);
    blade.traverse(o=>{
      if(!o.isMesh)return;
      o.castShadow=true;
      for(const m of [].concat(o.material)){
        m.color.setHex(0xc9cbe0);
        m.emissive.setHex(0x6a35c4);
        m.emissiveIntensity=fallen?.13:.6;
        m.roughness=.35;m.metalness=.3;
      }
    });
    holder.add(blade);
    blade.scale.setScalar(k);
    blade.position.set(0,-.5*k,0);
    if(fallen){
      // Rest the rigid guard flat beside the spent gauntlet. The guard
      // is thicker than the steel, so the tip stays above the tiles.
      const scale=hand.getWorldScale(V3()).x;
      holder.scale.setScalar(scale);
      holder.rotation.set(-Math.PI/2,.72,0,'YXZ');
      holder.position.set(1.044,.005+bounds.max.z*k*scale,-10.766);
      S.scene.add(holder);
    }else{
      const finger=n=>actor.bones['mixamorigRightHand'+n+'1'].position;
      const x=finger('Middle').clone().normalize();
      const y=finger('Index').clone().sub(finger('Pinky'));
      y.addScaledVector(x,-x.dot(y)).normalize();
      holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,V3().crossVectors(x,y)));
      holder.position.set(.005,.085,.02);
      hand.add(holder);
    }
    S.knightSword=holder;
  }

  function build(S,{malG,maps,detail,swordG}){
    const {scene,disp,champ,lyra}=S;
    const hall=makeHall(scene,disp,maps,detail);
    const motes = makeMotes(scene, disp, phone ? 160 : 300, 0xd6ffe9);
    const tear = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: 0xd9fff2, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    tear.scale.set(.018, .03, 1); scene.add(tear); disp.push(tear.material, tear.material.map);

    // Malakor, already fallen: what the champion won. He lies behind their path, embers still lifting off him.
    let malakor = null;
    if (malG) {
      malakor = makeActor(malG, malG.animations || [], 2.45);
      const d = malakor.acts.Idle || malakor.acts.Death;
      if (d) { d.reset(); d.play(); d.time = 0; malakor.mixer.update(0); }
      // his Death clip folds him but leaves the hips in the air (the game drops him itself): lay him on his back
      malakor.model.rotation.x = Math.PI / 2; malakor.model.position.y = MAL_LIFT;
      malakor.root.position.set(1.6, 0, -9.0); malakor.root.rotation.y = -2.5;
      malakor.root.updateMatrixWorld(true);
      MAL_POSE.forEach(([n, ax, deg]) => rotBone(malakor, 'mixamorig' + n, ax, deg));
      malakor.model.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.emissive) m.emissiveIntensity = (m.emissiveIntensity || 1) * .12; }); });   // his power is spent
      scene.add(malakor.root); malakor.root.updateMatrixWorld(true);
      knightSword(S,malakor,swordG,true);
      const mc = (malakor.bones.mixamorigSpine1 || malakor.model).getWorldPosition(new THREE.Vector3()); malakor.centre = mc;
      const ml = new THREE.PointLight(0xff6a2a, 0, 4.5, 2); ml.position.set(mc.x, mc.y + .5, mc.z); scene.add(ml); malakor.light = ml;
      const eg = new THREE.BufferGeometry(), n = 46, ep = new Float32Array(n * 3), eo = new Float32Array(n);
      for (let i = 0; i < n; i++) { ep[i * 3] = mc.x + (rnd() - .5) * 1.6; ep[i * 3 + 1] = rnd() * 2; ep[i * 3 + 2] = mc.z + (rnd() - .5) * 1.6; eo[i] = rnd(); }
      eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
      const em = new THREE.PointsMaterial({ map: softDot(), size: .05, color: 0xff8a3c, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending });
      const pts = new THREE.Points(eg, em); pts.frustumCulled = false; scene.add(pts); disp.push(eg, em);
      malakor.embers = { pts, ep, eo, n };
    }
    Object.assign(S,{hall,motes,tear,malakor});
    S.lyraFace = (d, dy) => rel(lyra, d, 0, dy);
    {
      const d = champ.acts.Death01;
      if (d) {
        champ.root.position.set(0, 0, 0); champ.root.rotation.y = 0;
        d.reset(); d.setLoop(THREE.LoopOnce, 1); d.clampWhenFinished = true; d.play(); d.time = d.getClip().duration - .01;
        champ.mixer.update(0); champ.root.updateMatrixWorld(true);
        const head = champ.headPos(V3(0, 0, 0)), pel = (champ.bones.pelvis || champ.head).getWorldPosition(V3(0, 0, 0));
        d.stop(); champ.cur = null;
        const chest = pel.clone().lerp(head, .62).setY(0);
        const axis = head.clone().sub(pel).setY(0).normalize();
        let side = V3(axis.z, 0, -axis.x); if (side.x < 0) side.negate();
        S.lyraStop = chest.clone().addScaledVector(side, .434).addScaledVector(axis,.238);
        S.lyraLook = chest.clone().lerp(head.clone().setY(0), .56);
        S.deathHead = head;
      } else { S.lyraStop = V3(.82, 0, .58); S.lyraLook = V3(0, 0, 0); S.deathHead = V3(0, .2, -.8); }
    }
  }
  // Give the fallen champion's arms a grounded path. Blending an entire
  // death pose directly to a tucked wrist swings the elbows into the air.
  // Wrist clearance in metres at rest, halfway through the lift, and
  // in the hold. Measured against the skinned shoulder and glove in Blender.
  const braceFit={
    vanguard:[.126,.063,.052],ranger:[.135,.067,.043],
    arcanist:[.139,.102,.055],berserker:[.098,.053,.035]
  };
  function cradle(S,t){
    if(t<16.84)return;
    const C=S.champ,L=S.lyra;
    const settle=smooth(16.84,17.55,t);
    const lift=smooth(19.28,21.68,t), release=smooth(73.9,76.48,t);
    const promise=smooth(46,51,t)*(1-smooth(58,64,t));
    const last=smooth(39.2,40.8,t)*(1-smooth(42,43.6,t));
    const breath=(.8*Math.sin(2.2*t)+.9*last)*(1-smooth(41.2,45,t));
    // Settle the hips, then lift the shoulders into the receiving palm.
    // Keep the same pelvis height as the shoreline match cut.
    const body=C.fit.kneel ? .008 : .018;
    C.model.position.y=C.baseY+body+.027*(1-smooth(16.84,17.38,t));
    rotBone(C,'spine_03',[1,0,0],1.5*Math.sin(t*2.04)*lift*(1-smooth(40,44,t)));
    C.root.updateMatrixWorld(true);
    rotBone(C,'spine_01',[1,0,0],lift*(29+promise*4+breath));
    rotBone(C,'spine_02',[1,0,0],lift*12);
    rotBone(C,'spine_01',[0,1,0],-lift*9);
    rotBone(C,'neck_01',[1,0,0],smooth(19.41,21.84,t)*(9-5*smooth(43,46,t)));
    rotBone(C,'Head',[0,1,0],lift*(19+last*9-12*smooth(43,46,t)));
    const h=C.headPos(V3()),neck=C.bones.neck_01.getWorldPosition(V3());
    const shoulder=C.bones.upperarm_l.getWorldPosition(V3());
    // The open hands settle heel first. Let the elbows fall outward,
    // not under the ribcage. The palms stay put as the shoulders rise.
    const slack=.78+.15*(1-lift);
    palm(C,'r',V3(-.358,.053,-.678),V3(-.55,.05,1),V3(.18,.96,.05),V3(-.51,-.11,-1.03),settle,slack);
    palm(C,'l',V3(.338,.05,-.572),V3(.39,.075,1),V3(-.3,.95,.03),V3(.53,-.06,-.9),settle,slack);
    if(t<17.28)return;
    // Slide a palm behind the hairline before asking the neck to rise.
    // The other glove cups the near shoulder instead of crossing the face.
    const cup=smooth(17.54,19.08,t),brace=smooth(17.28,18.84,t);
    const away=smooth(65.7,71.6,t);
    const nape=h.clone().lerp(neck,.29).add(V3(.034,-.049,-.052-.019*lift));
    nape.lerp(V3(.35,.514,-1.31),release);
    // The guard rolls forward as the spine lifts. Approach over its
    // outer edge then ease the fingertips off before withdrawing the arm.
    const cap = C.fit.kneel ? .052 : S.cls === 'ranger' ? .057 : S.cls === 'arcanist' ? .079 : .09;
    const near=shoulder.add(V3(.047,cap-.011,.029));
    near.lerp(V3(.362,.504,-.783),away);
    if(!C.fit.kneel){
      const [down,mid,up]=braceFit[S.cls]||braceFit.vanguard;
      const roll=down+(mid-down)*smooth(19.28,20.54,t)+(up-mid)*smooth(20.54,21.68,t);
      const clearance=(roll+.055*(1-brace)+.029*smooth(65.8,66.84,t))*(1-smooth(.59,1,away));
      near.add(V3(.18,.79,.59).multiplyScalar(clearance));
    }
    palm(L,'r',nape,V3(-.76,-.76,.5),V3(-.31,.43,.88),V3(.577,.42,-1.37),cup,.81-.12*lift);
    palm(L,'l',near,V3(-.76,-.41-.71*away,.52),V3(-.14,-.77+.59*away,-.82),V3(.581,.401,-1.062),brace,.925-.012*lift-.19*away);
  }
  const MAL_LIFT = .547;
  // Malakor fallen on his face (in his own standing frame): head turned aside, one arm flung out ahead, a knee drawn up
  const MAL_POSE = [
    ['Head', [0, 1, 0], 75], ['Neck', [0, 1, 0], 10],
    ['LeftArm', [0, 0, 1], -55], ['LeftArm', [1, 0, 0], -70], ['LeftForeArm', [1, 0, 0], -20],
    ['RightArm', [0, 0, 1], 20], ['RightForeArm', [1, 0, 0], -35],
    ['RightUpLeg', [1, 0, 0], -35], ['RightLeg', [1, 0, 0], 55], ['LeftUpLeg', [0, 0, 1], 6],
    // Blender fit of the fallen knight's gauntlets and raised knee.
    ["LeftArm", [0.46451, -0.88558, 0.0], 4.729],
    ["LeftForeArm", [-0.70672, -0.70749, -0.0], 39.646],
    ["LeftHand", [0.9147, 0.40412, 0.0], 29.547],
    ["RightArm", [-0.99325, -0.11599, -0.0], 23.248],
    ["RightForeArm", [-0.43244, -0.90166, -0.0], 54.097],
    ["RightHand", [-0.78356, -0.6313, 0.0], 0.163],
    ["RightUpLeg", [0.95296, -0.30309, 0.0], 12.01],
    ["RightLeg", [-0.99808, 0.06202, 0.0], 31.44]
  ];
  // the champion's walking speed: limping, a knee gives way at 7.6, heaving, on again, a last lurch
  // A continuous distance curve ties each step to the actual ground covered.
  // Integral of smoothstep, so the pause at the knee buckle has zero velocity.
  function rampDistance(t,start,end){
    const u=clamp((t-start)/(end-start),0,1);
    return (end-start)*u*u*u*(1-.5*u)+Math.max(0,t-end);
  }
  function woundDist(t){
    return rampDistance(t,3,3.6)-rampDistance(t,7.3,7.76)
      +.82*(rampDistance(t,9.35,10.05)-rampDistance(t,15.08,15.5));
  }
  const strideScale=7.6/woundDist(15.5);
  function woundBeat(S,t){
    const C=S.champ;
    if(t>=15.99){C.model.position.y=C.baseY;return;}
    if(!C.clipPose)C.clipPose={};
    for(const n in C.bones){
      if(!C.clipPose[n])C.clipPose[n]=C.bones[n].quaternion.clone();
      else C.clipPose[n].copy(C.bones[n].quaternion);
    }
    C.woundOn=true;
    const w=1-smooth(15.45,15.99,t);
    const step=woundDist(t)*strideScale*Math.PI*2/1.2;
    const buckle=smooth(7.38,7.96,t)*(1-smooth(8.99,9.83,t));
    const strain=buckle*Math.sin((t-7.5)*4.5),lurch=smooth(14.38,15.55,t);
    const drop=.123*buckle+.009*Math.sin(step)*Math.sin(step)*(1-buckle);
    C.model.position.y=C.baseY-drop*w;
    C.root.updateMatrixWorld(true);
    // The right leg folds under her first. Counter-rotate the calf and
    // ankle so the front of the boot doesn't swing through the floor.
    for(const side of ['l','r']){
      const bend=buckle*(side==='r'?36:26);
      rotBone(C,'thigh_'+side,[1,0,0],-bend);
      rotBone(C,'calf_'+side,[1,0,0],bend*1.95);
      rotBone(C,'foot_'+side,[1,0,0],-bend*.92);
    }
    rotBone(C,'spine_01',[1,0,0],w*(11+9*lurch+16*buckle+strain*2));
    rotBone(C,'spine_01',[0,0,1],w*(-7-5*lurch-4*buckle+1.4*Math.sin(step)));
    rotBone(C,'spine_02',[1,0,0],w*(7+2*Math.sin(t*2.9)));
    rotBone(C,'Head',[1,0,0],w*(6+6*buckle+3*lurch));
    const chest=C.bones.spine_02.getWorldPosition(S._v1);
    chest.x+=.016;chest.y-=.097;chest.z+=.142;
    palm(C,'l',chest,V3(-.96,-.21,.05),V3(-.22,-.12,-1),C.root.position.clone().add(V3(.43,.93,.04)),w,.68);
    // Relax the wrist so the blade inclines with each exhausted step.
    rotBone(C,'hand_r',[1,0,0],w*(29+10*buckle+7*Math.cos(step)));
    rotBone(C,'upperarm_r',[1,0,0],10*w);
  }

  // poses: what each actor does when
  function direct(S, t, dt) {
    const C = S.champ, L = S.lyra;
    const distance=woundDist(t)*strideScale;
    if(t<15.5){
      const home=1-smooth(14.61,15.5,t);
      C.root.position.set(.054*Math.sin(distance*5.24)*home,0,distance-7.6);
      C.root.rotation.y=(.064*Math.sin(t*.86)+.114*smooth(14.21,15,t))*home;
      const rest=t<3||(t>7.51&&t<9.35);
      C.play(rest?'Idle_Loop':'Walk_Loop',{speed:.68,fade:.4});
      if(!rest&&C.cur){
        // Synchronize the authored walk to a 1.2 m cycle. Don't rewind
        // the mixer: its cross-fade clock must keep advancing while paused.
        C.cur.timeScale=0;
        C.cur.time=((distance/1.2+.034)%1)*C.cur.getClip().duration;
      }
    }else if(!S._fell){
      S._fell=true;C.root.position.set(0,0,0);C.root.rotation.y=0;
      C.play('Death01',{once:true,speed:.82,fade:.41});
    }

    const from=V3(-2.4,0,-24),stop=S.lyraStop;
    const path=Math.atan2(stop.x-from.x,stop.z-from.z);
    const face=Math.atan2(S.lyraLook.x-stop.x,S.lyraLook.z-stop.z);
    const runDistance=rampDistance(t,8.94,9.49)-rampDistance(t,16.08,16.96);
    const k=clamp(runDistance/(16.52-9.215),0,1);
    L.root.position.lerpVectors(from,stop,k);
    // Approach from the free side of the body, planting the far knee
    // first. Avoid skidding through the head on the last running stride.
    L.root.position.x+=.35*smooth(13.74,15.95,t)*(1-smooth(16,17.16,t));
    // Let the weight transfer lead the descent into the kneel.
    L.root.position.z-=.063*smooth(16.32,16.91,t)*(1-smooth(17.22,18.41,t));
    L.root.rotation.y=lerp(path,face,smooth(16.08,17.62,t));
    L.root.visible=t>6;
    if(t<8.95)L.play('Idle_Loop');
    else if(t<16.47){
      const sprint=t<15.26;
      L.play(sprint?'Sprint_Loop':'Jog_Fwd_Loop',{speed:sprint?.78:.94,fade:.36});
      if(L.cur)L.cur.timeScale=(sprint?.78:.94)*(1-.65*smooth(16.07,16.89,t));
    }else if(!S._knelt){
      S._knelt=true;L.play('Idle_Loop',{at:0,freeze:true,fade:.57});
    }
  }

  // Place props after the mixer, wounded pose and arm IK, so the sword
  // and the signal light track this frame's wrists and head exactly.
  function stageProps(S,t,dt){
    const C=S.champ, L=S.lyra;
    // the blade falls from the champion's hand and skids into the ash
    const hand = C.bones.hand_r;
    if (t < 15.9) {
      S.blade.visible = !!hand;
      if (hand) {                                             // tip scraping the stone behind them
        hand.getWorldPosition(S.blade.position);
        hand.getWorldQuaternion(S.blade.quaternion);
        S.blade.translateX(-.022);
        S.blade.translateY(C.fit.span*.815);
        S.blade.translateZ(.044);
        S.blade.rotateZ(Math.PI*.5);
      }
    } else {
      S.blade.visible = true;
      if (!S._bfP) { S._bfP = S.blade.position.clone(); S._bfR = S.blade.quaternion.clone(); S._landQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,2.35,.013)); }
      const fall=clamp((t-15.9)/.35,0,1),k=1-Math.pow(1-clamp((t-15.9)/.72,0,1),2);
      const land = V3(-.78, .036, 1.05);
      const bounce=.039*Math.sin(clamp((t-16.25)/.23,0,1)*Math.PI);
      S.blade.position.set(lerp(S._bfP.x, land.x, k), lerp(S._bfP.y, land.y, fall*fall)+bounce, lerp(S._bfP.z, land.z, k));
      S.blade.quaternion.copy(S._bfR).slerp(S._landQ,smooth(0,.98,fall));
      S.blade.rotateZ(.32*Math.sin(fall*Math.PI*2)*(1-fall));
    }
    // glint on the blade
    const gl = smooth(22.2, 23.2, t) * (1 - smooth(24.2, 25.6, t));
    S.glint.material.opacity = gl * .88;
    S.glint.position.copy(S.blade.position).add(V3(Math.sin(S.blade.rotation.y)*.067,.036,Math.cos(S.blade.rotation.y)*.067));
    S.glint.material.rotation = t * .25; S.glint.scale.setScalar(.05 + gl * .09);
    // Lyra's signal light dims through the scene and stutters in the rewind
    const lh = L.headPos(S._v2);
    S.mint.position.set(lh.x, lh.y - .45, lh.z);
    let mi = t < 46 ? 1.1 : t < 60 ? lerp(1.1, .8, (t - 46) / 14) : .8;
    if (t > 58 && t < 71) mi *= (Math.sin(t * 31) > .35 ? .25 : 1) * (Math.sin(t * 7.3) > .8 ? .1 : 1);
    if (t > 71) mi = .35;
    S.mint.intensity = mi * .44 * (1 - smooth(75, 77, t));
    S.ember.intensity = .56 + .09 * Math.sin(t * 9) * Math.sin(t * 3.7);
    // A single tear catches the light during the promise.
    const tt = (t - 55.4) / 1.2;
    if (tt > 0 && tt < 1) {
      const f = S.lyraFace(.1, -.06);
      S.tear.position.set(f.x, f.y - tt * tt * .5, f.z);
      S.tear.material.opacity = Math.sin(tt * Math.PI) * .95;
    } else S.tear.material.opacity = 0;
    // the champion dissolves into light after Lyra no longer knows them
    const dis = smooth(73.4, 76.6, t);
    if (dis > 0) {
      if (!S._disMats) {
        S._disMats = [];
        C.model.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.transparent = true; S._disMats.push(m); }); });
      }
      S._disMats.forEach((m) => { m.opacity = 1 - dis; });
    }
    const M = S.motes, mo = Math.max(smooth(73, 74, t) * (1 - smooth(77, 79, t)), 0);
    M.m.opacity = mo * .75;
    if (mo > 0) {
      const base = C.root.position, hp = C.headPos(S._v3);
      for (let i = 0; i < M.count; i++) {
        const s = M.seed, k = i * 4, life = clamp((t - 73 - s[k + 3] * 2.5) / 3.2, 0, 1);
        const px = lerp(base.x, hp.x, s[k]) + (s[k + 1] - .5) * .9;
        const pz = lerp(base.z, hp.z, s[k]) + (s[k + 2] - .5) * .9;
        M.p[i * 3] = px + Math.sin(t * 2 + i) * .1 * life;
        M.p[i * 3 + 1] = .08 + s[k] * .35 + life * life * (2.4 + s[k + 1] * 3);
        M.p[i * 3 + 2] = pz + Math.cos(t * 1.7 + i) * .1 * life;
      }
      M.pts.geometry.attributes.position.needsUpdate = true;
    }
  }

  // Lyra's acting while she kneels: closer for the promise, straightening and lost after she forgets
  function kneelBeat(S, t) {
    const L=S.lyra;
    if(t<17.06){
      L.model.position.y=L.baseY+.086*smooth(16.62,16.88,t)*(1-smooth(16.88,17.14,t));return;
    }
    if(!L.kneelBase){
      L.kneelBase={};for(const n in L.bones)L.kneelBase[n]=L.bones[n].quaternion.clone();
      L.noMixer=true;
    }
    for(const n in L.kneelBase)L.bones[n].quaternion.copy(L.kneelBase[n]);
    const w=smooth(17.06,18.47,t);
    const bow=smooth(17.53,18.96,t)*(1-smooth(19.35,21.86,t));
    const close=smooth(47,51,t)*(1-smooth(60,64,t));
    const lost=smooth(65,72,t);
    const breath=Math.sin(t*1.7)*1.12 + smooth(49.5,50.7,t)*(1-smooth(56.9,58,t))*Math.sin(t*9)*Math.sin(t*2.3)*1.2;
    applyKneel(L,w,{
      lean:18+32*bow+5*close-7*lost+breath,
      head:-12-24*bow-close*6+lost*2,
      reach:-10,tilt:4+lost*8-5*smooth(71,73.8,t)
    });
    // Keep the shins off the floor during the descent, ease into the
    // supporting shoulder, then shift weight back as she draws the hero in.
    L.model.position.y+=.086*(1-smooth(16.88,17.14,t));
    L.model.position.y+=.11*Math.sin(Math.PI*w)*(1-.47*w);
    // The leading toe rolls up before the shin takes the load.
    rotBone(L,'foot_l',[1,0,0],-12*Math.sin(w*Math.PI));
    // Counter the boot roll early, then absorb the landing with the hips.
    const plant=smooth(17.06,17.36,t)*(1-smooth(17.45,17.81,t));
    const weight=smooth(17.70,18,t)*(1-smooth(18.08,18.4,t));
    L.model.position.y+=.043*Math.sin(w*Math.PI)**2-.046*plant+.035*weight;
    L.root.updateMatrixWorld(true);
    rotBone(L,'spine_02',[0,0,1],w*(8+8*bow));
  }
  function update(S,t,dt,noRender){
    direct(S, t, dt);
    if (S.champ.woundOn) { for (const n in S.champ.clipPose) S.champ.bones[n].quaternion.copy(S.champ.clipPose[n]); S.champ.woundOn = false; }
    const C=S.champ;
    if(C.fallenPose)for(const k in C.fallenPose)C.bones[k].quaternion.copy(C.fallenPose[k]);
    C.mixer.update(dt);
    if(t>=16.84){
      if(!C.fallenPose)C.fallenPose={};
      for(const k in C.bones)(C.fallenPose[k]??=new THREE.Quaternion()).copy(C.bones[k].quaternion);
    }
    if(!S.lyra.noMixer)S.lyra.mixer.update(dt);
    woundBeat(S, t);
    if(t>=15.45&&t<16.84){
      const impact=smooth(16.22,16.72,t);
      C.model.position.y+=.029*smooth(15.45,15.86,t)+.021*impact;
    }
    kneelBeat(S, t);
    cradle(S,t);
    stageProps(S,t,dt);
    if(!noRender)S.mantle(t);
    if (S.malakor) {                                          // his embers drift up and die out
      const M = S.malakor, E = M.embers;
      for (let i = 0; i < E.n; i++) { E.ep[i * 3 + 1] += dt * (.18 + E.eo[i] * .25); E.ep[i * 3] += Math.sin(t * .7 + i) * dt * .05; if (E.ep[i * 3 + 1] > 2.4) E.ep[i * 3 + 1] = .05; }
      E.pts.geometry.attributes.position.needsUpdate = true;
      const fade = 1 - smooth(20, 30, t);
      E.pts.material.opacity = .7 * fade;
      M.light.intensity = (1.6 + .5 * Math.sin(t * 7.1) * Math.sin(t * 2.9)) * fade;
    }
    // the Rift: violent, then running backward through the rewind; ash falls, then rises
    S.hall.breeze.value=t;
    S.hall.lamp.opacity=.84+.06*Math.sin(t*8.3)+.04*Math.sin(t*13);
    S.sky.U.uTime.value = t;
    S.sky.U.uRew.value = smooth(59.5, 63, t) * (1 - smooth(69, 70.5, t));
    S.sky.U.uOpen.value = 1 + smooth(60, 68, t) * .5 - smooth(70, 72, t) * .3;
    if (S.sky.game) {
      const U = S.sky.U, rew = U.uRew.value;
      U.uRiftScale.value = RIFT_BASE * U.uOpen.value;
      let b = 0;
      STRIKES.forEach(([at, k], i) => { const x = t - at; if (x >= 0 && x < .45) { b = Math.max(b, k * (1 - x / .45) * (x < .12 ? .6 + .4 * Math.abs(Math.sin(x * 90)) : 1)); if (x < .04) U.uRiftSeed.value = 17 + i * 31; } });
      if (rew > 0) { b = Math.max(b, rew * (Math.sin(t * 23) > .55 ? .8 : 0)); if (Math.sin(t * 23) > .55) U.uRiftSeed.value = Math.floor(t * 4) * 13.7; }
      U.uRiftBolt.value = b;
    }
    const ashSpeed = t < 59 ? 1 : t < 70 ? lerp(1, -3.2, smooth(59, 63, t)) : lerp(-3.2, .2, smooth(70, 71.5, t));
    stepAsh(S.ash, dt, t, ashSpeed);
    S.rift.intensity = 1.39 * (1 + .35 * S.sky.U.uRew.value * (Math.sin(t * 29) > 0 ? 1 : -.6));
  }
  function overlay(S,t){
    const U=S.UI;
    // fades: from black at the start, a soft dip between some shots, white at the end
    let black = 1 - smooth(.25, 3.26, t);

    const white = smooth(75.4, 77.8, t);
    if (white > 0) { U.fade.style.background = '#fff'; U.fade.style.opacity = white; }
    else { U.fade.style.background = '#000'; U.fade.style.opacity = clamp(black, 0, 1); }
    // colour drains during the rewind
    const sat = 1 - smooth(60, 68, t) * .62 + smooth(70, 71.5, t) * .25;
    if(!S.lens)S.renderer.domElement.style.filter = `saturate(${sat.toFixed(3)}) contrast(${(1 + smooth(60, 68, t) * .08).toFixed(3)})`;

    if(t>.55 && t<3.35)return ['THE CHRONO CITADEL','A memory that isn’t yours',smooth(.55,1.38,t)*(1-smooth(2.63,3.35,t))];
  }
  player.register('last_time',{END,LINES,MUSIC,BASE,detail:chapterRing,build,shots:buildShots,direct:update,mix,overlay,
    bossSword:'assets/models/weapons/Sword_Golden.glb',knightSword,
    boss:'assets/models/bosses/giants/malakor_knight_lite.glb?v=2',
    chapter:'last_time',name:'The Last Time',badge:'PROLOGUE',thumbnail:'assets/cine/pilot/cover.webp',
    whiteAt:77.8, rewind:t=>smooth(60,68,t)-smooth(70,73,t)*.4
  });
})();
