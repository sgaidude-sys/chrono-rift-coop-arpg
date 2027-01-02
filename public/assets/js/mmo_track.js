/* =============================================================================
 * Chrono-Rift — anonymous play-session beacons (portal builds) for the live dashboard
 *
 *  Sends to the free Cloudflare service (cloud/signal, POST /t):
 *   sid   one play session (sessionStorage, so the hero-creation reload stays the same session)
 *   pid   a random anonymous player id kept with the save (cr_ key: mirrored to the CrazyGames
 *         Data module, so it follows the player's account) -> unique & returning players
 *   dev   'm' phone/tablet or 'd' desktop · ret: had a hero before this session
 *   stage furthest step reached (0 opened … 9 opening complete) · play: seconds in the world
 *   mp    played together this session · lvl: hero level
 *   pk/fl prologue fight: kills 0-6 · flags 1 moved, 2 attacked, 4 tapped the world, 8 auto-attack helped, 16 skipped, 32 portrait
 *   en    first-10-minutes features: 1/2/4 play-time chests opened, 8 auto-hunt, 16 companion, 32/64 skills 3/4 unlocked, 128 found a set piece
 *   hk    first hunt kills (0-6) · fps   average frames per second in the world · aq: automatic graphics downgrades · gs: fight speed %
 *   op    opening version (2 = loading-screen hero pick, 3 = the same with the Ignaroth boss fight, mmo_bossopen.js) · tp: seconds from page open to the hero pick
 *   tk/tl/tv/ta  seconds in the world at the first kill, first loot equipped, Level 2, Alpha slain
 *   cl    hero class (v vanguard, r ranger, a arcanist, b berserker)
 *   ob    furthest beat of the Ignaroth opening (mmo_bossopen.js): 1 omen, 2 rift tears, 3 it arrives,
 *         4 the stand, 5 wing broken, 6 rift sealing, 7 retreat, 8 done · obe: how the stand ended:
 *         1 wing broken, 2 cut short (time-out or a slow device), 3 the boss model never loaded
 *   ver   'cg-<net version>L-<commit>' (tools/build_offline.js stamps the commit, so each build reports apart)
 *   ult   R ultimates cast this session · fin: monsters finished off by an ultimate (mmo_finishers.js)
 *   par   Paragon level · trb: best Rift Trial tier ever · trn/trc: Rift Trials run / cleared this session
 *         · inc: Rift Incursion chests won this session (the endgame after Level 50)
 *   lt    Lite test (index.html head): 0 weak device as before, 1 weak device on Lite, 2 not weak · gpu: graphics chip name
 *  No names, no personal data. A beacon on every new stage, every 45 s while playing, and when the
 *  page is hidden or closed. Nothing is sent when MP_ENABLED-style switches are irrelevant: this is
 *  stats only, and failures are silent.
 * ============================================================================= */
