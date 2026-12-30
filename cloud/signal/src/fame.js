/* =============================================================================
 *  Chrono-Rift — Hall of Fame (free Cloudflare D1, same database as the stats)
 *
 *  POST /fame  { id, name, cls, lvl, par, play }   sent by the game on each level-up
 *     id    random id for one hero (made by the game, not tied to a person)
 *     name  CrazyGames username or the hero's name (filtered here again)
 *     lvl   hero level 1-50 · par: Paragon level · play: seconds this hero has played in total
 *  GET  /fame?id=...&site=cg|web  three boards (top 20 each) + the asking hero's place
 *     site  CrazyGames and the website (friends / testing) keep separate boards: a hero only
 *           ever competes with heroes from the same site (by the host each score came from)
 *     top   highest heroes now (level + Paragon)
 *     fast  fastest to Level 50, by play time
 *     week  most levels gained since Monday 00:00 UTC
 *
 *  Every board lists only heroes seen since SEASON and (but for "fast", kept for good) within the last 30 days. Nothing is deleted: a hero
 *  who plays again is back at once, with everything they reached.
 *
 *  Rift Trials (mmo_trials.js), sent with the same POST: tr (best tier ever), trt (seconds left on
 *  that clear), trw + trwk (best tier this week, by the game's own Monday week key):
 *     trial   best Trial tier ever (top 20)
 *     trweek  best Trial tier this week (top 20)
 *     cls     top 10 heroes of each class (level + Paragon)
 *  me.trial gives the asking hero's Trial place, their weekly league (Chrono top 1% or #1, Diamond
 *  top 5% or top 3, Gold top 20%, Silver top 50%, Bronze: any clear) and the tier that reaches the
 *  next league; me.clsRank their place among their own class.
 *
 *  World Tiers and Chrono gear (mmo_wtier.js / mmo_chrono.js), same POST: wt (highest World Tier
 *  unlocked, Level 50 only), ch (Chrono pieces owned), cha (their attunement added up):
 *     wtier   highest World Tier unlocked, first to get there first (top 20)
 *     chrono  most Chrono pieces, then attunement, first to own one first (top 20)
 *  me.wt / me.ch give the asking hero's place on each.
 *
 *  Rift Depths (mmo_depths.js), same POST: dp (deepest floor reached, Level 50 only):
 *     depths  deepest floor, first to get there first (top 20); me.dp the asking hero's place.
 *
 *  Anti-cheat (saves live in the player's browser): progress faster than the game allows, or play
 *  time going backwards, hides the hero from the boards (hidden = 1). Hidden, not banned.
 * ============================================================================= */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS fame (id TEXT PRIMARY KEY, name TEXT, cls TEXT, lvl INTEGER, par INTEGER, pl INTEGER, play INTEGER,
    t50 INTEGER, wk TEXT, wk0 INTEGER, upd INTEGER, hidden INTEGER DEFAULT 0, host TEXT)`,
  'CREATE INDEX IF NOT EXISTS f_pl ON fame(hidden, pl)',
  'CREATE INDEX IF NOT EXISTS f_t50 ON fame(hidden, t50)',
  'CREATE INDEX IF NOT EXISTS f_wk ON fame(hidden, wk)'
];
// Rift Trials columns, added to the existing table (each fails harmlessly once it exists)
const ADD = ['ALTER TABLE fame ADD COLUMN tr INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN trt INTEGER DEFAULT 0',
  'ALTER TABLE fame ADD COLUMN trw INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN trwk TEXT',
  'ALTER TABLE fame ADD COLUMN wt INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN wtat INTEGER',
  'ALTER TABLE fame ADD COLUMN ch INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN cha INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN chat INTEGER',
  'ALTER TABLE fame ADD COLUMN dp INTEGER DEFAULT 0', 'ALTER TABLE fame ADD COLUMN dpat INTEGER'];
const INDEX2 = ['CREATE INDEX IF NOT EXISTS f_tr ON fame(hidden, tr)', 'CREATE INDEX IF NOT EXISTS f_trw ON fame(hidden, trwk, trw)',
  'CREATE INDEX IF NOT EXISTS f_cls ON fame(hidden, cls, pl)', 'CREATE INDEX IF NOT EXISTS f_wt ON fame(hidden, wt)', 'CREATE INDEX IF NOT EXISTS f_ch ON fame(hidden, ch)',
  'CREATE INDEX IF NOT EXISTS f_dp ON fame(hidden, dp)'];
let ready = false;
async function ensure(db) {
  if (ready) return;
  await db.batch(SCHEMA.map((q) => db.prepare(q)));
  for (const q of ADD) { try { await db.prepare(q).run(); } catch (e) { /* column already there */ } }
  await db.batch(INDEX2.map((q) => db.prepare(q)));
  ready = true;
}

// weekly Trial leagues, best first: a share of this week's Trial heroes (and a top-N floor for small weeks)
const LEAGUES = [['chrono', 0.01, 1], ['diamond', 0.05, 3], ['gold', 0.20, 0], ['silver', 0.50, 0], ['bronze', 1, 0]];
function leagueOf(rank, n) {
  for (const [id, share, top] of LEAGUES) if (rank <= Math.max(top, Math.floor(n * share))) return id;
  return 'bronze';
}

const ID = /^[a-z0-9-]{8,40}$/;
const CLS = ['vanguard', 'ranger', 'arcanist', 'berserker'];
// the CrazyGames build is served from *.game-files.crazygames.com; everything else is the website
const SITE_SQL = { cg: " AND host LIKE '%crazygames%'", web: " AND (host IS NULL OR host NOT LIKE '%crazygames%')" };
// the boards started fresh with the CrazyGames Basic Launch; heroes away for 30 days step off until they play again
const SEASON = Date.UTC(2026, 11, 30), AWAY = 30 * 86400000;
const activeSql = (now) => ` AND upd >= ${Math.max(SEASON, Math.floor((now - AWAY) / 60000) * 60000)}`;
const int = (v, lo, hi) => { v = Math.round(Number(v) || 0); return Math.max(lo, Math.min(hi, v)); };

// Monday 00:00 UTC of this week, as YYYY-MM-DD
function weekKey(ms) {
  const d = new Date(ms); const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);
}

// least play time a real hero needs to reach a level: ~10 s a level up to 5, ~40 s a level after
// (the fastest real players are far slower than this; it only catches edited saves)
const minPlay = (lvl) => Math.min(lvl - 1, 4) * 10 + Math.max(0, lvl - 5) * 40;

// names: a small word list (with common letter swaps) for a PEGI 12 audience; anything that
// fails falls back to "Ranger #4821"
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'porn', 'sex', 'nazi', 'hitler', 'rape', 'slut', 'whore', 'fag', 'nigg', 'nigga',
  'retard', 'killyourself', 'penis', 'vagina', 'boob', 'tits', 'dildo', 'horny', 'nude', 'naked', 'kkk', 'isis', 'jihad',
  'pedo', 'molest', 'bastard', 'asshole', 'wank', 'twat', 'bollock', 'puta', 'mierda', 'pendejo', 'cabron', 'merde', 'putain', 'scheiss', 'kurwa', 'blyat'];
function clean(name, cls, id) {
  let n = String(name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const flat = n.toLowerCase().replace(/0/g, 'o').replace(/1|!|\|/g, 'i').replace(/3/g, 'e').replace(/4|@/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't').replace(/8/g, 'b')
    .replace(/[^a-z]/g, '');
  const squeezed = flat.replace(/(.)\1+/g, '$1');                          // stretched letters (shiiit)
  if (n.length < 2 || BAD.some((w) => flat.includes(w) || squeezed.includes(w))) {
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    n = `${cls.charAt(0).toUpperCase() + cls.slice(1)} #${1000 + (h % 9000)}`;
  }
  return n;
}

