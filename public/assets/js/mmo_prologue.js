/* =============================================================================
 * Chrono-Rift — first 90 seconds: one-tap start, playable prologue, first mission
 *
 *  A brand-new player's opening, in order (portal builds, window.CR_OFFLINE):
 *   1. Cold open as Rift Gatekeeper Lyra: no title, hero list or creation screen. The page
 *      boots straight into the world with a temporary "Lyra" guest record (Ranger).
 *      Returning players (any hero saved, or a pending character switch) are untouched.
 *   2. Prologue skirmish "Hold the Rift Breach": just outside Ashenvale, two waves of rift
 *      monsters close in around a violet breach. Fading prompts (move / attack), a
 *      banner (0/4 kills, a Skip button to choose your hero), Lyra can't fall here.
 *   2b. The breach surges, Lyra calls across time ("Answer my call!"), and the hero-select
 *      screen opens as "Lyra's call echoes across time": pick a class, name auto-filled,
 *      ANSWER THE CALL. The champion is created, Lyra's temporary record is deleted.
 *   3. The champion enters: the existing Chapter I intro plays, unchanged (skip with
 *      SPACE / ESC / the top-right button).
 *  Heroes created on the online site (no Lyra prologue) play the skirmish as themselves, get a
 *  Rare weapon on the last kill, then the intro.
 *   4. First mission: the hero arrives at the Rift Gate in town (Lyra greets the champion who
 *      answered her and gives a Rare weapon) with a pulsing ring, a gold
 *      beacon over a pack just outside the gate and a tracker "Defeat 6 monsters (0/6)" (rare loot at 3),
 *      rewarded with an Epic item. Levels 1-2 need less XP (mmo_data.js), so the first
 *      level-up and talent point land in the first minute or two.
 *   5. Rewards are equipped automatically (no trip to the gear menu). A "Rift-Touched Alpha" elite
 *      appears a short run further out (beacon, health banner, Rift Rat adds at half health) and
 *      drops Epic armor, about four minutes in.
 *   6. "Report to Lyra": back at the gate she hands the hero on to Warden Elric's quests (stage 7),
 *      a cliffhanger names the Meadows' tyrant, and Lyra's 7-day supply cache opens (mmo_daily.js).
 *  Runs once per hero (mmoState.opening). Heroes that already saw Chapter I skip it all.
 * ============================================================================= */
