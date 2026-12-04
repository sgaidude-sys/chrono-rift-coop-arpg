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
 *     fast  fastest to Level 50, by play time; entries stay for good
 *     week  most levels gained since Monday 00:00 UTC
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
let ready = false;
async function ensure(db) { if (ready) return; await db.batch(SCHEMA.map((q) => db.prepare(q))); ready = true; }

const ID = /^[a-z0-9-]{8,40}$/;
const CLS = ['vanguard', 'ranger', 'arcanist', 'berserker'];
// the CrazyGames build is served from *.game-files.crazygames.com; everything else is the website
const SITE_SQL = { cg: " AND host LIKE '%crazygames%'", web: " AND (host IS NULL OR host NOT LIKE '%crazygames%')" };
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
  const host = String(new URL(req.url).searchParams.get('h') || b.host || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 40);
  try {
    await ensure(db);
    const old = await db.prepare('SELECT * FROM fame WHERE id = ?1').bind(b.id).first();
    if (old && now - (old.upd || 0) < 8000 && old.pl === pl) return res({ ok: true });            // nothing new, too soon
    // progress the game can't produce: hide from the boards
    let hidden = old ? old.hidden : 0;
    if (play < minPlay(lvl)) hidden = 1;
    if (old) {
      if (play + 60 < old.play) hidden = 1;                                                       // play time went backwards
      const dPlay = Math.max(0, play - old.play), dLvl = lvl - old.lvl;
      if (dLvl > 1 + dPlay / 15) hidden = 1;                                                      // levels faster than one per 15 s
    }
    // "fastest to 50" only counts a climb the board saw happen (heroes first seen at 50 don't enter)
    const t50 = old && old.t50 ? old.t50 : (old && old.lvl < 50 && lvl >= 50 ? play : null);
    const wk0 = old && old.wk === wk ? old.wk0 : (old ? old.pl : pl);                             // level at the start of the week (or when first seen)
    const name = clean(b.name, cls, b.id);
    await db.prepare(`INSERT INTO fame (id, name, cls, lvl, par, pl, play, t50, wk, wk0, upd, hidden, host) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, cls = excluded.cls, lvl = MAX(lvl, excluded.lvl), par = MAX(par, excluded.par),
        pl = MAX(pl, excluded.pl), play = MAX(play, excluded.play), t50 = COALESCE(t50, excluded.t50), wk = excluded.wk, wk0 = excluded.wk0,
        upd = excluded.upd, hidden = excluded.hidden`)
      .bind(b.id, name, cls, lvl, par, pl, play, t50, wk, wk0, now, hidden, host).run();
    return res({ ok: true, name });
  } catch (e) { return res({ ok: false }); }
}

export async function fameGet(req, env, cors, ctx) {
  const hdr = { ...cors, 'Content-Type': 'application/json' };
  if (!env.STATS) return new Response('{"top":[],"fast":[],"week":[]}', { headers: hdr });
  const u = new URL(req.url), id = u.searchParams.get('id') || '';
  // which site is asking: the game says so (?site=), older builds are told apart by the page's origin
  const from = String(req.headers.get('Origin') || req.headers.get('Referer') || '');
  const q = u.searchParams.get('site');
  const site = q === 'cg' || q === 'web' ? q : (/crazygames/i.test(from) ? 'cg' : 'web'), S = SITE_SQL[site];
  const db = env.STATS, wk = weekKey(Date.now());
  // the three boards are the same for everyone: cached for 60 s
  const cache = caches.default, key = new Request(`https://fame.cache/boards?wk=${wk}&site=${site}`);
  let boards = null;
  try { const c = await cache.match(key); if (c) boards = await c.json(); } catch (e) { /* no cache */ }
  try {
    await ensure(db);
    if (!boards) {
      const [top, fast, week] = await db.batch([
        db.prepare('SELECT name, cls, lvl, par FROM fame WHERE hidden = 0' + S + ' ORDER BY pl DESC, play ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, t50 FROM fame WHERE hidden = 0 AND t50 IS NOT NULL' + S + ' ORDER BY t50 ASC LIMIT 20'),
        db.prepare('SELECT name, cls, lvl, par, (pl - wk0) AS gain FROM fame WHERE hidden = 0 AND wk = ?1 AND pl > wk0' + S + ' ORDER BY gain DESC, play ASC LIMIT 20').bind(wk)
      ]);
      boards = { top: top.results, fast: fast.results, week: week.results, wk };
      const put = cache.put(key, new Response(JSON.stringify(boards), { headers: { 'Cache-Control': 'max-age=60' } }));
      if (ctx && ctx.waitUntil) ctx.waitUntil(put.catch(() => {})); else await put.catch(() => {});
    }
    let me = null;
    if (ID.test(id)) {
      const row = await db.prepare('SELECT name, lvl, par, pl, t50, hidden FROM fame WHERE id = ?1').bind(id).first();
      if (row && !row.hidden) {
        const above = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND pl > ?1' + S).bind(row.pl).first();
        const t100 = await db.prepare('SELECT pl FROM fame WHERE hidden = 0' + S + ' ORDER BY pl DESC LIMIT 1 OFFSET 99').first();
        // the hero just above: "2 levels to catch Aldric"
        const nx = above && above.n ? await db.prepare('SELECT name, pl FROM fame WHERE hidden = 0 AND pl > ?1' + S + ' ORDER BY pl ASC, play DESC LIMIT 1').bind(row.pl).first() : null;
        me = { rank: (above ? above.n : 0) + 1, name: row.name, lvl: row.lvl, par: row.par, toTop100: t100 ? Math.max(0, t100.pl - row.pl + 1) : 0,
          next: nx ? { name: nx.name, gap: nx.pl - row.pl } : null };
        // their place on "fastest to 50" (kept for good)
        if (row.t50) {
          const f = await db.prepare('SELECT COUNT(*) AS n FROM fame WHERE hidden = 0 AND t50 IS NOT NULL AND t50 < ?1' + S).bind(row.t50).first();
          me.fast = { rank: (f ? f.n : 0) + 1, t50: row.t50 };
        }
      }
    }
    return new Response(JSON.stringify({ ...boards, me }), { headers: hdr });
  } catch (e) { return new Response('{"top":[],"fast":[],"week":[]}', { headers: hdr }); }
}
