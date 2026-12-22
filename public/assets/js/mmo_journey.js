// Chapter guidance reads the real quest tiers. It never accepts a contract or moves the player on its own.
(() => {
  'use strict';
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO, zones = M.ZONES;
  const chapters = zones.slice(2);
  const forest = {
    meet: ['Ask Ranger Sylwen about the four lost champions', 'syl', 6],
    hounds: ['Protect Sylwen from the hounds', 'syl'],
    oak: ['Inspect the Hollow Oak', 'oak', 8],
    webs: ['Clear the webs around the oak', 'oak'],
    well: ['Follow the trail to Moonwell Glade', 'well', 10],
    matri: ['Defeat the Venomfang Matriarch', 'well'],
    grim: ['Follow the tracks to Grimtooth', 'vault', 12],
    fight: ['Defeat Grimtooth', 'vault']
  };
  const episode = id => window.CR_STORY_DATA[id].ep;
  const giver = id => M.QUEST_GIVERS[id].name;
  const won = (g, id) => !!g.mmoState.chapterWins?.[id];
  const zoneQuests = (g, id) => g._chapterQuests[id];
  const safe = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

  // Read older boss turn-ins without handing out XP or completing any new quests.
  GP.journeyLoad = function () {
    const st = this.mmoState;
    if (!this.questDefs || !st) return;
    this._chapterQuests = Object.fromEntries(zones.map(z => [z.id, this.questDefs.filter(q => q.zone === z.id)]));
    const wins = st.chapterWins ||= {};
    for (const z of chapters) {
      const boss = zoneQuests(this,z.id).find(q => q.kind === 'boss');
      if (['ready','done'].includes(st.quests[boss.id]?.s)) wins[z.id] = true;
    }
    if (wins.citadel && !st.endingChoice) st.endingPending = true;
    if (st.endingChoice) delete st.endingPending;
  };

  GP.journeyVoice = function (key, line) {
    const id = 'arc_' + key, secs = (this.audio?.voiceDuration?.(id) || 5) + .45;
    const who = key === 'infernal' ? 'Relic · Lyra’s recording' : key === 'citadel' ? 'Throne · Lyra’s echo' : 'Lyra · Signal';
    if (window.CR_OP_UI?.voiced) {
      window.CR_OP_UI.voiced(this,id,who,'assets/icons/portrait_lyra.webp',line,secs);
    } else {
      this.storySpeak(this.aiAllies?.[0] || this.player,line,{who,dur:secs});
      this.audio?.playVoice?.(id,3);
    }
  };

  GP.journeyVictory = function (mob) {
    const z = chapters.find(z => z.boss.name === mob.bossDef.name);
    const st = this.mmoState;
    if (!z || !st || won(this,z.id) || st.endingChoice && z.id === 'citadel') return;
    (st.chapterWins ||= {})[z.id] = true;
    mob._chapterCleared = true;
    window.CR_PROGRESS?.(z.id);
    if (z.id === 'citadel') {
      st.endingPending = true;
      setTimeout(() => {
        if (this.mmoState === st && st.endingPending && this.isInWorld && !this.isAnyModalOpen &&
            !this._dp && !this.player.dead && !document.querySelector('#cr-story-ending.on,#cr-dp-inv:not([data-automatic]),#cr-daily.on'))
          this.storyOpenEndingChoice();
      }, 5300);
    }
    this.saveMMOState();
    this.updateStoryTrackerUI();
  };

  GP.journeyBrief = function (id) {
    const st = this.mmoState, note = st.storyChoices?.note;
    if (won(this,id)) return id === 'citadel' ? 'The throne is silent. The road back to the Bastion is yours.' : window.CR_STORY_DATA[id].cliff;
    switch (id) {
      case 'meadows': return 'The mill has stopped, yet I can hear it turning from here. When you’re ready, take a patrol. Every road out of the Bastion starts here.';
      case 'whisperwood': return 'Four champions walked into my forest wearing your crest. I kept their names. I’d like to keep the fifth one off that list.';
      case 'catacombs': return '“My lady.” Moss bows at the sound of Lyra’s voice, then catches himself. “Forgive me. There’s a face on an old tomb…” ' +
        (note === 'hide' ? 'For the first time, you tell Lyra about the warning on the blade.' : note === 'confront' ? 'Lyra whispers through the signal. “He knows who wrote that warning.”' : 'He turns the burial roll towards you.');
      case 'badlands': return 'Your seal was stamped into the sand below a layer of glass. Only Ignaroth burned hot enough to leave that mark.';
      case 'frostpeak': return 'I heard you calling from the glacier long before I saw you on the pass. Come closer. Tell me if you hear it too.';
      case 'breach': return 'The instruments keep picking up a second heartbeat inside that relic. Every time the sky opens, it grows fainter.';
      case 'infernal': return 'An echo of a woman crossed the cinders without leaving a single print. At the gate she turned and asked if you still remembered her.';
      case 'citadel': return 'I left this echo here in case I forgot again. Find the clock that runs backwards. At the last stroke, you’ll see the way to Malakor.';
    }
  };

  // Only the highest unlocked tier blocks a boss contract. Lower-tier leftovers remain optional.
  function nextContract(g,id,training) {
    const qs = zoneQuests(g,id), level = g.player.level;
    let best, score = -1, need;
    for (const q of qs) {
      if (q.kind === 'travel' || (q.kind === 'explore' && g.wwHoldsSite?.(q))) continue;
      const status = g.questStatus(q);
      if (status === 'done' || status === 'locked') continue;
      if (status === 'available' && level < q.minLevel) {
        need = Math.min(need || Infinity, q.minLevel);
        continue;
      }
      const rank = (status === 'ready' ? 100 : 0) + q.tier*10 + (status === 'active' ? 5 : 0)
        + (q.kind === 'explore' ? 2 : q.kind === 'elite' ? 1 : 0);
      if (rank > score) { score = rank; best = q; }
    }
    if (!best) {
      const gate = training || need || 50;
      if (g.player.level < gate && g.worldGen?.camps) {
        const goal = g.patrolObjective(id,gate);
        if (goal) return {id:goal.id,text:goal.progress};
      }
      return {text:'Visit '+giver(id)+' for new contracts'};
    }
    const status = g.questStatus(best);
    const text = status === 'ready' ? 'Report to '+giver(id)+' · '+best.title
      : status === 'active' ? g.questProgressText(best) : giver(id)+' · '+best.title;
    return {id:best.id, text:training ? 'Train to Lv '+training+' · '+text : text};
  }

  GP.journeyBoard = function (id) {
    const qs = zoneQuests(this,id), boss = qs.find(q => q.kind === 'boss');
    const state = this.questStatus(boss);
    let tip = {available:'Boss contract available',active:'Boss contract in progress',ready:'Boss defeated · Turn in your contract',done:'Boss contract complete'}[state];
    if (state === 'locked') {
      const tier = qs.find(q => this.questStatus(q) === 'locked').tier - 1;
      const done = qs.filter(q => q.tier === tier && this.questStatus(q) === 'done').length;
      tip = 'Step '+(tier+1)+' of 4 · '+done+'/2 contracts turned in';
    } else if (state === 'available' && this.player.level < boss.minLevel) tip = 'Boss contract opens at Lv '+boss.minLevel;
    return '<div class="jq-step">'+safe(tip)+' · Boss hunt · '+safe(boss.fieldTarget || boss.target)+'</div>';
  };

  GP.journeyPlan = function () {
    const st = this.mmoState, lv = this.player.level;
    if (!st || !this._chapterQuests || this._dp || this._op) return null;
    if (st.endingPending) return {head:'Chrono Citadel',text:'Malakor has fallen · Decide the fate of the throne',action:'Choose'};
    if (st.endingChoice) {
      if (!this.dpCheckpoint) return null;
      const q = zoneQuests(this,'citadel').find(q => q.kind === 'boss');
      if (this.questStatus(q) === 'ready') return {head:'Chrono Citadel · Victory',text:'Return to Lyra’s Echo for your reward',id:q.id};
      if (lv < 50) return {head:'Rift Depths · Opens at Lv 50',...nextContract(this,'citadel',50)};
      return {head:'Rift Depths · Endless dungeon',text:'Floor '+this.dpCheckpoint()+' · Earn Paragon XP',action:'Enter'};
    }
    const mq = st.opening?.mq;
    if (this.mqWatchPending?.() || (mq && mq.s !== 'done') || (!mq && (st.opening?.stage || 0)<7 && lv<12)) return null;
    const stage = st.ww?.s || (lv > 16 ? 'skip' : 'meet');
    if (forest[stage]) {
      const [text,,gate] = forest[stage];
      if (lv < gate) return {head:'Whisperwood · '+text,...nextContract(this,lv<6?'meadows':'whisperwood',gate)};
      return {head:'Whisperwood · Those Before You',text,id:'story:forest'};
    }
    for (const z of chapters) {
      const id = z.id, head = episode(id), prev = zones[zones.indexOf(z)-1].id;
      const qs = zoneQuests(this,id);
      const boss = qs.find(q => q.kind === 'boss');
      if (this.questStatus(boss) === 'ready') return {head,text:'Report to '+giver(id)+' for your reward',id:boss.id};
      if (won(this,id)) continue;
      const travel = zoneQuests(this,prev).find(q => q.target === id && q.kind === 'travel');
      const status = this.questStatus(travel);
      // The previous board can offer passage up to three levels before the
      // recommended entry level. Respect an accepted trip through turn-in.
      if (status === 'active' || status === 'ready')
        return {head,text:'Report to '+giver(id)+' · '+z.name,id:travel.id};
      if (lv < z.lv[0]) return {head:z.name+' · Lv '+z.lv[0],...nextContract(this,prev,z.lv[0])};
      if (status === 'available' && this.currentZone === prev)
        return {head,text:giver(prev)+' · '+travel.title,id:travel.id};
      const job = nextContract(this,id);
      if (this.currentZone !== id && job.id && this.questStatus(this.questById[job.id]) === 'available') job.text = z.name+' · Meet '+giver(id);
      return {head,...job};
    }
    return null;
  };

  GP.journeyForestTarget = function () {
    const stage = this.mmoState.ww?.s || 'meet', step = forest[stage];
    if (!step || this.player.level < step[2]) return null;
    const sites = this.wwSites();
    if (!sites) return null;
    const pos = sites[step[1]];
    return {id:'story:forest',x:pos.x,z:pos.z,title:step[0],action:stage === 'meet'?'npc':'explore',zoneId:'whisperwood'};
  };

  GP.journeyGo = function (action,id) {
    if (this._dp || this.player.dead) return;
    if (action === 'Enter' && !this.dpUnlocked()) return;
    if (this.isAnyModalOpen) this.closeModals(true);
    document.getElementById('cr-wb-card')?.remove();
    if (action === 'Choose') this.storyOpenEndingChoice();
    else if (action === 'Enter') this.dpEntryCard('gate');
    else if (id) this.onTrackerQuestClick(id);
  };

  GP.journeyCard = function (plan) {
    const go = plan.action || (plan.id && this._autoRun?.target?.questId === plan.id ? 'Stop' : 'Go');
    const tag = plan.id || plan.action ? 'button' : 'div';
    const attrs = tag === 'button' ? `type="button" onclick="window.game.journeyGo('${go}','${plan.id || ''}')"` : '';
    return `<${tag} class="jq-guide" ${attrs}><span><b>${safe(plan.head)}</b>${safe(plan.text)}</span>${attrs ? '<em>'+go+'</em>' : ''}</${tag}>`;
  };

  GP.journeyLog = function () {
    const st = this.mmoState, plan = this.journeyPlan(), f = st.lyraFrags || {};
    const missing = zones.slice(0,7).filter(z => !f[z.id]);
    const rows = zones.map((z,i) => {
      const done = i===0 ? st.opening?.mq?.watch === 'done' : i===1 ? st.ww?.s==='done' : won(this,z.id);
      const title = i===0 ? 'I–II · Meadow Watch' : episode(z.id).replace('EPISODE ','');
      const label = done ? 'Cleared' : 'Lv '+z.lv.join('–');
      const detail = done && i >= 2 && i < 7 ? window.CR_STORY_DATA[z.id].bossLine : giver(z.id);
      return `<li class="${done?'cleared':''}"><b>${safe(title)}</b><span>${label}</span><small>${z.name} · ${safe(detail)}</small></li>`;
    }).join('');
    const farm = !this._dp && this.dpUnlocked?.() && !st.endingPending && plan?.action !== 'Enter'
      ? this.journeyCard({head:'Rift Depths · Endless dungeon',text:'Floor '+this.dpCheckpoint()+' · Earn Paragon XP',action:'Enter'}) : '';
    return (plan ? this.journeyCard(plan) : '')+farm+`<details class="jq-atlas"><summary>Road to Malakor · ${7-missing.length}/7 Signal Fragments</summary>
      <ol>${rows}</ol><p>${missing.length ? 'Look for violet light in '+missing.map(z=>z.name).join(', ')+'.' : 'All seven fragments recovered.'}</p></details>
      <div class="jq-foot">Lv 50 · Rift Depths, east of the Bastion · Earn unlimited Paragon levels and spend points in Journey. Checkpoints every 5 floors.</div>`;
  };
  const css = document.createElement('style');
  css.textContent = `
    #mmo-quest-modal .modal-box {background:linear-gradient(140deg,#18202b,#0b1019 54%);border:1px solid #83704b;box-shadow:0 16px 60px #000b;border-radius:5px;max-height:88dvh;display:flex;flex-direction:column}
    #mmo-quest-modal .modal-hero-banner {flex-shrink:0;padding:16px 22px;border-bottom:1px solid #af925844}
    #mmo-quest-modal #mmo-quest-title {font:600 23px Cinzel,serif;color:#fff0cc;letter-spacing:.035em}
    #mmo-quest-modal #mmo-quest-sub {color:#c2bdaf!important}
    #mmo-quest-body {overflow:auto;min-height:0;padding:14px 20px 20px;scrollbar-color:#796543 #0c1119;scrollbar-width:thin;text-align:left;font:13px/1.5 'Plus Jakarta Sans',sans-serif;color:#e0ded7}
    #mmo-quest-body .mmo-quest-card {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 16px;background:linear-gradient(100deg,#25283180,#171b2500);border:1px solid #bba78130;border-left:2px solid #957a47;border-radius:2px;margin:8px 0;box-shadow:none}
    #mmo-quest-body .mmo-quest-card.ready {border-left-color:#86dbbf;background:linear-gradient(100deg,#19383499,transparent)}
    .jq-copy h3 {font:600 17px/1.3 Cinzel,serif;letter-spacing:.02em;color:#fff0d0;margin:4px 0}
    .jq-copy p,.jq-atlas p {margin:4px 0 7px;color:#ceced1}
    .jq-copy strong {display:block;font-size:12px;color:#9fdad5}
    .jq-copy small,.jq-actions small,.jq-atlas small {display:block;color:#dbbf89;font-size:11.5px}
    .jq-meta,#mmo-quest-body .mmo-quest-sec,.jq-guide b {display:block;font:700 10px/1.5 'Plus Jakarta Sans',sans-serif;letter-spacing:.115em;text-transform:uppercase;color:#dab877}
    #mmo-quest-body .mmo-quest-sec {margin:16px 0 6px}
    .jq-brief {font:italic 17px/1.45 Georgia,serif;color:#f1e4ce;margin:0 0 10px}
    .jq-step,.jq-foot {font-size:12px;color:#cbb382;border-block:1px solid #c9a86a33;padding:8px 0;margin:8px 0}
    .jq-actions {flex:0 0 99px;text-align:center}
    .jq-action {width:100%;cursor:pointer;color:#181109;font:700 12px 'Plus Jakarta Sans',sans-serif;background:linear-gradient(110deg,#cc9f63,#ffe3a5);border:1px solid #ffdc99;padding:9px 4px;border-radius:2px}
    .jq-action.minor {margin-top:5px;color:#bdc1c9;background:transparent;border-color:transparent;font-weight:500}
    .jq-action:is(:hover,:focus-visible) {filter:brightness(1.15);border-color:#ffe5b8}
    .jq-guide {box-sizing:border-box;width:100%;display:flex;gap:8px;align-items:center;justify-content:space-between;text-align:left;color:#f4ecdc;background:linear-gradient(105deg,#6d4e2570,#171923d9);font:500 12px/1.45 'Plus Jakarta Sans',sans-serif;padding:9px 10px;border:1px solid #be9e5f70;border-radius:2px;margin:0 0 6px}
    .jq-guide b {margin-bottom:3px}
    button.jq-guide {cursor:pointer}
    .jq-guide em {font:700 11px 'Plus Jakarta Sans',sans-serif;color:#ffdc97;border-bottom:1px solid #be9e5f77}
    button.jq-guide:is(:hover,:focus-visible) {border-color:#e6bd76}
    .jq-atlas summary {cursor:pointer;padding:6px 0;color:#f4e0b8;font-weight:600}
    .jq-atlas ol {list-style:none;padding:0;margin:4px 0}
    .jq-atlas li {display:grid;grid-template-columns:1fr auto;border-top:1px solid #c9a86a22;padding:7px 0;color:#d5b980;font-size:12px}
    .jq-atlas li.cleared {color:#96d9c1}
    .jq-atlas small {grid-column:1/-1;color:#c7c5c1}
    @media(max-width:600px) {
      #mmo-quest-body {padding:10px}
      #mmo-quest-body .mmo-quest-card {display:block}
      .jq-actions {display:flex;gap:10px;margin-top:8px}
      .jq-action.minor {margin:0}
      #mmo-quest-modal .modal-hero-banner {padding:9px;flex-wrap:wrap}
      #mmo-quest-modal #mmo-quest-title {font-size:17px}
    }
  `;
  document.head.appendChild(css);
})();