export async function famePost(req, env, cors) {
  const res = (o) => new Response(JSON.stringify(o), { headers: { ...cors, 'Content-Type': 'application/json' } });
  if (!env.STATS) return res({ ok: false });
  let b; try { const t = await req.text(); if (t.length > 600) return res({ ok: false }); b = JSON.parse(t); } catch (e) { return res({ ok: false }); }
  if (!b || !ID.test(b.id || '')) return res({ ok: false });
  const db = env.STATS, now = Date.now();
  const cls = CLS.includes(b.cls) ? b.cls : 'vanguard';
  const lvl = int(b.lvl, 1, 50), par = int(b.par, 0, 100000), play = int(b.play, 0, 10 * 365 * 86400);
  const pl = lvl + par, wk = weekKey(now);
  // Rift Trials unlock at Level 30; the weekly best only counts for this week
  const tr = lvl >= 30 ? int(b.tr, 0, 999) : 0, trt = int(b.trt, 0, 600);
  const trw = tr && b.trwk === wk ? Math.min(tr, int(b.trw, 0, 999)) : 0;
  // World Tiers open at Level 50; Chrono gear starts dropping at Level 30
  const wt = lvl >= 50 ? int(b.wt, 0, 100) : 0, ch = lvl >= 30 ? int(b.ch, 0, 40) : 0, cha = Math.min(ch * 5, int(b.cha, 0, 200));
  const dp = lvl >= 50 ? int(b.dp, 0, 9999) : 0;                         // Rift Depths: deepest floor
  const host = String(new URL(req.url).searchParams.get('h') || b.host || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 40);
  try {
    await ensure(db);
    const old = await db.prepare('SELECT * FROM fame WHERE id = ?1').bind(b.id).first();
    if (old && now - (old.upd || 0) < 8000 && old.pl === pl && (old.tr || 0) >= tr && (old.trw || 0) >= trw && (old.wt || 0) >= wt && (old.ch || 0) >= ch && (old.cha || 0) >= cha && (old.dp || 0) >= dp) return res({ ok: true });            // nothing new, too soon
    // progress the game can't produce: hide from the boards
    let hidden = old ? old.hidden : 0;
    if (play < minPlay(lvl)) hidden = 1;
    if (tr > 2 + play / 60) hidden = 1;                                                           // Trial tiers take real play time
    if (wt > Math.max(2, Math.floor(tr / 2) + 1) + 2 + play / 120) hidden = 1;                  // a World Tier takes a boss kill (or a Trial head start)
    if (ch > 2 + play / 600) hidden = 1;                                                          // Chrono pieces are rare
    if (dp > 3 + play / 40) hidden = 1;                                                           // a Depths floor takes half a minute or more
    if (old) {
      if (play + 60 < old.play) hidden = 1;                                                       // play time went backwards
      const dPlay = Math.max(0, play - old.play), dLvl = lvl - old.lvl;
      if (dLvl > 1 + dPlay / 15) hidden = 1;                                                      // levels faster than one per 15 s
      if (tr - (old.tr || 0) > 2 + dPlay / 50) hidden = 1;                                        // a Trial takes about a minute at least
      if (dp - (old.dp || 0) > 3 + dPlay / 20) hidden = 1;
      if (wt - (old.wt || 0) > Math.max(0, Math.floor(tr / 2) + 1 - (old.wt || 0)) + 2 + dPlay / 60) hidden = 1;
    }
    // "fastest to 50" only counts a climb the board saw happen (heroes first seen at 50 don't enter)
    const t50 = old && old.t50 ? old.t50 : (old && old.lvl < 50 && lvl >= 50 ? play : null);
    const wk0 = old && old.wk === wk ? old.wk0 : (old ? old.pl : pl);                             // level at the start of the week (or when first seen)
    const name = clean(b.name, cls, b.id);
    await db.prepare(`INSERT INTO fame (id, name, cls, lvl, par, pl, play, t50, wk, wk0, upd, hidden, host, tr, trt, trw, trwk, wt, wtat, ch, cha, chat, dp, dpat) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, cls = excluded.cls, lvl = MAX(lvl, excluded.lvl), par = MAX(par, excluded.par),
        pl = MAX(pl, excluded.pl), play = MAX(play, excluded.play), t50 = COALESCE(t50, excluded.t50), wk = excluded.wk, wk0 = excluded.wk0,
        upd = excluded.upd, hidden = excluded.hidden,
        trt = CASE WHEN excluded.tr > COALESCE(tr, 0) THEN excluded.trt WHEN excluded.tr = COALESCE(tr, 0) THEN MAX(COALESCE(trt, 0), excluded.trt) ELSE COALESCE(trt, 0) END,
        tr = MAX(COALESCE(tr, 0), excluded.tr),
        trw = CASE WHEN trwk = excluded.trwk THEN MAX(COALESCE(trw, 0), excluded.trw) ELSE excluded.trw END,
        trwk = excluded.trwk,
        wtat = CASE WHEN excluded.wt > COALESCE(wt, 0) THEN excluded.wtat ELSE wtat END,
        wt = MAX(COALESCE(wt, 0), excluded.wt),
        chat = COALESCE(chat, excluded.chat),
        ch = MAX(COALESCE(ch, 0), excluded.ch), cha = MAX(COALESCE(cha, 0), excluded.cha),
        dpat = CASE WHEN excluded.dp > COALESCE(dp, 0) THEN excluded.dpat ELSE dpat END,
        dp = MAX(COALESCE(dp, 0), excluded.dp)`)
      .bind(b.id, name, cls, lvl, par, pl, play, t50, wk, wk0, now, hidden, host, tr, trt, trw, wk, wt, wt ? play : null, ch, cha, ch ? play : null, dp, dp ? play : null).run();
    return res({ ok: true, name });
  } catch (e) { return res({ ok: false }); }
}

