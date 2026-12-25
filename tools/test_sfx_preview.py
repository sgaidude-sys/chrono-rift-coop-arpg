"""Run with python tools/test_sfx_preview.py. Only local assets are accessible."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'public'
html = (ROOT / 'index.html').read_text(encoding='utf8')
engine = html[html.index('    class ChronoAudioEngine {'):html.index('    function createGameRenderer(canvas)')]


def check(browser, mode, rate):
    page = browser.new_page()
    loaded = []
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def route_audio(route):
        url = urlsplit(route.request.url)
        if url.netloc != 'localhost':
            route.abort()
        elif url.path == '/':
            route.fulfill(content_type='text/html', body='<!doctype html><title>Audio check</title>')
        elif '/polish/' in url.path and mode == 'missing':
            route.fulfill(status=404, body='')
        elif mode == 'invalid' and ('/polish/' in url.path or 'combat-p1.mp3' in url.path):
            route.fulfill(content_type='audio/mpeg', body='invalid')
        else:
            p = (ROOT / url.path.lstrip('/')).resolve()
            assert ROOT in p.parents and p.is_file(), p
            if p.suffix == '.mp3':
                loaded.append(p)
            route.fulfill(path=p)

    page.route('**/*', route_audio)
    page.goto('http://localhost/' + ('?sfx=original' if mode == 'original' else '' if mode == 'preview' else '?sfx=polish'))
    page.add_script_tag(content=engine + """
      window.MMO = {};
      class ChronoRiftCoOpGame {}
      ChronoAudioEngine.prototype.setZone = function () {};
      window.AudioContext = class {constructor(){return new OfflineAudioContext(2,1024, %d)}};
    """ % rate)
    for name in ('mmo_audio', 'mmo_sfx'):
        page.add_script_tag(path=ROOT / 'assets/js' / (name + '.js'))
    status = page.evaluate("""async () => {
      const a = new ChronoAudioEngine();
      a.init();
      await Promise.resolve();
      await Promise.all([...Object.values(a._loading),...Object.values(a._soundBanks || {}),a._combatMixLoad]);
      const keys = Object.keys(a.buffers);
      const energy = {}, bad = [];
      let bytes = 0;
      for(const [k,buf] of Object.entries(a.buffers)){
        const x = buf.getChannelData(0);
        let peak = 0;
        for (let i=0;i<x.length;i++) peak=Math.max(peak,Math.abs(x[i]));
        if (!(peak > .001)) bad.push(k);
        if (k.startsWith('step_')) energy[k]=Math.round(1000*x.findIndex(s=>Math.abs(s)>.02*peak)/buf.sampleRate);
        bytes+=buf.length*buf.numberOfChannels*4;
      }
      const trace = [];
      // Repeated requests for an on-demand bank should share a single decode.
      const lazy = Object.keys(a._soundBanks || {});
      await Promise.all([a.preparePassage?.(),a.preparePassage?.(),a.prepareRiding?.(),a.prepareRiding?.(),
                         a.prepareMastery?.(),a.prepareMastery?.(),
                         ...['omens','duels','claims','market','hamlet','wilds','depths','gusts'].flatMap(k=>[a.prepareSfx?.(k),a.prepareSfx?.(k)])]);
      let deferredBytes=0;
      for (const [k,buf] of Object.entries(a.buffers)) {
        if (keys.includes(k)) continue;
        const x=buf.getChannelData(0);
        if (!x.some(v=>Math.abs(v)>.001) || x.some(v=>!Number.isFinite(v)||Math.abs(v)>1)) bad.push(k);
        deferredBytes+=buf.length*buf.numberOfChannels*4;
      }
      const play = a.playSample;
      const phase6 = Object.keys(a.buffers).filter(k=>/^(rc_|p6_)/.test(k));
      const boss=[], claims=[], at=a.playAt;
      a.playAt=(k,p)=>boss.push([k,p.x,p.z]);
      a.listener={x:0,z:0,yaw:0};
      const m={pos:{x:3,z:9},modelKey:'sf/mycelord'};
      const cast=()=>a.startBossSound(m,'meteors',{pts:[[4,6],[0,1],[1,7]]});
      const strike=cast();
      strike?.(); strike?.(); strike?.();
      const cancelled=cast();
      m.dead=true; cancelled?.(); m.dead=false;
      const hidden=cast();
      a.muted=true; hidden?.(); a.muted=false; hidden?.();
      a.playSample=k=>claims.push(k);
      a.playClaim?.('rc_ready');
      a.playClaim?.('rc_gift');
      a.playClaim?.('rc_claim');
      a._rewardAt=-Infinity;
      a._levelAt=a.ctx.currentTime;
      a.playClaim?.('rc_daily');
      a._levelAt=-Infinity;
      a.playClaim?.('rc_bounty');
      a._rewardAt=-Infinity;
      a.playAt=at;
      a.listener=null;

      a.playSample = k => { trace.push(k); return true; };
      if (a.buffers.fs_gold_pile) {
        for(let i=0;i<20;i++) a.playPickup('gold');
        a.playPickup('item',4,true);
        a.playPickup('item',4);
        for(let tier=2;tier<=6;tier++) a.playDropChime(tier);
        await Promise.resolve();
        a.playRelease(true,false);
        a.playRelease(false,false);
        for(const c of ['ranger','arcanist','vanguard','berserker']) a.playSkillSfx(c,2);
        a.playBossCue('sfx_impact',2.1,.22);
        a.playBossCue('mecha_impact',.8,.6);
        a.playBossCue('summon',.6,.6);
        a.playBossCue('fs_swing_heavy',.72,.65);
        for(const c of ['vanguard','ranger','arcanist','berserker']) {
          if (!a.playSkillSfx(c,3) || !a.playSkillSfx(c,4)) throw Error(c);
        }
        a.playRoll(); a.playRoll();
        a.playPassage('burn'); a.playPassage('portalstep');
        a.playMount(false,true); a.playMount(true,true);
        const mt = {id:'land',pace:1};
        a.playRideCycle(mt,false);
        if (a._ride) throw Error('Idle hooves');
        // The model has not arrived yet. No render callback is necessary for
        // the next four seconds of gallop, and all pending sources are stoppable.
        const game = { player:{ _mount:mt }, isInWorld:true, keys:{ w:true } };
        a.rideInput(game,'w');
        const r=a._ride;
        if (r.queue.length !== 8 || r.queue[0].at !== 0) throw Error('Late first contact');
        for (const [i,t] of r.queue.entries()) {
          if (Math.abs(t.at-i*8/15)>.001 || !t.src.buffer) throw Error('Unsteady gallop');
        }
        mt.active={time:.1,getClip:()=>({duration:2/3})};
        for (let i=0;i<20;i++) a.playRideCycle(mt,true);
        a.stopRide({});
        if(a._ride!==r || r.queue.length!==8) throw Error('Repeated or remote mount');
        for (const id of [0,1,2]) {
          const x=a.buffers['p3_canter_'+id].getChannelData(0);
          let peak=0;
          for(const s of x) peak=Math.max(peak, Math.abs(s));
          const ms=x.findIndex(s=>Math.abs(s)>=peak*.1)*1000/a.ctx.sampleRate;
          if(ms<3 || ms>15) throw Error('Hoof onset '+ms);
        }
        game.keys.w=false;
        a.rideInput(game,'w');
        if(a._ride) throw Error('Gallop continued');
        game.keys.d=true;
        a.rideInput(game,'d');
        window.game={audio:a};
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
        if(a._ride) throw Error('Hidden tab');
        delete document.hidden;
        delete window.game;
        window.CR_CG={muted:true};
        a.rideInput(game,'d');
        if(a._ride) throw Error('Platform mute');
        delete window.CR_CG;
        const drake={id:'fly'};
        a.playRideCycle(drake,false);
        if(Math.abs(a._ride.queue[0].at-.39)>.001) throw Error('Hover');
        a.playRideCycle(drake,true);
        if(Math.abs(a._ride.queue[0].at-.26)>.001 ||
           a._ride.queue[0].src.buffer!==a.buffers.p3_wing_a ||
           a._ride.queue[1].src.buffer!==a.buffers.p3_wing_b) throw Error('Downstroke');
        a.setMuted(true);
        if(a._ride) throw Error('Queued after mute');
        a.setMuted(false);
        for (const k of ['signal','vanguard','ranger','arcanist','berserker','oath']) a.playHerald(k);
        a.playCardHover(); a.playCardHover();
        for (const k of ['electro_charged','overload','superconduct','freeze','melt','vaporize'])
          for (let j=0;j<12;j++) a.playReaction(k);
        for (const k of ['attune','waypoint','gate','descend','clear']) a.playExpedition('xp_'+k);
        a._rewardAt=-1;
        a.playExpedition('xp_checkpoint');
        a.playLootChime();
        a._rewardAt=-1;
        a._levelAt=0;
        a.playExpedition('xp_clear');
        // Same-frame hostile packs collapse to one contact. A stronger
        // hit may still cut through, and mustn't eat the player's own attack.
        for(let i=0;i<12;i++) if(!a.playInjury(3,100,80)) throw Error('Hurt');
        a.playInjury(13,100,70); a.playInjury(20,100,50);
        a._hurtAt=-1;
        a.playInjury(6,100,40); a.playInjury(40,100,0);
        a.playFeedback('p5_pulse',.32); a.playFeedback('p5_pulse',.32);
        a.playFeedback('p5_save',.34); a.playFeedback('p5_fall',.39);
        a.playExpedition('xp_waypoint');
        for (const key of ['p5_check','p5_lesson','p5_tear','p5_oak','p5_fragment','p5_relic',
                           'p5_count','p5_duel','p5_medal','p5_charge','p5_glint','p5_drill',
                           'mp_node','mp_keystone','mp_reset','mp_point','mp_rise','mp_settle']) {
          if (!a.playFeedback(key,.2)) throw Error(key);
        }
        a.muted=true;
        a._hurtAt=-1;
        a.playInjury(35,100,12); a.playFeedback('p5_duel',.18); a.playFeedback('mp_node',.32);
        a.playHerald('ranger'); a.playExpedition('xp_attune'); a.playReaction('freeze');
        a.playRideCycle(drake,true);
        if(a._ride) throw Error('Muted ride');
        a.playRoll(); a.playMount(true,false); a.playPassage('flyby',.74);
        a.playSkillSfx('ranger',4);
        a.playPickup('item',6);
        a.playLootChime();
        a.playRelease(true,true);
        a.playSkillSfx('vanguard',2);
        a.playDropChime(6);
        await Promise.resolve();
        a.muted=false;
      }
      a.playSample=play;
      const amb = await Promise.all(['breach','catacombs'].map(k=>a.loadBuffer('amb_'+k,'assets/audio/ambience/'+k+'.mp3')));
      if(!a.buffers.p3_rush){
        if(a.playSkillSfx('vanguard',3)||a.playRoll?.()||a.playPassage?.('tether')||a.playMount?.(true,true)
           ||a.playReaction?.('freeze')||a.playExpedition?.('xp_gate')||a.playInjury?.(7,100,50)
           ||a.playFeedback?.('p5_duel',.23)||a.playFeedback?.('mp_rise',.43))
          throw Error('Preview suppressed the stock fallback');
      }
      const phase7 = Object.keys(a.buffers).filter(k => k.startsWith('p7_'));
      const envBytes = phase7.reduce((n,k)=>n+a.buffers[k].length*4,0);
      if (a.updateEnvironment) {
        // Step the audio scene explicitly, without loading or advancing game state.
        const scene = {isInWorld:true,player:{},_mmoZoneKey:'town',moteU:{uShelter:{value:0}}};
        Object.defineProperty(a.ctx,'state',{value:'running',configurable:true});
        a.listener={x:-11,z:6,yaw:0};
        const tick=()=>{ if (a._env) a._env.check=a._env.next=0; a.updateEnvironment(scene); };
        tick(); tick();
        if (phase7.length) {
          if (a._ambientDetail?.src.buffer!==a.buffers.p7_smith) throw Error('smith position');
          const smith=a._ambientDetail;
          tick(); if (smith!==a._ambientDetail) throw Error('ambient overlap');
        } else if (a._ambientDetail) throw Error('missing bank');
        scene.cutsceneActive=true; tick();
        if (a._ambientDetail) throw Error('scene interrupted');
        scene.cutsceneActive=false;
        if (phase7.length) {
          for (const [x,z,key] of [[-11.2,15.2,'vials'],[-10.4,24.4,'crates'],[13.2,22.8,'latch'],[13,13,'font']]) {
            a.listener={x,z,yaw:0}; tick();
            if(a._ambientDetail?.src.buffer!==a.buffers['p7_'+key]) throw Error(key);
            scene.isAnyModalOpen=true; tick(); scene.isAnyModalOpen=false;
          }
          a.listener={x:45,z:0,yaw:0}; a._env.last={}; tick();
          if (a._ambientDetail) throw Error('town falloff');
          a.muted=true; a.listener={x:-11,z:6,yaw:0}; tick(); a.muted=false;
          if (a._ambientDetail) throw Error('ambient mute');
        }
        scene._cove={on:true};
        tick();tick();
        if (a._ambientDetail) throw Error('loading the shore');
        scene._cvS={step:'wake'};tick();
        if (a._ambientDetail) throw Error('wake scene');
        scene._cvS.step='walk';
        tick();tick();
        if (phase7.length && a._ambientDetail?.src.buffer!==a.buffers.p7_gull) throw Error('coast');
        a.bossActive=true; tick();
        if (a._ambientDetail) throw Error('ambient combat');
        a.bossActive=false; scene._cove.on=false; scene._mmoZoneKey='breach';
        scene._dp={band:2,zone:'breach'};tick();
        await Promise.resolve();
        if(a.amb.current!=='catacombs'||!a._env.reflect) throw Error('Depths interior');
        a.playSample('step_stone_1',1,.32);
        if (!a._stepWalls) throw Error('missing stone reflections');
        scene._dp=null;tick();
        await Promise.resolve();
        if(a.amb.current!=='breach'||a._env.reflect) throw Error('Depths exit');
        delete a.ctx.state;
      }
      return {keys,trace,phase7,envBytes,phase6,boss,claims,bad,bytes,energy,lazy,deferredBytes,amb:amb.map(b=>b?.duration),jet:a.buffers.fs_dragon_jet?.duration,
         stereo:a.buffers.fs_ult_ranger?.numberOfChannels,combat:!!a._combatMix};
    }""")
    assert not errors, errors
    assert not status['bad'], status['bad']
    assert min(status['amb']) > 45
    assert {'fs_hit_1','fs_dragon_roar_flyby','vo_cr_demon_death_0','arcane_orb','ui_select','step_grass_1'} <= set(status['keys'])
    if mode == 'preview':
        assert abs(status['jet']-1.90)<.001 and status['stereo']==2
        assert status['combat'] and len(status['keys']) == 180
        assert not {'riding','passage','mastery','omens','duels','claims','market','hamlet','wilds','depths','gusts'}.intersection(status['lazy'])
        assert len(status['phase7']) == 20, status['phase7']
        assert abs(status['envBytes'] - 4*rate*41.950) <= 44, status['envBytes']
        assert len(status['phase6']) == 27, status['phase6']
        assert status['boss'] == [['p6_root',3,9],['p6_pod',0,1],['p6_root',3,9],['p6_root',3,9]], status['boss']
        assert status['claims'] == ['rc_ready','rc_claim','rc_bounty'], status['claims']
        assert {'p3_cast','p3_ember','p3_bones','p3_slime','p3_claw','p3_maul'} <= set(status['keys'])
        assert status['deferredBytes'] > 0
        assert status['trace'][0] in ('fs_gold_0','fs_gold_1','fs_gold_2')
        assert status['trace'][1:] == [
            'fs_loot_relic','fs_drop_chrono','p2_bow','p2_orb','p2_volley','p2_lift',
            'p2_guard','p2_axes','fs_boss_tick','fs_boss_gears','fs_boss_portal','fs_boss_blade',
            'p3_rush','p3_banner','p3_vault','p3_rain','p3_blink','p3_freeze','p3_leap','p3_frenzy',
            'p3_roll_a','p3_roll_b','p3_burn','p3_portalstep','p3_saddle','p3_takeoff',
            'p4_signal','p4_vanguard','p4_ranger','p4_arcanist','p4_berserker','p4_oath','ui_hover',
            'p4_electro_charged','p4_overload','p4_superconduct','p4_freeze','p4_melt','p4_vaporize',
            'xp_attune','xp_waypoint','xp_gate','xp_descend','xp_clear','xp_checkpoint',
            'p5_hurt_a','p5_crush','p5_hurt_b','p5_pulse','p5_save','p5_fall',
            'p5_check','p5_lesson','p5_tear','p5_oak','p5_fragment','p5_relic',
            'p5_count','p5_duel','p5_medal','p5_charge','p5_glint','p5_drill',
            'mp_node','mp_keystone','mp_reset','mp_point','mp_rise','mp_settle'
        ], status['trace']
        assert len(loaded) == len(set(loaded)), 'duplicate requests'
        assert max(status['energy'].values()) < 25, status['energy']
        print('Footstep onset, ms',status['energy'])
    if mode != 'preview':
        assert not status['phase7']
    if mode in ('missing', 'invalid'):
        assert 'fs_dragon_jet' not in status['keys']
        assert [k for k,x,z in status['boss']] == ['fire_whoosh','fire_impact','fire_whoosh','fire_whoosh']
        assert not status['claims'] and not status['phase6']
    if mode == 'original':
        assert not (status['boss'] or status['claims'] or status['phase6'])
    if mode in ('original','invalid'):
        assert not status['combat'] and len(status['keys'])==85
    preload = [p for p in loaded if p.stem not in ('breach','catacombs','riding','passage','mastery','omens','duels','claims','market','hamlet','wilds','depths','gusts')]
    print(mode, rate, len(status['keys']), 'buffers,', len(preload), 'requests,',
          sum(p.stat().st_size for p in preload), 'encoded bytes,', status['bytes'], 'PCM bytes',flush=True)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True, args=['--mute-audio'])
        for mode in ('preview','original','invalid','missing'):
            check(browser, mode, 48000)
        check(browser, 'preview', 44100)
        browser.close()
