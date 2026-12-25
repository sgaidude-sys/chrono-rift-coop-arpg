"""Exercise real game audio in Chrome, offline. python tools/test_music_mix.py"""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'public'
HTML = (ROOT / 'index.html').read_text(encoding='utf8')
ENGINE = HTML[HTML.index('    class ChronoAudioEngine {'):HTML.index('    function createGameRenderer(canvas)')]


def rig(browser, broken=False, rate=48000):
    page = browser.new_page()
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def route_audio(route):
        url = urlsplit(route.request.url)
        if url.netloc != 'localhost':
            route.abort()
        elif url.path == '/':
            route.fulfill(content_type='text/html', body='<!doctype html><title>Score test</title>')
        else:
            p = (ROOT / url.path.lstrip('/')).resolve()
            assert ROOT in p.parents and p.is_file(), p
            if p.parent.name == 'music':
                requests.append(p.stem)
                if broken and p.stem in ('combat_p1', 'lyra', 'ignaroth', 'fungaron', 'malakor', 'p2_meadows', 'p2_victory', 'p3_homecoming', 'catacombs'):
                    route.fulfill(status=404, body='')
                    return
                # Match browser byte-range requests so Chrome can seek to
                # the release of each real stream without waiting 30 seconds.
                span = route.request.headers.get('range', '')
                if span.startswith('bytes='):
                    first, last = span[6:].split('-', 1)
                    data = p.read_bytes()
                    lo, hi = int(first or 0), min(int(last or len(data)-1), len(data)-1)
                    route.fulfill(status=206, content_type='audio/mpeg', body=data[lo:hi+1],
                                  headers={'Accept-Ranges':'bytes','Content-Range':f'bytes {lo}-{hi}/{len(data)}'})
                    return
            route.fulfill(path=p)

    page.route('**/*', route_audio)
    page.goto('http://localhost/?notrack&here=0&room=TEST-COVE&combat=v2')
    page.add_script_tag(content=ENGINE + """
      window.MMO = {};
      class ChronoRiftCoOpGame {}
      ChronoAudioEngine.prototype.setZone = function () {};
      const AC = window.AudioContext;
      window.AudioContext = class extends AC {constructor(){super({sampleRate:%d})}};
    """ % rate)
    for name in ('mmo_audio', 'mmo_music', 'mmo_sfx'):
        page.add_script_tag(path=ROOT / 'assets/js' / (name + '.js'))
    page.evaluate("""async () => {
      window.a = new ChronoAudioEngine();
      window.g = window.game = Object.assign(new ChronoRiftCoOpGame(), {
        audio:a, _coveMusicMode:'silent', player:{pos:{x:0,z:0}}, monsters:[], isInWorld:true
      });
      a.init();
      await a.ctx.resume();
      await Promise.resolve();
      await Promise.all([a.manifestReady,...Object.values(a._loading),...Object.values(a._soundBanks||{}),a._combatMixLoad]);
      window.tick=()=>g.updateMusicDirector(.26);
      window.boss=m=>{a.updateMix(m); a.bossActive=!!m; tick();};
      window.analyser = a.ctx.createAnalyser();
      a.musicGain.connect(analyser);
      window.musicPeak=()=>{
        const sample=new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(sample);
        return Math.max(...sample);
      };
      window.db=()=>20*Math.log10(a.musicGain.gain.value/.3);
    }""")
    assert not requests, requests
    return page, errors, requests


def sounding(p, track):
    try:
        p.wait_for_function("""name => a._musicCur===name && a._musicState==='in'
            && a._musicSlots[name].g.gain.value>.25 && musicPeak()>.0002""", arg=track, timeout=6500)
    except Exception:
        print(track, p.evaluate("a.musicDebug()"))
        raise
    print('Playing', track, flush=True)