(function () {
  'use strict';
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* blocked */ } }
  };

  // ---------------------------------------------------------------------------------------------
  // 1. One-tap start (called by the page right before the game is created, after the portal SDK
  //    restored any saved data)
  // ---------------------------------------------------------------------------------------------
  // The prologue is played as Rift Gatekeeper Lyra (Ranger class, the same model as the town NPC),
  // using a temporary guest record marked prologue:true. It never appears in the hero list and is
  // deleted the moment the player's own champion is created ("Answer the call").
  const wipeChar = (c) => {
    const tok = 'g_' + c.id;
    ['vanguard', 'ranger', 'arcanist', 'berserker'].forEach((k) => ls.set(`arpg_mmo_v1_${tok}_${k}`, null));
    ls.set(`arpg_talents_v1_${tok}`, null); ls.set(`cr_tutorial_v1_${tok}`, null);
  };
  window.CR_PRESTART = function () {
    if (!window.CR_OFFLINE) return;
    try {
      if (ss.get('cr_char') || ss.get('cr_goto')) return;                  // already playing / switching heroes
      let chars = []; try { chars = JSON.parse(ls.get('cr_guest_chars') || '[]'); } catch (e) { chars = []; }
      // tab closed before choosing a hero (old Lyra prologue, or the loading-screen pick)
      const leftovers = chars.filter(c => c.prologue || c.fresh);
      if (leftovers.length) { leftovers.forEach(wipeChar); chars = chars.filter(c => !c.prologue && !c.fresh); ls.set('cr_guest_chars', JSON.stringify(chars)); }
      if (chars.length) {
        // returning player: straight back into the world as the hero they played last (its saves are
        // still the live ones on this device); the in-game Characters button opens the hero list
        const tokL = ls.get('arpg_player_token');
        const last = (ls.get('cr_last_mode') || 'guest') === 'guest' && chars.find((c) => c && c.id && ('g_' + c.id) === tokL && c.cls);
        if (last && !/[?&]heroes\b/.test(location.search)) {
          ss.set('cr_mode', 'guest');
          ss.set('cr_char', JSON.stringify({ id: last.id, tok: tokL, name: last.name, cls: last.cls, mode: 'guest', local: true }));
          window.CR_RESUMED = true;
        }
        return;
      }
      const tok0 = ls.get('arpg_player_token');
      if (tok0 && !/^(char_|g_)/.test(tok0)) {                              // pre-accounts save on this device: let them import it
        for (const cls of ['vanguard', 'ranger', 'arcanist', 'berserker']) if (ls.get(`arpg_mmo_v1_${tok0}_${cls}`)) return;
      }
      // the player's own hero from the very first second; the class comes from the loading-screen pick
      // (index.html, #cr-pick). Not picked yet: the record waits as fresh:true and applyHeroPick fills it in.
      const id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      const picked = window.CR_PICK_CLS || '';
      const name = heroName(), cls = picked || 'vanguard', now = new Date().toISOString();
      const rec = { id, name, cls, level: 1, updated: now, save: {} };
      if (!picked) rec.fresh = true;
      ls.set('cr_guest_chars', JSON.stringify([rec]));
      const tok = 'g_' + id;
      ls.set('arpg_player_token', tok);
      ls.set('arpg_hero_name', name);
      ls.set('arpg_story_state', null);
      ls.set('cr_last_mode', 'guest');
      ss.set('cr_mode', 'guest');
      const play = { id, tok, name, cls, mode: 'guest', local: true, op2: true };
      if (!picked) play.fresh = true;
      ss.set('cr_char', JSON.stringify(play));
      window.CR_FIRST_RUN = true;
    } catch (e) { /* storage blocked: the normal flow still works */ }
  };
  // a ready-made hero name (players can rename later); short, readable, fits a nameplate
  function heroName() {
    const A = ['Ash', 'Bran', 'Cael', 'Dara', 'Eryn', 'Fen', 'Gale', 'Hale', 'Isla', 'Jory', 'Kael', 'Lio', 'Mira', 'Nox', 'Orin', 'Pia', 'Quill', 'Rook', 'Sable', 'Tamsin', 'Una', 'Vale', 'Wren', 'Zephyr'];
    const B = ['', 'a', 'en', 'ric', 'wyn', 'ar', 'is', 'o'];
    let n = A[Math.floor(Math.random() * A.length)];
    if (n.length <= 4 && Math.random() < 0.5) n += B[1 + Math.floor(Math.random() * (B.length - 1))];
    return n;
  }
  // the loading-screen pick arrived after the game was created: fill in the waiting hero record
  // and start that hero's model (the others stay deferred)
  const CLASSES = ['vanguard', 'ranger', 'arcanist', 'berserker'];

  if (typeof ChronoRiftCoOpGame === 'undefined') return;                   // a class declaration, not a window property
  const GP = ChronoRiftCoOpGame.prototype;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const isTouch = () => document.body.classList.contains('touch-ui');
  // the new opening: a hero created from the loading-screen pick (no Lyra prologue, no intro cutscene)
  const isOp2 = () => !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.op2);
  const mark = (k) => { if (window.CR_TRACK_MARK) { try { window.CR_TRACK_MARK(k); } catch (e) { /* stats only */ } } };
  const HUNT_TYPES = [['meadow_slime', 1], ['field_rat', 1], ['cluckbeast', 2], ['meadow_slime', 2]];
  const KILLS = 4, MISSION = 6;                                   // prologue kills: short, the hero screen is the goal

  const CSS = `
  #cr-op-banner { position: fixed; top: calc(52px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 45; pointer-events: none;
    display: none; text-align: center; color: #F5F2EB; padding: 9px 22px 10px; border-radius: 3px; min-width: 260px;
    background: rgba(11,14,22,.92); border: 1px solid rgba(154,164,184,.24); border-top: 2px solid #c9a452;
    box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 12px 30px rgba(0,0,0,.6); font-family: 'Plus Jakarta Sans', Inter, sans-serif; }
  body.cr-boss-hud-on #cr-op-banner { top: calc(176px + env(safe-area-inset-top)); }
  /* Desktop climate zones: dock Alpha/Hunt banner cleanly on upper-right beneath Objective Tracker so Hazard + Tonic stay 100% unobstructed */
  body:not(.touch-ui).cr-climate-on:not(.cr-prologue):not(.cr-boss-hud-on) #cr-op-banner {
    top: calc(114px + env(safe-area-inset-top)); left: auto; right: calc(18px + env(safe-area-inset-right)); transform: none;
    min-width: 224px; max-width: 276px; padding: 7px 14px 8px; text-align: right;
  }
  body:not(.touch-ui).cr-climate-on:not(.cr-prologue):not(.cr-boss-hud-on) #cr-op-banner .t { font-size: 11.5px; letter-spacing: .12em; }
  body:not(.touch-ui).cr-climate-on:not(.cr-prologue):not(.cr-boss-hud-on) #cr-op-banner .c { font-size: 10.5px; }
  #cr-op-banner.on { display: block; animation: crOpIn .35s cubic-bezier(.2,.8,.2,1); }
  #cr-op-banner .t { font: 600 14px 'Cinzel', serif; letter-spacing: .16em; color: #f5e2ae; }
  #cr-op-banner .c { font: 600 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #d8c292; margin-top: 3px; letter-spacing: .05em; }
  #cr-op-banner .bar { height: 4px; border-radius: 2px; background: rgba(255,255,255,.12); margin-top: 6px; overflow: hidden; }
  #cr-op-banner .bar i { display: block; height: 100%; width: 100%; transform-origin:left; transform:scaleX(0); background: linear-gradient(90deg, #b88a28, #ffe7a3); }
  #cr-op-banner.gold { border-color: rgba(212,175,55,.65); box-shadow: 0 6px 24px rgba(0,0,0,.45), 0 0 22px rgba(212,175,55,.25); }
  #cr-op-banner.done .t { color: #f5e2ae; }
  #cr-op-banner.pop { animation: crOpPop .35s ease; }
  /* touch coaching in the prologue: a pulsing ring + label over the attack button and the joystick */
  .cr-coach { position: fixed; z-index: 45; pointer-events: none; border-radius: 50%; border: 2px solid #d4af37; display: none;
    box-shadow: 0 0 18px rgba(212,175,55,.65), inset 0 0 12px rgba(212,175,55,.28); }
  .cr-coach.on { display: block; }
  .cr-coach::before { content: ''; position: absolute; inset: -3px; border-radius: 50%; border: 2px solid #d4af37; animation: crCoach 1.1s ease-out infinite; }
  .cr-coach .l { position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%); white-space: nowrap; padding: 4px 10px; border-radius: 2px;
    background: rgba(14,17,26,.95); border: 1px solid rgba(212,175,55,.72); color: #f5e2ae; font: 600 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .05em;
    box-shadow: 0 4px 14px rgba(0,0,0,.55); animation: crCoachL 1.1s ease-in-out infinite; }
  .cr-coach.dashed { border-style: dashed; border-color: rgba(212,175,55,.78); }
  @keyframes crCoach { from { transform: scale(1); opacity: .9; } to { transform: scale(1.45); opacity: 0; } }
  @keyframes crCoachL { 50% { transform: translateX(-50%) translateY(-3px); } }
  @keyframes crOpIn { from { opacity: 0; transform: translate(-50%, -10px); } }
  @keyframes crOpPop { 50% { transform: translateX(-50%) scale(1.07); } }
  #cr-op-hints { position: fixed; left: 50%; bottom: calc(22% + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 44; pointer-events: none;
    display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; max-width: 92vw; }
  #cr-op-hints .h { padding: 8px 14px; border-radius: 2px; color: #F5F2EB; font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .03em;
    background: rgba(11,14,22,.88); border: 1px solid rgba(255,255,255,.11); box-shadow: 0 0 0 1px rgba(4,5,9,.75), 0 6px 18px rgba(0,0,0,.46); transition: opacity .6s, transform .6s; }
  #cr-op-hints .h.gone { opacity: 0; transform: translateY(8px); }
  #cr-op-hints kbd { display: inline-block; min-width: 18px; padding: 1px 6px; margin: 0 2px; border-radius: 2px; background: rgba(255,255,255,.14);
    border: 1px solid rgba(255,255,255,.3); font: 700 11px 'JetBrains Mono', monospace; text-align: center; }
  #cr-op-tip { position: fixed; right: calc(16px + env(safe-area-inset-right)); bottom: calc(150px + env(safe-area-inset-bottom)); z-index: 44; pointer-events: none;
    padding: 9px 14px; border-radius: 2px; color: #f5e2ae; background: rgba(14,17,26,.95); border: 1px solid rgba(212,175,55,.72); border-left: 2px solid #d4af37;
    font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif; box-shadow: 0 8px 24px rgba(0,0,0,.55); display: none; }
  #cr-op-tip.on { display: block; animation: crOpIn .35s ease; }
  #cr-op-banner.danger { border-color: rgba(255,90,110,.7); box-shadow: 0 6px 24px rgba(0,0,0,.45), 0 0 26px rgba(255,60,90,.35); }
  #cr-op-banner.danger .t { color: #ff9cab; }
  /* forged-obsidian popup card + engraved buttons (welcome back, level up) */
  .cr-pop-card { position: fixed; left: 50%; top: calc(24% + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 48;
    width: min(88vw, 376px); padding: 18px 20px; border-radius: 2px; color: #dcd6c8; font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
    background:
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) top left / 12px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top left / 1px 12px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) top right / 12px 1px no-repeat,
      linear-gradient(180deg, rgba(201,164,82,.72) 0 0) top right / 1px 12px no-repeat,
      linear-gradient(90deg, rgba(201,164,82,.72) 0 0) bottom left / 12px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom left / 1px 12px no-repeat,
      linear-gradient(270deg, rgba(201,164,82,.72) 0 0) bottom right / 12px 1px no-repeat,
      linear-gradient(0deg, rgba(201,164,82,.72) 0 0) bottom right / 1px 12px no-repeat,
      linear-gradient(168deg, rgba(17,20,30,.98), rgba(9,11,17,.99));
    border: 1px solid rgba(154,164,184,.22);
    box-shadow: 0 0 0 1px rgba(4,5,9,.95), 0 0 0 2px rgba(201,164,82,.12), 0 24px 60px rgba(0,0,0,.78), inset 0 1px 0 rgba(255,248,232,.08);
    animation: crOpIn .35s cubic-bezier(.2,.7,.2,1); }
  .cr-pop-hd { font: 600 15px/1.25 'Cinzel', serif; letter-spacing: .18em; text-transform: uppercase; color: #ebd396; text-align: center; }
  .cr-pop-sub { font: 500 12px 'Plus Jakarta Sans', 'Inter', sans-serif; color: #9ea6ba; text-align: center; margin-top: 4px; }
  .cr-pop-rule { height: 1px; margin: 11px 0 12px; background: linear-gradient(90deg, transparent, rgba(201,164,82,.48), transparent); }
  .cr-pop-obj { margin: 0 0 14px; padding: 10px 12px; border-radius: 2px; background: rgba(255,255,255,.035); border: 1px solid rgba(154,164,184,.18); border-left: 2px solid #c9a452; text-align: left; }
  .cr-pop-obj .g { font: 600 13px/1.4 'Plus Jakarta Sans', 'Inter', sans-serif; color: #F5F2EB; }
  .cr-pop-obj .d { font: 500 11.5px/1.4 'Plus Jakarta Sans', 'Inter', sans-serif; color: #b7c0d4; margin-top: 3px; }
  .cr-pop-acts { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .cr-pop-btn { all: unset; cursor: pointer; display: inline-block; padding: 10px 20px; border-radius: 2px;
    background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
    border: 1px solid rgba(212,175,55,.78);
    box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28);
    color: #f5e2ae; font: 600 11.5px 'Cinzel', serif; letter-spacing: .16em; text-transform: uppercase; text-shadow: 0 1px 2px rgba(0,0,0,.85);
    transition: background .18s ease, border-color .18s ease, color .18s ease, box-shadow .18s ease; }
  .cr-pop-btn:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2;
    box-shadow: 0 6px 20px rgba(0,0,0,.72), 0 0 16px rgba(212,175,55,.28), inset 0 0 0 2px rgba(9,11,17,.85), inset 0 0 0 3px rgba(243,212,132,.35); }
  .cr-pop-btn.sec { background: linear-gradient(180deg, rgba(28,33,46,.92), rgba(13,16,24,.96)); border: 1px solid rgba(154,164,184,.28);
    box-shadow: 0 2px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.1); color: #e6e1d6;
    font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; font-weight: 600; letter-spacing: .08em; }
  .cr-pop-btn.sec:hover { border-color: rgba(201,164,82,.7); color: #f6e7be; }
  .cr-pop-link { all: unset; cursor: pointer; display: block; margin: 11px auto 0; color: rgba(220,214,200,.6); font: 600 11.5px 'Plus Jakarta Sans', 'Inter', sans-serif; letter-spacing: .06em; }
  .cr-pop-link:hover { color: #ebd396; }
  /* non-blocking story dialogue: portrait, name, typed line (the player keeps full control) */
  #cr-op-talk { position: fixed; left: calc(16px + env(safe-area-inset-left)); bottom: calc(168px + env(safe-area-inset-bottom)); z-index: 44; pointer-events: none;
    display: none; align-items: flex-start; gap: 11px; max-width: min(420px, calc(100vw - 32px)); padding: 11px 15px 12px 11px; border-radius: 3px;
    background: rgba(11,14,22,.94); border: 1px solid rgba(154,164,184,.24); border-left: 2px solid #c9a452; box-shadow: 0 0 0 1px rgba(4,5,9,.85), 0 12px 30px rgba(0,0,0,.6); }
  #cr-op-talk.on { display: flex; animation: crTalkIn .3s ease; }
  @keyframes crTalkIn { from { opacity: 0; transform: translateX(-12px); } }
  #cr-op-talk .pf { flex: none; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font-size: 22px; overflow: hidden;
    background: radial-gradient(circle at 40% 35%, #2b3248, #0e121e); border: 2px solid #D4AF37; }
  #cr-op-talk .nm { font: 800 11px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .14em; color: #ffd56b; text-transform: uppercase; }
  #cr-op-talk .tx { font: 600 14px/1.45 'Plus Jakarta Sans', Inter, sans-serif; color: #F5F2EB; margin-top: 3px; min-height: 20px; }
  body.cr-lyra-call #hero-modal .hs-back { display: none !important; }
  /* playing Lyra's prologue: no quests, bounties or rift surges, just the fight */
  body.cr-prologue #story-tracker { visibility: hidden !important; }
  /* the new opening's first fight: nothing on screen but the hero, the monsters and the controls */
  body.cr-op-clean #story-tracker, body.cr-op-clean #combat-tip, body.cr-op-clean #epic-call, body.cr-op-clean #dir-moves, body.cr-op-clean #travel-bar,
  body.cr-op-clean #cr-chest, body.cr-op-clean #cr-trk-pill, body.cr-op-clean #cr-ah-btn, body.cr-op-clean #tut-hint, body.cr-op-clean #tut-pill,
  body.cr-op-clean #chat-panel, body.cr-op-clean #party-frames { visibility: hidden !important; }
  /* nothing but the champion choice while Lyra's call is on screen */
  body.cr-lyra-call #combat-tip, body.cr-lyra-call #epic-call, body.cr-lyra-call #cr-op-tip, body.cr-lyra-call #cr-op-hints, body.cr-lyra-call #dir-moves, body.cr-lyra-call #hud-top, body.cr-lyra-call #hud-bottom,
  body.cr-lyra-call #chat-panel, body.cr-lyra-call #minimap-wrap, body.cr-lyra-call #ui-quick, body.cr-lyra-call #ui-status, body.cr-lyra-call #ui-avatar,
  body.cr-lyra-call #mmo-quick, body.cr-lyra-call #mmo-xpbar, body.cr-lyra-call #story-tracker, body.cr-lyra-call #travel-bar, body.cr-lyra-call #party-frames,
  body.cr-lyra-call #touch-joystick, body.cr-lyra-call #tut-hint, body.cr-lyra-call #tut-pill, body.cr-lyra-call #floating-combat-text { visibility: hidden !important; }
  #cr-call { position: fixed; top: calc(18px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 90; pointer-events: none; text-align: center;
    color: #F5F2EB; text-shadow: 0 2px 14px rgba(0,0,0,.85); display: none; width: min(36vw, 420px); }
  body.cr-lyra-call #cr-call { display: block; animation: crOpIn .5s ease; }
  #cr-call .t { font: 600 clamp(17px, 2.4vw, 26px) 'Cinzel', serif; letter-spacing: .18em; color: #ebd396; }
  #cr-call .s { font: 600 clamp(12px, 1.4vw, 14px) 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .08em; margin-top: 6px; color: rgba(245,242,235,.85); }
  /* compact mobile layout for opening banners, dialogue & hints */
  #cr-op-banner.runnable { pointer-events: auto; cursor: pointer; }
  #cr-op-banner.running { border-color: #2ee68a; box-shadow: 0 4px 18px rgba(0,0,0,.45), 0 0 18px rgba(46,230,138,.35); }
  body.touch-ui #cr-op-banner { top: calc(102px + env(safe-area-inset-top)); width: min(74vw, 286px); min-width: 0; max-width: min(74vw, 286px); padding: 5px 12px 6px; border-radius: 2px; }
  body.touch-ui #cr-op-banner .t { font-size: 11.5px; letter-spacing: .09em; }
  body.touch-ui #cr-op-banner .c { font-size: 10px; margin-top: 2px; }
  body.touch-ui #cr-op-banner .bar { height: 3px; margin-top: 4px; }
  body.touch-ui #cr-op-talk { left: 50%; transform: translateX(-50%); bottom: calc(250px + env(safe-area-inset-bottom)); max-width: min(88vw, 340px); padding: 7px 11px; gap: 8px; border-radius: 2px; animation: none; z-index: 46; }
  body.touch-ui #cr-op-talk .pf { width: 28px; height: 28px; font-size: 14px; border-width: 1.5px; }
  body.touch-ui #cr-op-talk .nm { font-size: 9.5px; }
  body.touch-ui #cr-op-talk .tx { font-size: 11.5px; line-height: 1.35; margin-top: 1px; min-height: 16px; }
  body.touch-ui #cr-op-hints { bottom: calc(146px + env(safe-area-inset-bottom)); gap: 6px; }
  body.touch-ui #cr-op-hints .h { padding: 5px 10px; font-size: 11px; }
  body.touch-ui #cr-op-tip { right: auto; left: 50%; transform: translateX(-50%); bottom: calc(142px + env(safe-area-inset-bottom)); padding: 6px 11px; font-size: 11px; max-width: 84vw; text-align: center; }
  @media (max-width: 900px) and (orientation: portrait) {
    #cr-call { top: calc(10px + env(safe-area-inset-top)); width: 92vw; }
    #cr-call .t { font-size: 16px; letter-spacing: .12em; }
    #cr-call .s { font-size: 11px; margin-top: 3px; line-height: 1.3; }
  }
  @media (max-height: 500px) {
    body.touch-ui #cr-op-banner { top: calc(5px + env(safe-area-inset-top)); width: auto; max-width: min(44vw, 250px); padding: 4px 11px 5px; }
    body.touch-ui #cr-op-banner .t { font-size: 10.5px; }
    body.touch-ui #cr-op-banner .c { font-size: 9.5px; }
    body.touch-ui #cr-op-talk { bottom: calc(8px + env(safe-area-inset-bottom)); max-width: min(40vw, 300px); padding: 5px 9px; gap: 7px; }
    body.touch-ui #cr-op-talk .pf { width: 24px; height: 24px; font-size: 12px; }
    body.touch-ui #cr-op-talk .tx { font-size: 10.5px; line-height: 1.3; }
    body.touch-ui #cr-op-hints { bottom: calc(10px + env(safe-area-inset-bottom)); }
    body.touch-ui #cr-op-tip { bottom: calc(10px + env(safe-area-inset-bottom)); max-width: min(48vw, 300px); }
    #cr-call { top: calc(6px + env(safe-area-inset-top)); left: calc(50% - 30px); width: min(36vw, 290px); }
    #cr-call .t { font-size: 13px; letter-spacing: .1em; }
    #cr-call .s { display: none; }
  }
  /* ---- polished story dialogue: speaker-coloured frame, glowing portrait, voice bars, line timer ---- */
  #cr-op-talk { --ac: #e9c46a; --acg: rgba(233,196,106,.45); gap: 13px; min-width: 300px; max-width: min(470px, calc(100vw - 32px));
    padding: 12px 18px 15px 14px; border-radius: 4px; overflow: hidden;
    background: linear-gradient(100deg, rgba(22,26,40,.97) 0%, rgba(11,13,21,.95) 62%, rgba(11,13,21,.88) 100%);
    border: 1px solid rgba(201,164,82,.26); border-left: 0;
    box-shadow: 0 0 0 1px rgba(4,5,9,.9), 0 18px 44px rgba(0,0,0,.62), 0 0 32px -8px var(--acg), inset 0 1px 0 rgba(255,240,210,.07); }
  #cr-op-talk::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: linear-gradient(180deg, transparent, var(--ac) 22%, var(--ac) 78%, transparent); box-shadow: 0 0 12px var(--acg); }
  #cr-op-talk::after { content: ''; position: absolute; right: 5px; top: 5px; width: 10px; height: 10px; border-top: 1px solid var(--ac); border-right: 1px solid var(--ac); opacity: .7; }
  #cr-op-talk.sp-lyra { --ac: #7fe0d2; --acg: rgba(110,220,205,.42); }
  #cr-op-talk.sp-hero { --ac: #f2c55c; --acg: rgba(242,197,92,.45); }
  #cr-op-talk.sp-foe { --ac: #ff6a5c; --acg: rgba(255,90,80,.45); }
  #cr-op-talk.sp-sig { --ac: #b88cff; --acg: rgba(170,120,255,.5); background: linear-gradient(100deg, rgba(28,18,46,.97), rgba(12,9,22,.95) 62%, rgba(12,9,22,.88)); }
  #cr-op-talk.sp-sig .tx { font-style: italic; color: #e6dcff; animation: crSigFlick 2.6s steps(1) infinite; }
  @keyframes crSigFlick { 0%, 100% { opacity: 1; } 47% { opacity: .55; text-shadow: 2px 0 rgba(190,120,255,.7), -2px 0 rgba(90,220,255,.5); } 49% { opacity: 1; text-shadow: none; } }
  #cr-op-talk.on { animation: crTalkIn2 .42s cubic-bezier(.2,.9,.25,1.15); }
  #cr-op-talk.on.off { animation: crTalkOut .34s ease forwards; }
  /* Keep the portrait and live typewriter on the compositor. Animated
     blur here stalls the GPU twice when the ledger releases the camera. */
  @keyframes crTalkIn2 { from { opacity: 0; transform: translateX(-22px) scale(.96); } to { opacity: 1; transform: none; } }
  @keyframes crTalkOut { to { opacity: 0; transform: translateY(8px) scale(.98); } }
  #cr-op-talk .pf { position: relative; width: 52px; height: 52px; border: 2px solid var(--ac); overflow: visible;
    background: radial-gradient(circle at 40% 35%, #2b3248, #0e121e); box-shadow: 0 0 0 3px rgba(4,5,9,.75), 0 0 18px var(--acg); }
  #cr-op-talk .pf img { border-radius: 50%; }
  #cr-op-talk.speaking .pf { animation: crPfGlow 1.3s ease-in-out infinite; }
  @keyframes crPfGlow { 50% { box-shadow: 0 0 0 3px rgba(4,5,9,.75), 0 0 28px var(--ac); } }
  #cr-op-talk .hd { display: flex; align-items: center; gap: 9px; }
  #cr-op-talk .nm { font: 600 12.5px 'Cinzel', serif; letter-spacing: .16em; color: var(--ac); text-shadow: 0 0 12px var(--acg); white-space: nowrap; }
  #cr-op-talk .ln { flex: 1; height: 1px; min-width: 16px; background: linear-gradient(90deg, var(--ac), transparent); opacity: .45; }
  #cr-op-talk .vo { display: flex; align-items: flex-end; gap: 2px; height: 11px; opacity: 0; transition: opacity .3s; }
  #cr-op-talk.speaking .vo { opacity: .95; }
  #cr-op-talk .vo i { width: 2px; height: 100%; border-radius: 1px; background: var(--ac); transform-origin: bottom; animation: crVo .9s ease-in-out infinite; }
  #cr-op-talk .vo i:nth-child(2) { animation-delay: -.3s; } #cr-op-talk .vo i:nth-child(3) { animation-delay: -.6s; } #cr-op-talk .vo i:nth-child(4) { animation-delay: -.15s; }
  @keyframes crVo { 0%, 100% { transform: scaleY(.25); } 50% { transform: scaleY(1); } }
  #cr-op-talk .tx { font: 500 15px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: #f4efe4; margin-top: 5px; text-shadow: 0 1px 2px rgba(0,0,0,.6); }
  #cr-op-talk .tx.typing::after { content: ''; display: inline-block; width: 7px; height: 2px; margin-left: 3px; vertical-align: middle; background: var(--ac); animation: crCaret .6s steps(1) infinite; }
  @keyframes crCaret { 50% { opacity: 0; } }
  #cr-op-talk .tm { position: absolute; left: 3px; right: 0; bottom: 0; height: 2px; background: rgba(255,255,255,.06); }
  #cr-op-talk .tm i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, var(--ac), transparent); opacity: .8; transform-origin: left; }
  #cr-op-talk.on .tm i { animation: crTm var(--dur, 5s) linear forwards; }
  @keyframes crTm { to { transform: scaleX(0); } }
  body.touch-ui #cr-op-talk { min-width: 0; max-width: min(92vw, 360px); padding: 8px 12px 10px 10px; gap: 9px; border-radius: 3px; animation: none; }
  body.touch-ui #cr-op-talk.on { animation: crTalkUp .36s cubic-bezier(.2,.9,.25,1.1); }
  body.touch-ui #cr-op-talk.on.off { animation: crTalkOutT .3s ease forwards; }
  @keyframes crTalkOutT { to { opacity: 0; transform: translate(-50%, 8px) scale(.98); } }
  @keyframes crTalkUp { from { opacity: 0; transform: translate(-50%, 14px) scale(.96); } to { opacity: 1; transform: translate(-50%, 0); } }
  body.touch-ui #cr-op-talk .pf { width: 34px; height: 34px; border-width: 1.5px; box-shadow: 0 0 0 2px rgba(4,5,9,.75), 0 0 12px var(--acg); }
  body.touch-ui #cr-op-talk .nm { font-size: 10px; letter-spacing: .12em; }
  body.touch-ui #cr-op-talk .tx { font-size: 12.5px; line-height: 1.38; margin-top: 3px; }
  body.touch-ui #cr-op-talk::after { display: none; }
  @media (max-height: 500px) { body.touch-ui #cr-op-talk .pf { width: 26px; height: 26px; } body.touch-ui #cr-op-talk .tx { font-size: 11px; } }
  /* phones held upright: the camera frames the hero low on the screen, so the dialogue sits up top, under the objective */
  @media (orientation: portrait) {
    body.touch-ui #cr-op-talk { top: calc(160px + env(safe-area-inset-top)); bottom: auto; left: calc(8px + env(safe-area-inset-left)); transform: none; max-width: calc(100vw - 64px); }   /* clear of the right-hand buttons */
    body.touch-ui #cr-op-talk.on { animation: crTalkIn2 .4s cubic-bezier(.2,.9,.25,1.1); }
    body.touch-ui #cr-op-talk.on.off { animation: crTalkOut .3s ease forwards; }
    body.touch-ui.cr-boss-hud-on #cr-op-talk { top: calc(172px + env(safe-area-inset-top)); }
    body.touch-ui #cr-op-cap { top: 34% !important; }
  }
  /* objective banner: obsidian plate, gold rule, diamond studs, glowing progress */
  #cr-op-banner { background: linear-gradient(180deg, rgba(24,27,40,.96), rgba(10,12,19,.95)); border: 1px solid rgba(201,164,82,.3); border-top: 0;
    box-shadow: 0 0 0 1px rgba(4,5,9,.9), 0 14px 34px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,240,210,.06); overflow: visible; }
  #cr-op-banner::before { content: ''; position: absolute; left: 10%; right: 10%; top: 0; height: 2px; background: linear-gradient(90deg, transparent, #e9c46a, transparent); box-shadow: 0 0 10px rgba(233,196,106,.6); }
  #cr-op-banner .t::before, #cr-op-banner .t::after { content: '◆'; font-size: .62em; color: #c9a452; vertical-align: middle; margin: 0 .7em; opacity: .85; }
  #cr-op-banner .t { text-shadow: 0 0 14px rgba(233,196,106,.35); }
  body.touch-ui #cr-op-banner .t::before, body.touch-ui #cr-op-banner .t::after { display: none; }
  #cr-op-banner .bar { background: rgba(255,255,255,.08); box-shadow: inset 0 0 0 1px rgba(0,0,0,.4); }
  #cr-op-banner .bar i { box-shadow: 0 0 8px rgba(255,220,140,.7); transition: transform .4s cubic-bezier(.2,.8,.2,1); }
  #cr-op-banner.danger::before { background: linear-gradient(90deg, transparent, #ff5a6e, transparent); box-shadow: 0 0 12px rgba(255,80,100,.7); }
  #cr-op-banner.danger .t::before, #cr-op-banner.danger .t::after { color: #ff6b7d; }
  #cr-op-banner.danger { animation: crOpIn .35s cubic-bezier(.2,.8,.2,1), crDanger 1.4s ease-in-out .35s infinite; }
  @keyframes crDanger { 50% { box-shadow: 0 0 0 1px rgba(4,5,9,.9), 0 14px 34px rgba(0,0,0,.6), 0 0 30px rgba(255,60,90,.45); } }
  #cr-op-banner.gold.done .c { color: #ffe7a3; letter-spacing: .14em; }
  #cr-op-banner.pop { animation: crOpPop2 .45s cubic-bezier(.2,.9,.25,1.2); }
  @keyframes crOpPop2 { 0% { transform: translateX(-50%) scale(.92); opacity: .4; } 60% { transform: translateX(-50%) scale(1.05); opacity: 1; } 100% { transform: translateX(-50%) scale(1); } }
  /* chapter caption: ornamented, letters settle in */
  /* Reuse the Cove subtitle layout in the two open-world episodes. Dialogue
     stays above the hotbar and the story camera never blocks a choice. */
  body:not(.touch-ui) #cr-op-talk.ep-caption.on {
    left:50%; bottom:clamp(108px,15vh,162px); width:min(62vw,850px); max-width:none; min-width:0;
    padding:6px 14px; transform:translateX(-50%); border:0; box-shadow:none; text-align:center;
    background:radial-gradient(ellipse at center,#050b14a8,transparent 73%); animation:none; transition:opacity .25s }
  body:not(.touch-ui) #cr-op-talk.ep-caption.on.off { opacity:0 }
  body:not(.touch-ui) #cr-op-talk.ep-caption::before, body:not(.touch-ui) #cr-op-talk.ep-caption::after,
  body:not(.touch-ui) #cr-op-talk.ep-caption :is(.pf,.ln,.vo,.tm) { display:none }
  body:not(.touch-ui) #cr-op-talk.ep-caption .hd { justify-content:center }
  body:not(.touch-ui) #cr-op-talk.ep-caption .nm { font:700 clamp(11px,.9vw,16px) Inter,sans-serif; letter-spacing:.21em; text-shadow:0 1px 3px #000,0 1px 8px #000 }
  body:not(.touch-ui) #cr-op-talk.ep-caption .tx { font:500 clamp(15px,1.24vw,25px)/1.4 Inter,sans-serif; text-wrap:balance;
    color:#fffaf0; text-shadow:0 1px 3px #000,0 1px 7px #000,0 1px 16px #02060c; animation:none }
  body.cr-ep-shot:not(.touch-ui):not(.cr-finale-hud) :is(#hud-top,#story-tracker),
  body.cr-ep-shot:not(.touch-ui) :is(#mmo-xpbar,.zone-pill,
    #boss-hud,#cr-boss-hud,#cr-chest,#chat-panel:not(:focus-within),#cr-story-obj,#cr-goal-arrow,#travel-bar) {
    visibility:hidden!important; pointer-events:none!important }
  body[data-episode]:not(.touch-ui):has(#cr-op-talk.on) #cr-tal-nudge,
  body.cr-ep-shot:not(.touch-ui) #cr-tal-nudge { visibility:hidden; pointer-events:none }
  body.cr-ep-shot :is(#combat-tip,#interact-prompt,#cr-equip-card,#cr-fame-up,#loot-feed,#loot-toast-container,
    #style-rank,#cr-lyra-intro,#region-banner,#cr-op-tip,#epic-combo,#epic-call,#cr-loot-labels,#floating-combat-text,#cr-pulse) { visibility:hidden!important; pointer-events:none!important }
  @media(max-height:800px) { body[data-episode]:not(.touch-ui) #cr-pulse { display:none!important } }
  /* Avoid rebuilding all skill icons and cooldown layers on the return frame. */
  /* Keep the tracker and compact top panels painted independently. Avoid
     allocating one translucent surface across the full width of the HUD. */
  body.cr-finale-hud:not(.touch-ui) :is(#hud-top > *,#story-tracker),
  /* Compact HUD layers animate in free play too. Keep them composited
     across the ledger handoff instead of flattening every icon at once. */
  body:is(.cr-ingame,[data-episode]):not(.touch-ui) :is(#hud-bottom,#ui-avatar,#ui-ident,#ui-quick,#minimap-wrap,#cr-op-banner) {will-change:opacity}
  body.cr-ep-shot.cr-finale-hud:not(.touch-ui) :is(#hud-top > *,#story-tracker) {
    opacity:.004!important;pointer-events:none!important }
  body.cr-ep-shot:not(.touch-ui) :is(#hud-top,#story-tracker) * {pointer-events:none!important}
  @media(prefers-reduced-motion:no-preference) {
    body.cr-finale-hud:not(.touch-ui):not(.cr-ep-shot) #story-tracker {transition:opacity .18s ease-out 80ms}
  }
  body.cr-ep-shot[data-episode]:not(.touch-ui) :is(#hud-bottom,#ui-avatar,#ui-ident,#ui-quick,#minimap-wrap,#cr-op-banner) {
    opacity:.004!important; pointer-events:none!important}
  body.cr-ep-shot[data-episode]:not(.touch-ui) :is(#hud-bottom,#ui-avatar,#ui-ident,#ui-quick,#minimap-wrap,#cr-op-banner) * {pointer-events:none!important}
  body.cr-ep-shot[data-episode]:not(.touch-ui) :is(#cr-op-hints,#dir-moves,#loot-toast-container) {
    visibility:hidden!important; pointer-events:none!important }
  body.cr-boss-hud-on:not(.touch-ui) .cr-nu-line { display:none!important }
  body.cr-boss-hud-on[data-episode="I"]:not(.cr-ep-shot) #cr-op-cap { opacity:0!important }
  /* Keep a fading title on the same compositor layer when the camera
     hands back. Reset the placement when the next title is supplied. */
  body:not(.touch-ui) #cr-op-cap.shot-caption { top:13vh!important; text-wrap:balance }
  body #cr-op-cap.shot-caption {padding:2.1vh 3vw;box-sizing:border-box;
    background:radial-gradient(ellipse closest-side,#050814ee 35%,#060a16a8 72%,transparent 100%);
    text-shadow:0 2px 3px #02030a,0 0 12px #000!important}
  body #cr-op-cap.shot-caption > div:last-child:not(.rule) {color:#fff0cd!important;line-height:1.4!important}
  body:not(.touch-ui) #cr-op-cap.shot-caption .big { font-size:clamp(23px,3.25vw,54px)!important; letter-spacing:.055em!important }
  body[data-episode]:not(.touch-ui) #cr-cine-bars .bar { height:6vh; background:#05070b }
  body.cr-ep-shot:not(.touch-ui) #cr-ww-prev.on { top:19vh; left:4vw; width:min(35vw,440px);
    padding:1vh 2vw; border:0; border-left:2px solid #d6b676; border-radius:0; background:linear-gradient(90deg,#090d18dd,transparent);
    box-shadow:none; text-shadow:0 1px 4px #000,0 2px 12px #000 }
  body.cr-ep-shot:not(.touch-ui) #cr-ww-prev .t { font-size:clamp(16px,1.6vw,28px); margin:1vh 0 2vh }
  body.cr-ep-shot:not(.touch-ui) #cr-ww-prev li { font:500 clamp(13px,1.1vw,19px)/1.4 Inter,sans-serif; margin-bottom:1.1vh }
  #cr-op-cap .rule { width: min(60vw, 300px); height: 1px; margin: 10px auto 0; background: linear-gradient(90deg, transparent, rgba(233,196,106,.8), transparent); position: relative; }
  #cr-op-cap .rule::after { content: ''; position: absolute; left: 50%; top: -3px; width: 7px; height: 7px; transform: translateX(-50%) rotate(45deg); background: #e9c46a; box-shadow: 0 0 10px rgba(233,196,106,.8); }
  #cr-op-cap .big { animation: crCapIn 1.1s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes crCapIn { from { transform: translateY(5px) scale(.96); opacity: 0; } to { transform: none; opacity: 1; } }`;

  function ensureUi() {
    if (document.getElementById('cr-op-banner')) return;
    const st = document.createElement('style'); st.id = 'cr-op-css'; st.textContent = CSS; document.head.appendChild(st);
    const b = document.createElement('div'); b.id = 'cr-op-banner'; b.innerHTML = '<div class="t"></div><div class="c"></div><div class="bar"><i></i></div>';
    b.addEventListener('click', (e) => {
      if (!b.classList.contains('runnable')) return;
      e.stopPropagation();
      if (window.game && window.game.toggleAutoRun) {
        if (window.game.audio) window.game.audio.init();
        window.game.toggleAutoRun();
      }
    });
    const h = document.createElement('div'); h.id = 'cr-op-hints';
    const t = document.createElement('div'); t.id = 'cr-op-tip';
    const k = document.createElement('div'); k.id = 'cr-op-talk'; k.innerHTML = '<div class="pf"></div><div style="flex:1;min-width:0"><div class="hd"><div class="nm"></div><div class="ln"></div><div class="vo"><i></i><i></i><i></i><i></i></div></div><div class="tx"></div></div><div class="tm"><i></i></div>';
    const c = document.createElement('div'); c.id = 'cr-call'; c.innerHTML = '<div class="t">WHO ANSWERS LYRA\'S CALL?</div><div class="s">Choose your champion. You\'ll play as them from now on, while Lyra guards the Rift Gate.</div>';
    document.body.append(b, h, t, k, c);
  }
  // typed dialogue line in the corner; hides itself after `secs`
  let talkTimer = 0, typeTimer = 0, talkTimer2 = 0;
  function talk(who, icon, text, secs) {
    ensureUi();
    const el = document.getElementById('cr-op-talk');
    const pf = el.querySelector('.pf');
    if (/^(assets\/|https?:)/.test(String(icon || ''))) {
      pf.innerHTML = '<img src="' + icon + '" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 18%;display:block;border-radius:50%;">';
    } else {
      pf.textContent = icon || '';
    }
    el.querySelector('.nm').textContent = who;
    const tx = el.querySelector('.tx'); tx.textContent = ''; tx.classList.add('typing');
    const sp = /signal/i.test(who) ? 'sp-sig' : (who === LYRA[0] ? 'sp-lyra' : (/fungaron|mossbelly|ignaroth/i.test(who) ? 'sp-foe' : 'sp-hero'));
    const dur = secs || 5;
    el.style.setProperty('--dur', dur + 's');
    // Keep the active line in the same layout when the ledger camera
    // releases. The next speaker gets the current scene's normal layout.
    el.className = sp + ' on speaking' + (document.body.dataset.episode ? ' ep-caption' : '');
    // Restart only the visible timer, without flushing layout for the HUD.
    if (document.body.classList.contains('touch-ui') || !(document.body.dataset.coveShot || document.body.dataset.episode)) {
      const bar = el.querySelector('.tm i');
      bar?.replaceWith(bar.cloneNode(false));
    }
    clearInterval(typeTimer); clearTimeout(talkTimer); clearTimeout(talkTimer2);
    if (document.body.dataset.coveShot || document.body.dataset.episode) {
      tx.textContent = text;
      tx.classList.remove('typing');
      if (sp === 'sp-lyra') el.querySelector('.nm').textContent = 'Lyra';
    } else {
      let i = 0; typeTimer = setInterval(() => { i += 2; tx.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(typeTimer); tx.classList.remove('typing'); } }, 28);
    }
    talkTimer2 = setTimeout(() => el.classList.remove('speaking'), Math.max(1, dur - 0.8) * 1000);
    talkTimer = setTimeout(() => { el.classList.add('off'); talkTimer = setTimeout(() => el.classList.remove('on', 'off', 'speaking'), 340); }, dur * 1000);
  }
  function hideTalk() { clearInterval(typeTimer); clearTimeout(talkTimer); clearTimeout(talkTimer2); const el = document.getElementById('cr-op-talk'); if (el) el.classList.remove('on', 'off', 'speaking'); }
  const LYRA = ['Rift Gatekeeper Lyra', 'assets/icons/portrait_lyra.webp'];
  // shared with the boss opening (mmo_bossopen.js) so it speaks in the same voice and style
  const HERO_LABELS = { vanguard: 'Vanguard Knight', ranger: 'Shadow Ranger', arcanist: 'Astral Arcanist', berserker: 'Berserker Warlord' };
  function heroTalk(game, id, text, secs, maxWait) {
    const cls = (game && game.player && (game.player.classId || game.player.classType)) || (game && game.selectedClass) || 'vanguard';
    const who = HERO_LABELS[cls] || 'Champion';
    const portrait = 'assets/icons/portrait_' + cls + '.webp?v=4';
    voiced(game, id, who, portrait, text, secs, maxWait);
  }
  window.CR_OP_UI = { ensure: () => ensureUi(), talk: (...a) => talk(...a), voiced: (...a) => voiced(...a), heroTalk: (...a) => heroTalk(...a),
    caption: (...a) => caption(...a), hideTalk: () => hideTalk(), LYRA, speechLeft: () => speechLeft(), clearSpeech: () => clearSpeech(), dropQueued: () => dropQueued(),
    banner: (...a) => banner(...a), hideBanner: () => hideBanner(), coach: (...a) => coach(...a), hideCoach: (id) => hideCoach(id), hints: (l) => hints(l), clearHint: (k) => clearHint(k), touch: () => isTouch() };
  // a large centred caption ("PROLOGUE · You are Lyra…") that fades in and out
  function caption(small, big, secs, sub) {
    let el = document.getElementById('cr-op-cap');
    if (!el) {
      el = document.createElement('div'); el.id = 'cr-op-cap';
      el.style.cssText = "position:fixed;left:50%;top:26%;transform:translateX(-50%);z-index:46;pointer-events:none;text-align:center;color:#F5F2EB;text-shadow:0 2px 16px rgba(0,0,0,.9);opacity:0;transition:opacity .8s;width:min(92vw,680px);";
      document.body.appendChild(el);
    }
    el.innerHTML = `<div style="font:700 12px 'Plus Jakarta Sans',Inter,sans-serif;letter-spacing:.42em;color:#ebd396">${small}</div><div class="big" style="font:600 clamp(20px,3vw,34px) 'Cinzel',serif;letter-spacing:.1em;margin-top:8px;text-shadow:0 0 24px rgba(233,196,106,.35),0 2px 16px rgba(0,0,0,.9)">${big}</div><div class="rule"></div>` + (sub ? `<div style="font:600 13px 'Plus Jakarta Sans',Inter,sans-serif;color:#d8c2ff;margin-top:8px;letter-spacing:.02em">${sub}</div>` : '');
    el.classList.toggle('shot-caption', document.body.classList.contains('cr-ep-shot'));
    clearTimeout(el._show); clearTimeout(el._hide);
    el._show = setTimeout(() => { el.style.opacity = '1'; }, 30);
    el._hide = setTimeout(() => { el.style.opacity = '0'; }, (secs || 4) * 1000);
  }
  // voice line + matching typed text; browsers keep audio locked until the first click/key, so a line
  // asked for before that waits for the player's first input (instead of playing silently)
  // one line at a time: a line asked for while another is still being spoken waits its turn. Story lines always
  // get said; a quick call-out ("the red line!") passes maxWait and is dropped if it would come too late to
  // matter. Story beats wait on speechLeft() so the events never run ahead of the words.
  const SAY_GAP = 0.5;
  let sayEnd = 0, sayT = 0;
  const sayQ = [];
  function lineLen(game, id, secs) {
    const A = game && game.audio;
    const v = A && !A.muted && A.voiceDuration && (!A.hasVoice || A.hasVoice(id)) ? A.voiceDuration(id) : 0;
    return v > 0 ? v : (secs || 4);
  }
  function speechLeft() {
    let t = Math.max(0, sayEnd - performance.now()) / 1000;
    sayQ.forEach((q) => { t += lineLen(q[0], q[1], q[5]) + SAY_GAP; });
    return t;
  }
  function pumpSay() {
    clearTimeout(sayT);
    const wait = sayEnd - performance.now();
    if (wait > 0) { sayT = setTimeout(pumpSay, wait + 10); return; }
    while (sayQ.length) {
      const q = sayQ.shift();
      if (!q[7] || performance.now() - q[6] < q[7]) {
        sayNow(q[0], q[1], q[2], q[3], q[4], q[5]);
        if (sayQ.length) pumpSay();                                     // the next one waits for this one to end
        return;
      }
    }
  }
  function clearSpeech() { sayQ.length = 0; clearTimeout(sayT); sayEnd = 0; }
  function dropQueued() { sayQ.length = 0; }                            // lines not yet started (the one being said goes on)
  function voiced(game, id, who, icon, text, secs, maxWait) {
    // The warning is from the champion's future self. Resolve the speaker
    // before queueing so the subtitle and the next line use that take's length.
    if(id==='bo_signal_0'||id==='bo_signal_1'||id==='ww_signal_oak'){
      const cls=game?.player?.classId||game?.player?.classType||game?.selectedClass;
      const take=id+'_'+cls;
      if(game?.audio?.hasVoice?.(take))id=take;
    }
    if (performance.now() < sayEnd || sayQ.length) { sayQ.push([game, id, who, icon, text, secs, performance.now(), maxWait]); pumpSay(); return; }
    sayNow(game, id, who, icon, text, secs);
  }
  function sayNow(game, id, who, icon, text, secs) {
    const A = game && game.audio;
    const len = lineLen(game, id, secs);
    sayEnd = performance.now() + (len + SAY_GAP) * 1000;
    const dur = Math.max(secs || 0, len + 0.8);
    talk(who, icon, text, dur);
    if (!A || !A.playVoice) return;
    if (A.hasVoice && !A.hasVoice(id)) return;
    if (A.ctx && A.ctx.state === 'running') { A.playVoice(id, 3); return; }
    const expires = Date.now() + dur * 1000;
    const once = () => {
      window.removeEventListener('pointerdown', once, true);
      window.removeEventListener('keydown', once, true);
      if (Date.now() < expires) setTimeout(() => A.playVoice(id, 3), 120);
    };
    window.addEventListener('pointerdown', once, true);
    window.addEventListener('keydown', once, true);
  }
  // dissolve the game into the storybook's paper before an ink scene starts
  function paperFade(then) {
    let el = document.getElementById('cr-op-fade');
    if (!el) { el = document.createElement('div'); el.id = 'cr-op-fade'; el.style.cssText = 'position:fixed;inset:0;z-index:4999;pointer-events:none;background:#E8E5DF;opacity:0;transition:opacity .9s ease;'; document.body.appendChild(el); }
    setTimeout(() => { el.style.opacity = '1'; }, 30);
    setTimeout(() => { then();setTimeout(() => { el.style.transition = 'none'; el.style.opacity = '0'; void el.offsetWidth; el.style.transition = 'opacity .9s ease'; }, 300); }, 950);
  }
  function waveBanner(...args) {
    // Adds still count and drop loot during the wyrm encounter. Keep the
    // boss objective visible instead of restoring an earlier wave prompt.
    const shot = document.body.dataset.coveShot;
    if (!shot || shot === 'omen' || shot === 'walk') banner(...args);
  }
  function banner(title, count, frac, cls) {
    ensureUi();
    const b = document.getElementById('cr-op-banner');
    const cove = document.body.dataset.coveShot;
    const head = b.querySelector('.t'), detail = b.querySelector('.c');
    const name = cove ? title.replace(/^PROLOGUE \d+\/\d+ · /, '') : title;
    if (head.textContent !== name) head.textContent = name;
    if (detail.textContent !== (count || '')) detail.textContent = count || '';
    const bar = b.querySelector('.bar i');
    const fill = 'scaleX(' + Math.round(Math.max(0, Math.min(1, frac || 0)) * 100)/100 + ')';
    const state = 'on' + (cls ? ' ' + cls : '');
    if (bar && bar.style.transform !== fill) bar.style.transform = fill;
    if (b.className !== state) b.className = state;
  }
  function hideBanner() { const b = document.getElementById('cr-op-banner'); if (b) b.className = ''; }
  function hints(list) {
    ensureUi();
    const h = document.getElementById('cr-op-hints');
    h.innerHTML = list.map(x => `<div class="h" data-k="${x.k}">${x.html}</div>`).join('');
  }
  function clearHint(k) { const el = document.querySelector(`#cr-op-hints .h[data-k="${k}"]`); if (el && !el.classList.contains('gone')) { el.classList.add('gone'); setTimeout(() => el.remove(), 700); } }
  // pulsing ring + label over an on-screen control (touch prologue); follows the control each call
  function coach(id, target, label, dashed) {
    let el = document.getElementById(id);
    if (!target || !target.offsetParent) { if (el) el.classList.remove('on'); return; }
    if (!el) { el = document.createElement('div'); el.id = id; el.className = 'cr-coach' + (dashed ? ' dashed' : ''); el.innerHTML = '<div class="l"></div>'; document.body.appendChild(el); }
    const r = target.getBoundingClientRect(), pad = 6, s = Math.max(r.width, r.height) + pad * 2;
    el.style.left = Math.round(r.left + r.width / 2 - s / 2) + 'px'; el.style.top = Math.round(r.top + r.height / 2 - s / 2) + 'px';
    el.style.width = el.style.height = Math.round(s) + 'px';
    const l = el.querySelector('.l'); if (l.textContent !== label) l.textContent = label;
    el.classList.add('on');
    // keep the label on screen (the attack button sits against the right edge)
    const cx = r.left + r.width / 2, half = (l.offsetWidth || 120) / 2, vw = window.innerWidth;
    const shift = Math.min(0, vw - 6 - (cx + half)) + Math.max(0, 6 - (cx - half));
    l.style.marginLeft = Math.round(shift) + 'px';
  }
  // "Skip prologue": a big gold pill under the objective banner, gently pulsing, can't be missed
  function showSkip(onSkip) {
    let b = document.getElementById('cr-op-skip');
    if (!b) {
      if (!document.getElementById('cr-op-skip-css')) {
        const st = document.createElement('style'); st.id = 'cr-op-skip-css';
        st.textContent = `#cr-op-skip { position: fixed; left: 50%; top: calc(118px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 47; cursor: pointer;
            padding: 10px 24px; border-radius: 2px;
            background: linear-gradient(180deg, #3c2e16 0%, #241b0c 54%, #161007 100%);
            border: 1px solid rgba(212,175,55,.78);
            box-shadow: 0 4px 16px rgba(0,0,0,.65), inset 0 0 0 2px rgba(9,11,17,.88), inset 0 0 0 3px rgba(212,175,55,.22), inset 0 1px 0 rgba(255,236,179,.28);
            color: #f5e2ae; font: 600 12px 'Cinzel', serif; letter-spacing: .18em; white-space: nowrap; text-shadow: 0 1px 2px rgba(0,0,0,.85);
            animation: crSkipPulse 2s ease-in-out infinite; }
          #cr-op-skip:hover { background: linear-gradient(180deg, #4e3b1c 0%, #302410 54%, #1c1509 100%); border-color: #f3d484; color: #fff4d2; }
          #cr-op-skip:active { transform: translateX(-50%) scale(.96); }
          body.touch-ui #cr-op-skip { top: calc(150px + env(safe-area-inset-top)); font-size: 11.5px; padding: 9px 18px; }
          @keyframes crSkipPulse { 0%, 100% { filter: drop-shadow(0 4px 14px rgba(0,0,0,.6)); } 50% { filter: drop-shadow(0 0 12px rgba(212,175,55,.45)); } }`;
        document.head.appendChild(st);
      }
      b = document.createElement('button'); b.id = 'cr-op-skip'; b.type = 'button';
      b.textContent = 'SKIP PROLOGUE';
      ['pointerdown', 'touchstart'].forEach((ev) => b.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      document.body.appendChild(b);
    }
    b.onclick = (e) => { e.stopPropagation(); hideSkip(); onSkip(); };
    b.style.display = 'block';
  }
  function hideSkip() { const b = document.getElementById('cr-op-skip'); if (b) b.style.display = 'none'; }
  function hideCoach(id) { const el = document.getElementById(id); if (el) el.classList.remove('on'); }
  let tipTimer = 0;
  function tip(text, secs) { if (isTouch()) return; ensureUi(); const t = document.getElementById('cr-op-tip'); t.textContent = text; t.classList.add('on'); clearTimeout(tipTimer); tipTimer = setTimeout(() => t.classList.remove('on'), (secs || 6) * 1000); }

  // ?perf in the URL: time each start-up step of the game build (window.CR_PERF.steps)
  if (/[?&]perf\b/.test(location.search)) {
    window.CR_PERF && (CR_PERF.steps = {});
    ['initThreeScene', 'initSkyDomeAndHorizonScenery', 'initEnvironmentAndZones', 'spawnTownNPCs', 'initMMOWorld', 'initMMORpg', 'initInputHandlers',
      'loadAllAssets', 'initSupabaseCoOp', 'spawnAICompanions', 'spawnZoneMonsters', 'renderForgeModal', 'initMMOTerrain', 'initFoliage', 'buildWorldGround', 'initTerrain'].forEach((k) => {
      const f = GP[k]; if (typeof f !== 'function') return;
      GP[k] = function () { const t = performance.now(); try { return f.apply(this, arguments); } finally { const d = performance.now() - t; CR_PERF.steps[k] = Math.round((CR_PERF.steps[k] || 0) + d); } };
    });
  }

  // First run & mobile load diet: download just what the opening scene needs immediately.
  // Remaining heroes, weapons, NPCs, props and later-zone monsters stream smoothly in the background.
  // Low-end phones only (2 GB memory or less, 2 cores or fewer, Data Saver on, or a 2G/3G link) also get
  // the lighter start below on the website: town NPCs, the other heroes and props wait until the hero
  // is in the world, then stream in a few at a time. Same models, same quality, just a little later.
  // Mid/high-end phones, tablets and desktops load exactly as before.
  // ?lowend=0 (or localStorage cr_lowend_off = 1) turns it off; ?lowend=1 forces it on a phone (testing).
  const LOWEND = (function () {
    try {
      const q = new URLSearchParams(location.search).get('lowend');
      if (q === '0') return false;
      if (localStorage.getItem('cr_lowend_off') === '1') return false;
      const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (q === '1') return coarse;
      if (!coarse) return false;
      const n = navigator, c = n.connection || {};
      return (n.deviceMemory > 0 && n.deviceMemory <= 2) || (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2)
        || !!c.saveData || /(^|-)(2g|3g)$/.test(c.effectiveType || '');
    } catch (e) { return false; }
  })();
  window.CR_LOWEND = LOWEND;
  const loadAll0 = GP.loadAllAssets;
  const mmoLoadProp0 = GP.mmoLoadProp;
  if (mmoLoadProp0) {
    GP.mmoLoadProp = function (file, cb) {
      if (!(window.CR_FIRST_RUN || LOWEND) || this._mmoPropsReleased || !this.loader) return mmoLoadProp0.apply(this, arguments);
      const L = this.loader, real = L.load.bind(L);
      const q = this._deferredLoads || (this._deferredLoads = []);
      L.load = function () { q.push(Array.prototype.slice.call(arguments)); return undefined; };
      try { return mmoLoadProp0.apply(this, arguments); } finally { L.load = real; }
    };
  }
  GP.loadAllAssets = function () {
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const titleStart = !this.isInWorld;
    if ((!window.CR_FIRST_RUN && !isCoarse && !titleStart) || !this.loader) return loadAll0.apply(this, arguments);
    const L = this.loader, real = L.load.bind(L);
    const PL = window.CR_ACCOUNT && CR_ACCOUNT.playing;
    // hero not picked yet: every hero model waits (applyHeroPick starts the chosen one)
    const waiting = !!(PL && PL.fresh && !window.CR_PICK_CLS);
    const cls = waiting ? '' : ((PL && PL.cls) || (this.player && this.player.classId) || 'vanguard');
    if (window.CR_FIRST_RUN && cls && this.player && this.player.classId !== cls) this.player.classId = cls;
    const hc = cls && typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES[cls] : null;
    const keepW = new Set(['Arrow', 'Bow_Golden', 'Dagger_2', (this.player && this.player.weaponId) || (hc && hc.defaultWeapon) || '', (this.player && this.player.offhandId) || (hc && hc.defaultOffhand) || ''].filter(Boolean));
    // a returning hero on a computer: the town NPCs (~2.3 MB) and the Ranger model kept for Lyra (~2 MB) wait until the
    // hero is in the world, like a new player's (they stream in a few seconds later). Before, a returning hero downloaded
    // ~10 MB before entering; CrazyGames' QA measured 20+ s. ?retlight=0 = as before.
    const RET_LIGHT = !isCoarse && !window.CR_FIRST_RUN && !/[?&]retlight=0\b/.test(location.search);
    const q = this._deferredLoads || (this._deferredLoads = []);
    // the opening's own monsters (the Ember Imps of the prologue fight) load now, or they spawn as placeholders
    const openingMob = /models\/monsters\/qm\/tm_imp/;
    L.load = function (url) {
      const u = String(url);
      // Lyra's companion rig is needed for the first fight, before the town queue drains.
      if (openingMob.test(u) || ((window.CR_FIRST_RUN || window.CR_TITLE_DISMISSED) && /npcs\/npc_ranger\.glb/.test(u))) return real.apply(null, arguments);
      if (window.CR_FIRST_RUN) {
        const hm = /heroes\/hero_(\w+)\.glb/.exec(u);
        const wm = /models\/weapons\/([^/?]+)\.glb/.exec(u);
        if (/models\/npcs\//.test(u) || /models\/props\//.test(u) || /models\/monsters\/(monster_|boss_)/.test(u)
            || (hm && hm[1] !== cls) || (wm && !keepW.has(wm[1]))) {
          q.push(Array.prototype.slice.call(arguments));
          return undefined;
        }
      } else if (titleStart || isCoarse) {
        const hm = /heroes\/hero_(\w+)\.glb/.exec(u);
        const wm = /models\/weapons\/([^/?]+)\.glb/.exec(u);
        if (/models\/monsters\/(monster_|boss_)/.test(u)
            || (hm && hm[1] !== cls && (LOWEND || RET_LIGHT || hm[1] !== 'ranger'))
            || ((LOWEND || RET_LIGHT) && /models\/npcs\//.test(u))
            || (LOWEND && /models\/props\//.test(u))
            || (wm && !keepW.has(wm[1]))) {
          q.push(Array.prototype.slice.call(arguments));
          return undefined;
        }
      }
      return real.apply(null, arguments);
    };
    try { return loadAll0.apply(this, arguments); } finally { L.load = real; }
  };
  GP.releaseDeferredLoads = function (immediate) {
    // Repeated safety-net calls must not start a second timer on the same queue.
    if (!immediate && this._staggerQueue?.length && !this._deferredLoads?.length) return;
    clearTimeout(this._staggerTimer);
    this._mmoPropsReleased = true;
    if (this._startDeferredEnvModels) this._startDeferredEnvModels();
    const q = this._deferredLoads || [];
    this._deferredLoads = null;
    const sq = this._staggerQueue || [];
    this._staggerQueue = null;
    const all = q.concat(sq);
    if (!all.length) return;
    if (window.crMark) crMark('deferred_released');
    if (immediate) {
      all.forEach((a) => this.loader.load.apply(this.loader, a));
      return;
    }
    const prio = (u) => (/heroes\//.test(u) ? 0 : (/weapons\//.test(u) ? 1 : (/npcs\/|props\//.test(u) ? 2 : 3)));
    all.sort((a, b) => prio(String(a[0])) - prio(String(b[0])));
    this._staggerQueue = all;
    const batchN = isTouch() ? 2 : 3;
    const gapMs = isTouch() ? 220 : 150;
    const step = () => {
      if (!this._staggerQueue || !this._staggerQueue.length) { this._staggerQueue = null; return; }
      const batch = this._staggerQueue.splice(0, batchN);
      batch.forEach((a) => this.loader.load.apply(this.loader, a));
      if (this._staggerQueue && this._staggerQueue.length) this._staggerTimer = setTimeout(step, gapMs);
      else this._staggerQueue = null;
    };
    // The first shot already has its complete cast. Spread optional model
    // decodes over the shot rather than competing with the veil fade.
    if (this._mq?.shot && !isTouch()) this._staggerTimer = setTimeout(step, 510);
    else step();
  };

  // the loading-screen pick (index.html #cr-pick) for a hero created before the tap: the record,
  // the session and the hero model follow the choice
  GP.applyHeroPick = function (cls) {
    if (CLASSES.indexOf(cls) < 0) cls = 'vanguard';
    const PL = window.CR_ACCOUNT && CR_ACCOUNT.playing;
    if (PL) {
      PL.cls = cls; delete PL.fresh;
      try { ss.set('cr_char', JSON.stringify(PL)); } catch (e) { /* storage blocked */ }
      try {
        const list = JSON.parse(ls.get('cr_guest_chars') || '[]');
        list.forEach((c) => { if (c.id === PL.id) { c.cls = cls; delete c.fresh; } });
        ls.set('cr_guest_chars', JSON.stringify(list));
      } catch (e) { /* storage blocked */ }
    }
    this._lockedClass = cls;
    if (this.player) this.player.classId = cls;
    // start the chosen hero's model and default weapons now (the rest of the world keeps waiting)
    const hc = typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES[cls] : null;
    const want = [new RegExp('heroes/hero_' + cls + '\\.glb')];
    if (hc && hc.defaultWeapon) want.push(new RegExp('weapons/' + hc.defaultWeapon + '\\.glb'));
    if (hc && hc.defaultOffhand) want.push(new RegExp('weapons/' + hc.defaultOffhand + '\\.glb'));
    const q = this._deferredLoads || [];
    for (let i = q.length - 1; i >= 0; i--) {
      const u = String(q[i][0]);
      if (want.some((re) => re.test(u))) { const a = q.splice(i, 1)[0]; try { this.loader.load.apply(this.loader, a); } catch (e) { /* load error is logged by the loader */ } }
    }
  };

  // the loading-screen pick: start a hero's model (and its starting weapons) downloading before the tap, so entering
  // the world after the pick takes ~1 s instead of ~8 s (the model used to start only once the player had chosen).
  // Called once per class on pointer hover or keyboard focus.
  // ?heropre=0 = off.
  GP.preloadHeroPick = function (cls) {
    if (/[?&]heropre=0\b/.test(location.search) || CLASSES.indexOf(cls) < 0) return;
    const done = this._heroPre || (this._heroPre = {}); if (done[cls]) return; done[cls] = 1;
    const hc = typeof HERO_CLASSES !== 'undefined' ? HERO_CLASSES[cls] : null;
    const want = ['heroes/hero_' + cls + '.glb'];
    if (hc && hc.defaultWeapon) want.push('weapons/' + hc.defaultWeapon + '.glb');
    if (hc && hc.defaultOffhand) want.push('weapons/' + hc.defaultOffhand + '.glb');
    const q = this._deferredLoads || [];
    for (let i = q.length - 1; i >= 0; i--) {
      const u = String(q[i][0]);
      if (want.some((w) => u.indexOf(w) >= 0)) { const a = q.splice(i, 1)[0]; try { this.loader.load.apply(this.loader, a); } catch (e) { /* load error is logged by the loader */ } }
    }
  };

  // a weapon equipped while its model still waits in the deferred queue (the opening holds most weapons back for
  // up to 40 s, and hands a new hero a looted weapon in the first seconds) left the hero empty-handed: the old
  // weapon came off and the new one had no model yet. Load that weapon now; its loader re-attaches it on arrival.
  GP.pullWeaponLoads = function (ids) {
    const want = (ids || []).filter((id) => id && !(this.modelCache && this.modelCache['weapon_' + id])).map((id) => 'weapons/' + id + '.glb');
    if (!want.length) return;
    [this._deferredLoads, this._staggerQueue].forEach((q) => {
      if (!q) return;
      for (let i = q.length - 1; i >= 0; i--) {
        const u = String(q[i][0]);
        if (want.some((w) => u.indexOf(w) >= 0)) { const a = q.splice(i, 1)[0]; try { this.loader.load.apply(this.loader, a); } catch (e) { /* load error is logged by the loader */ } }
      }
    });
  };
  const attach0 = GP.attachWeaponsToEntity;
  if (attach0) GP.attachWeaponsToEntity = function (entity) {
    try { if (entity) this.pullWeaponLoads([entity.weaponId, entity.offhandId]); } catch (e) { /* never block the attach */ }
    return attach0.apply(this, arguments);
  };

  // hero models only (the hero-select previews), one every 700 ms or all at once
  GP.releaseHeroLoads = function (immediate) {
    const q = this._deferredLoads; if (!q) { if (!immediate && this._startDeferredEnvModels) this._startDeferredEnvModels(); return; }
    const heroes = []; for (let i = q.length - 1; i >= 0; i--) if (/heroes\//.test(String(q[i][0]))) heroes.unshift(q.splice(i, 1)[0]);
    if (!heroes.length) return;
    if (immediate) { heroes.forEach((a) => this.loader.load.apply(this.loader, a)); return; }
    // the scenery around the fight still comes in (props, NPCs and far-zone monsters wait)
    if (this._startDeferredEnvModels) setTimeout(() => this._startDeferredEnvModels(), heroes.length * 700 + 400);
    heroes.forEach((a, i) => setTimeout(() => this.loader.load.apply(this.loader, a), i * 700));
  };

  // the hero model is in: release the sounds, effect sheets and scenery that waited for it
  if (window.CR_HERO_READY_DONE) {
    const heroPoll = setInterval(() => {
      const g = window.game;
      if (!(g && g.player && g.player.glbNode)) return;
      clearInterval(heroPoll);
      if (window.crMark) crMark('hero_ready');
      window.CR_HERO_READY_DONE();
    }, 100);
    setTimeout(() => clearInterval(heroPoll), 15000);
  }

  // first rendered frame (start-up timing)
  const animate0 = GP.animate;
  GP.animate = function () { if (window.crMark && !this._crFirstFrame) { this._crFirstFrame = true; crMark('first_frame'); } return animate0.apply(this, arguments); };

  const orig = {
    triggerStoryChapter: GP.triggerStoryChapter, updateMMOWorld: GP.updateMMOWorld, onMobDied: GP.onMobDied,
    damagePlayer: GP.damagePlayer, updateTutorial: GP.updateTutorial, gainXP: GP.gainXP, initMMOWorld: GP.initMMOWorld,
    acctPlay: GP.acctPlay, acctLoadChars: GP.acctLoadChars, advanceQuest: GP.advanceQuest, showZoneBanner: GP.showZoneBanner
  };

  Object.assign(GP, {
    initMMOWorld() {
      const r = orig.initMMOWorld.apply(this, arguments);
      // Lyra's temporary saves can be written back as the page unloads (after her record was
      // deleted): sweep any that don't belong to a Lyra currently being played
      const asLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      try {
        if (!asLyra) Object.keys(localStorage).filter(k => k.indexOf('g_lyra-') >= 0).forEach(k => localStorage.removeItem(k));
      } catch (e) { /* storage blocked */ }
      // Lyra only speaks with her own voice: the Ranger class's combat barks stay quiet in her prologue
      if (asLyra && this.audio && this.audio.playVoice && !this.audio._lyraMuted) {
        const A = this.audio, pv = A.playVoice.bind(A); A._lyraMuted = true;
        A.playVoice = (id, ...rest) => (/^hero_/.test(String(id)) ? false : pv(id, ...rest));
      }
      // SPACE skips cinematics too (ESC and the button already do)
      window.addEventListener('keydown', (e) => {
        if (!this.cutsceneActive || (e.key !== ' ' && e.code !== 'Space')) return;
        const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
        e.preventDefault(); e.stopPropagation();
        if (this.skipCutscene) this.skipCutscene();
      }, true);
      // prompts fade as soon as the player does the thing
      // (and the opening records what the player actually did, for the stats beacon)
      const moved = (e) => {
        const O = this._op; if (!O) return; const k = (e.key || '').toLowerCase();
        if (k && 'wasd'.includes(k)) clearHint('move');
        if (k === '1' || k === 'j' || k === '2') { clearHint('attack'); O.atk = 1; }
      };
      window.addEventListener('keydown', moved, true);
      window.addEventListener('pointerdown', (e) => {
        const O = this._op; if (!O || !e.target) return;
        if (e.button === 0 && e.target.tagName === 'CANVAS' && e.pointerType !== 'touch') { clearHint('attack'); O.atk = 1; }
        if (e.target.closest && e.target.closest('#skill-bar .skill-slot, #touch-moves')) { O.atk = 1; hideCoach('cr-coach-atk'); }
      }, true);
      return r;
    },

    openingState() {
      const st = this.mmoState; if (!st) return null;
      return st.opening || (st.opening = { stage: 0, kills: 0 });
    },

    // A hero that never saw Chapter I and never started the opening gets the prologue first.
    triggerStoryChapter(chapterId) {
      const O = this.openingState();
      const asLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      // Lyra never plays the intro herself: past her skirmish she goes back to the champion call
      if (chapterId === 'ch1' && asLyra && O && O.stage >= 2) {
        this._opResumed = true;
        setTimeout(() => this.openChampionCall(), 400);
        return;
      }
      // the champion who answered Lyra's call: straight to the Chapter I intro, then the first hunt
      if (chapterId === 'ch1' && !asLyra && ss.get('cr_after_lyra') && O && O.stage === 0 && this.storyState && !this.storyState.seen.has('ch1')) {
        ss.set('cr_after_lyra', null);
        O.stage = 2; O.fromLyra = true;
        this._opResumed = true; this._opAfterIntro = true;
        this.saveMMOState && this.saveMMOState();
        // they have just watched Lyra's call: a short chapter title card instead of the full intro
        // cinematic, then straight into the first hunt
        if (this.storyState) {
          this.storyState.seen.add('ch1'); this.storyState.activeChapter = 'ch1';
          this.saveStoryState && this.saveStoryState(); this.updateStoryTrackerUI && this.updateStoryTrackerUI();
        }
        caption('CHAPTER I', 'The Shattered Dawn', 2.8, 'The rift has opened over Ashenvale. Clear the Meadows!');
        return;
      }
      if (chapterId === 'ch1' && O && O.stage <= 1 && !this._op && this.storyState && !this.storyState.seen.has('ch1') && (this.player.level || 1) <= 1) {
        O.stage = 1;
        this._opResumed = true;
        window.crMark && crMark('world_enter');
        this.saveMMOState && this.saveMMOState();
        if (window.CR_COVE && !asLyra && !this._cvStarted && this.loadVeil) {
          this._cvPending = true;
          // The destination is known. Decode the pack during the existing
          // chapter delay. startPrologue still owns entry and the wake pose.
          this.coveBuild?.();
        }
        setTimeout(() => this.startPrologue(), 250);
        return;
      }
      return orig.triggerStoryChapter.apply(this, arguments);
    },

    // ---------------------------------------------------------------------------------------------
    // 2. Prologue skirmish
    // ---------------------------------------------------------------------------------------------
    startPrologue() {
      window.crMark && crMark('prologue');
      const p = this.player;
      // a clear spot just outside the town wall, on the road toward the Meadows
      // (or on the beach of the prologue cove, facing the sea: mmo_cove.js)
      const cs = this.coveFightSpot ? this.coveFightSpot() : null;
      const toward = cs ? V(cs.dx, 0, cs.dz).normalize() : V(40, 0, 330).normalize();
      const P = cs ? V(cs.x, 0, cs.z) : toward.clone().multiplyScalar(64);
      const C = P.clone().addScaledVector(toward, 7);                        // the breach, ahead of the hero
      p.pos.set(P.x, 0, P.z); p.vy = 0; p.yaw = Math.atan2(C.x - P.x, C.z - P.z);
      this.cameraYaw = Math.atan2(-toward.x, -toward.z);
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      // In the cove the sky fracture is the signal. Keep the sand clear for
      // attacks and telegraphs. The alternate land intro still needs a marker.
      const g = cs ? null : this.makeQuestBeacon(0xffc876).g;
      if (g) g.position.copy(C);
      // during the fight only the hero models download (one at a time, for the hero screen); the rest of
      // the world waits until that screen opens, so the fight itself stays smooth on phones
      // (the new opening has no hero screen: only the scenery comes in; other heroes wait for the hunt)
      if (isOp2()) setTimeout(() => { if (this._startDeferredEnvModels) this._startDeferredEnvModels(); }, 3000);
      else setTimeout(() => this.releaseHeroLoads && this.releaseHeroLoads(false), 3000);

      this._op = { t: 0, kills: 0, wave: 1, mobs: [], g, C, P, done: false, mv: 0, atk: 0, tap: 0, assist: 0, idle: 0, rt: 0, last: performance.now() };
      this._opStat = this._op;                                              // kept after the fight for the stats beacon (mmo_track.js)
      // the new opening (own hero from the first second): softer first wave so the first kill lands in seconds
      this._op.v2 = isOp2();
      if (this._op.v2) { const st = this.openingState(); if (st) st.v2 = true; ensureUi(); document.body.classList.add('cr-op-clean'); }
      // wave 1: three right in front of the hero
      this.prologueWave([['meadow_slime', 1], ['field_rat', 1], ['meadow_slime', 1]], this._op.v2 ? 1.3 : 2.4);
      banner(this._op.v2 ? 'REPEL THE RIFT SPAWN' : 'HOLD THE BREACH', `0 / ${KILLS} defeated`, 0);
      if (!isTouch()) {
        hints([{ k: 'move', html: [...'WASD'].map(k => '<kbd>' + (window.CR_KEYS ? CR_KEYS.k(k) : k) + '</kbd>').join('') + ' Move' }, { k: 'attack', html: '<kbd>Click</kbd> / <kbd>1</kbd> Attack · <kbd>2</kbd> Skill' }]);
        setTimeout(() => clearHint('move'), 12000);
        setTimeout(() => clearHint('attack'), 16000);
      }
      if (g && this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', C, 5, 0.8, 0x9a6bff);
      if (this.audio && this.audio.playSpell) this.audio.playSpell('warp');
      // played as Lyra: set the scene in her voice
      this._opLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (this._opLyra) {
        // make it clear up front: this is a prologue, and you are Lyra (your own hero comes later)
        ensureUi(); document.body.classList.add('cr-prologue');
        caption('PROLOGUE', 'You are Lyra, keeper of the Rift Gate', 3.2, 'Hold the breach. Your own hero joins right after this fight.');
        const A = this.audio;
        if (A && A.preloadVoice) A.preloadVoice(['pro_open', 'pro_lyra_0', 'pro_lyra_1', 'pro_lyra_surge', 'call_0', 'call_1', 'call_2', 'answer_0']);
        // one line at a time: the caption first, then Lyra (the narrator's line is left out of the fight)
        setTimeout(() => { if (this._op && !this._op.done) voiced(this, 'pro_lyra_0', LYRA[0], LYRA[1], "I'm Lyra, keeper of the Rift Gate. The breach is right outside the walls. I have to hold it!"); }, 3400);
        // impatient players go straight to choosing their own hero
        const O = this._op;
        setTimeout(() => { if (this._op === O && !O.done) showSkip(() => this.skipPrologue()); }, 1500);
      }
    },

    // ---------------------------------------------------------------------------------------------
    // 2b. Played as Lyra: the breach surges, she calls across time, the player chooses who answers
    // ---------------------------------------------------------------------------------------------
    lyraTurn() {
      const O = this._op; if (!O) return;
      const p = this.player;
      banner('THE BREACH IS TEARING WIDER!', 'Too many to hold alone…', 1, 'danger pop');
      clearHint('move'); clearHint('attack');
      O.wave = 3;
      this.prologueWave([['meadow_slime', 1], ['field_rat', 1], ['cluckbeast', 2], ['field_rat', 1], ['meadow_slime', 1]], 4);
      this.screenShake = Math.max(this.screenShake || 0, 0.6);
      if (O.g && this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', O.C, 9, 1.2, 0xb070ff);
      voiced(this, 'pro_lyra_surge', LYRA[0], LYRA[1], 'No… the breach is tearing wider!', 3);
      // a moment of the surge in-world, then the game dissolves into the storybook: Lyra calls across
      // time and four champions turn toward the light ("Who answers?"); the choice screen follows
      setTimeout(() => {
        if (this._op !== O) return;
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 6, 1.0, 0xffd56b);
        if (this.audio && this.audio.playSpell) this.audio.playSpell('ult');
        const go = () => { if (this._op === O) this.openChampionCall(); };
        hideBanner(); hideTalk();
        if (this.inkPlayBeat) this.inkPlayBeat('call', {}, go); else go();
      }, 2300);
    },

    // "Skip": straight to the hero screen (no surge, no storybook scene)
    skipPrologue() {
      const O = this._op; if (!O || O.done) return;
      O.done = true; O.skip = 1;
      hideCoach('cr-coach-atk'); hideCoach('cr-coach-move');
      hideBanner(); hideTalk();
      if (this._op === O) this.openChampionCall();
    },

    // the hero-select screen, framed as the champions Lyra's call reaches; picks a class + name
    openChampionCall() {
      const O = this._op;
      if (O) { O.mobs.forEach(m => { if (!m.dead) { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); } }); if (O.g) this.scene.remove(O.g); }
      this._op = null; this._lyraPick = true;
      hideBanner(); hideTalk();
      const st = this.openingState(); if (st) { st.stage = 2; this.saveMMOState && this.saveMMOState(); }
      hideSkip();
      this.releaseHeroLoads && this.releaseHeroLoads(true);                     // any hero model still waiting, now
      this.releaseDeferredLoads && this.releaseDeferredLoads(false);            // then the rest of the world, staggered
      ensureUi();
      document.body.classList.add('cr-lyra-call');
      this._lockedClass = null;                                             // Lyra's class lock no longer applies
      this.acctOpenCreate();
      const ni = document.getElementById('hero-name-input');
      if (ni) { ni.value = 'Rifter ' + (1000 + Math.floor(Math.random() * 9000)); ni.placeholder = 'Name your champion'; }
      const go = document.querySelector('#hero-modal .hs-go'); if (go) go.textContent = 'ANSWER THE CALL';
    },

    // the champion is created: drop Lyra's temporary record, then enter as the champion
    acctPlay(c) {
      if (this._lyraPick && c && !c.prologue) {
        try {
          const list = JSON.parse(ls.get('cr_guest_chars') || '[]');
          list.filter(x => x.prologue).forEach(wipeChar);
          ls.set('cr_guest_chars', JSON.stringify(list.filter(x => !x.prologue)));
        } catch (e) { /* storage blocked */ }
        if (this._acct) this._acct.chars = (this._acct.chars || []).filter(x => !x.prologue);
        ss.set('cr_after_lyra', '1');
        // the champion steps out of the rift beside Lyra, then the game continues as them
        this._lyraPick = false;
        document.body.classList.remove('cr-lyra-call', 'cr-create');
        const hm = document.getElementById('hero-modal'); if (hm) hm.classList.remove('active');
        const args = arguments, cls = String(c.cls || '');
        const title = `${c.name}, the ${cls.charAt(0).toUpperCase() + cls.slice(1)}`;
        const go = () => orig.acctPlay.apply(this, args);
        if (this.inkPlayBeat) { this.inkPlayBeat('answer', { title, kind: cls }, go); return undefined; }
        return go();
      }
      return orig.acctPlay.apply(this, arguments);
    },

    // Lyra's temporary record never shows in the hero list
    async acctLoadChars() {
      const list = await orig.acctLoadChars.apply(this, arguments);
      return (list || []).filter(c => !c.prologue);
    },

    // monsters pour out of the breach toward the hero
    prologueWave(list, hpMul) {
      const O = this._op; if (!O) return;
      const names = { meadow_slime: 'Rift Slime', field_rat: 'Rift Rat', cluckbeast: 'Rift Cluckbeast' };
      // a device that can't hold ~22 fps: fewer bodies in the surge and softer monsters, so the fight
      // still takes seconds rather than minutes
      if (window.CR_FPS && CR_FPS.now < 22) { hpMul *= 0.6; if (O.wave === 3) list = list.slice(0, 3); }
      const base = Math.atan2(O.P.x - O.C.x, O.P.z - O.C.z);
      list.forEach(([type, level], i) => {
        const a = base + (i - (list.length - 1) / 2) * 0.55;
        const r = 2.4 + (i % 2) * 1.2;
        const x = O.C.x + Math.sin(a) * r, z = O.C.z + Math.cos(a) * r;
        const m = this.createWorldMob(`op_${O.wave}_${i}_${Date.now().toString(36)}`, { type, name: names[type] || 'Rift Spawn', level }, x, z, null);
        m.maxHp = Math.max(8, Math.round(m.maxHp * hpMul)); m.hp = m.maxHp;
        m.dmg = Math.max(1, Math.round(m.dmg * 0.5));
        m.aggroTimer = 40; m.isAdd = true; m._prologue = true;
        O.mobs.push(m);
      });
      if (O.g && this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', O.C, 5, 0.8, 0x9a6bff);
    },

    // new opening, ~15 s in: a Rare weapon in a light beam, equipped on the spot, power jumps
    opFirstLoot() {
      const O = this._op; if (!O || O.loot) return;
      O.loot = true;
      const p = this.player;
      try {
        const it = this.generateItem({ ilvl: Math.max(2, p.level || 1), rarity: 'rare', slot: 'weapon', cls: p.classId });
        it.req = 1;
        if (this.vfxPillar) this.vfxPillar(p.pos.clone(), 10, 1.2, 0x4aa8ff, 0xffffff, 0);
        else if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4, 0.6, 0x4aa8ff);
        if (this.audio && this.audio.playUI) this.audio.playUI('loot');
        this.pickupItem(it);
        const gain = this.opAutoEquip(it);
        waveBanner('RARE RELIC FOUND', gain ? `${it.name || 'Rare weapon'} equipped · Power +${gain} ▲` : `${it.name || 'Rare weapon'}`, O.kills / KILLS, 'gold pop');
        mark('tl');
        setTimeout(() => {
          if (this._op === O && !O.done && O.kills < KILLS && (!O.boss || O.boss.state === 'omen'))
            waveBanner('REPEL THE RIFT SPAWN', `${O.kills} / ${KILLS} defeated`, O.kills / KILLS);
        }, 2400);
      } catch (e) { /* bag not ready */ }
    },

    // new opening: the breach is held, the hunt carries on right here (no cutscene, no abrupt teleport to town)
    opHuntHere() {
      const st = this.openingState(); if (!st) return;
      document.body.classList.remove('cr-op-clean');
      st.stage = 3; st.kills = 0; st.v2 = true;
      if (this.storyState) {
        this.storyState.seen.add('ch1'); this.storyState.activeChapter = 'ch1';
        this.saveStoryState && this.saveStoryState(); this.updateStoryTrackerUI && this.updateStoryTrackerUI();
      }
      this.saveMMOState && this.saveMMOState();
      this.spawnHuntPack(MISSION, true);
      this.placeMissionBeacon();
      this.updateMissionBanner(true);
      const lyra = this.aiAllies && this.aiAllies[0];
      // phones: a short line (less to read right when the hunt starts)
      const msg = isTouch() ? 'Ignaroth fled! Its vanguard is still here. Clear them!'
        : "Ignaroth fled north—but its vanguard is still scattering across the Meadows. Push forward! Ashenvale Bastion's Forge & Shrine sit just south whenever you need them.";
      if (this.mqArrive && this.mqArrive()) { /* mmo_meadows.js: Elric meets you at the gate */ }
      else if (this.storySpeak) this.storySpeak(lyra || this.player, msg, { who: 'Lyra', dur: isTouch() ? 3.5 : 6.0 });
      else voiced(this, 'town_lyra_0', LYRA[0], LYRA[1], msg, isTouch() ? 3.5 : 6.0);
      // then offer Auto-Hunt in one big button (mmo_hook.js)
      if (this.hookAutoOffer) setTimeout(() => { try { this.hookAutoOffer(); } catch (e) { /* cosmetic */ } }, 2800);
      if (this.storyObjective) this.storyObjective(this.mqOn && this.mqOn() ? 'DRIVE BACK THE VANGUARD' : 'CLEAR THE MEADOWS VANGUARD');
      const guide = () => {
        if (st.stage === 3 && !st.kills) tip('Follow the gold beacon · Hold W to sprint', 6);
      };
      if (this._mq?.shot) this._mq.shot.guide = guide;
      else guide();
      // the rest of the world streams in now, staggered (the first fight is over)
      this.releaseDeferredLoads && this.releaseDeferredLoads(false);
    },

    finishPrologue() {
      const O = this._op; if (!O || O.done) return;
      O.done = true; hideSkip();
      if (this._opLyra) { this.lyraTurn(); return; }
      if (!O.loot) this.opFirstLoot();
      // the payoff as Ignaroth flees (play data: phone players watched the whole boss fight, then quit in the
      // quiet hunt after it): it sheds a fang, an Epic weapon equipped on the spot, with a power jump to feel
      let fang = 0;
      try {
        const p = this.player;
        // the best of a few rolls, so it always beats the Rare found earlier in the fight
        const cur = this.mmoState.equip && this.mmoState.equip.weapon, sc = (x) => (this.itemScore ? this.itemScore(x) : 0);
        let it = null;
        for (let i = 0; i < 6; i++) {
          const c = this.generateItem({ ilvl: Math.max(4, (p.level || 1) + 2), rarity: 'epic', slot: 'weapon', cls: p.classId });
          if (!it || sc(c) > sc(it)) it = c;
          if (cur && sc(it) > sc(cur) * 1.15) break;
        }
        it.req = 1; it.name = 'Wyrmfang ' + (it.baseName || 'Blade');
        if (this.vfxPillar) this.vfxPillar(p.pos.clone(), 14, 1.6, 0xc07bff, 0xffffff, 0);
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 5, 0.8, 0xc07bff);
        if (this.audio && this.audio.playUI) this.audio.playUI('loot');
        if (this.shakeCamera) this.shakeCamera(0.35, 0.3);
        this.pickupItem(it);
        fang = this.opAutoEquip(it);
        if (fang && this.spawnFloatingText) setTimeout(() => this.spawnFloatingText(p.pos, `POWER +${fang} ▲`, '#c07bff', 26), 700);
      } catch (e) { /* bag full */ }
      banner(fang ? 'IGNAROTH SHED A WYRMFANG' : 'IGNAROTH REPELLED', fang ? `Epic weapon equipped · Power +${fang} ▲` : 'The Wyrm flees north · Meadows vanguard ahead', 1, 'gold done pop');
      clearHint('move'); clearHint('attack');
      O.mobs.forEach(m => { if (!m.dead) { const i = this.monsters.indexOf(m); if (i >= 0) this.removeMob(m, i); } });
      const st = this.openingState();
      if (st) { st.stage = 2; st.v2 = true; this.saveMMOState && this.saveMMOState(); }
      setTimeout(() => {
        if (O.g && this.scene) this.scene.remove(O.g);
        if (this._op === O) this._op = null;
        this.opHuntHere();
      }, 1800);
    },

    // ---------------------------------------------------------------------------------------------
    // 4. First mission in town
    // ---------------------------------------------------------------------------------------------
    startFirstMission() {
      const p = this.player;
      p.pos.set(0, 0, 6.5); p.vy = 0; p.yaw = Math.PI;                          // at the Rift Gate, beside Lyra
      if (this.aiAllies) this.aiAllies.forEach((a) => a.pos.copy(p.pos).add(a.offset));
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      const st = this.openingState(); st.stage = 3; st.kills = 0; this.saveMMOState && this.saveMMOState();
      // pulsing ring where the hero stands
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 40), new THREE.MeshBasicMaterial({ color: 0xffd56b, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(p.pos.x, 0.06, p.pos.z); this.scene.add(ring);
      this._opRing = { mesh: ring, t: 0 };
      this.spawnHuntPack(4);
      this.placeMissionBeacon();
      this.updateMissionBanner(true);
      if (st.fromLyra && !st.gifted) {
        // the Lyra the player just was is standing at the gate: she recognises who answered
        st.gifted = true; this.saveMMOState && this.saveMMOState();
        voiced(this, 'town_lyra_0', LYRA[0], LYRA[1], 'You came… then the rift chose well. Take my reserve weapon, and clear the Meadows before more break through.', 7.5);
        setTimeout(() => {
          try {
            const it = this.generateItem({ ilvl: 2, rarity: 'rare', slot: 'weapon', cls: p.classId });
            it.req = 1; it.name = `Lyra's ${it.baseName || 'Gift'}`;
            if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4, 0.6, 0x4aa8ff);
            this.pickupItem(it);
            this.opAutoEquip(it);
          } catch (e) { /* bag full */ }
          tip(isTouch() ? 'Follow the gold beacon into the Meadows' : 'Follow the gold beacon into the Meadows  ·  keep moving to sprint', 7);
        }, 2600);
      } else {
        tip(isTouch() ? 'Follow the gold beacon into the Meadows' : 'Follow the gold beacon into the Meadows  ·  keep moving to sprint', 7);
      }
    },

    // the first hunt's monsters: just outside the town wall on the road to the Meadows (or near the
    // hero once they are out there), so the first fight is a few seconds' run away
    // Prepare only the first six actors during the existing transition. No mob
    // or gameplay event exists until opHuntHere actually creates the pack.
    async prepareHuntPack() {
      if (!this.prepareCoveRig || !this.modelCache) return;
      const pool = this._huntRigs = new Map();
      let slice = performance.now();
      // One spare trio for the reinforcements requested on the fifth
      // kill. Keep model binding out of the area attack that triggers it.
      const total = MISSION + (this._ultraLow ? 0 : 3);
      // The world mobs have separate mixers. Only the two scripted Episode I
      // encounters may claim these spares, even if a roaming boss appears.
      const M = window.MMO, story = this._mqRigs = new Map();
      const later = this._ultraLow ? [] : [M?.MOB_TYPES?.sporecap_brute?.model,
        M?.ZONES?.find(z => z.id === 'meadows')?.boss?.model];
      for (let i = 0; i < total + later.length; i++) {
        if (pool !== this._huntRigs) return;
        const dest = i < total ? pool : story;
        const key = i < total ? M?.MOB_TYPES?.[HUNT_TYPES[(i % MISSION) % HUNT_TYPES.length][0]]?.model : later[i-total];
        if (!key || !this.modelCache[key]) continue;
        try {
          if (!dest.has(key)) {
            dest.set(key, []);
            this.measureModelTop?.(key);
            this.modelCache[key].traverse(node => {
              const m = node.material;
              if (!m) return;
              for (const field of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap']) {
                if (m[field]?.image) this.renderer.initTexture(m[field]);
              }
            });
          }
          dest.get(key).push(this.prepareCoveRig(key));
        } catch (err) { console.warn('[opening] using live hunt binding', key, err); }
        if (i + 1 < total + later.length && performance.now() - slice >= 3) {
          await new Promise(resolve => setTimeout(resolve, 16));
          slice = performance.now();
        }
      }
    },
    spawnHuntPack(n, nearHero) {
      const W = (window.MMO && MMO.WORLD) || { townRadius: 46 };
      const p = this.player, toward = V(40, 0, 330).normalize();
      let cx = toward.x * (W.townRadius + 14), cz = toward.z * (W.townRadius + 14);
      if (nearHero && Math.hypot(p.pos.x, p.pos.z) > W.townRadius + 8) {
        const out = V(p.pos.x, 0, p.pos.z).normalize();
        cx = p.pos.x + out.x * 9; cz = p.pos.z + out.z * 9;
      }
      const types = HUNT_TYPES;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, r = 2.5 + Math.random() * 2.5;
        const [type, level] = types[i % types.length];
        try {
          const m = this.createWorldMob(`hunt_${i}_${Date.now().toString(36)}`, { type, name: this.addDisplayName ? this.addDisplayName(type) : type, level }, cx + Math.sin(a) * r, cz + Math.cos(a) * r, null);
          if (m) { m._hunt = true; m.isAdd = true; }
        } catch (e) { /* spawn failed: the zone's own packs still count */ }
      }
    },
    // halfway through the first hunt: a rare drop in a light beam, so the reward comes early
    huntHalfway() {
      const st = this.openingState(); st.half = true; this.saveMMOState && this.saveMMOState();
      const p = this.player;
      try {
        const it = this.generateItem({ ilvl: Math.max(2, p.level || 1), rarity: 'rare', cls: p.classId });
        it.req = 1;
        if (this.vfxPillar) this.vfxPillar(p.pos.clone(), 10, 1.2, 0x4aa8ff, 0xffffff, 0);
        else if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4, 0.6, 0x4aa8ff);
        this.pickupItem(it);
        const gain = this.opAutoEquip(it);
        banner('HALFWAY! RARE LOOT', gain ? `Equipped · Power +${gain} ▲` : `${st.kills} / ${MISSION} · keep going!`, st.kills / MISSION, 'gold pop');
        setTimeout(() => this.updateMissionBanner(false), 2600);
      } catch (e) { /* bag full */ }
    },

    // a tall gold beam over the nearest pack of Meadows monsters (moves on as packs are cleared)
    placeMissionBeacon() {
      const p = this.player;
      let best = null, bd = Infinity;
      (this.monsters || []).forEach((m) => {
        if (m.dead || m.isBoss || m._prologue) return;
        const r = Math.hypot(m.pos.x, m.pos.z); if (r < 50 || r > 260) return;
        const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (d < bd) { bd = d; best = m; }
      });
      const target = best ? best.pos.clone() : V(40, 0, 120);
      this.setOpBeacon(target);
    },

    updateMissionBanner(fresh) {
      const st = this.openingState(); if (!st || st.stage !== 3) return;
      if (st.kills) document.getElementById('cr-op-tip')?.classList.remove('on');
      const p = this.player, B = this._opBeacon;
      const d = B ? Math.round(Math.hypot(B.target.x - p.pos.x, B.target.z - p.pos.z)) : 0;
      const where = this.isInTownSafeZone && this.isInTownSafeZone(p.pos) ? `Head into the Meadows · ${d} m` : (d > 14 ? `Beacon ${d} m away` : 'Monsters nearby!');
      const runHint = isTouch() ? (this._autoRun ? ' · Running… (tap stop)' : ' · Tap to Auto-Run') : '';
      const cls = 'gold' + (fresh ? ' pop' : '') + (isTouch() ? (' runnable' + (this._autoRun ? ' running' : '')) : '');
      banner(`FIRST HUNT · ${MISSION} FOES`, `${st.kills} / ${MISSION} · ${where}${runHint}`, st.kills / MISSION, cls);
    },

    finishFirstMission() {
      this._huntRigs = null;
      const st = this.openingState(); st.stage = 4; this.saveMMOState && this.saveMMOState();
      const p = this.player;
      let gain = 0;
      try {
        const it = this.generateItem({ ilvl: Math.max(3, p.level || 1), rarity: 'epic', cls: p.classId });
        it.req = 1;
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', p.pos, 4.5, 0.7, 0xc07bff);
        this.pickupItem(it);
        gain = this.opAutoEquip(it);
      } catch (e) { /* bag full */ }
      document.getElementById('cr-op-tip')?.classList.remove('on');
      banner('FIRST HUNT COMPLETE', gain ? `Epic gear equipped · Power +${gain} ▲` : 'Epic gear & Free Rift Summon unlocked', 1, 'gold done pop');
      if (this.grantFreeRiftPull) this.grantFreeRiftPull('First Hunt');
      else if (this.sigilAdd) this.sigilAdd(1, 'First Hunt');
      this.clearOpBeacon();
      // no lull: the next goal arrives while the reward is still on screen
      setTimeout(() => { if (this.openingState().stage === 4) this.startAlpha(); }, 3800);
    },

    // equip an opening reward straight away (no trip to the gear menu); returns the power gained
    opAutoEquip(it) {
      try {
        const st = this.mmoState;
        if (!it || !st || !st.bag.some(b => b.uid === it.uid) || !this.canEquip || !this.canEquip(it)) return 0;
        if (this.isUpgrade && !this.isUpgrade(it)) return 0;
        const cur = st.equip && st.equip[it.slot];
        const gain = Math.max(1, Math.round((this.itemScore ? this.itemScore(it) : 0) - (cur && this.itemScore ? this.itemScore(cur) : 0)));
        this.equipItem(it.uid);
        // The story banner already shows this upgrade. Retire the manual
        // equip offer too, otherwise it can point to a weapon no longer in the bag.
        if (this._equipActive?.uid === it.uid) this.dismissEquipCard?.();
        if (this.haptic) this.haptic([14, 24, 22]);
        return gain;
      } catch (e) { return 0; }
    },

    // gold beam + ring over a fixed point (the Alpha, Lyra)
    setOpBeacon(target) {
      if (!this._opBeacon) {
        this._opBeacon = this.makeQuestBeacon(0xffd56b);
        this._opBeacon.target = target.clone();
      }
      this._opBeacon.target.copy(target);
      this._opBeacon.g.position.set(target.x, 0, target.z);
    },
    clearOpBeacon() {
      if (!this._opBeacon) return;
      const g = this._opBeacon.g;
      this.scene.remove(g);
      for (const part of g.children) { part.geometry.dispose(); part.material.dispose(); }
      this._opBeacon = null;
    },

    // ---------------------------------------------------------------------------------------------
    // 5. The Rift-Touched Alpha: a mini-boss a short run away, about four minutes in
    // ---------------------------------------------------------------------------------------------
    startAlpha() {
      if (this.mqStartAlpha && this.mqStartAlpha()) return;               // mmo_meadows.js: embers, the windmill, Old Mossbelly
      const st = this.openingState(); st.stage = 5; this.saveMMOState && this.saveMMOState();
      const p = this.player;
      // further out from town than the hero stands, inside the Meadows
      const dir = V(p.pos.x, 0, p.pos.z);
      if (dir.lengthSq() < 4) dir.set(40, 0, 330);
      dir.normalize();
      const r = Math.min(150, Math.max(70, Math.hypot(p.pos.x, p.pos.z) + 16));
      const pos = dir.multiplyScalar(r);
      const lvl = Math.max(2, (p.level || 1) + 1);
      const m = this.createWorldMob('op_alpha_' + Date.now().toString(36), { type: 'thumper', name: '★ Rift-Touched Thumper', level: lvl, elite: true }, pos.x, pos.z, null);
      m.isAdd = true; m._alpha = true;
      m.maxHp = Math.round(m.maxHp * 1.15); m.hp = m.maxHp;
      m.dmg = Math.max(1, Math.round(m.dmg * 0.6));                          // a big fight, not a wall
      this._opAlpha = m; this._opAlphaAdds = false;
      if (this.spawnVFXFlipbook) { this.spawnVFXFlipbook('vortex', pos, 7, 1.2, 0x9a6bff); setTimeout(() => this.spawnVFXFlipbook && this.spawnVFXFlipbook('explosion', pos, 5, 0.9, 0xb48cff), 300); }
      this.setOpBeacon(pos);
      this.updateAlphaBanner(true);
      voiced(this, 'town_lyra_1', LYRA[0], LYRA[1], 'Wait… something big just came through the breach. Bring it down before it reaches the walls!', 6);
    },

    updateAlphaBanner(fresh) {
      const m = this._opAlpha, p = this.player; if (!m) return;
      if (this.mqAlphaBanner && this.mqAlphaBanner(fresh)) return;
      const d = Math.round(Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z));
      const runHint = isTouch() && d > 14 ? (this._autoRun ? ' · Running… (tap stop)' : ' · Tap to Auto-Run') : '';
      const info = d > 14 ? `A giant came through the breach · ${d} m${runHint}` : `Bring it down! · ${Math.max(0, Math.ceil(100 * m.hp / m.maxHp))}% HP`;
      const cls = 'danger' + (fresh ? ' pop' : '') + (isTouch() && d > 14 ? (' runnable' + (this._autoRun ? ' running' : '')) : '');
      banner('★ SLAY THE RIFT-TOUCHED ALPHA', info, 1 - m.hp / m.maxHp, cls);
    },

    finishAlpha() {
      const st = this.openingState(); if (st.stage !== 5) return;
      st.stage = 6; this.saveMMOState && this.saveMMOState();
      mark('ta');
      const p = this.player, at = this._opAlpha ? this._opAlpha.pos.clone() : p.pos.clone();
      this._opAlpha = null;
      // The episode moves the same gold beacon directly to the Fairy Ring.
      const toRing = st.v2 && st.mq && this.mqHandoff;
      if (!toRing) this.clearOpBeacon();
      if (this.spawnVFXFlipbook) { this.spawnVFXFlipbook('explosion', at, 6, 0.9, 0xffd56b); this.spawnVFXFlipbook('eldenring', p.pos, 5, 0.8, 0xffd56b); }
      if (this.shakeCamera) this.shakeCamera(0.5, 0.35);
      let gain = 0;
      try {
        const eq = (this.mmoState && this.mmoState.equip) || {};
        const slots = ['chest', 'head', 'legs', 'feet', 'hands'].filter(s => !eq[s] || eq[s].rarity !== 'epic');
        const it = this.generateItem({ ilvl: Math.max(4, (p.level || 1) + 1), rarity: 'epic', cls: p.classId, slot: slots[0] });
        it.req = 1; this.pickupItem(it);
        gain = this.opAutoEquip(it);
      } catch (e) { /* bag full or no such slot */ }
      if (!toRing) banner('ALPHA SLAIN!', gain ? `Epic armor equipped · Power +${gain} ▲` : 'Epic loot claimed!', 1, 'gold done pop');
      if (window.CR_HAPPY) window.CR_HAPPY();
      if (toRing) this.opHandoff();
      else setTimeout(() => { const s = this.openingState(); if (s.stage === 6) (s.v2 ? this.opHandoff() : this.startReturn()); }, 3600);
    },

    // new opening: Lyra calls in over the rift and Elric's first quests arrive in the field (no ~95 m run
    // back to town, no NPC to find): the next fight is always a few seconds away
    opHandoff() {
      const st = this.openingState(); if (!st || st.stage !== 6) return;
      st.stage = 7; st.met = true; st.field = true; this.saveMMOState && this.saveMMOState();
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      const mq = !!(this.mqHandoff && this.mqHandoff());
      if (!mq) this.clearOpBeacon();
      if (!mq) voiced(this, 'town_lyra_2', LYRA[0], LYRA[1], isTouch() ? "You're the one the rift was waiting for. Warden Elric's orders are yours now." : st.lyraMet
        ? "First a wyrm, now an Alpha. You're the one the rift was waiting for. Warden Elric needs the Meadows cleared. His orders are with you now."
        : "An Alpha, felled on your own? I'm Lyra, keeper of the Rift Gate. Warden Elric needs the Meadows cleared. His orders are with you now.", isTouch() ? 4.5 : 7);
      this.fieldAcceptNext();
      if (!mq) banner('NEW QUESTS FROM WARDEN ELRIC', 'Slay Meadow Slimes and Field Rats · right here in the Meadows', 1, 'gold done pop');
      if (!mq) tip('Quests out here complete on the spot · Ashenvale Bastion south holds Kaelen\'s Forge & Seraphina\'s Shrine', 8);
      this._fieldGuideT = 0;
      if (mq) { this.mqRing(true); return; }
      this._opOutro = true;                                                  // the daily card waits for this
      setTimeout(() => { this._opOutro = false; }, 20000);
      setTimeout(() => {
        if (this.openingState().stage !== 7) return;
        hideBanner();
        caption('THE NEXT THREAT', 'Mycelord Fungaron stirs in the Meadows', 4.5);
        setTimeout(() => {
          banner('TYRANT OF THE MEADOWS', "Clear Elric's quests to grow strong, then take him down", 1, 'danger');
          setTimeout(() => { hideBanner(); this._opOutro = false; if (this.dlyOpen && this.dlyClaimable && this.dlyClaimable()) this.dlyOpen(); }, 4500);
        }, 4300);
      }, 6500);
    },

    // field quests (starting zone, new opening): accept what's open without visiting Elric
    fieldQuestsOn() {
      const st = this.openingState && this.openingState();
      return !!(st && st.v2 && st.field && st.stage >= 7 && this.questDefs && this.mmoState && this.mmoState.quests);
    },
    fieldAcceptNext() {
      if (!this.questDefs || !this.mmoState) return [];
      const got = [];
      this.questDefs.forEach((q) => {
        if (q.zone !== 'meadows' || q.kind === 'travel' || q.kind === 'explore') return;
        if (this.questStatus(q) !== 'available' || (this.player.level || 1) < q.minLevel) return;
        this.activateQuest(q); got.push(q);
      });
      if (got.length) {
        this.saveMMOState && this.saveMMOState();
        // The Ring banner and arrow update now. Fold Elric's optional rows
        // and a possible level-up into the existing rewards HUD tick.
        if (this._deathSave && this.mmoState.opening?.mq?.s === 'ring' && typeof this._rwTrk === 'number') {
          this._deathSave.ringTracker = true;
          this._rwTrk = 0.12;
        } else this.updateStoryTrackerUI?.();
        got.forEach((q) => this.addChatMessage && this.addChatMessage('Quest', `📜 From Warden Elric: ${q.title}`, 'sys-loot'));
      }
      return got;
    },

    // starting-zone quests finish on the spot: reward, then the next ones arrive (no trip to Elric)
    advanceQuest(q, by, note) {
      const field = q && q.zone === 'meadows' && q.kind !== 'travel' && this.fieldQuestsOn && this.fieldQuestsOn();
      const s0 = field && this.questState(q.id);
      const finishing = !!(s0 && s0.s === 'active' && (s0.n || 0) + (by || 1) >= q.count);
      if (!finishing) return orig.advanceQuest.apply(this, arguments);
      // hide the "return to Elric" messages for this one
      const t0 = this.showLootToast, c0 = this.addChatMessage;
      this.showLootToast = () => {}; this.addChatMessage = () => {};
      try { orig.advanceQuest.apply(this, arguments); } finally { this.showLootToast = t0; this.addChatMessage = c0; }
      setTimeout(() => {
        const s = this.questState(q.id); if (!s || s.s !== 'ready') return;
        this.turnInMMOQuest(q.id);
        const next = this.fieldAcceptNext();
        banner('QUEST COMPLETE!', `${q.title} · +${q.xp} XP${q.reward ? ' + loot' : ''}${next.length ? ` · new: ${next[0].title}` : ''}`, 1, 'gold done pop');
        setTimeout(() => hideBanner(), 3800);
        if (this.haptic) this.haptic([14, 24, 22]);
      }, 600);
    },

    // the region title waits until the opening fight is over (the first seconds are busy enough)
    showZoneBanner() {
      if (this._op && !this._op.done) return;
      return orig.showZoneBanner ? orig.showZoneBanner.apply(this, arguments) : undefined;
    },

    // ---------------------------------------------------------------------------------------------
    // 6. Back to Lyra at the Rift Gate: she hands the hero on to Warden Elric's quests
    // ---------------------------------------------------------------------------------------------
    startReturn() {
      const st = this.openingState(); st.stage = 6;
      this.setOpBeacon(V(2.4, 0, 3.2));
      this.updateReturnBanner(true);
    },

    updateReturnBanner(fresh) {
      const p = this.player, B = this._opBeacon; if (!B) return;
      const d = Math.round(Math.hypot(B.target.x - p.pos.x, B.target.z - p.pos.z));
      const runHint = isTouch() ? (this._autoRun ? ' · Running… (tap stop)' : ' · Tap to Auto-Run') : '';
      const cls = 'gold' + (fresh ? ' pop' : '') + (isTouch() ? (' runnable' + (this._autoRun ? ' running' : '')) : '');
      const st = this.openingState();
      banner(st && st.v2 && !st.met ? 'RETURN TO TOWN' : 'REPORT TO LYRA', `${st && st.v2 && !st.met ? 'Lyra waits at the Rift Gate' : 'Rift Gate'} · ${d} m${runHint}`, 0, cls);
    },

    finishReturn() {
      const st = this.openingState(); if (st.stage !== 6) return;
      st.stage = 7; this.saveMMOState && this.saveMMOState();
      this.clearOpBeacon();
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      if (st.v2 && !st.met) {
        // new opening: the first time this hero meets Lyra, she greets them before the briefing
        st.met = true; this.saveMMOState && this.saveMMOState();
        talk(LYRA[0], LYRA[1], `You held the breach and felled an Alpha on your own? I'm Lyra, keeper of this gate. The rift chose well, ${this.player.name || 'hero'}.`, 5.5);
        setTimeout(() => voiced(this, 'town_lyra_2', LYRA[0], LYRA[1], 'An Alpha, this close to the walls… The breach is spreading. Find Warden Elric. He\'ll need every blade. I\'ll hold the gate.', 8), 5600);
      } else voiced(this, 'town_lyra_2', LYRA[0], LYRA[1], 'An Alpha, this close to the walls… The breach is spreading. Find Warden Elric. He\'ll need every blade. I\'ll hold the gate.', 8);
      banner('NEW QUESTS UNLOCKED', 'Warden Elric is waiting beside the gate', 1, 'gold done pop');
      tip('Talk to Warden Elric (❗) for your next quests · [U] Rift Cache: 1 free pull', 9);
      // cliffhanger: the Meadows' tyrant, then Lyra's daily supply cache (day 1 of the login track)
      this._opOutro = true;                                                  // the daily card waits for this
      setTimeout(() => { this._opOutro = false; }, 22000);
      setTimeout(() => {
        if (this.openingState().stage !== 7) return;
        hideBanner();
        caption('THE NEXT THREAT', 'Mycelord Fungaron stirs in the Meadows', 5);
        if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', this.player.pos, 6, 1.0, 0x9a6bff);
        setTimeout(() => {
          banner('TYRANT OF THE MEADOWS', 'Level up on Elric\'s quests, then take him down', 1, 'danger');
          setTimeout(() => { hideBanner(); this._opOutro = false; if (this.dlyOpen && this.dlyClaimable && this.dlyClaimable()) this.dlyOpen(); }, 5500);
        }, 4800);
      }, 8500);
    },

    // the daily reward now lives in the 7-day login track (mmo_daily.js); kept for saves that call it
    checkDailyCache() {},

    // ---------------------------------------------------------------------------------------------
    // hooks
    // ---------------------------------------------------------------------------------------------
    onMobDied(mob) {
      const r = orig.onMobDied.apply(this, arguments);
      const O = this._op;
      if (O && mob && mob._prologue && !O.done) {
        O.kills++;
        if (O.kills === 1) mark('tk');
        if (O.kills > KILLS) { /* the dragon fight's own adds: the breach is long held, no banner, no second finish */ }
        else if (O.kills >= KILLS) {
          if (O.boss?.state === 'omen') waveBanner('THE BREACH TREMBLES', 'Look to the sky · Something is coming', 1, 'gold pop');
          else if (!O.boss) waveBanner('HOLD THE RIFT BREACH', `${KILLS} / ${KILLS} defeated`, 1, 'gold pop');
          this.finishPrologue();
        }
        else if (O.wave === 1 && O.kills >= 2) {                            // no lull: wave 2 comes while wave 1 is still up
          O.wave = 2;
          waveBanner('MORE ARE COMING THROUGH!', `${Math.min(O.kills, KILLS)} / ${KILLS} defeated`, O.kills / KILLS, 'pop');
          if (this._opLyra) voiced(this, 'pro_lyra_1', LYRA[0], LYRA[1], 'More of them! They\'re pouring through!', 3.5);
          setTimeout(() => { if (this._op === O && !O.done) this.prologueWave([['field_rat', 1], ['cluckbeast', 2]], O.v2 ? 1.8 : 2.8); }, 600);
          if (O.v2) this.opFirstLoot();                                     // the first loot lands with the second kill
        } else waveBanner(O.v2 ? 'RIFT SPAWNS! DEFEAT THEM' : 'HOLD THE RIFT BREACH', `${Math.min(O.kills, KILLS)} / ${KILLS} defeated`, O.kills / KILLS, 'pop');
      } else {
        const st = this.openingState();
        if (st && st.stage === 3 && mob && !mob._prologue && !mob.fromNetwork) {
          st.kills++;
          this.updateMissionBanner(true);
          // ran out of nearby hunt monsters before the count: a fresh pack beside the hero
          if (st.kills < MISSION && !this.monsters.some(m => m._hunt && !m.dead && Math.hypot(m.pos.x - this.player.pos.x, m.pos.z - this.player.pos.z) < 45)) {
            setTimeout(() => { const s2 = this.openingState(); if (s2 && s2.stage === 3 && s2.kills < MISSION) { this.spawnHuntPack(MISSION - s2.kills, true); this.placeMissionBeacon(); } }, 700);
          }
          if (st.kills >= MISSION) this.finishFirstMission();
          else {
            if (st.kills === Math.ceil(MISSION / 2) && !st.half) this.huntHalfway();
            // keep a few monsters close: the hunt is about fighting, not searching
            const near = (this.monsters || []).filter((m) => !m.dead && m._hunt).length;
            if (near < 2) this.spawnHuntPack(3, true);
            this.placeMissionBeacon();
          }
        } else if (st && st.stage === 5 && mob && mob._alpha) this.finishAlpha();
      }
      return r;
    },

    // the hero can't fall during the prologue
    damagePlayer(dmg) {
      if (this._lyraPick) return undefined;                                 // choosing a champion: nothing can hurt Lyra
      if (this._op) {
        const p = this.player;
        if (p.hp < p.maxHp * 0.4) p.hp = Math.round(p.maxHp * 0.7);
        arguments[0] = Math.min(dmg, Math.round(p.maxHp * 0.12));
      }
      return orig.damagePlayer.apply(this, arguments);
    },

    // keep the tutorial pill out of the way until the first mission is under way
    updateTutorial(dt) {
      const st = this.openingState && this.openingState();
      if (this._op || this._opAfterIntro || (st && (st.stage === 1 || st.stage === 2))) return;
      return orig.updateTutorial ? orig.updateTutorial.apply(this, arguments) : undefined;
    },

    gainXP(amount) {
      const before = this.player.level;
      const r = orig.gainXP.apply(this, arguments);
      const asLyra = !!(window.CR_ACCOUNT && CR_ACCOUNT.playing && CR_ACCOUNT.playing.prologue);
      if (this.player.level > before && before === 1 && !asLyra) {
        mark('tv');
        if (isOp2()) this.opLevelMoment(); else this._lvlCardPending = true;   // the card waits until the fight is over
      }
      return r;
    },

    // new opening: Level 2 without a menu: a big gold flash, then the skill button glows until used
    opLevelMoment() {
      if (!this._cvS) caption('LEVEL 2', 'Stronger hero · new skill ready', 2.4);
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('eldenring', this.player.pos, 4, 0.7, 0xffd56b);
      if (this.haptic) this.haptic([18, 30, 26]);
      this._skillCoachUntil = performance.now() + 14000;
      const used = (e) => {
        if ((e.type === 'keydown' && e.key === '2') || (e.type === 'pointerdown' && e.target && e.target.closest && e.target.closest('#slot-2'))) {
          this._skillCoachUntil = 0; window.removeEventListener('keydown', used, true); window.removeEventListener('pointerdown', used, true);
        }
      };
      window.addEventListener('keydown', used, true); window.addEventListener('pointerdown', used, true);
    },

    // returning hero: what to do right now (next quest / play together), so a visit has a purpose
    welcomeBack() {
      ss.set('cr_wb_shown', '1');
      ensureUi();
      const esc = (t) => String(t || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const p = this.player;
      const q = document.querySelector('#story-tracker .mmo-trk-t');
      const qp = document.querySelector('#story-tracker .mmo-trk-p');
      // the game's own next objective (active quest, quest giver, ...): "Let's go" auto-runs there
      let tgt = null; try { tgt = this.getMobileObjectiveTarget ? this.getMobileObjectiveTarget() : null; } catch (e) { tgt = null; }
      const plan = this.journeyPlan?.();
      const goal = plan ? plan.head : q ? q.textContent.replace(/^[•✅]\s*/, '').trim() : (tgt && tgt.label) || 'Explore the Meadows and level up';
      const goalSub = plan ? plan.text : qp ? qp.textContent.trim() : (tgt ? `${Math.round(Math.hypot(tgt.x - p.pos.x, tgt.z - p.pos.z))} m away · tap Let's go to run there` : '');
      const c = document.createElement('div'); c.id = 'cr-wb-card'; c.className = 'cr-pop-card';
      const coop = !window.CR_OFFLINE && !!(this.mpQuick && window.CR_NET);
      c.innerHTML = `<div class="cr-pop-hd">WELCOME BACK, ${esc(p.name || 'Hero').toUpperCase()}</div>
        <div class="cr-pop-sub">Level ${p.level || 1} · Active Objective</div>
        <div class="cr-pop-rule"></div>
        <div class="cr-pop-obj">
          <div class="g">${esc(goal)}</div>${goalSub ? `<div class="d">${esc(goalSub)}</div>` : ''}</div>
        <div class="cr-pop-acts">
          <button type="button" data-a="go" class="cr-pop-btn">RESUME JOURNEY</button>
          ${coop ? '<button type="button" data-a="coop" class="cr-pop-btn sec">CO-OP PARTY</button>' : ''}
        </div>`;
      ['pointerdown', 'touchstart'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
      c.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        c.remove();
        if (a.dataset.a === 'coop') { if (this.mpOpen) this.mpOpen(); if (this.mpQuick) this.mpQuick(); }
        else if (a.dataset.a === 'go' && plan) {
          const current = this.journeyPlan();
          if (current && !this._autoRun) this.journeyGo(current.action, current.id);
        }
        else if (a.dataset.a === 'go' && tgt && this.startAutoRun && !this._autoRun) { if (this.audio) this.audio.init(); this.startAutoRun(tgt); }
      });
      document.body.appendChild(c);
      if (this.audio && this.audio.playUI) this.audio.playUI('open');
      setTimeout(() => { if (c.isConnected) c.remove(); }, 14000);
    },

    // the first level-up: a card with a one-tap "spend talent point" and a ring on the skill button,
    // so the player feels the hero grow instead of a line of text going by
    firstLevelMoment() {
      ensureUi();
      let c = document.getElementById('cr-lvl-card');
      if (!c) {
        c = document.createElement('div'); c.id = 'cr-lvl-card'; c.className = 'cr-pop-card';
        c.style.cssText = "top:calc(28% + env(safe-area-inset-top));text-align:center;";
        c.innerHTML = `<div class="cr-pop-hd" style="font-size:20px;letter-spacing:.14em">LEVEL 2 REACHED</div>
          <div class="cr-pop-sub" style="margin:6px 0 0;color:#dcd6c8">Attributes increased · 1 Constellation point available</div>
          <div class="cr-pop-rule"></div>
          <div class="cr-pop-acts"><button type="button" data-a="t" class="cr-pop-btn">OPEN CONSTELLATIONS</button></div>
          <button type="button" data-a="x" class="cr-pop-link">Dismiss</button>`;
        ['pointerdown', 'touchstart'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
        c.addEventListener('click', (e) => {
          const a = e.target.closest('[data-a]'); if (!a) return;
          c.remove();
          if (a.dataset.a === 't' && this.toggleTalents) this.toggleTalents();
        });
        document.body.appendChild(c);
        setTimeout(() => { if (c.isConnected) c.remove(); }, 10000);
      }
      if (this.haptic) this.haptic([18, 30, 26]);
      // then point at the first skill until it's used (12 s at most)
      this._skillCoachUntil = -1;                                         // starts once the card is closed
      const used = (e) => {
        if ((e.type === 'keydown' && e.key === '2') || (e.type === 'pointerdown' && e.target && e.target.closest && e.target.closest('#slot-2'))) {
          this._skillCoachUntil = 0; window.removeEventListener('keydown', used, true); window.removeEventListener('pointerdown', used, true);
        }
      };
      window.addEventListener('keydown', used, true); window.addEventListener('pointerdown', used, true);
    },

    updateMMOWorld(dt) {
      orig.updateMMOWorld.call(this, dt);
      const ww = this._ww, mq = this._mq, op = this.mmoState && this.mmoState.opening;
      let ep = '', shot = false;
      if (this.isInWorld && !(this.inCove && this.inCove())) {
        // Establish the chapter HUD layers behind the loading cover. The
        // real camera, enemies and dialogue still start at the usual handoff.
        if (this._lv && this._lvInfo?.hunt && this._lvInfo.closing && this.mqArrive && !isTouch()) {
          ep = 'I'; shot = true;
        } else if (ww && this.currentZone === 'whisperwood' && (ww.shot || ww.recap || (this.wwState && this.wwState()))) {
          ep = 'II'; shot = !!(ww.shot || ww.recap);
        } else if (mq && (this.currentZone === 'meadows' || this.currentZone === 'ashenvale_bastion') &&
                   // The finale continues after the camera releases. Keep the
                   // episode HUD until the next objective takes ownership.
                   (mq.shot || mq.finale || mq.road || (op && op.mq && op.mq.s !== 'done'))) {
          ep = mq.road || mq.shot?.watch ? 'II' : 'I'; shot = !!mq.shot;
        }
      }
      // Finish the tracker fade first. Retire the skill and minimap
      // layers separately so Chrome needn't repaint both HUD rows together.
      const watchShot = mq?.shot?.watch;
      const hudNow = watchShot || this._watchHudUntil ? performance.now() : 0;
      if (watchShot) this._watchHudUntil = hudNow + 1600;
      const watchReturn = this._watchHudUntil && hudNow < this._watchHudUntil;
      const watchTop = watchReturn && hudNow < this._watchHudUntil - 1050;
      if (!watchReturn) this._watchHudUntil = 0;
      if (watchReturn && !ep && this.isInWorld && this.currentZone === 'meadows') ep = 'II';
      if (this._epDisplay !== ep) {
        this._epDisplay = ep;
        if (ep) document.body.dataset.episode = ep; else delete document.body.dataset.episode;
      }
      const finaleHUD = !!(ep && (mq?.finale || mq?.shot?.entry || mq?.ring?.boss || watchTop || (this._lv && this._lvInfo?.hunt)));
      if (!!this._finaleHUD !== finaleHUD) {
        this._finaleHUD = finaleHUD;
        document.body.classList.toggle('cr-finale-hud', finaleHUD);
      }
      if (this._epShot !== shot) {
        this._epShot = shot;
        document.body.classList.toggle('cr-ep-shot', shot);
        if (shot) document.getElementById('cr-op-cap')?.classList.add('shot-caption');
        if (shot && !document.body.classList.contains('touch-ui')) {
          this._shotControls = Array.from(document.querySelectorAll('#hud-top,#story-tracker,#hud-bottom,#ui-avatar,#ui-ident,#ui-quick,#minimap-wrap,#cr-op-banner'))
            .filter(el => !el.inert);
          for (const el of this._shotControls) el.inert = true;
        } else if (this._shotControls) {
          for (const el of this._shotControls) el.inert = false;
          this._shotControls = null;
        }
        if (!shot) this.flushEpisodeNotices();
      }
      if (this._wbWait !== undefined && this._wbWait !== null) {
        const calm = this.isInWorld && !this.cutsceneActive && !this.isAnyModalOpen && !document.querySelector('#cr-daily.on') && document.visibilityState === 'visible';
        this._wbWait = calm ? this._wbWait + dt : 0;
        if (this.mmoState?.endingPending || this._autoRun || this._dp) this._wbWait = null;
        else if (this._wbWait > 2.5 && !document.querySelector('#cr-lyra-intro.on')) { this._wbWait = null; this.welcomeBack(); }
      }
      if (this._lvlCardPending && !this._op && !this.isAnyModalOpen && !this.cutsceneActive && !(this.inCove && this.inCove())) {
        let fighting = performance.now() - (this._lastCombatAt || -1e9) < 5000 || performance.now() - (this._lastCombatTime || -1e9) < 5000;
        try { if (!fighting && this.inCombatForMount) fighting = this.inCombatForMount(); } catch (e) { /* travel not ready */ }
        if (!fighting) { this._lvlCardPending = false; this.firstLevelMoment(); }
      }
      if (this._skillCoachUntil < 0 && !document.getElementById('cr-lvl-card')) this._skillCoachUntil = performance.now() + 12000;
      if (this._skillCoachUntil > 0) {
        if (this._cvS?.beat?.n !== 7 && performance.now() < this._skillCoachUntil && !document.getElementById('cr-lvl-card') && !this.isAnyModalOpen) coach('cr-coach-skill', document.getElementById('slot-2'), isTouch() ? 'TRY YOUR SKILL!' : 'PRESS 2: SKILL');
        else { hideCoach('cr-coach-skill'); if (performance.now() >= this._skillCoachUntil) this._skillCoachUntil = 0; }
      }
      const O = this._op;
      if (O) {
        O.t += dt; O.vfxT -= dt;
        // real (visible) seconds in the fight: slow phones run the game in slow motion, so the fight
        // also ends on real time and the stats see how fast the game really ran (O.t / O.rt)
        const nowMs = performance.now(), rawS = Math.min(0.5, (nowMs - O.last) / 1000); O.last = nowMs;
        if (document.visibilityState === 'visible') O.rt += rawS;
        O.mobs.forEach((m) => { if (!m.dead) m.aggroTimer = Math.max(m.aggroTimer || 0, 5); });
        const p = this.player, tv = this.touchVec;
        if (isTouch() && window.innerHeight > window.innerWidth) O.po = 1;
        if (!O.mv && ((tv && Math.hypot(tv.x, tv.y) > 0.3) || Math.hypot(p.pos.x - O.P.x, p.pos.z - O.P.z) > 2)) O.mv = 1;
        if (isTouch() && !O.done) {
          // coach the two controls until the player has used them
          if (!O.atk && !O.tap) coach('cr-coach-atk', document.getElementById('slot-1'), O.t > 8 ? 'HOLD TO ATTACK!' : 'HOLD TO ATTACK');
          else hideCoach('cr-coach-atk');
          if (!O.mv && O.t > 3) coach('cr-coach-move', document.getElementById('touch-joystick'), 'DRAG TO MOVE', true);
          else hideCoach('cr-coach-move');
          // still no attack after 8 s: Lyra fights on her own (the coach stays up) so nobody stands
          // stuck taking hits; the first real tap or hold hands control back
          const near = O.mobs.some((m) => !m.dead && Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 9);
          // new opening: phones attack on their own almost at once (the first kill within seconds);
          // the player's own taps still take over
          const want = O.t > (O.v2 ? 1.2 : 8) && !O.atk && !O.tap && near;
          if (want) { O.assist = 1; this._opAssisting = true; this._touchAttack = true; this.mouseDownLeft = true; }
          else if (this._opAssisting) { this._opAssisting = false; if (!O.atk && !O.tap) { this._touchAttack = false; this.mouseDownLeft = false; } }
        }
        // safety net: never get stuck in the prologue
        if ((O.t > 75 || O.rt > 45) && !O.done) this.finishPrologue();
      }
      if (!O || O.done) {
        hideCoach('cr-coach-atk'); hideCoach('cr-coach-move');
        if (this._opAssisting) { this._opAssisting = false; this._touchAttack = false; this.mouseDownLeft = false; }
      }
      // safety net for the deferred downloads (e.g. returning mobile session or skipped prologue)
      if ((this._deferredLoads || (this._envm && !this._envmStarted)) && this.isInWorld) {
        this._deferT = (this._deferT || 0) + dt;
        if (this._deferT > (this._op ? 40 : 3)) this.releaseDeferredLoads(false);
      }
      if (this._opAfterIntro && !this.cutsceneActive && !this._op) {
        this._opAfterIntro = false;
        this.startFirstMission();
      }
      // returning mid-opening (closed the tab during the intro or the hunt)
      // closed the page after the dragon, on the way into town: Episode I is still waiting at the gate
      const atGate = !this._opResumed && this.isInWorld && this.mqArrive && (q => !!q && q.v2 && !q.mq && (q.stage === 2 || q.stage === 3))(this.openingState());
      if (!this._opResumed && this.isInWorld && !this.cutsceneActive && !(atGate && (this._op || this._lv || !document.body.classList.contains('cr-booted')))) {
        this._opResumed = true;
        const st = this.openingState();
        if (atGate) {
          const p = this.player;
          p.pos.set(0, 0, 6.5); p.vy = 0; p.yaw = Math.PI;
          this.mqFaceRoad?.();
          if (this.aiAllies) this.aiAllies.forEach(a => a.pos.copy(p.pos).add(a.offset));
          if (this.updatePropStreaming) this.updatePropStreaming(true);
          this.opHuntHere();
        }
        else if (st && st.stage === 2 && this.storyState && this.storyState.seen.has('ch1')) this.startFirstMission();
        else if (st && st.stage === 2) { this._opAfterIntro = true; orig.triggerStoryChapter.call(this, 'ch1'); }
        else if (st && st.stage === 3) { this.placeMissionBeacon(); this.updateMissionBanner(true); }
        // stage 4 = finished the hunt (earlier versions ended the opening there: low-level heroes get the Alpha)
        else if (st && ((st.stage === 4 && (st.mq || (this.player.level || 1) <= 5)) || st.stage === 5)) this.startAlpha();
        else if (st && st.stage === 6) (st.v2 ? this.opHandoff() : this.startReturn());
        else {
          // a returning hero (opening done): a "welcome back" card with a goal, once the world is calm
          const back = (st && st.stage >= 7) || (this.storyState && this.storyState.seen.has('ch1') && (this.player.level || 1) >= 2);
          if (back && !ss.get('cr_wb_shown')) this._wbWait = 0;
        }
      }
      const ost = this._opBeacon || this._opAlpha ? this.openingState() : null;
      // the Alpha: beacon follows it, banner shows its health, rift adds at half health
      if (ost && ost.stage === 5) {
        const m = this._opAlpha;
        if (!m || (!m.dead && this.monsters.indexOf(m) < 0)) { this.clearOpBeacon(); this.startAlpha(); }  // despawned out of range
        else if (!m.dead) {
          this.setOpBeacon(m.pos);
          this._opAlphaT = (this._opAlphaT || 0) + dt;
          if (this._opAlphaT > 0.25) { this._opAlphaT = 0; this.updateAlphaBanner(false); }
          if (!this._opAlphaAdds && m.hp < m.maxHp * 0.5) {
            this._opAlphaAdds = true;
            [0, 1].forEach((i) => {
              const a = (i ? 1 : -1) * 1.2 + m.yaw;
              const x = m.pos.x + Math.sin(a) * 3, z = m.pos.z + Math.cos(a) * 3;
              const add = this.createWorldMob(`op_add_${i}_${Date.now().toString(36)}`, { type: 'field_rat', name: 'Rift Rat', level: Math.max(1, m.level - 1) }, x, z, null);
              add.isAdd = true; add.aggroTimer = 20;
              if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', add.pos, 3, 0.6, 0x9a6bff);
            });
            banner('★ THE ALPHA CALLS THE RIFT!', 'Rift Rats join the fight', 1 - m.hp / m.maxHp, 'danger pop');
          }
        }
      }
      // walking back to Lyra
      if (ost && ost.stage === 6 && this._opBeacon) {
        const B = this._opBeacon.target, p = this.player;
        this._opRetT = (this._opRetT || 0) + dt;
        if (this._opRetT > 0.4) { this._opRetT = 0; this.updateReturnBanner(false); }
        if (Math.hypot(B.x - p.pos.x, B.z - p.pos.z) < 7) this.finishReturn();
      }
      const storyGuiding = mq?.road || mq?.shot || mq?.finale || (op?.mq && op.mq.s !== 'done');
      if (!storyGuiding && !(this.currentZone === 'whisperwood' && this.wwState?.()) && this.fieldQuestsOn && this.fieldQuestsOn() && (this.player.level || 1) < 8 && !this._opAlpha) {
        this._fieldGuideT = (this._fieldGuideT || 0) - dt;
        if (this._fieldGuideT <= 0) {
          this._fieldGuideT = 1.5;
          const want = new Set();
          this.questDefs.forEach((q) => { const s = this.questState(q.id); if (q.zone === 'meadows' && s && s.s === 'active' && (q.kind === 'kill' || q.kind === 'collect')) want.add(q.target); });
          const p = this.player; let best = null, bd = 140;
          if (want.size) (this.monsters || []).forEach((m) => { if (m.dead || !want.has(m.typeKey)) return; const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z); if (d < bd) { bd = d; best = m; } });
          if (best && bd > 10) this.setOpBeacon(best.pos); else this.clearOpBeacon();
        }
      }
      if (this._opRing) {
        const R = this._opRing; R.t += dt;
        R.mesh.scale.setScalar(1 + (R.t % 1.2) * 0.6); R.mesh.material.opacity = 0.9 * (1 - (R.t % 1.2) / 1.2);
        if (R.t > 9) { this.scene.remove(R.mesh); this._opRing = null; }
      }
      if (this._opBeacon) {
        const st = this.openingState();
        this._opBeacon.g.children[1].rotation.z += dt;
        this._opBannerT = (this._opBannerT || 0) + dt;
        if (this._opBannerT > 0.5 && st && st.stage === 3) { this._opBannerT = 0; this.updateMissionBanner(false); }
        if (this._opBannerT === 0 && st && st.stage === 3 && Math.random() < 0.1) this.placeMissionBeacon();
      }
    }
  });
})();
