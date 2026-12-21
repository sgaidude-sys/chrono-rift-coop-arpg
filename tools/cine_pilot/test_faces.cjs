// node tools/cine_pilot/test_faces.cjs [--all-classes] [film id ...]    Local only, no server or live rooms.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const pub=path.resolve(__dirname,'../../public'),out=path.resolve(__dirname,'../../dist/face-checks');
const origin='http://127.0.0.1:37605';
const shots={
  last_time:[28.8,32.8,40.87,41.27,42.30,42.87,51.8,72.65],
  those_before:[13.4,21.8,33.4,40.8,52.1],
  lady_seraph:[18.82,24.05,32.1],
  the_oath:[14.3,16.2,19.3,33.4,37.4],
  the_signal:[13,18.62,24.4,29.6],
  take_my_light:[9.44,12.6,21.9],
  into_the_storm:[9.3,22.9],
  architect:[20.3,26.9,29.4],
  shatter:[17.22,25.6],
  anchor:[15.63,18.44],
  revive:[7.5,17.4,23.6]
};
const all=process.argv.includes('--all-classes');
const names=process.argv.slice(2).filter(n=>n!=='--all-classes');
const check=async(browser,id,cls,fail=false)=>{
  const page=await browser.newPage({viewport:{width:1600,height:900},serviceWorkers:'block'});
  const errors=[],requests=[];
  try{
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error'&&!msg.text().startsWith('Failed to load resource'))errors.push(msg.text().slice(0,1200))});
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if(url.origin==='https://cdn.jsdelivr.net'&&url.pathname.endsWith('/GLTFLoader.js'))
        return r.fulfill({path:path.resolve(__dirname,'../vendor_cache/GLTFLoader.js'),contentType:'text/javascript'});
      if(url.origin!==origin)return r.abort();
      const file=path.resolve(pub,'.'+decodeURIComponent(url.pathname));
      requests.push(url.pathname);
      if(fail&&/(_faces\.glb|_face\.webp)$/.test(file))return r.abort();
      if(!file.startsWith(pub+path.sep)||!fs.existsSync(file))return r.fulfill({status:404});
      if(url.pathname==='/cine.html'){
        // Observe the same uniforms the renderer receives without changing playback.
        const src=fs.readFileSync(file,'utf8').replace(/<link [^>]+>/g,'').replace('<script src="assets/js/mmo_cine.js',
          '<script>const attach=CR_HEROFACE.attach;CR_HEROFACE.attach=(...args)=>window.faceProbe=attach(...args);</script><script src="assets/js/mmo_cine.js');
        return r.fulfill({body:src,contentType:'text/html; charset=utf-8'});
      }
      return r.fulfill({path:file});
    });
    await page.goto(origin+'/cine.html?capture=1&notrack&here=0&room=TEST-COVE&id='+id+'&cls='+cls);
    await page.waitForFunction(()=>window.CR_CINE?.ready,null,{timeout:40000});
    const plates=requests.filter(x=>x.endsWith('_face.webp'));
    assert.deepEqual(plates,id==='the_oath'?[]:['/assets/models/heroes/face/hero_'+cls+'_face.webp']);
    for(const t of shots[id]){
      const tm=await page.evaluate(t=>CR_CINE.seekTo(t+.0001,1/30),t);
      assert.ok(Math.abs(t-tm)<.034);
      if(!fail)await page.screenshot({path:path.join(out,id+'-'+cls+'-'+t+'.jpg'),type:'jpeg',quality:93});
      if(errors.length)throw Error(errors.join('\n'));
    }
    const lines=await page.evaluate(()=>{
      const S=CR_CINE._S,oath=S.def.id==='the_oath';
      const jaws=actor=>{
        const nodes=[];actor.model.traverse(m=>{
          if(m.morphTargetDictionary?.jawOpen!==undefined)nodes.push(()=>m.morphTargetInfluences[m.morphTargetDictionary.jawOpen]);
        });
        return nodes;
      };
      const lyra=jaws(oath?S.champ:S.lyra),human=oath?jaws(S.lyra):[];
      // Check every dialogue sample even if a camera hides it. No rendering needed.
      const shot=(t)=>{
        S.faces(t);
        return [window.faceProbe?.uniforms.hfA.value.w||0,lyra[0]?.()||0,human[0]?.()||0];
      };
      S.lyra.root.visible=S.champ.root.visible=true;
      const peaks=S.lines.map(l=>{
        const a=[0,0,0];
        for(let t=l.t;t<l.t+l.dur;t+=1/30){
          const frame=shot(t);
          frame.forEach((n,i)=>a[i]=Math.max(n,a[i]));
        }
        return [l.hero?'hero':l.key||l.file.split('/').pop(),...a.map(n=>Number(n.toFixed(3)))];
      });
      return {peaks,rest:shot(0),hasHero:!!window.faceProbe,lyra:lyra.length,human:human.length};
    });
    console.log(id,cls,fail?'fallback':'',JSON.stringify(lines.peaks));
    assert.deepEqual(lines.rest,[0,0,0]);
    assert.equal(lines.hasHero,!fail&&id!=='the_oath');
    const expectsLyra=['last_time','those_before','lady_seraph','the_oath','the_signal','take_my_light','anchor','revive'].includes(id);
    assert.equal(lines.lyra>0,!fail&&expectsLyra);
    assert.equal(lines.human>0,!fail&&id==='the_oath');
    for(const [key,hero,lyra,human] of lines.peaks){
      const l=/^(cp_lyra_.+|blade|warning|howmany|last|name|arc_catacombs\.mp3|arc_breach\.mp3|arc_anchor\.mp3|home)$/.test(key);
      const expected=fail?-1:key==='hero'?0:l?1:['hold','oath'].includes(key)?2:-1;
      for(const [i,n] of [hero,lyra,human].entries())assert.ok(i===expected?n>.09:n===0,id+' '+key+' '+JSON.stringify([hero,lyra,human]));
    }
    assert.deepEqual(errors,[]);
  }finally{await page.close()}
};
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']});
  try{
    for(const id of (names.length?names:Object.keys(shots))){
      assert.ok(shots[id]);
      for(const cls of (id==='last_time'||all&&id!=='the_oath')?['vanguard','ranger','arcanist','berserker']:['vanguard'])await check(browser,id,cls);
    }
    if(!names.length)await check(browser,'last_time','ranger',true);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