def test(browser):
    p, errors, requests = rig(browser)
    p.evaluate("g._coveMusicMode='prologue_intro'; g._cvS={step:'wake'}; tick()")
    sounding(p, 'lyra')
    assert set(requests) == {'lyra'}
    p.evaluate("g._cvS={step:'tut',beat:{n:2}};tick()")
    p.wait_for_function("!!a._battleBuffer")
    p.evaluate("g._cvS.beat.n=3;tick()")
    sounding(p, 'combat_p1')
    p.evaluate("g.monsters=Array.from({length:6},()=>({pos:{x:1,z:4},aggroTimer:1}));tick()")
    assert p.evaluate("a._intensity===2 && a._musicSlots.combat_p1.phrase.level===2")
    # Hit clusters, parry and boss warnings all compete for the same bus.
    p.evaluate("for(let i=0;i<20;i++)a.playHit();")
    p.wait_for_function("db() < -1.1 && db() > -1.6", timeout=900)
    p.evaluate("g.perfectParry()")
    p.wait_for_function("db() < -3.7 && db() > -4.2", timeout=900)
    p.evaluate("a.playSample('fs_boss_blade',1,.65);a.playPickup('item',4);")
    p.wait_for_function("db() < -4.7 && db() > -5.2", timeout=900)
    p.evaluate("""async()=>{a.preloadVoice(['bo_lyra_line','malakor_half']);
        await Promise.all(Object.values(a._loading)); a.playVoice('bo_lyra_line',3)}""")
    p.wait_for_function("a.voice.id==='bo_lyra_line' && db() < -7.45", timeout=1200)
    p.evaluate("g.perfectParry();a.playHit(true);a.playUltSfx('ranger');a.playVoice('malakor_half',3)")
    p.wait_for_function("a.voice.id==='malakor_half'", timeout=1500)
    p.wait_for_timeout(325)
    assert p.evaluate("""a._speaking===1 && db() > -7.7 && db() < -7.45 &&
        a.sfxGain.gain.value>.58 && a.sfxGain.gain.value<.61 && a.voiceGain.gain.value===1""")
    p.evaluate("a.stopVoice();a.stopVoice()")
    p.wait_for_function("a._speaking===0 && db()>-.1 && a.sfxGain.gain.value>.69", timeout=2300)
    # Check all four actual ultimates with both the voice and effects playing.
    p.evaluate("""async ()=>{
        a.preloadVoice(['vanguard','ranger','arcanist','berserker'].map(c=>'hero_'+c+'_ult'));
        await Promise.all(Object.values(a._loading));
        window.taps=[a.voiceGain,a.sfxGain].map(bus=>{
          const meter=a.ctx.createAnalyser();bus.connect(meter);return meter;
        });
        window.audible=m=>{
          const samples=new Float32Array(m.fftSize);m.getFloatTimeDomainData(samples);
          return samples.some(x=>Math.abs(x)>.002);
        };
    }""")
    for hero in ('vanguard','ranger','arcanist','berserker'):
        assert p.evaluate("""c=>a.playUltSfx(c) && a.playVoice('hero_'+c+'_ult',2)""", hero)
        p.wait_for_function("taps.every(audible) && db() < -7.4", timeout=2500)
        assert p.evaluate("a._speaking===1 && a.voiceGain.gain.value===1")
        p.evaluate("a.stopVoice()")
        p.wait_for_timeout(240)
    # Measure the master output during low HP. Use the very same parry file
    # as a control on the muffled world path, with the score temporarily silent.
    response = p.evaluate("""async()=>{
      a.setLowHpMuffle(true);
      const monitor = a.ctx.createAnalyser();
      monitor.fftSize = 2048;
      monitor.smoothingTimeConstant = 0;
      a.masterGain.connect(monitor);
      const mute = a._musicSlots.combat_p1.g.gain;
      const level = mute.value;
      mute.cancelScheduledValues(0);
      mute.value = 0;
      const wait = t => new Promise(r=>setTimeout(r,t));
      await wait(1350);
      async function high(bus){
        const src=a.ctx.createBufferSource();
        src.buffer=a.buffers.p1_parry1;
        src.connect(bus);src.start();
        const spectrum=new Float32Array(monitor.frequencyBinCount);
        let peak=-Infinity;
        for(let i=0;i<20;i++){
          await wait(12);
          monitor.getFloatFrequencyData(spectrum);
          peak=Math.max(peak,...spectrum.subarray(180,410));
        }
        src.stop();await wait(160);
        return peak;
      }
      const world=await high(a.musicGain);
      const effects=await high(a.sfxGain);
      const speech=await high(a.voiceGain);
      mute.value=level;
      a.setLowHpMuffle(false);
      a.masterGain.disconnect(monitor);
      return {world,effects,speech};
    }""")
    print('Low HP parry, 4–9 kHz peak dB',response,flush=True)
    assert min(response['speech'],response['effects']) > response['world']+20
    p.evaluate("a.setMuted(true)")
    p.wait_for_function("a._musicSlots.combat_p1.sources.size===0", timeout=1200)
    p.evaluate("a.setMuted(false);tick()")
    sounding(p,'combat_p1')
    p.evaluate("g._op={boss:{state:'arrive'}}; tick()")
    sounding(p, 'ignaroth')
    p.evaluate("g._op=null;g._cvS=null;g._coveMusicMode=null;g.monsters=[];g._mq={rise:true,ring:{boss:{_mqFung:true}}};tick()")
    sounding(p, 'fungaron')
    p.evaluate("g._mq=null;boss({modelKey:'giant/malakor_knight'})")
    sounding(p, 'malakor')
    p.evaluate("boss({modelKey:'giant/malakor_titan'})")
    assert p.evaluate("a._musicState==='in' && a._musicCur==='malakor'")
    p.evaluate("boss({isDepth:true,isBoss:true})")
    sounding(p, 'boss_epic')
    p.evaluate("a._lyraUntil=0;g._lastCombatAt=g._lastBossAt=-1e9;g._mmoZoneKey='town';boss(null)")
    sounding(p, 'town_day')
    p.evaluate("g._mmoZoneKey='meadows';tick()")
    # Town continues across the boundary until the player actually settles.
    assert p.evaluate("a._musicWant==='town_day'")
    p.evaluate("g._scoreVisit.entered-=2100;tick()")
    sounding(p, 'p2_meadows')
    p.evaluate("const field=a._musicSlots.p2_meadows.el;field.currentTime=field.duration-2;tick()")
    sounding(p, 'explore_day')
    p.evaluate("g.nightFactor=.8;tick()")
    sounding(p, 'explore_night')
    # Test every map decision without waiting for a fade for each assertion.
    p.evaluate("""()=>{
      a.requestMusic=name=>{a._musicWant=name};
      function expect(want){tick();if(a._musicWant!==want)throw Error(g._mmoZoneKey+' '+a._musicWant+' vs '+want)}
      for(const key of ['meadows','whisperwood','catacombs','badlands','frostpeak','breach','infernal','citadel']){
        g._mmoZoneKey=key;
        g.nightFactor=.15;expect(key==='catacombs'?'catacombs':'explore_day');
        g.nightFactor=.85;expect(key==='catacombs'?'catacombs':'explore_night');
        g._lastCombatAt=performance.now();expect('combat_p1');
        g._lastCombatAt=-1e9;
      }
      for (const zone of ['catacombs','badlands','frostpeak','breach','infernal','anchor','shatter']){
        const release=a.holdVoice('arc_'+zone);
        expect('lyra');release();release();
        if(a._speaking)throw Error('voice not released');
        a._lyraUntil=0;
      }
      g._dp={};g.nightFactor=0;expect('explore_night');
      g._dp=null;
      boss({pos:{x:500,z:20},typeKey:'malakor'});expect('explore_day');
      for(const [type,want] of [['big_mushroomking','fungaron'],['ember_wyrm','ignaroth'],['malakor','malakor'],['big_monkroose','boss_epic']]){
        boss({bossDef:{type}});expect(want);
      }
      g._lastBossAt=-1e9; boss(null);
      g._chal={phase:'run'};expect('combat_p1');
    }""")
    assert not errors and not p.evaluate('a.musicDebug().failed'), errors
    assert requests.count('combat_p1') == 1
    p.close()