export async function fameGet(req, env, cors, ctx) {
  const hdr = { ...cors, 'Content-Type': 'application/json' };
  const EMPTY = '{"top":[],"fast":[],"week":[],"trial":[],"trweek":[],"wtier":[],"chrono":[],"depths":[],"cls":{}}';
  if (!env.STATS) return new Response(EMPTY, { headers: hdr });
  const u = new URL(req.url), id = u.searchParams.get('id') || '';
  // which site is asking: the game says so (?site=), older builds are told apart by the page's origin
  const from = String(req.headers.get('Origin') || req.headers.get('Referer') || '');
  const q = u.searchParams.get('site');
  const site = q === 'cg' || q === 'web' ? q : (/crazygames/i.test(from) ? 'cg' : 'web'), S = SITE_SQL[site] + activeSql(Date.now());
  const FAST = SITE_SQL[site] + ` AND upd >= ${SEASON}`;                                        // ("Heroes stay here for good")
  const db = env.STATS, wk = weekKey(Date.now());
  // the three boards are the same for everyone: cached for 60 s
  const cache = caches.default, key = new Request(`https://fame.cache/boards5?wk=${wk}&site=${site}`);
  let boards = null;
  try { const c = await cache.match(key); if (c) boards = await c.json(); } catch (e) { /* no cache */ }
  try {
    await ensure(db);
    if (!boards) {
      const [top, fast, week, trial, trweek, wtier, chrono, depths, ...byCls] = await db.batch([
        db.prepare('SELECT name, cls, lvl, par FROM fame WHERE hidden = 0' + S + ' ORDER BY pl DESC, play ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, t50 FROM fame WHERE hidden = 0 AND t50 IS NOT NULL' + FAST + ' ORDER BY t50 ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, (pl - wk0) AS gain FROM fame WHERE hidden = 0 AND wk = ?1 AND pl > wk0' + S + ' ORDER BY gain DESC, play ASC LIMIT 20').bind(wk),
        db.prepare('SELECT name, cls, lvl, par, tr, trt FROM fame WHERE hidden = 0 AND tr > 0' + S + ' ORDER BY tr DESC, trt DESC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, trw FROM fame WHERE hidden = 0 AND trwk = ?1 AND trw > 0' + S + ' ORDER BY trw DESC, upd ASC LIMIT 20').bind(wk),
        db.prepare('SELECT name, cls, lvl, par, wt FROM fame WHERE hidden = 0 AND wt >= 2' + S + ' ORDER BY wt DESC, wtat ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, ch, cha FROM fame WHERE hidden = 0 AND ch > 0' + S + ' ORDER BY ch DESC, cha DESC, chat ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, dp FROM fame WHERE hidden = 0 AND dp > 0' + S + ' ORDER BY dp DESC, dpat ASC LIMIT 20'),
        ...CLS.map((c) => db.prepare('SELECT name, cls, lvl, par FROM fame WHERE hidden = 0 AND cls = ?1' + S + ' ORDER BY pl DESC, play ASC LIMIT 10').bind(c))
      ]);
      const cls = {}; CLS.forEach((c, i) => { cls[c] = byCls[i].results; });
      boards = { top: top.results, fast: fast.results, week: week.results, trial: trial.results, trweek: trweek.results, wtier: wtier.results, chrono: chrono.results, depths: depths.results, cls, wk };
      const put = cache.put(key, new Response(JSON.stringify(boards), { headers: { 'Cache-Control': 'max-age=60' } }));
      if (ctx && ctx.waitUntil) ctx.waitUntil(put.catch(() => {})); else await put.catch(() => {});
    }
    let me = null;
    if (ID.test(id)) {
      const row = await db.prepare('SELECT name, cls, lvl, par, pl, t50, hidden, tr, trt, trw, trwk, wt, wtat, ch, cha, chat, dp, dpat FROM fame WHERE id = ?1').bind(id).first();
      if (row && !row.hidden) {
        const above = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND pl > ?1' + S).bind(row.pl).first();
        const t100 = await db.prepare('SELECT pl FROM fame WHERE hidden = 0' + S + ' ORDER BY pl DESC LIMIT 1 OFFSET 99').first();
        // the hero just above: "2 levels to catch Aldric"
        const nx = above && above.n ? await db.prepare('SELECT name, pl FROM fame WHERE hidden = 0 AND pl > ?1' + S + ' ORDER BY pl ASC, play DESC LIMIT 1').bind(row.pl).first() : null;
        me = { rank: (above ? above.n : 0) + 1, name: row.name, lvl: row.lvl, par: row.par, toTop100: t100 ? Math.max(0, t100.pl - row.pl + 1) : 0,
          next: nx ? { name: nx.name, gap: nx.pl - row.pl } : null };
        // their place on "fastest to 50" (kept for good)
        if (row.t50) {
          const f = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND t50 IS NOT NULL AND t50 < ?1' + FAST).bind(row.t50).first();
          me.fast = { rank: (f ? f.n : 0) + 1, t50: row.t50 };
        }
        // their place among their own class
        const ca = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND cls = ?1 AND pl > ?2' + S).bind(row.cls, row.pl).first();
        me.cls = row.cls; me.clsRank = (ca ? ca.n : 0) + 1;
        // Rift Trials: best ever, and this week's league
        if (row.tr > 0) {
          const ta = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND (tr > ?1 OR (tr = ?1 AND trt > ?2))' + S).bind(row.tr, row.trt || 0).first();
          me.trial = { tier: row.tr, left: row.trt || 0, rank: (ta ? ta.n : 0) + 1 };
        }
        // World Tier and Chrono places
        if (row.wt >= 2) {
          const wa = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND (wt > ?1 OR (wt = ?1 AND wtat < ?2))' + S).bind(row.wt, row.wtat == null ? 1e12 : row.wtat).first();
          me.wt = { tier: row.wt, rank: (wa ? wa.n : 0) + 1 };
        }
        if (row.ch > 0) {
          const ca2 = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND (ch > ?1 OR (ch = ?1 AND cha > ?2) OR (ch = ?1 AND cha = ?2 AND chat < ?3))' + S).bind(row.ch, row.cha || 0, row.chat == null ? 1e12 : row.chat).first();
          me.ch = { n: row.ch, att: row.cha || 0, rank: (ca2 ? ca2.n : 0) + 1 };
        }
        if (row.dp > 0) {
          const da = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND (dp > ?1 OR (dp = ?1 AND dpat < ?2))' + S).bind(row.dp, row.dpat == null ? 1e12 : row.dpat).first();
          me.dp = { floor: row.dp, rank: (da ? da.n : 0) + 1 };
        }
        const tw = row.trwk === wk ? (row.trw || 0) : 0;
        const tn = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND trwk = ?1 AND trw > 0' + S).bind(wk).first();
        const n = tn ? tn.n : 0;
        if (tw > 0) {
          const wa = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND trwk = ?1 AND trw > ?2' + S).bind(wk, tw).first();
          const rank = (wa ? wa.n : 0) + 1, lg = leagueOf(rank, n);
          me.league = { id: lg, tier: tw, rank, n, pct: Math.max(1, Math.round(rank / n * 100)) };
          // the tier that reaches the next league up: the weakest tier still inside it
          const li = LEAGUES.findIndex((x) => x[0] === lg);
          if (li > 0) {
            const [nid, share, top] = LEAGUES[li - 1];
            const cut = Math.max(top, Math.floor(n * share));
            if (cut >= 1) {
              const at = await db.prepare('SELECT trw FROM fame WHERE hidden = 0 AND trwk = ?1 AND trw > 0' + S + ' ORDER BY trw DESC LIMIT 1 OFFSET ?2').bind(wk, cut - 1).first();
              if (at) me.league.next = { id: nid, tier: at.trw + 1 };
            }
          }
        } else me.league = { id: null, n };
      }
    }
    return new Response(JSON.stringify({ ...boards, me }), { headers: hdr });
  } catch (e) { return new Response(EMPTY, { headers: hdr }); }
}

