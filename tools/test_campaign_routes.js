// Run with python -B tools/test_web_build.py --campaign. This is a localhost
// accelerated navigation test, not a damage, rendering or leveling-speed test.
() => {
  const g = window.game, p = g.player, w = g.worldGen, state = g.mmoState;
  if (location.hostname !== '127.0.0.1' || g.roomCode !== 'TEST-COVE' || g.heroSaveToken !== 'g_returning')
    throw Error('Expected isolated local guest');
  state.opening.mq.watch = 'done';
  state.ww = { s: 'done' };
  const distance = o => Math.hypot(p.pos.x - o.x, p.pos.z - o.z);
  const realTime = Date.now, random = Math.random;
  let clock = 1812000000000, quest = '', phase = '', runs = 0, kills = 0, waits = 0, gates = 0;
  const bosses = [], steps = [];
  function check(ok, reason) {
    if (!ok) throw Error(quest+' '+phase+' '+reason+' at '+[p.pos.x, p.pos.z].map(Math.round));
  }
  function match(c, q) {
    if (q.kind === 'elite') return c.elite?.name === q.target;
    if (q.kind === 'boss') return c.boss?.name === q.target;
    return c.mob?.type === q.target && !c.elite;
  }
  function populate(q) {
    // Stream actual quest enemies. Skip the unrelated armies and their models
    // while running thousands of physics ticks between rendered frames.
    g.updateRoamCamps(0.5);
    g.updateCamps();
    if (g._campQueue) g._campQueue = g._campQueue.filter(j => match(j.c, q));
    for (let i = 0; i < 100 && g._campQueue?.length; i++) g.drainCampWork();
  }
  function run(q, task) {
    quest = q.id;
    phase = task;
    const hunt = task === 'hunt';
    g.closeModals(true);
    if (hunt) populate(q);
    const target = g.getQuestObjective(q.id);
    check(target, 'missing map target');
    g.journeyGo('Go', q.id);
    check(g._autoRun?.target.questId === q.id, 'Go did not start');
    runs++;
    for (let n = 0; n < 30000 && g._autoRun; n++) {
      clock += 50;
      // A nearby unrelated touch lock must not end a distant quest route.
      const distract = n === 0 && hunt && distance(target) > 30;
      if (distract) g._touchTarget = {pos: p.pos.clone()};
      g.updateAutoRun(.05);
      if (distract) {
        g._touchTarget = null;
        check(g._autoRun, 'interrupted by unrelated touch target');
      }
      g.updatePlayer(.05);
      if (n % 10 === 0) {
        g.currentZone = w.zoneIdAt(p.pos.x, p.pos.z);
        g.updateQuestExplore();
        if (hunt) populate(q);
      }
      if (n % 95 === 0) g.ensureNearbyOutposts(true);
      if (g._autoRun?.waiting && q.kind === 'elite' && !waits) {
        check(distance(w.camps.find(c => match(c,q))) >= 30, 'camping inside respawn radius');
        check(g.questProgressText(q).includes('Waiting'), 'missing respawn message');
        waits++;
      }
    }
    check(!g._autoRun, 'timed out');
    if (task === 'scholar') {
      check(g.activeInteractable?.id === 'npc_scholar', 'missed Lorekeeper Aldous');
      g.triggerInteract();
      g.claimQuestReward('archonBoss');
      check(g.quests.archonBoss.state === 'completed', 'town hand-in');
      g.closeModals(true);
      return;
    }
    if (hunt) {
      populate(q);
      const nearby = g.monsters.filter(m => !m.dead && distance(m.pos) < 16 &&
        (q.kind === 'elite' ? m.isElite && m.name.includes(q.target) :
         q.kind === 'boss' ? m.isBoss && m.bossDef.name === q.target :
         !m.isElite && !m.isBoss && m.typeKey === q.target));
      check(nearby.length, 'stopped without a live '+q.target);
      for (const m of nearby) {
        if (g.questStatus(q) !== 'active') break;
        kills++;
        if (m.isBoss) {
          g.handleMonsterDeath(m, false);
          check(state.chapterWins[q.zone], 'missing chapter credit');
          bosses.push(m.name);
        } else {
          m.dead = true;
          m.hp = 0;
          g.grantKillRewards(m, false);
        }
      }
      return;
    }
    const accept = task === 'accept';
    const dest = !accept && q.kind === 'travel' ? q.target : q.zone;
    check(g.activeInteractable?.id === 'qg_'+dest, 'missed giver in '+dest);
    if (!accept) check(g.questStatus(q) === 'ready', 'objective incomplete');
    if (q.kind === 'travel' && !accept) check(g.journeyPlan()?.id === q.id, 'lost travel guidance');
    g.triggerInteract();
    const button = document.querySelector('#mmo-quest-body [data-quest="'+q.id+'"] .jq-action');
    check(button?.textContent === (accept ? 'Accept' : 'Turn in'), 'missing board action');
    button.click();
    check(g.questStatus(q) === (accept ? 'active' : 'done'), 'wrong quest state');
    g.closeModals(true);
  }
  function levelTo(lv) {
    if (p.level < lv) gates++;
    for (let i = 0; p.level < lv && i < 50; i++) g.gainXP(MMO.xpToNext(p.level) - p.xp, false);
    check(p.level >= lv, 'level gate');
  }
  try {
    Date.now = () => clock;
    Math.random = ChronoWorld.mulberry32(2026);
    g.openNPCModal('scholar');
    g.acceptQuest('archonBoss');
    g.closeModals(true);
    for (const z of w.zones.slice(2)) {
      levelTo(z.lv[0]);
      for (const q of g.questDefs.filter(q => q.zone === z.id)) {
        quest = q.id;
        check(g.questStatus(q) === 'available', 'did not unlock');
        levelTo(q.minLevel);
        run(q, 'accept');
        if (q.kind === 'travel') check(g.journeyPlan()?.id === q.id, 'travel hidden by level gate');
        if (q.kind === 'elite' && !waits) {
          // Simulate someone clearing this camp just before we arrive.
          const c = w.camps.find(c => match(c,q));
          Object.assign(g.getCampState(c).slots[0], {alive:false, spawnedOnce:true, diedAt:clock});
        }
        if (!['explore','travel'].includes(q.kind)) {
          for (let i = 0; i < 40 && g.questStatus(q) === 'active'; i++) run(q,'hunt');
          check(g.questStatus(q) === 'ready', 'missing kill or drop credit');
        }
        if (q.zone === 'citadel' && q.kind === 'boss') {
          check(g.journeyPlan()?.action === 'Choose', 'missing ending');
          g.journeyGo('Choose');
          document.querySelector('#cr-story-ending [data-end="shatter"]').click();
          check(state.endingChoice === 'shatter', 'ending did not stick');
        }
        run(q, 'return');
        steps.push(q.id);
      }
    }
    check(waits && steps.length === 77 && bosses.length === 6, 'incomplete campaign');
    run({id:'town:archonBoss'}, 'scholar');
    levelTo(50);
    g.saveMMOState(true);
    g.loadMMOState(p.classId);
    check(steps.every(id => g.questState(id)?.s === 'done'), 'save lost a quest');
    check(g.mmoState.endingChoice === 'shatter' && g.journeyPlan()?.action === 'Enter', 'missing Rift Depths');
    return {quests:steps.length, runs, kills, gates, bosses, ending:g.journeyPlan().head};
  } finally {
    Date.now = realTime;
    Math.random = random;
  }
}