def test_music_p2(browser):
    p, errors, requests = rig(browser)
    p.evaluate("""()=>{
      g._coveMusicMode=null;
      window.arrive=zone=>{
        g._mmoZoneKey=zone;tick();
        g._scoreVisit.entered-=2100;tick();
      };
      window.tail=()=>{const e=a._musicSlots[a._musicCur].el;e.currentTime=e.duration-1;tick()};
      window.enemy=flags=>({pos:{x:2,z:3},isBoss:true,bossDef:{},hp:18,maxHp:100,...flags});
      window.kill=(m,network=false)=>{m.hp=0;m.dead=true;g.onBossDefeated(m,network);boss(null)};
      arrive('town');
    }""")
    sounding(p, 'town_day')
    # Settled arrivals only. All eight cues must return to the correct long
    # track without looping or firing again on the next director tick.
    for i, key in enumerate(('meadows','whisperwood','catacombs','badlands','frostpeak','breach','infernal','citadel')):
        p.evaluate('([z,n])=>{g.nightFactor=n;arrive(z)}',[key,i%2])
        name = 'p2_'+key
        sounding(p, name)
        assert not p.evaluate('a._musicSlots[a._musicCur].el.loop')
        if i == 0:
            p.evaluate("""g._mmoZoneKey='whisperwood';tick();arrive('meadows')""")
            assert p.evaluate("a._musicWant==='p2_meadows'") and 'p2_whisperwood' not in requests
        p.evaluate('tail()')
        sounding(p, 'catacombs' if key=='catacombs' else 'explore_night' if i%2 else 'explore_day')
        p.evaluate('tick()')
        assert p.evaluate("a._musicWant===a._musicCur")
    # A short re-entry cannot restart a regional introduction.
    p.evaluate("arrive('meadows');tick()")
    assert p.evaluate("a._musicWant==='explore_night'")
    p.evaluate("""g.monsters=Array.from({length:4},()=>enemy({isBoss:false,aggroTimer:1}));tick()""")
    sounding(p, 'combat_p1')
    p.evaluate('g._fightStart-=12000;tick()')
    sounding(p, 'combat')
    p.evaluate('g.monsters=[];tick()')
    assert p.evaluate("a._musicWant==='combat'")
    p.evaluate("g._lastCombatAt=-1e9;tick()")
    sounding(p, 'explore_night')
    # No victory on disengage, distant events, dungeon credit or successor.
    p.evaluate("""()=>{
      const check=()=>{if (g._scoreEnding) throw Error('Spurious victory')};
      const flags={isWorldBoss:true};
      boss(enemy(flags));boss(null);check();
      kill(enemy({...flags,pos:{x:900,z:5}}));check();
      kill(enemy(flags),true);check();
      kill(enemy({...flags,isIncursion:true}));check();
      g._dp={};kill(enemy({...flags,isDepth:true}));check();g._dp=null;
      g.mmoState={endingPending:true};
      kill(enemy({bossDef:{isFinal:true,storyName:'Malakor'},_chapterCleared:true}));check();
      window.wb=enemy({...flags,id:'world-1'});boss(wb);
    }""")
    sounding(p,'boss_epic')
    # The co-op death packet may follow the HUD clearing its target.
    p.evaluate('boss(null);kill(wb,true)')
    sounding(p,'p2_victory')
    p.evaluate("a.playPickup('item',4)")
    p.wait_for_function('db() < -1.8', timeout=1500)
    # A new threat cancels the brass, which must not reappear later.
    p.evaluate("g.monsters=[enemy({isBoss:false,aggroTimer:2})];tick()")
    sounding(p,'combat_p1')
    assert p.evaluate('!g._scoreEnding')
    p.evaluate("""g.monsters=[];g._lastCombatAt=-1e9;g._mq={};
      window.fung=enemy({_mqFung:true,isAdd:true});boss(fung)""")
    sounding(p,'fungaron')
    p.evaluate("""g._mq.finale=true;g._mq.memory=true;kill(fung);
      g._scoreEnding.time-=6000;window.release=a.holdVoice('mq_lyra_after');tick()""")
    sounding(p,'lyra')
    p.evaluate("release();g._cineView='last_time';tick()")
    assert p.evaluate("a._musicWant===null && !!g._scoreEnding")
    p.evaluate("""g._cineView=null;g._mq.memory=false;g._scoreEnding.time-=40000;
      window.tears=a.holdVoice('mw_tears');tick()""")
    assert p.evaluate("a._musicWant==='lyra'")
    p.evaluate("tears();tick()")
    sounding(p,'p2_reprise')
    # Fast-forward past Lyra's story hold before jumping to the last chapter.
    p.evaluate("a._lyraUntil=0;g._mq=null;g._mmoZoneKey='citadel';window.king=enemy({bossDef:{isFinal:true,type:'malakor'}});boss(king)")
    sounding(p,'malakor')
    p.evaluate("king._chapterCleared=true;kill(king)")
    sounding(p,'p2_resolve')
    # Solo memory playback can suspend world ticks. The media callback must
    # suppress the ending, including when a movie is skipped.
    p.evaluate("g._cineView='shatter'")
    p.wait_for_function("a._musicWant===null && !g._scoreEnding",timeout=2000)
    p.evaluate("g._cineView=null;tick()")
    sounding(p,'explore_night')
    assert not errors and not p.evaluate('a.musicDebug().failed'), errors
    p.close()