// GET /pulse?site=cg|web — "the world is alive", from real data only (the game never makes a number up):
//   d1   heroes who played at least a minute in the last 24 h (sessions)
//   now  heroes seen in the last 2 minutes (sessions)
//   feed up to 8 heroes active in the last 24 h (Hall of Fame rows, anti-cheat hidden ones left out):
//        name, class, level, Paragon, World Tier, best Rift Trial and when they were last active (ms ago)
// Cached for 2 minutes per site.
export async function pulseGet(req, env, cors, ctx) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60', ...cors };
  const url = new URL(req.url), q = url.searchParams.get('site');
  const from = req.headers.get('Origin') || req.headers.get('Referer') || '';
  const site = q === 'cg' || q === 'web' ? q : (/crazygames/i.test(from) ? 'cg' : 'web'), S = SITE_SQL[site];
  const key = new Request(`https://fame.cache/pulse1?site=${site}`), cache = caches.default;
  const hit = await cache.match(key); if (hit) return new Response(hit.body, { headers });
  let out = { d1: 0, now: 0, feed: [], t: Date.now() };
  if (env.STATS) {
    try {
      const now = Date.now(), db = env.STATS;
      const [a, b, c] = await db.batch([
        db.prepare('SELECT COUNT(DISTINCT pid) AS n FROM sessions WHERE last > ?1 AND play >= 60' + S).bind(now - 86400000),
        db.prepare('SELECT COUNT(DISTINCT pid) AS n FROM sessions WHERE last > ?1' + S).bind(now - 120000),
        db.prepare('SELECT name, cls, lvl, par, wt, tr, upd FROM fame WHERE hidden = 0 AND upd > ?1' + S + ' ORDER BY upd DESC LIMIT 8').bind(now - 86400000)
      ]);
      out.d1 = (a.results[0] || {}).n || 0; out.now = (b.results[0] || {}).n || 0;
      out.feed = (c.results || []).map((r) => ({ name: r.name, cls: r.cls, lvl: r.lvl, par: r.par || 0, wt: r.wt || 0, tr: r.tr || 0, ago: Math.max(0, now - (r.upd || now)) }));
    } catch (e) { /* stats are best effort */ }
  }
  const body = JSON.stringify(out);
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' } })));
  return new Response(body, { headers });
}
