// Film-only expression tracks. The film clock also drives skips, replay and capture.
// Voiceover, recordings and actors outside the shot never lend their lines to the listener.
(function(){
  'use strict';
  const sat=x=>Math.max(0,Math.min(1,x));
  const ease=(a,b,t)=>{const x=sat((t-a)/(b-a));return x*x*(3-2*x);};
  const beat=(t,a,b,d=.22)=>ease(a-d,a,t)*(1-ease(b,b+d,t));
  const blink=(t,a,d=.29)=>ease(a,a+d*.3,t)*(1-ease(a+d*.46,a+d,t));

  // Roles are bound after scene construction. The Oath recasts the two lead actors.
  // The coffin echo, the seer's lines and the voice in the relic are disembodied.
  const lyraLines={
    last_time:['cp_lyra_won','cp_lyra_promise','cp_lyra_name','cp_lyra_who'],
    those_before:['blade','warning','howmany'],
    lady_seraph:['name','arc_catacombs'],
    the_oath:['last'],
    the_signal:[],
    take_my_light:['arc_breach'],
    anchor:['arc_anchor'],
    revive:['home']
  };
  const humanLines=['hold','oath'];

  // Analyse the isolated dry take once during loading. 10 ms RMS with a small
  // lookahead anticipates consonants. High-frequency energy separates wide
  // and rounded vowels. Music and reverb never feed the jaw.
  function analyse(buf,hero){
    const pcm=buf.getChannelData(0), stride=Math.round(buf.sampleRate/100);
    const count=Math.ceil(pcm.length/stride);
    const power=new Float32Array(count), colour=new Float32Array(count);
    for(let i=0,k=0;i<pcm.length;i+=stride,k++){
      let e=0,h=0;
      const end=Math.min(i+stride,pcm.length);
      for(let j=i;j<end;j++){
        const v=pcm[j],dv=v-(j?pcm[j-1]:0);
        e+=v*v; h+=dv*dv;
      }
      power[k]=Math.sqrt(e/stride);
      colour[k]=Math.sqrt(h/(e+.000001));
    }
    const peak=power.slice().sort()[Math.floor(count*.96)]||1;
    const level=new Float32Array(count);
    const bright=new Float32Array(count);
    for(let i=0;i<count;i++){
      let e=0,c=0;
      for(let j=hero?-2:-4;j<=(hero?4:7);j++){
        const w=(power[i+j]||0)*(hero?1:7-Math.abs(j-1));
        e+=w; c+=w*(colour[i+j]||0);
      }
      level[i]=Math.pow(sat(e/peak/(hero?7:48)-(hero?.043:.044)),.61);
      bright[i]=ease(.10,.31,c/(e+.00001));
    }
    return {level,bright};
  }

  function tracks(S,role,voiceFile){
    const cues=[],hero=role==='hero';
    for(const line of S.lines){
      const file=voiceFile(line,S.cls);
      const key=line.key||file.split('/').pop().replace(/\.mp3$/,'');
      const keys=role==='human'?humanLines:lyraLines[S.def.id];
      if(hero?!line.hero:line.hero||!keys?.includes(key))continue;
      const buf=S.audioFiles[file];
      if(buf)cues.push({key,t:line.t,end:line.t+buf.duration,...analyse(buf,hero)});
    }
    // Read without producing garbage or allocating an audio node per frame.
    const voice={level:0,bright:0,progress:0,key:''};
    return t=>{
      voice.level=voice.bright=voice.progress=0;voice.key='';
      for(const cue of cues){
        if(t<cue.t||t>=cue.end)continue;
        const k=Math.round((t-cue.t)*100);
        voice.level=cue.level[k]||0;voice.bright=cue.bright[k]||0;
        voice.progress=(t-cue.t)/(cue.end-cue.t);
        voice.key=cue.key;
        break;
      }
      return voice;
    };
  }

  async function heroine(S,plate,voiceFile,pause){
    if(!plate||S.def.id==='the_oath')return null;
    const actor=S.champ,film=S.def.id;
    const face=window.CR_HEROFACE.attach(actor.model,S.cls,{plate,fitSockets:true});
    if(!face)return null;
    await pause();
    if(window.CR_FACE4){const it=CR_FACE4.wearSteps(actor.model,face,S.cls,film==='those_before'?.8:1);while(!it.next().done)await pause();}
    const u=face.uniforms,voice=tracks(S,'hero',voiceFile);
    u.fmFill.value=({berserker:1.4,ranger:1.1,arcanist:1,vanguard:.98}[S.cls]||1)*(film==='those_before'?.8:1);
    return t=>{
      if(!actor.root.visible)return;
      const v=voice(t),r=v.progress,a=v.level;
      let open=0,wide=0,round=0;
      if(a>0){
        // Shape each recurring line relative to its own class recording.
        if(film==='those_before'||film==='take_my_light'){
          wide=.6*beat(r,.24,.41,.07)+.55*beat(r,.6,.74,.05);
          round=.7*beat(r,.7,.91,.04);
        }else if(v.key==='win'){
          wide=.51*beat(r,.05,.24,.08)+.43*beat(r,.41,.62,.06)+.58*beat(r,.77,.94,.05);
          round=.68*beat(r,.32,.39,.06)+.81*beat(r,.65,.72,.05);
        }else if(film==='the_signal'){
          wide=.61*beat(r,.06,.21,.05)+.49*beat(r,.74,.91,.04);
          round=.57*beat(r,.43,.65,.05);
        }else{
          round=.69*beat(r,.04,.19,.04)+.35*beat(r,.23,.28,.05);
          wide=.64*beat(r,.29,.37,.03)+.77*beat(r,.43,.55,.05)+.34*beat(r,.8,.96,.05);
        }
        open=(.03+.79*a)*(1-wide*.37)*(1-round*.21)*ease(.008,.14,a);
        wide*=ease(.008,.27,a);round*=ease(.008,.30,a);
      }
      let tired=.035,sad=.13,smile=0,sq=.04,x=0,y=0,brow=.06;
      let close=blink((t+.65)%5.19,3.7);
      switch(film){
        case 'last_time':
          close=blink(t,13.8)+blink(t,27.27,.43)+blink(t,30.94,.4)+blink(t,39.22,.35)+blink(t,41.63,.37)+blink(t,44.45,.42);
          sad=.23+.56*ease(37.4,40.1,t)+.16*ease(41.6,42.4,t);
          smile=.185*beat(t,30.3,32,.53);
          sq=.042+.095*beat(t,42.6,44,.44);
          tired=.092+.18*(1-ease(27,28.55,t))+.08*beat(t,40.75,41.64,.3)+.37*ease(43.3,46.3,t);
          x=.22+.24*ease(27.66,27.82,t)-.13*ease(39.1,39.31,t)+.08*ease(41.81,42.06,t);
          y=.166+.196*ease(27.62,27.87,t)-.046*ease(39.4,40.1,t)-.34*ease(42.85,45.8,t);
          break;
        case 'those_before':
          if(t>38)close=blink(t,39.9)+blink(t,42.06,.31);
          sad=.68-.59*ease(39.8,42.9,t);smile=.08+.18*ease(41.6,43.5,t);
          sq=.1+.14*ease(41.5,43.4,t);tired=.059-.023*ease(39.7,42.6,t);
          x=.15+.29*ease(40.06,40.31,t)-.05*ease(42.18,42.46,t);y=-.25+.23*ease(39.84,40.4,t);
          break;
        case 'lady_seraph':
          sad=.24+.4*ease(17,19,t);brow=.20*beat(t,11,13.6,.5)+.28*beat(t,17.8,24,.7);
          y=-.18+.24*ease(18.4,19.4,t);x=0;
          break;
        case 'the_signal':
          close=blink(t,8.32)+blink(t,14.91)+blink(t,16.65,.41)+blink(t,20.3,.34)+ease(24.7,26,t)-ease(33.1,33.75,t);
          sad=t<15.5?.34:t>27?.12:.56;brow=.24;tired=.17*ease(18,22,t)*(t<27?1:0);
          break;
        case 'take_my_light':
          sad=.27+.56*ease(14,18,t);y=-.25+.26*ease(21.4,22.1,t);
          smile=.13*ease(21.8,23.9,t);break;
        case 'into_the_storm':
          sad=.42-.72*ease(11.2,12.6,t);sq=.06+.17*ease(11.6,12.8,t);y=-.24*beat(t,5.8,11.2,.5);
          close=blink(t,7.4)+blink(t,9.1,.3)+blink(t,11.4,.34)+blink(t,24.3)+blink(t,28.4);break;
        case 'architect':
          sad=.12+.40*ease(25.2,27.2,t)-.78*ease(33.6,34.2,t);sq=.05+.16*ease(33.6,34.3,t);y=-.20*beat(t,25.6,28.6,.4);
          close=blink(t,14.6)+blink(t,16.9)+blink(t,25.5)+blink(t,27.6,.34)+blink(t,34.5);
          break;
        case 'shatter':
          sad=.34*(1-ease(6.6,8,t))+.36*beat(t,15,22,.6);smile=.17*ease(25.3,27,t);sq=.05+.20*beat(t,7,10.4,.5);y=.20*beat(t,17,23,.7);
          close=blink(t,6.2)+blink(t,15.2)+blink(t,17,.3)+blink(t,18.9)+blink(t,25.6)+blink(t,27.8,.34);
          break;
        case 'anchor':
          sad=.22+.16*ease(9.5,10.4,t)+.34*ease(17,18.2,t);smile=.10*ease(21.8,23.6,t);sq=.05+.18*beat(t,9.5,10.8,.4);
          x=.26*ease(20,20.8,t);y=t<8.3?.14*beat(t,5.2,8.3,.6):-.05;
          close=blink(t,5.7)+blink(t,9.62,.5)+blink(t,17.5)+blink(t,18.8,.34)+blink(t,22.4,.36)+blink(t,24.2);break;
        case 'revive':
          close=blink(t,5.31,.31)+blink(t,7.22,.33)+blink(t,14.12,.29)+blink(t,17.78,.34)+blink(t,21.86,.34);
          sad=.47+.37*ease(5.4,7.8,t)-.68*ease(14.08,18.1,t);
          smile=.25*ease(16.88,21.9,t);tired=.08+.14*beat(t,6.8,7.32,.28);
          sq=.04+.087*smile;
          x=.036-.14*ease(6.07,6.28,t)+.17*ease(14.1,14.5,t);y=-.28+.15*ease(7.46,7.69,t)+.3*ease(15.49,16.2,t);
          break;
      }
      const gap=(1-tired)*(1-close);
      u.fmAim.value.set(x,y+.11,0);
      u.hfA.value.set(1-gap,1-gap*.98,sq,open);
      u.hfB.value.set(smile,Math.max(0,sad)*.32,wide,round);
      u.hfBrow.value.set(brow+.19*Math.max(0,sad),sad);
    };
  }

  function morphActor(S,actor,role,voiceFile){
    // Resolve names independently on each primitive. Their index order can differ.
    const parts=[];
    actor.model.traverse(m=>{
      if(!m.morphTargetDictionary||!m.morphTargetInfluences)return;
      const bindings=Object.entries(m.morphTargetDictionary);
      parts.push({weights:m.morphTargetInfluences,bindings});
      if(m.name==='MouthBag'){
        // Leave clearance at the corners when the lip rolls in on a vowel.
        const p=m.geometry.attributes.position;
        for(let i=0;i<p.count;i++){
          const side=p.getX(i)/.0232;
          p.setZ(i,p.getZ(i)-.0045-.006*side*side);
        }
        p.needsUpdate=true;
      }
    });
    if(!parts.length)return null;
    const film=S.def.id,human=role==='human',voice=tracks(S,role,voiceFile);
    const pose={};
    return t=>{
      if(!actor.root.visible)return;
      const v=voice(t),a=v.level,b=v.bright;
      let sad=.3,relief=0,angry=0,up=.13;
      let lid=blink((t+1.75)%4.73,3.1);
      switch(film){
        case 'last_time':
          sad=.43+.26*ease(40,43,t);
          lid=Math.max(blink(t,11),blink(t,18.7),blink(t,26.5),blink(t,31.7),blink(t,39.85),blink(t,42.9),blink(t,50.76),blink(t,54),blink(t,64.42),blink(t,72.12));
          relief=.36*beat(t,31.4,35.4,.6);up+=.27*ease(69,72,t);break;
        case 'those_before':
          sad=.22+.49*ease(19,24,t);up+=.2*beat(t,32.4,35.1,.52);break;
        case 'lady_seraph':
          sad=.22+.45*ease(22,25,t);up+=.29*beat(t,22,26,.54);break;
        case 'the_oath':
          if(human){
            sad=.68*(1-ease(25,32,t));angry=.48*ease(28,33,t);
            lid=Math.max(blink(t,12),blink(t,18),blink(t,24.14,.4),blink(t,32.96));
          }else{
            sad=.76;
            lid=Math.max(blink(t,9.2),blink(t,14.2,.36),t<23?.40*ease(17.4,20,t):.40+.60*ease(23.75,24.85,t));
          }
          break;
        case 'the_signal':sad=.58;break;
        case 'take_my_light':sad=.52;relief=.34*ease(9,15,t);break;
        case 'anchor':sad=.50-.18*ease(20,22,t);relief=.36*ease(16,20,t);break;
        case 'revive':
          relief=ease(15.6,17.98,t);sad=.5-relief*.31;
          lid=Math.max(blink(t,15.68),blink(t,17.95),blink(t,22.04));break;
      }
      pose.eyeBlink_L=pose.eyeBlink_R=Math.max(.154*sad,lid);
      pose.mouthFrown=film==='revive'?0:.28*sad;
      pose.browSad=sad;pose.browAngry=angry;pose.browUp=up+.13*relief;
      pose.mouthSmile=relief*(.27-.12*a);
      pose.jawOpen=a*(.61-.15*b);pose.mouthO=a*(1-b)*.37;pose.mouthWide=a*b*.23;
      for(const part of parts){
        for(const pair of part.bindings)part.weights[pair[1]]=pose[pair[0]]||0;
      }
    };
  }

  window.CR_FILM_FACES={
    hasLyra:id=>Object.hasOwn(lyraLines,id),
    async attach(S,plate,voiceFile,pause=async()=>{}){
      const oath=S.def.id==='the_oath';
      const hero=await heroine(S,plate,voiceFile,pause);
      const lyra=morphActor(S,oath?S.champ:S.lyra,'lyra',voiceFile);
      const human=oath?morphActor(S,S.lyra,'human',voiceFile):null;
      return t=>{hero?.(t);lyra?.(t);human?.(t);};
    }
  };
})();