def test_music_p3(browser):
    p, errors, requests = rig(browser)
    p.evaluate("""() => {
        g._coveMusicMode=null;
        window.seek=(key,t)=>{a._musicSlots[key].el.currentTime=t;tick()};
        window.settle=(zone,night)=>{
          g.nightFactor=night;
          g._mmoZoneKey=zone;
          g._scoreVisit={key:zone,skip:true,entered:performance.now()-3000};
          a._lastInsert=-1e9;
          tick();
        };
    }""")
    for zone, bed, name, at, back in [
        ('meadows','explore_day','p3_fields',208.5,0),
        ('whisperwood','explore_night','p3_nocturne',200.1,0),
        ('catacombs','catacombs','p3_vault',134.4,0),
        ('badlands','explore_night','p3_dust',178.05,178.36),
        ('breach','explore_day','p3_orbit',123.25,123.69),
        ('town','town_day','p3_homecoming',222.9,0),
    ]:
        p.evaluate('([zone,n])=>settle(zone,n)', [zone,int(bed=='explore_night')])
        sounding(p, bed)
        assert name not in requests
        p.evaluate('([bed,t])=>seek(bed,t-4)',[bed,at])
        p.wait_for_function('name=>a._musicSlots[name]?.el.readyState>=3',arg=name,timeout=5000)
        p.evaluate("""([bed,t])=>{
            const release=a.holdVoice('seraphina_greet');
            seek(bed,t+.02);
            if(a._musicWant!==bed)throw Error('Started over speech');
            release();tick();
        }""",[bed,at])
        sounding(p, name)
        assert not p.evaluate('a._musicSlots[a._musicCur].el.loop')
        p.wait_for_function('bed=>a._musicSlots[bed].el.paused',arg=bed,timeout=5000)
        p.evaluate('constCue=>seek(constCue,a._musicSlots[constCue].el.duration-1.5)',name)
        sounding(p, bed)
        assert p.evaluate('([bed,t])=>Math.abs(a._musicSlots[bed].el.currentTime-t)<3',[bed,back])
        p.evaluate('([bed,t])=>seek(bed,t+.05)',[bed,at])
        assert p.evaluate('a._musicWant===a._musicCur')
    p.evaluate("a._lastInsert=-1e9;seek('town_day',222.96)")
    sounding(p, 'p3_homecoming')
    p.evaluate('g._lastCombatAt=performance.now();tick()')
    sounding(p, 'combat_p1')
    p.evaluate("g._lastCombatAt=-1e9;tick()")
    sounding(p, 'town_day')
    assert not errors and not p.evaluate('a.musicDebug().failed'), errors
    p.close()


def fallback(browser):
    p, errors, requests = rig(browser, broken=True, rate=44100)
    for name, target in [('lyra','prologue_intro'),('combat_p1','combat'),('malakor','boss_epic'),('p2_meadows','explore_day'),('p2_victory','explore_day'),('p3_homecoming','town_day'),('catacombs','explore_night')]:
        p.evaluate('name=>a.requestMusic(name)', name)
        sounding(p,target)
        assert requests.count(name)==1
    assert not errors, errors
    p.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='chrome', headless=True, args=[
            '--mute-audio','--autoplay-policy=no-user-gesture-required'])
        test(b)
        test_music_p2(b)
        test_music_p3(b)
        fallback(b)
        b.close()
    print('PASS: eight biomes, six inserts, three endings, combat, voice and SFX priority, interruption, mute, fallback')
