// Usage from the repo root is documented in tools/cine_pilot/README.md.
// Sample skin positions before the cinematic floor shader. Capture full
// bind transforms only at the reference times used for the Blender studies.
const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright-core');
const [name='audit',heroes='vanguard',samples='all-plan',interval='6']=process.argv.slice(2);
const step=Number(interval);
if(!Number.isSafeInteger(step)||step<1)throw new Error('Expected a positive whole number of frames');
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(url.startsWith('/vendor/')?'dist/chrono-rift-crazygames-preview':'public','.'+url);
 if(!(file.startsWith(path.resolve('public')+path.sep)||file.startsWith(path.resolve('dist/chrono-rift-crazygames-preview/vendor')+path.sep))||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.mp3':'audio/mpeg','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.glb':'model/gltf-binary','.jpg':'image/jpeg'}[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res)
});
const out=path.join(__dirname,'out');
if(!/^[a-z0-9_-]+$/i.test(name)||!heroes.split(',').every(c=>['vanguard','ranger','arcanist','berserker'].includes(c)))throw new Error('Invalid output tag or hero');
fs.mkdirSync(out,{recursive:true});
const planFiles={'all-plan':{
  "last_time": [2, 5, 8.5, 15.5, 16.4, 17, 17.5, 18, 18.5, 19.5, 21, 27, 45, 50, 70, 75, 77.9],
  "those_before": [5, 9, 11, 13, 15, 18, 25, 39, 45],
  "the_oath": [7, 9, 12, 20, 36, 47, 53],
  "the_signal": [5, 17, 22, 28, 32],
  "lady_seraph": [17, 27, 35],
  "take_my_light": [6, 10, 16, 22, 28],
  "into_the_storm": [8, 22, 29],
  "architect": [3, 10, 27, 35],
  "anchor": [9, 20, 24, 29],
  "shatter": [7, 11, 27],
  "revive": [6, 20, 25, 30, 34]
}};
planFiles['heroes-plan']=Object.fromEntries(['last_time','take_my_light','revive'].map(id=>[id,planFiles['all-plan'][id]]));
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port;
 let b;
 try{
 b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--enable-webgl','--autoplay-policy=no-user-gesture-required']});
 const plan=Object.hasOwn(planFiles,samples)?planFiles[samples]:
   Object.hasOwn(planFiles['all-plan'],samples)&&{[samples]:planFiles['all-plan'][samples]};
 if(!plan)throw new Error('Unknown film or sampling plan');
 for(const id of Object.keys(plan))for(const cls of heroes.split(',')){
 const page=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1,isMobile:false,hasTouch:false});
 await page.route('**/*',async r=>{const url=r.request().url();if(url.startsWith(origin))return r.continue();if(url.includes('GLTFLoader.js'))return r.fulfill({path:'tools/vendor_cache/GLTFLoader.js',contentType:'text/javascript'});if(url.includes('fonts.googleapis.com'))return r.fulfill({body:'@import url('+origin+'/vendor/fonts.css);',contentType:'text/css'});return r.abort()});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,340))});
 page.on('pageerror',e=>console.log('ERROR',e.stack?.slice(0,550)));
 await page.goto(origin+'/cine.html?id='+id+'&notrack&here=0&room=TEST-COVE&capture=1&cls='+cls);
 await page.waitForFunction(()=>window.CR_CINE?.ready,null,{timeout:30000});
 await page.evaluate(()=>document.fonts.ready);
 const sample=await page.evaluate(({id,times,spacing,paired})=>{
 const S=CR_CINE._S,q=new THREE.Vector3();
 if(paired){
   // Extract moving hands and their wrist boundaries. The two rescue
   // shots pair a glove with the heroine's upper arm and clavicle.
   // Use the same skin matrices as the GPU.
   const sides={last_time:'ll',the_signal:'ll',the_oath:'ll',anchor:'lr',revive:'rl'}[id];
   if(!sides)throw Error('No paired hands for '+id);
   const frames=Math.floor(Math.round(S.def.END*30)/spacing);
   function track(A,side){
     const parts=[],tri=[];
     let size=0;
     A.model.traverseVisible(o=>{
       if(!o.isSkinnedMesh)return;
       const g=o.geometry.attributes,sk=o.skeleton,k=g.skinIndex.array;
       const w=g.skinWeight.array,unit=g.skinWeight.normalized?(w.BYTES_PER_ELEMENT===1?255:65535):1;
       const skin=Float32Array.from(w,x=>x/unit),xyz=g.position.array;
       const hand=(id==='last_time'||id==='the_signal')&&A===S.champ?/^(upperarm_l|clavicle_l)$/i:new RegExp('^(hand|pinky|middle|thumb|ring|index).*_'+side+'$','i');
       const sel=sk.bones.map(b=>hand.test(b.name));
       const near=new Uint8Array(g.position.count);
       for(let i=0;i<w.length;i++)if(sel[k[i]]&&skin[i]>.16)near[i>>2]=1;
       const ii=o.geometry.index.array,map=new Map();
       for(let i=0;i<ii.length;i+=3){
         if(!(near[ii[i]]||near[ii[i+1]]||near[ii[i+2]]))continue;
         const face=[];
         for(let j=i;j<i+3;j++){
           if(!map.has(ii[j]))map.set(ii[j],map.size);
           face.push(size+map.get(ii[j]));
         }
         tri.push(face);
       }
       if(map.size)parts.push({sk,k,skin,xyz,verts:Array.from(map.keys())});
       size+=map.size;
     });
     if(!size)throw Error('No hand vertices');
     const pos=new Float32Array(3*size*frames);
     let offset=0;
     function record(){
       A.root.updateMatrixWorld(true);
       for(const {sk,k,skin,xyz,verts} of parts){
         sk.update();
         const M=sk.boneMatrices;
         for(const i of verts){
           const x=xyz[i*3],y=xyz[i*3+1],z=xyz[i*3+2];
           let xx=0,yy=0,zz=0;
           for(let j=4*i;j<4*i+4;j++){
             const l=16*k[j],s=skin[j];if(!s)continue;
             xx+=s*(x*M[l]+y*M[l+4]+z*M[l+8]+M[l+12]);
             yy+=s*(x*M[l+1]+y*M[l+5]+z*M[l+9]+M[l+13]);
             zz+=s*(x*M[l+2]+y*M[l+6]+z*M[l+10]+M[l+14]);
           }
           pos[offset++]=xx;pos[offset++]=yy;pos[offset++]=zz;
         }
       }
     }
     function result(){
       const bytes=new Uint8Array(pos.buffer);
       let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
       return {tri,coord:btoa(str)};
     }
     return {record,result};
   }
   const a=track(S.champ,sides[0]),b=track(S.lyra,sides[1]);
   for(let frame=1;frame<=frames*spacing;frame++){
     S.def.direct(S,frame/30,1/30,true);
     if(frame%spacing===0){a.record();b.record()}
   }
   return {id,frames,spacing,a:a.result(),b:b.result()};
 }
 const rows=[],poses=[],cache=new Map();
 const getA=()=>[S.champ,S.lyra,S.king||S.malakor].filter(Boolean);
 function record(A,full){
   A.root.updateMatrixWorld(true);
   if(!cache.has(A)){
     const skin=[];
     A.model.traverseVisible(o=>{
       if(!o.isSkinnedMesh)return;
       const g=o.geometry.attributes,w=g.skinWeight.array,k=g.skinIndex.array,xyz=g.position.array;
       const idx=new Int16Array(g.position.count);
       for(let i=0;i<idx.length;i++){
         let j=4*i;for(let n=1;n<4;n++)if(w[4*i+n]>w[j])j=4*i+n;
         idx[i]=k[j];
       }
       const unit=g.skinWeight.normalized?(w.BYTES_PER_ELEMENT===1?255:65535):1;
       skin.push({o,w:Float32Array.from(w,x=>x/unit),k,xyz,idx});
     });
     cache.set(A,skin);
   }
   const skin=cache.get(A);
   const low={},mid={},next={};
   let min=1000,hit,bind;
   // Leading edge of the sarcophagus, including its top trim. Test the
   // entire deforming glove, wrist and sleeve, not just the hand joint.
   const tomb=id==='lady_seraph'&&A===S.lyra;
   let rim=1000;
   for(const {o,w,k,xyz,idx} of skin){
     const sk=o.skeleton;
     sk.update();
     const M=sk.boneMatrices;
     const bot=new Float32Array(sk.bones.length).fill(999);
     for(let i=0;i<idx.length;i++){
       const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
       let yy=0,zz=0;for(let j=4*i;j<4*i+4;j++){
         if(!w[j])continue;
         const l=k[j]*16;
         if(tomb)zz+=w[j]*(x*M[l+2]+y*M[l+6]+z*M[l+10]+M[l+14]);
         yy+=w[j]*(x*M[l+1]+y*M[l+5]+z*M[l+9]+M[l+13]);
       }
       if(tomb&&zz>.445&&zz<.675)rim=Math.min(rim,yy-.957);
       if(yy<bot[idx[i]])bot[idx[i]]=yy;
     }
     sk.bones.forEach((b,i)=>{let h=bot[i];if(h===999)return;
       const part=b.name.replace(/_\d\d_/,'_').replace(/(index|pinky|middle|ring|thumb)/,'hand');
       low[part]=Math.min(low[part]??Infinity,Math.round(h*1000));
       if(h<min){min=h;hit=b.name;}
     });
     if(full&&!bind){
       bind={deform:{},frames:{},bind:o.bindMatrix.toArray()};
       sk.bones.forEach((b,i)=>{
         bind.deform[b.name]=Array.from(M.slice(16*i,16*i+16));
         bind.frames[b.name]=b.matrixWorld.toArray();
       });
     }
   }
   for(const [n,b] of Object.entries(A.bones)){
     if(!/^(Head|head|neck_01|pelvis|upperarm_[lr]|lowerarm_[lr]|hand_[lr]|middle_01_[lr]|foot_[lr]|calf_[lr])$/.test(n))continue;
     mid[n]=b.getWorldPosition(q).toArray().map(z=>Math.round(z*1000));
   }
   if(tomb&&rim<10)next.rimMm=Math.round(1000*rim);
   if(bind)next.data=bind;
   return {lo:low,min:Math.round(min*1000),hit,mid,...next};
 }
 function sampleAt(t,full){
   const actors=getA().map(a=>a.root.visible?record(a,full):null);
   let blade;
   if(S.blade.visible){
     S.blade.updateMatrixWorld(true);
     let h=1e3;
     S.blade.traverseVisible(o=>{if(!o.isMesh)return;
       const p=o.geometry.attributes.position;
       for(let i=0;i<p.count;i++)h=Math.min(h,q.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).y);
     });
     blade={min:Math.round(h*1e3),matrix:S.blade.matrixWorld.toArray()};
   }
   let knightSword;
   if(S.knightSword){
     S.knightSword.updateWorldMatrix(true,true);
     let y=Infinity;
     S.knightSword.traverse(o=>{
       if(!o.isMesh)return;
       const p=o.geometry.attributes.position;
       for(let i=0;i<p.count;i++)y=Math.min(y,q.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).y);
     });
     if(S.scene.getObjectByName('Scythe')?.visible)throw Error('Unexpected second weapon');
     knightSword={min:Math.round(y*1000),matrix:S.knightSword.children[0].matrixWorld.toArray()};
   }
   (full?poses:rows).push({t,actors,blade,knightSword});
 }
 const stop=S.def.END;
 const targets=times.slice();
 for(let frame=1;frame<=Math.round(stop*30);frame++){
   const t=frame/30; S.def.direct(S,t,1/30,true);
   if(frame%spacing===0)sampleAt(t,false);
   if(targets.length&&Math.abs(t-targets[0])<.0167){targets.shift();sampleAt(t,true);}
 }
 return {id,rows,poses};
 },{id,times:plan[id],spacing:step,paired:process.argv[6]==='hands'});
 fs.writeFileSync(path.join(out,name+'-'+id+'-'+cls+'.json'),JSON.stringify(sample));
 console.log(id,cls,sample.frames||sample.rows.length);
 await page.close();
 }
 }finally{server.close();await b?.close()}
})().catch(e=>{console.error(e);process.exit(1)})