(function () {
  'use strict';
  if (!window.CR_OFFLINE || !window.fetch) return;
  const URL_T = ((window.CR_NET && CR_NET.SIGNAL_URL) || 'https://chrono-rift-signal.sgaidude.workers.dev').replace(/\/$/, '') + '/t';
  const host = location.hostname || 'file';
  if (/[?&]notrack\b/.test(location.search)) return;
  const rid = () => { const a = new Uint32Array(3); try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < 3; i++) a[i] = Math.random() * 4294967295; } return Array.from(a, (n) => n.toString(36)).join('').slice(0, 20); };
  const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* blocked */ } } };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* blocked */ } } };

  let pid = ls.get('cr_anon_id'); if (!/^[a-z0-9]{8,32}$/.test(pid || '')) { pid = rid(); ls.set('cr_anon_id', pid); }
  let sid = ss.get('cr_sid'); if (!/^[a-z0-9]{8,32}$/.test(sid || '')) { sid = rid(); ss.set('cr_sid', sid); }
  // returning = had a real hero when this session began (decided once per session)
  let ret = ss.get('cr_sid_ret');
  if (ret === null) {
    let chars = []; try { chars = JSON.parse(ls.get('cr_guest_chars') || '[]'); } catch (e) { chars = []; }
    ret = chars.some((c) => c && !c.prologue && !c.fresh) ? '1' : '0';
    ss.set('cr_sid_ret', ret);
  }
  // phone / tablet = touch input (same test as the game's touch controls); laptops with small screens stay desktop
  let dev = (window.matchMedia && matchMedia('(pointer: coarse)').matches) ? 'm' : 'd';
  const S = { stage: +(ss.get('cr_sid_stage') || 0), play: +(ss.get('cr_sid_play') || 0), mp: 0, lvl: 0, pk: +(ss.get('cr_sid_pk') || 0), fl: +(ss.get('cr_sid_fl') || 0), fps: 0, aq: 0, gs: 0, hk: +(ss.get('cr_sid_hk') || -1), en: +(ss.get('cr_sid_en') || 0), ob: +(ss.get('cr_sid_ob') || 0), obe: +(ss.get('cr_sid_obe') || 0), ult: +(ss.get('cr_sid_ult') || 0), fin: +(ss.get('cr_sid_fin') || 0), par: 0, trb: 0, trn: +(ss.get('cr_sid_trn') || 0), trc: +(ss.get('cr_sid_trc') || 0), inc: +(ss.get('cr_sid_inc') || 0), cl: '', T: (() => { try { return JSON.parse(ss.get('cr_sid_t') || '{}') || {}; } catch (e) { return {}; } })(), sentT: '', sentStage: -1, sentPk: -1, lastSend: 0 };

  // Only count encounters observed in this tab. A saved boss flag is not a
  // victory today. Snapshots survive the hero-picker reload and retries.
  const events = ['world','imp','pack','brood','potion','drank','timeout','ignaroth','gate',
    'meadow','mill','moss','fung','fungWon','ambush','journal','watchWon','forest','grimWon',
    'catacombs','badlands','frostpeak','breach','infernal','citadel','ending','depths','swim'];
  const bits = Object.fromEntries(events.map((key,i)=>[key,1<<i]));
  const run = { lastbeat:0, discoveries:0, cold:0, film:0, filmsec:0, active:0, journey:0, frames:0, slow:0, impmax:0, wyrmmax:0, fungmax:0 };
  try {
    const saved = JSON.parse(ss.get('cr_sid_run') || '{}');
    if (saved.sid === sid) for (const k of Object.keys(run)) run[k] = saved[k] >>> 0;
  } catch {}
  const source = () => window.CR_CG?.env === 'crazygames' || /(^|\.)crazygames\.(com|net)$/i.test(host)
    ? 'cg' : window.CR_BASIC ? 'preview' : 'web';
  window.CR_PROGRESS = key => { run.journey |= bits[key] || 0; };
  // Fixed codes only, never coordinates, user-entered text or key contents.
  // Low six bits identify the latest beat. The sequence makes the existing
  // MAX upsert resistant to a heartbeat arriving after a newer exit beacon.
  const discoveries={coach:1,combo:2,patrol:4,gift1:8,gift2:16,gift3:32,promise:64,gift:128,rift:256};
  window.CR_RETENTION=key=>{run.discoveries|=discoveries[key]||0;};
  const zones=['whisperwood','catacombs','badlands','frostpeak','breach','infernal','citadel'];
  function locationCode(g) {
    if (window.CR_PICKING && !window.CR_PICK_CLS) return 2;
    if (!g?.isInWorld) return window.CR_PICK_CLS ? 3 : 1;
    if (g._assetHold) return 4;
    if (g._cvPending || g.player?._cvWake) return 5;
    if (g._lv) return g._lvInfo?.hunt ? 16 : 3;
    if (g._cvS) {
      if (g._cvS.portalPos || g._cvS.portalTriggered) return 15;
      if (g._op?.boss) return 14;
      return g._cvS.beat ? 5+g._cvS.beat.n : 13;
    }
    if (g._dp) return 34;
    if (g._cineView) return 35;
    if (g._guideQuest?.startsWith('story:patrol:')) return 36;
    const o=g.mmoState?.opening, mq=o?.mq;
    if (g.mmoState?.endingPending || g.mmoState?.endingChoice) return 33;
    const z=zones.indexOf(g.currentZone);
    if (z>=0) return 26+z;
    if (mq?.watch==='ambush') return 24;
    if (mq?.watch==='journal') return 25;
    if (mq?.s==='done') return 23;
    return ({embers:18,mill:19,moss:20,ring:21,fung:22})[mq?.s] || (o?.stage===3 ? 18 : 17);
  }
  function observeBeat() {
    const code=locationCode(window.game);
    if (code!==(run.lastbeat&63)) run.lastbeat=(Math.min(4194303,1+Math.floor(run.lastbeat/64))*64)+code;
    if (window.CR_BREAK?.stats.airHits>0) run.discoveries|=discoveries.combo;
  }
  // Aggregate once per session through the existing anonymous endpoint.
  // Values are monotonic, like the other campaign counters. Replays never count.
  window.CR_CINE_EVENT=(event,value)=>{
    if(event==='cold' && !run.cold)run.cold=value;
    if(event==='film')run.film=Math.max(run.film,value);
    if(event==='seconds')run.filmsec=Math.max(run.filmsec,value);
    send(false);
  };
  let resumed = true;
  document.addEventListener('visibilitychange', () => { resumed = true; });
  // Called by the existing frame monitor. No storage or network work per frame.
  window.CR_TRACK_FRAME = (g, raw, live) => {
    if (!g.isInWorld || g._lv || g._cineView || g._cvPending || document.hidden) { resumed=true; return; }
    const b = g._cvS?.beat, boss = g._op?.boss, mq = g.mmoState?.opening?.mq;
    const n = b?.n, imp = n===3 || n===5 || !!(g._mq?.mill?.out && mq?.s==='mill');
    const wyrm = boss?.state==='stand', fung = mq?.s==='fung';
    run.journey |= bits.world;
    if (n===3) run.journey |= bits.imp;
    if (n===5) run.journey |= bits.pack;
    if (n===6) run.journey |= bits.brood;
    if (n===7) run.journey |= bits.potion;
    if (wyrm) run.journey |= bits.ignaroth;
    if (g._cvS?.portalPos) run.journey |= bits.gate;
    if (mq && mq.s!=='done') {
      run.journey |= bits.meadow;
      if (mq.s==='mill') run.journey |= bits.mill;
      if (mq.s==='moss') run.journey |= bits.moss;
      if (fung) run.journey |= bits.fung;
    }
    if (mq?.watch==='ambush') run.journey |= bits.ambush;
    if (mq?.watch==='journal') run.journey |= bits.journal;
    if (g.currentZone==='whisperwood') run.journey |= bits.forest;
    if (g._dp) run.journey |= bits.depths;
    if (g.player?._swim) run.journey |= bits.swim;
    const skip = resumed || !live;
    resumed = !live;
    if (skip) return;
    run.frames++;
    if (raw >= .05) run.slow++;
    const ms = Math.max(1,Math.round(raw*1000));
    if (imp) run.impmax = Math.max(run.impmax,ms);
    if (wyrm) run.wyrmmax = Math.max(run.wyrmmax,ms);
    if (fung) run.fungmax = Math.max(run.fungmax,ms);
  };

  function payload() { return JSON.stringify({ ...run, active:window.CR_CG?.ready ? Math.round(run.active) : undefined, portal:source(), sid, pid, dev, ret: ret === '1' ? 1 : 0, host, stage: S.stage, play: Math.round(S.play), mp: S.mp, lvl: S.lvl, pk: S.pk, fl: S.fl, fps: S.fps, aq: S.aq, gs: S.gs, hk: S.hk >= 0 ? S.hk : undefined, en: S.en, op: (window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.op2) ? (window.CR_PICK_AUTO ? 4 : window.CR_OPB ? 3 : 2) : undefined,
    tp: window.CR_PICK_MS ? Math.round(window.CR_PICK_MS / 1000) : undefined, tk: S.T.tk, tl: S.T.tl, tv: S.T.tv, ta: S.T.ta, cl: S.cl || undefined, ob: S.ob || undefined, obe: S.obe || undefined, ult: S.ult, fin: S.fin, par: S.par || undefined, trb: S.trb || undefined, trn: S.trn || undefined, trc: S.trc || undefined, inc: S.inc || undefined, lt: window.CR_WEAK ? CR_WEAK.lt : undefined, toplay: (window.CR_PERF && CR_PERF.marks.gameplay_start) || undefined, gpu: (window.CR_WEAK && CR_WEAK.gpu) || undefined, ver: 'cg-' + (window.CR_NET && CR_NET.VERSION || 0) + 'L' + (window.CR_BUILD ? '-' + window.CR_BUILD : '') }); }
  // changes worth a beacon right away: the next opening beat, its ending, the first ultimate / finisher, the class
  function obKey() { return S.ob + '/' + S.obe + '/' + (S.ult > 0 ? 1 : 0) + (S.fin > 0 ? 1 : 0) + S.cl; }
  function send(final) {
    observeBeat();
    S.sentBeat=run.lastbeat; S.sentDiscoveries=run.discoveries;
    S.sentRun = run.journey; S.sentSource = source();
    ss.set('cr_sid_run',JSON.stringify({sid,...run}));
    S.lastSend = Date.now(); S.sentStage = S.stage; S.sentPk = S.pk; S.sentHk = S.hk; S.sentEn = S.en; S.sentOb = obKey(); S.sentEg = egKey(); S.sentT = JSON.stringify(S.T);
    const body = payload();
    try {
      if (final && navigator.sendBeacon?.(URL_T, new Blob([body], { type: 'text/plain' }))) return;
      fetch(URL_T, { method: 'POST', body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, mode: 'cors' }).catch(() => {});
    } catch (e) { /* stats are best effort */ }
  }

  // furthest step of the opening reached (returning players stop at "in the world")
  function stageNow() {
    const g = window.game, b = document.body && document.body.classList;
    if (!g || !b) return 0;
    let k = 1;                                                                // the game exists: loaded
    const marks = (window.CR_PERF && CR_PERF.marks) || {};
    if (g.isInWorld && (marks.gameplay_start || marks.first_frame || marks.world_enter)) k = 2;
    const st = g.mmoState && g.mmoState.opening;
    const lyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
    if (b.contains('cr-prologue') || (st && st.stage >= 1)) k = Math.max(k, 3);
    if (b.contains('cr-lyra-call') || (lyra && st && st.stage >= 2)) k = Math.max(k, 4);
    if (!lyra && st && st.stage >= 2 && g.isInWorld) k = Math.max(k, 5);
    if (st && st.stage >= 3) k = Math.max(k, 6);
    if (st && st.stage >= 4) k = Math.max(k, 7);
    if (st && st.stage >= 6) k = Math.max(k, 8);
    if (st && st.stage >= 7) k = Math.max(k, 9);
    return k;
  }

  // moments of the opening (mmo_prologue.js): seconds in the world when each first happened
  window.CR_TRACK_MARK = (k) => {
    if (!/^(tk|tl|tv|ta)$/.test(k) || S.T[k] !== undefined) return;
    S.T[k] = Math.round(S.play); ss.set('cr_sid_t', JSON.stringify(S.T));
  };

  // R ultimates this player cast, and monsters finished off by any ultimate they saw
  const GP = typeof ChronoRiftCoOpGame !== 'undefined' && ChronoRiftCoOpGame.prototype;   // a class declaration: not on window
  if (GP && GP.triggerSuperSpell) {
    const o = GP.triggerSuperSpell;
    GP.triggerSuperSpell = function (ent, local) { if (local) { S.ult = Math.min(999, S.ult + 1); ss.set('cr_sid_ult', String(S.ult)); } return o.apply(this, arguments); };
  }
  if (GP && GP.finAssign) {
    const o = GP.finAssign;
    GP.finAssign = function () { S.fin = Math.min(9999, S.fin + 1); ss.set('cr_sid_fin', String(S.fin)); return o.apply(this, arguments); };
  }
  // endgame: Rift Trials run / cleared and Incursion chests won this session
  const bump = (k) => { S[k] = Math.min(999, S[k] + 1); ss.set('cr_sid_' + k, String(S[k])); S.sentEg = ''; };
  if (GP && GP.riftEnd) {
    const o = GP.riftEnd;
    GP.riftEnd = function (won) { const rf = this._rift; if (rf && (rf.trial || (rf.ids || []).some((id) => /^rift~[a-z_]+~\d+~\d+~[345]~/.test(id))) && rf.phase !== 'done' && rf.phase !== 'fail') { bump('trn'); if (won) bump('trc'); } return o.apply(this, arguments); };
  }
  if (GP && GP.incChest) {
    const o = GP.incChest;
    GP.incChest = function (mob) { const st = this.incState && this.incState(); const had = !!(st && mob && st.claimed.includes(mob.incSlot)); const r = o.apply(this, arguments); if (!had && st && mob && st.claimed.includes(mob.incSlot)) bump('inc'); return r; };
  }
  const egKey = () => [S.par, S.trb, S.trn, S.trc, S.inc].join(',');
  const OB_BEAT = { omen: 1, tear: 2, arrive: 3, stand: 4, broken: 5, climax: 5, seal: 6, retreat: 7, done: 8 };

  let last = performance.now();
  send(false);                                                                 // "opened" (or resumed after the reload)
  setInterval(() => {
    const now = performance.now(), dt = Math.min(5, (now - last) / 1000); last = now;
    const g = window.game;
    // Keep historical in-world duration comparable. A separate counter uses
    // the SDK gameplay flag, which pauses for loading, menus and hidden tabs.
    if (window.CR_CG?.playing && document.visibilityState === 'visible') run.active += dt;
    if (g && g.isInWorld && document.visibilityState === 'visible') { S.play += dt; ss.set('cr_sid_play', String(Math.round(S.play))); }
    if (g && g.player) S.lvl = g.player.level || S.lvl;
    observeBeat();
    if (g && g._mp && g.remotePeers && g.remotePeers.size) S.mp = 1;
    // inside the prologue fight: kills (0-6) and what the player did (1 moved, 2 attacked, 4 tapped the world, 8 needed the auto-attack)
    const O = g && g._opStat;
    if (O) {
      const f = (O.mv ? 1 : 0) | (O.atk ? 2 : 0) | (O.tap ? 4 : 0) | (O.assist ? 8 : 0) | (O.skip ? 16 : 0) | (O.po ? 32 : 0);
      if ((O.kills || 0) > S.pk) { S.pk = Math.min(6, O.kills || 0); ss.set('cr_sid_pk', String(S.pk)); }
      if ((S.fl | f) !== S.fl) { S.fl |= f; ss.set('cr_sid_fl', String(S.fl)); }
      if (O.rt > 3) S.gs = Math.min(150, Math.round(O.t / O.rt * 100));     // how fast the fight really ran (100 = full speed)
    }
    // first hunt kills (opening stage 3); -1 = not reached yet
    const op = g && g.mmoState && g.mmoState.opening;
    if (op && (op.stage === 3 || (op.stage > 3 && S.hk >= 0))) {            // hunt seen this session; done = 6
      const k = op.stage > 3 ? 6 : Math.min(6, op.kills || 0);
      if (k > S.hk) { S.hk = k; ss.set('cr_sid_hk', String(k)); }
    }
    if (window.CR_ENG && (S.en | CR_ENG.bits) !== S.en) { S.en |= CR_ENG.bits; ss.set('cr_sid_en', String(S.en)); }
    // hero class, and how far the Ignaroth opening got
    if (g && g.player && g.player.classId) S.cl = { vanguard: 'v', ranger: 'r', arcanist: 'a', berserker: 'b' }[g.player.classId] || S.cl;
    const B = g && ((g._op && g._op.boss) || (g._opStat && g._opStat.boss));
    if (B) {
      const k = OB_BEAT[B.state] || 0;
      if (k > S.ob) { S.ob = k; ss.set('cr_sid_ob', String(k)); }
      if (!S.obe && (B.brokenDone || k >= 6)) { S.obe = B.brokenDone ? 1 : (B.m ? 2 : 3); ss.set('cr_sid_obe', String(S.obe)); }
    }
    const ms = g && g.mmoState;
    if (ms && ms.paragon) S.par = ms.paragon.lv || 0;
    if (ms && ms.trials) S.trb = ms.trials.best || 0;
    if (window.CR_FPS) { S.fps = CR_FPS.avg || 0; S.aq = CR_FPS.steps || 0; }
    const k = stageNow();
    if (k > S.stage) { S.stage = k; ss.set('cr_sid_stage', String(k)); }
    if (run.lastbeat !== S.sentBeat || run.discoveries !== S.sentDiscoveries || run.journey !== S.sentRun || source() !== S.sentSource || S.stage !== S.sentStage || S.pk !== S.sentPk || S.hk !== S.sentHk || S.en !== S.sentEn || JSON.stringify(S.T) !== S.sentT || obKey() !== S.sentOb || egKey() !== S.sentEg) send(false);                                 // every new step, right away
    else if (Date.now() - S.lastSend > 45000 && document.visibilityState === 'visible') send(false);   // heartbeat -> "online now"
  }, 2000);
  const bye = () => send(true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') bye(); });
  window.addEventListener('pagehide', bye);
})();
