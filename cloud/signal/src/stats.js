import { exitSummary, campaignSummary, campaignColumns, campaignPanel, campaignStyle } from './campaign.js';
/* =============================================================================
 * Chrono-Rift play statistics (Cloudflare D1, free plan) + a private dashboard
 *
 *  POST /t      anonymous session beacon (sendBeacon, text body JSON):
 *               { sid, pid, dev: 'm'|'d', ret: 0|1, host, stage, play, mp, lvl, ver }
 *               sid = one play session (survives the hero-creation reload), pid = random anonymous
 *               player id kept with the save. One row per session (upsert on sid): no duplicates.
 *  GET  /dash?key=DASH_KEY[&day=YYYY-MM-DD|7d]
 *               online now, today's sessions / unique players / returning, rooms & relay, the new
 *               player funnel with drop-off between stages, playtime milestones, where players quit.
 *  No personal data: random ids, device type, country (from Cloudflare's network, never the IP), furthest stage,
 *  seconds played, level, Paragon / Trial progress.
 * ============================================================================= */
export const STAGES = ['Opened page', 'Loaded', 'In the world', 'First fight started', "Lyra's call (retired opening)", 'First fight won',
  'First hunt started', 'First hunt done', 'Alpha slain', 'Opening complete'];
const PLAY_MARKS = [[60, '1 min'], [180, '3 min'], [300, '5 min'], [600, '10 min'], [1200, '20 min'], [1800, '30 min'], [3600, '60 min']];
const ID = /^[a-z0-9]{8,32}$/;
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, pid TEXT, day TEXT, t0 INTEGER, last INTEGER, dev TEXT, ret INTEGER,
    host TEXT, stage INTEGER, play INTEGER, mp INTEGER, lvl INTEGER, ver TEXT)`,
  'CREATE INDEX IF NOT EXISTS s_day ON sessions(day)',
  'CREATE INDEX IF NOT EXISTS s_last ON sessions(last)'
];
let schemaReady = false;
// columns added later (prologue fight details); NULL on older rows, so their stats only count new sessions
const ADDED = ['ALTER TABLE sessions ADD COLUMN pk INTEGER', 'ALTER TABLE sessions ADD COLUMN fl INTEGER',
  'ALTER TABLE sessions ADD COLUMN fps INTEGER', 'ALTER TABLE sessions ADD COLUMN aq INTEGER', 'ALTER TABLE sessions ADD COLUMN gs INTEGER', 'ALTER TABLE sessions ADD COLUMN hk INTEGER', 'ALTER TABLE sessions ADD COLUMN en INTEGER',
  // the new opening (loading-screen hero pick): version, pick time, seconds in the world at first kill / loot / Level 2 / Alpha
  'ALTER TABLE sessions ADD COLUMN op INTEGER', 'ALTER TABLE sessions ADD COLUMN tp INTEGER', 'ALTER TABLE sessions ADD COLUMN tk INTEGER',
  'ALTER TABLE sessions ADD COLUMN tl INTEGER', 'ALTER TABLE sessions ADD COLUMN tv INTEGER', 'ALTER TABLE sessions ADD COLUMN ta INTEGER',
  // the Ignaroth opening (furthest beat, how the stand ended), hero class, R ultimates cast, finishers seen
  'ALTER TABLE sessions ADD COLUMN cl TEXT', 'ALTER TABLE sessions ADD COLUMN ob INTEGER', 'ALTER TABLE sessions ADD COLUMN obe INTEGER',
  'ALTER TABLE sessions ADD COLUMN ult INTEGER', 'ALTER TABLE sessions ADD COLUMN fin INTEGER',
  // the endgame: Paragon level, best Rift Trial tier, Trials run / cleared and Incursion chests won this session
  'ALTER TABLE sessions ADD COLUMN par INTEGER', 'ALTER TABLE sessions ADD COLUMN trb INTEGER', 'ALTER TABLE sessions ADD COLUMN trn INTEGER',
  'ALTER TABLE sessions ADD COLUMN trc INTEGER', 'ALTER TABLE sessions ADD COLUMN inc INTEGER',
  // the Lite start test for weak devices (0 weak as before, 1 weak on Lite, 2 not weak) and the graphics chip
  'ALTER TABLE sessions ADD COLUMN lt INTEGER', 'ALTER TABLE sessions ADD COLUMN gpu TEXT',
  // country the session came from (2 letters, Cloudflare's own lookup; the IP is never stored)
  'ALTER TABLE sessions ADD COLUMN cc TEXT',
  'ALTER TABLE sessions ADD COLUMN portal TEXT',
  ...campaignColumns.map(k => 'ALTER TABLE sessions ADD COLUMN ' + k + ' INTEGER')];
// the launch on CrazyGames: the day picker lists every day from here
const LAUNCH_DAY = '2026-12-01';
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch(SCHEMA.map((q) => db.prepare(q)));
  const cols = (await db.prepare('PRAGMA table_info(sessions)').all()).results.map((c) => c.name);
  for (const q of ADDED) { const c = q.split(' ')[5]; if (!cols.includes(c)) { try { await db.prepare(q).run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; } } }
  schemaReady = true;
}

const int = (v, lo, hi) => { v = Math.round(Number(v) || 0); return Math.max(lo, Math.min(hi, v)); };
const sgDay = (ms) => new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);     // days in Singapore time

export async function track(req, env, cors) {
  const ok = new Response('ok', { headers: cors });
  if (!env.STATS) return ok;
  let b; try { const t = await req.text(); if (t.length > 1500) return ok; b = JSON.parse(t); } catch (e) { return ok; }
  if (!b || !ID.test(b.sid || '') || !ID.test(b.pid || '')) return ok;
  const now = Date.now();
  const host = String(b.host || '').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 40);
  try {
    await ensureSchema(env.STATS);
    await env.STATS.prepare(
      `INSERT INTO sessions (sid, pid, day, t0, last, dev, ret, host, stage, play, mp, lvl, ver, pk, fl, fps, aq, gs, hk, en, op, tp, tk, tl, tv, ta, cl, ob, obe, ult, fin, par, trb, trn, trc, inc, lt, gpu, cc, portal, ${campaignColumns.join(", ")}) VALUES (?1,?2,?3,?4,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25,?26,?27,?28,?29,?30,?31,?32,?33,?34,?35,?36,?37,?38,?39,${campaignColumns.map((_,i)=>"?" + (40+i)).join(",")})
       ON CONFLICT(sid) DO UPDATE SET last = excluded.last, stage = MAX(stage, excluded.stage), play = MAX(play, excluded.play),
         portal = CASE WHEN portal = 'cg' THEN portal ELSE COALESCE(excluded.portal, portal) END,
         journey = CASE WHEN excluded.journey IS NULL THEN journey ELSE COALESCE(journey,0) | excluded.journey END,
         ${campaignColumns.slice(1).map(k=>`${k} = CASE WHEN excluded.${k} IS NULL THEN ${k} ELSE MAX(COALESCE(${k},0),excluded.${k}) END`).join(', ')},
         mp = MAX(mp, excluded.mp), lvl = MAX(lvl, excluded.lvl),
         pk = CASE WHEN excluded.pk IS NULL THEN pk ELSE MAX(COALESCE(pk, 0), excluded.pk) END,
         fl = CASE WHEN excluded.fl IS NULL THEN fl ELSE (COALESCE(fl, 0) | excluded.fl) END,
         fps = COALESCE(excluded.fps, fps), aq = MAX(COALESCE(aq, 0), COALESCE(excluded.aq, 0)), gs = COALESCE(excluded.gs, gs),
         hk = CASE WHEN excluded.hk IS NULL THEN hk ELSE MAX(COALESCE(hk, 0), excluded.hk) END,
         en = CASE WHEN excluded.en IS NULL THEN en ELSE (COALESCE(en, 0) | excluded.en) END,
         op = COALESCE(op, excluded.op), tp = COALESCE(tp, excluded.tp), tk = COALESCE(tk, excluded.tk),
         tl = COALESCE(tl, excluded.tl), tv = COALESCE(tv, excluded.tv), ta = COALESCE(ta, excluded.ta),
         cl = COALESCE(excluded.cl, cl), ob = MAX(COALESCE(ob, 0), COALESCE(excluded.ob, 0)), obe = COALESCE(obe, excluded.obe),
         lt = COALESCE(lt, excluded.lt), gpu = COALESCE(gpu, excluded.gpu), cc = COALESCE(cc, excluded.cc),
         ult = MAX(COALESCE(ult, 0), COALESCE(excluded.ult, 0)), fin = MAX(COALESCE(fin, 0), COALESCE(excluded.fin, 0)),
         ${['par', 'trb', 'trn', 'trc', 'inc'].map((k) => `${k} = CASE WHEN excluded.${k} IS NULL THEN ${k} ELSE MAX(COALESCE(${k}, 0), excluded.${k}) END`).join(', ')}`
    ).bind(b.sid, b.pid, sgDay(now), now, b.dev === 'm' ? 'm' : 'd', b.ret ? 1 : 0, host, int(b.stage, 0, STAGES.length - 1),
      int(b.play, 0, 86400), b.mp ? 1 : 0, int(b.lvl, 0, 200), String(b.ver || '').slice(0, 24),
      b.pk === undefined ? null : int(b.pk, 0, 6), b.fl === undefined ? null : int(b.fl, 0, 255),
      b.fps ? int(b.fps, 1, 240) : null, b.aq === undefined ? null : int(b.aq, 0, 9), b.gs ? int(b.gs, 1, 150) : null, b.hk === undefined ? null : int(b.hk, 0, 6), b.en === undefined ? null : int(b.en, 0, 65535),
      b.op === undefined ? null : int(b.op, 0, 9), ...['tp', 'tk', 'tl', 'tv', 'ta'].map((k) => (b[k] === undefined || b[k] === null ? null : int(b[k], 0, 86400))),
      /^[vrab]$/.test(b.cl || '') ? b.cl : null, b.ob ? int(b.ob, 0, 8) : null, b.obe ? int(b.obe, 1, 3) : null,
      b.ult === undefined ? null : int(b.ult, 0, 999), b.fin === undefined ? null : int(b.fin, 0, 9999),
      ...['par', 'trb', 'trn', 'trc', 'inc'].map((k) => (b[k] === undefined || b[k] === null ? null : int(b[k], 0, k === 'par' ? 100000 : 999))),
      b.lt === undefined || b.lt === null ? null : int(b.lt, 0, 2), b.gpu ? String(b.gpu).replace(/[^\w ().+-]/g, '').slice(0, 40) : null,
      /^[A-Z]{2}$/.test((req.cf && req.cf.country) || '') ? req.cf.country : null,
      ['cg','web','preview'].includes(b.portal) ? b.portal : null,
      ...campaignColumns.map(k => b[k]==null ? null : int(b[k],0,k.endsWith('max') ? 1000 : 0x0fffffff))).run();
  } catch (e) { console.warn("Session snapshot unavailable"); }
  return ok;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 + '%' : '–');

export async function dashboard(req, env, lobbyStats) {
  const u = new URL(req.url);
  if (!env.DASH_KEY || u.searchParams.get('key') !== env.DASH_KEY) return new Response('Not found', { status: 404 });
  if (!env.STATS) return new Response('Stats database not configured', { status: 500 });
  await ensureSchema(env.STATS);
  const db = env.STATS, now = Date.now(), today = sgDay(now);
  const requested = u.searchParams.get('day') || today;
  const sel = ['7d','all'].includes(requested) || /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : today;
  const week = sel === '7d' || sel === 'all';
  // Range bounds keep D1 parameter counts constant as the game ages.
  const days = week ? [sel === 'all' ? LAUNCH_DAY : sgDay(now-6*86400000),today] : [sel];
  const inDays = week ? 'day BETWEEN ?1 AND ?2' : 'day = ?1';
  const site = ['cg','web','preview'].includes(u.searchParams.get('site')) ? u.searchParams.get('site') : '';
  const build = u.searchParams.get('build') || '';
  const release = /^[a-zA-Z0-9._-]{1,24}$/.test(build) ? build : '';
  const includeLocal = u.searchParams.get('all') === '1';
  const source = "COALESCE(portal,CASE WHEN host LIKE '%crazygames%' THEN 'cg' ELSE 'web' END)";
  const hostFilter = (includeLocal ? '' : " AND host NOT LIKE 'localhost%' AND host NOT LIKE '127.%'")
    + (site ? ` AND ${source} = '${site}'` : '');
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const builds = (await q(`SELECT ver,COUNT(*) n FROM sessions WHERE ${inDays}${hostFilter}
    GROUP BY ver ORDER BY MAX(last) DESC LIMIT 40`,...days).all()).results;
  const filter = hostFilter + (release ? ' AND ver = ?BUILD' : '');

  const report = (sql,...args) => release ? q(sql.replace('?BUILD','?'+(args.length+1)),...args,release) : q(sql,...args);
  const [online, totals, funnelRows, playRows, quitRows, lvlRow, fightRows, fpsRows, huntRows, engRows, opRows, obRows, clRows, dayRows, ccRows, campaignRows, exitRows] = await db.batch([
    report(`SELECT COUNT(DISTINCT pid) AS n FROM sessions WHERE last > ?1${filter}`, now - 120000),
    report(`SELECT COUNT(*) AS sessions, COUNT(DISTINCT pid) AS players, SUM(ret) AS ret, SUM(mp) AS mp, SUM(CASE WHEN dev='m' THEN 1 ELSE 0 END) AS mob,
        ROUND(AVG(play)) AS avgplay, ROUND(AVG(CASE WHEN dev='m' THEN play END)) AS avgm, ROUND(AVG(CASE WHEN dev<>'m' THEN play END)) AS avgd,
        ROUND(AVG(CASE WHEN dev='m' AND stage >= 2 THEN play END)) AS avgmw, ROUND(AVG(CASE WHEN dev<>'m' AND stage >= 2 THEN play END)) AS avgdw
        FROM sessions WHERE ${inDays}${filter}`, ...days),
    report(`SELECT dev, stage, COUNT(*) AS n FROM sessions WHERE ${inDays} AND ret = 0${filter} GROUP BY dev, stage`, ...days),
    report(`SELECT dev, ${PLAY_MARKS.map(([s], i) => `SUM(CASE WHEN play >= ${s} THEN 1 ELSE 0 END) AS p${i}`).join(', ')}, COUNT(*) AS n
        FROM sessions WHERE ${inDays}${filter} GROUP BY dev`, ...days),
    report(`SELECT ret, stage, COUNT(*) AS n FROM sessions WHERE ${inDays} AND last < ?${days.length + 1}${filter} GROUP BY ret, stage`, ...days, now - 300000),
    report(`SELECT MAX(lvl) AS maxlvl, ROUND(AVG(CASE WHEN ret=1 THEN lvl END)) AS retlvl FROM sessions WHERE ${inDays}${filter}`, ...days),
    // Lyra's prologue fight (new players who reached it, sessions with the fight details only)
    report(`SELECT dev, CASE WHEN stage = 3 AND last < ${now - 300000} THEN 1 ELSE 0 END AS quit, COUNT(*) AS n,
        SUM(fl & 1 > 0) AS mv, SUM(fl & 2 > 0) AS atk, SUM(fl & 4 > 0) AS tap, SUM(fl & 8 > 0) AS asst, SUM(fl & 16 > 0) AS sk, SUM(fl & 32 > 0) AS po,
        SUM(pk = 0) AS k0, SUM(pk BETWEEN 1 AND 2) AS k1, SUM(pk >= 3) AS k3
        FROM sessions WHERE ${inDays} AND ret = 0 AND stage >= 3 AND fl IS NOT NULL${filter} GROUP BY dev, quit`, ...days),
    // frame rate of new players who reached the prologue fight
    report(`SELECT CASE WHEN fps < 10 THEN 0 WHEN fps < 20 THEN 1 WHEN fps < 30 THEN 2 ELSE 3 END AS b, COUNT(*) AS n,
        SUM(dev = 'm') AS mob, SUM(stage >= 4) AS past, ROUND(AVG(gs)) AS gs, SUM(aq > 0) AS aq
        FROM sessions WHERE ${inDays} AND ret = 0 AND stage >= 3 AND fps IS NOT NULL${filter} GROUP BY b`, ...days),
    // first hunt (new players who reached it, sessions with hunt details)
    report(`SELECT dev, COUNT(*) AS n, SUM(hk >= 6) AS done, SUM(hk < 6 AND last < ${now - 300000}) AS quit,
        SUM(hk = 0 AND last < ${now - 300000}) AS q0, SUM(hk BETWEEN 1 AND 2 AND last < ${now - 300000}) AS q1, SUM(hk BETWEEN 3 AND 5 AND last < ${now - 300000}) AS q3,
        ROUND(AVG(CASE WHEN hk >= 6 THEN play END)) AS playdone
        FROM sessions WHERE ${inDays} AND ret = 0 AND hk IS NOT NULL${filter} GROUP BY dev`, ...days),
    // first 10 minutes features (all players on the build that records them); t = also played 10+ min
    report(`SELECT dev, COUNT(*) AS n, SUM(play >= 600) AS n_t,
        SUM(en & 1 > 0) AS c1, SUM(en & 1 > 0 AND play >= 600) AS c1_t, SUM(en & 2 > 0) AS c2, SUM(en & 2 > 0 AND play >= 600) AS c2_t,
        SUM(en & 4 > 0) AS c3, SUM(en & 4 > 0 AND play >= 600) AS c3_t, SUM(en & 8 > 0) AS ah, SUM(en & 8 > 0 AND play >= 600) AS ah_t,
        SUM(en & 8 = 0 AND stage >= 2) AS noah, SUM(en & 8 = 0 AND stage >= 2 AND play >= 600) AS noah_t,
        SUM(en & 16 > 0) AS cp, SUM(en & 16 > 0 AND play >= 600) AS cp_t, SUM(en & 32 > 0) AS s3, SUM(en & 32 > 0 AND play >= 600) AS s3_t,
        SUM(en & 64 > 0) AS s4, SUM(en & 64 > 0 AND play >= 600) AS s4_t, SUM(en & 128 > 0) AS sp, SUM(en & 128 > 0 AND play >= 600) AS sp_t
        FROM sessions WHERE ${inDays} AND en IS NOT NULL${filter} GROUP BY dev`, ...days),
    // the new opening (hero picked on the loading screen), new players: how many reached each moment and how fast
    report(`SELECT dev, COUNT(*) AS n, SUM(tp IS NOT NULL) AS picked, ROUND(AVG(tp)) AS tp, SUM(stage >= 3) AS fight,
        SUM(tk IS NOT NULL) AS k, ROUND(AVG(tk)) AS tk, SUM(tl IS NOT NULL) AS l, ROUND(AVG(tl)) AS tl,
        SUM(tv IS NOT NULL) AS v, ROUND(AVG(tv)) AS tv, SUM(stage >= 6) AS hunt, SUM(ta IS NOT NULL) AS a, ROUND(AVG(ta)) AS ta,
        SUM(stage >= 9) AS done, SUM(play >= 180) AS p3, SUM(play >= 600) AS p10, ROUND(AVG(fps)) AS fps
        FROM sessions WHERE ${inDays} AND ret = 0 AND op >= 2${filter} GROUP BY dev`, ...days),
    // the Ignaroth opening (new players on the build that records it): furthest beat, quit there, how the stand ended
    report(`SELECT dev, ob, obe, CASE WHEN last < ${now - 300000} AND stage < 9 THEN 1 ELSE 0 END AS gone, COUNT(*) AS n,
        SUM(play >= 600) AS p10 FROM sessions WHERE ${inDays} AND ret = 0 AND ob IS NOT NULL${filter} GROUP BY dev, ob, obe, gone`, ...days),
    // hero classes (every session that reports one): how each class keeps players
    report(`SELECT cl, COUNT(*) AS n, SUM(ret = 0) AS fresh, SUM(ret = 0 AND stage >= 9) AS done, SUM(play >= 600) AS p10, ROUND(AVG(lvl)) AS lvl,
        SUM(ult > 0) AS u, ROUND(AVG(CASE WHEN ult > 0 THEN ult END), 1) AS ua, SUM(fin > 0) AS f, SUM(ult > 0 AND play >= 600) AS u10,
        SUM(dev = 'm') AS mob FROM sessions WHERE ${inDays} AND cl IS NOT NULL${filter} GROUP BY cl`, ...days),
    // day by day since the launch (always every day, whatever is picked above)
    report(`SELECT day, COUNT(*) AS n, COUNT(DISTINCT pid) AS players, SUM(ret = 0) AS fresh, SUM(ret = 0 AND stage >= 2) AS world,
        SUM(ret = 0 AND stage >= 9) AS done, SUM(ret) AS ret, SUM(dev = 'm') AS mob,
        ROUND(AVG(CASE WHEN dev = 'm' THEN play END)) AS am, ROUND(AVG(CASE WHEN dev <> 'm' THEN play END)) AS ad,
        SUM(dev = 'm' AND play >= 600) AS m10, SUM(dev <> 'm' AND play >= 600) AS d10, MAX(lvl) AS lvl, SUM(mp) AS mp
        FROM sessions WHERE day >= ?1${filter} GROUP BY day ORDER BY day DESC`, LAUNCH_DAY),
    // where players come from (country, recorded from 12 Dec)
    report(`SELECT COALESCE(cc, '') AS cc, COUNT(*) AS n, COUNT(DISTINCT pid) AS players, SUM(dev = 'm') AS mob, SUM(ret = 0) AS fresh,
        SUM(ret = 0 AND stage >= 2) AS world, SUM(ret = 0 AND stage >= 9) AS done, SUM(ret) AS ret,
        ROUND(AVG(CASE WHEN dev = 'm' THEN play END)) AS am, ROUND(AVG(CASE WHEN dev <> 'm' THEN play END)) AS ad,
        SUM(play >= 600) AS p10, ROUND(AVG(fps)) AS fps, MAX(lvl) AS lvl
        FROM sessions WHERE ${inDays}${filter} GROUP BY COALESCE(cc, '') ORDER BY n DESC`, ...days),
    report(`SELECT ${campaignSummary} FROM sessions WHERE ${inDays}${filter}`,...days),
    report(`SELECT ${exitSummary} FROM sessions WHERE ${inDays}${filter}`,...days)
  ]);
  const T = totals.results[0] || {};
  // funnel: sessions that reached at least stage k, per device (new players only)
  const reach = { m: Array(STAGES.length).fill(0), d: Array(STAGES.length).fill(0) };
  funnelRows.results.forEach((r) => { for (let k = 0; k <= r.stage; k++) reach[r.dev === 'm' ? 'm' : 'd'][k] += r.n; });
  const all = reach.m.map((v, i) => v + reach.d[i]);
  const funnelHtml = STAGES.map((name, k) => {
    const cell = (arr) => `<td>${arr[k]}</td><td class="p">${pct(arr[k], arr[0])}</td><td class="drop">${k ? (arr[k - 1] ? (arr[k - 1] - arr[k] ? '−' + pct(arr[k - 1] - arr[k], arr[k - 1]) : '0%') : '–') : ''}</td>`;
    return `<tr><th>${k}. ${esc(name)}</th>${cell(all)}${cell(reach.m)}${cell(reach.d)}</tr>`;
  }).join('');
  const playBy = { m: null, d: null }; playRows.results.forEach((r) => { playBy[r.dev === 'm' ? 'm' : 'd'] = r; });
  const playHtml = PLAY_MARKS.map(([, label], i) => {
    const c = (r) => (r ? `<td>${r['p' + i]}</td><td class="p">${pct(r['p' + i], r.n)}</td>` : '<td>0</td><td class="p">–</td>');
    const sum = { n: (playBy.m ? playBy.m.n : 0) + (playBy.d ? playBy.d.n : 0) }; sum['p' + i] = (playBy.m ? playBy.m['p' + i] : 0) + (playBy.d ? playBy.d['p' + i] : 0);
    return `<tr><th>Played ${label}+</th>${c(sum)}${c(playBy.m)}${c(playBy.d)}</tr>`;
  }).join('');
  const quitNew = Array(STAGES.length).fill(0); let quitNewN = 0;
  quitRows.results.forEach((r) => { if (!r.ret) { quitNew[r.stage] += r.n; quitNewN += r.n; } });
  const quitHtml = STAGES.map((name, k) => `<tr><th>${esc(name)}</th><td>${quitNew[k]}</td><td class="p">${pct(quitNew[k], quitNewN)}</td><td><i style="width:${quitNewN ? Math.round(quitNew[k] / quitNewN * 100) : 0}%"></i></td></tr>`).join('');
  // prologue fight table: columns = mobile (all / quit there), desktop (all / quit there)
  const F = {}; fightRows.results.forEach((r) => { F[(r.dev === 'm' ? 'm' : 'd') + r.quit] = r; });
  const fsum = (dev, key) => ((F[dev + '0'] || {})[key] || 0) + ((F[dev + '1'] || {})[key] || 0);
  const fcols = [['m', null], ['m', 1], ['d', null], ['d', 1]];
  const fval = ([dev, quit], key) => (quit ? ((F[dev + '1'] || {})[key] || 0) : fsum(dev, key));
  const FIGHT = [['n', 'Sessions that reached the fight'], ['mv', 'Moved'], ['atk', 'Attacked (button / key / click)'], ['tap', 'Tapped the world'],
    ['asst', 'Needed the auto-attack (mobile)'], ['sk', 'Pressed "Skip: choose your hero"'], ['po', 'Played in portrait (phone upright)'],
    ['k0', 'Killed 0'], ['k1', 'Killed 1–2'], ['k3', 'Killed 3 or more']];
  const fightHtml = FIGHT.map(([key, label]) => `<tr><th>${label}</th>${fcols.map((c) => { const v = fval(c, key), n = fval(c, 'n'); return key === 'n' ? `<td>${v}</td><td></td>` : `<td>${v}</td><td class="p">${pct(v, n)}</td>`; }).join('')}</tr>`).join('');
  const FPSB = ['Under 10 fps (slow motion)', '10–19 fps', '20–29 fps', '30+ fps'];
  const fpsBy = {}; fpsRows.results.forEach((r) => { fpsBy[r.b] = r; });
  const fpsN = fpsRows.results.reduce((a, r) => a + r.n, 0);
  const fpsHtml = FPSB.map((label, b) => { const r = fpsBy[b] || { n: 0, mob: 0, past: 0, gs: null, aq: 0 };
    return `<tr><th>${label}</th><td>${r.n}</td><td class="p">${pct(r.n, fpsN)}</td><td>${r.mob}</td><td>${r.n - r.mob}</td><td class="p">${pct(r.past, r.n)}</td><td>${r.gs != null ? r.gs + '%' : '–'}</td><td>${r.aq}</td></tr>`; }).join('');
  const H = { m: {}, d: {} }; huntRows.results.forEach((r) => { H[r.dev === 'm' ? 'm' : 'd'] = r; });
  const HUNT = [['n', 'Reached the first hunt'], ['done', 'Finished it (6 kills)'], ['quit', 'Quit during it'], ['q0', '… with 0 kills'], ['q1', '… with 1–2 kills'], ['q3', '… with 3–5 kills']];
  const hv = (r, k) => r[k] || 0;
  const huntHtml = HUNT.map(([k, label]) => `<tr><th>${label}</th>${['m', 'd'].map((dv) => `<td>${hv(H[dv], k)}</td><td class="p">${k === 'n' ? '' : pct(hv(H[dv], k), hv(H[dv], 'n'))}</td>`).join('')}</tr>`).join('');
  const E = { m: {}, d: {} }; engRows.results.forEach((r) => { E[r.dev === 'm' ? 'm' : 'd'] = r; });
  const ENGR = [['n', 'Sessions (this build)'], ['c1', 'Opened chest 1 (3 min)'], ['c2', 'Opened chest 2 (6 min)'], ['c3', 'Opened chest 3 (10 min)'],
    ['s3', 'Unlocked skill 3 (new heroes)'], ['s4', 'Unlocked skill 4 (new heroes)'], ['ah', 'Used Auto-Hunt'], ['noah', 'Did not use Auto-Hunt (in the world)'], ['cp', 'Got the companion (~9 min)'], ['sp', 'Found an armor set piece']];
  const engHtml = ENGR.map(([k, label]) => `<tr><th>${label}</th>${['m', 'd'].map((dv) => { const r = E[dv]; const v = r[k] || 0, t = r[k + '_t'] || 0;
    return `<td>${v}</td><td class="p">${k === 'n' ? '' : pct(v, r.n || 0)}</td><td class="p">${pct(t, v)}</td>`; }).join('')}</tr>`).join('');
  // the new opening (hero picked on the loading screen): reach and average seconds in the world at each moment
  const OP = { m: {}, d: {} }; opRows.results.forEach((r) => { OP[r.dev === 'm' ? 'm' : 'd'] = r; });
  const OPR = [['n', 'New players (new opening)', null], ['picked', 'Picked a hero', 'tp'], ['fight', 'Entered the first fight', null], ['k', 'First kill', 'tk'],
    ['l', 'First loot equipped', 'tl'], ['v', 'Reached Level 2', 'tv'], ['hunt', 'Started the hunt', null], ['a', 'Slew the Alpha', 'ta'],
    ['done', 'Finished the opening', null], ['p3', 'Played 3+ min', null], ['p10', 'Played 10+ min', null]];
  const opHtml = OPR.map(([k, label, t]) => `<tr><th>${label}</th>${['m', 'd'].map((dv) => { const r = OP[dv]; const v = r[k] || 0;
    return `<td>${v}</td><td class="p">${k === 'n' ? '' : pct(v, r.n || 0)}</td><td class="p">${t && r[t] != null ? r[t] + ' s' : ''}</td>`; }).join('')}</tr>`).join('');
  // Ignaroth opening: reach per beat (a session counts for every beat up to its furthest), quits, endings
  const OBN = ['Saw the omen (embers fall)', 'Rift tore open', 'Ignaroth arrived', 'Fought it (the stand)', 'Broke its wing', 'Rift sealing', 'It retreated', 'Opening fight done'];
  const ob = { m: { reach: Array(9).fill(0), quit: Array(9).fill(0), end: [0, 0, 0, 0], n: 0, p10: 0 }, d: { reach: Array(9).fill(0), quit: Array(9).fill(0), end: [0, 0, 0, 0], n: 0, p10: 0 } };
  obRows.results.forEach((r) => { const o = ob[r.dev === 'm' ? 'm' : 'd']; o.n += r.n; o.p10 += r.p10 || 0;
    for (let k = 1; k <= Math.min(8, r.ob || 0); k++) o.reach[k] += r.n; if (r.gone && r.ob < 8) o.quit[r.ob || 0] += r.n; if (r.obe) o.end[r.obe] += r.n; });
  const obHtml = OBN.map((label, i) => { const k = i + 1;
    return `<tr><th>${k}. ${label}</th>${['m', 'd'].map((dv) => { const o = ob[dv]; return `<td>${o.reach[k]}</td><td class="p">${pct(o.reach[k], o.n)}</td><td class="drop">${o.quit[k] ? o.quit[k] + ' quit' : ''}</td>`; }).join('')}</tr>`; }).join('')
    + [['Ended: wing broken', 1], ['Ended: cut short (time-out / slow device)', 2], ['Ended: boss model never loaded', 3]].map(([label, e]) =>
      `<tr><th>${label}</th>${['m', 'd'].map((dv) => `<td>${ob[dv].end[e]}</td><td class="p">${pct(ob[dv].end[e], ob[dv].n)}</td><td></td>`).join('')}</tr>`).join('');
  // classes
  const CLN = { v: 'Vanguard', r: 'Ranger', a: 'Arcanist', b: 'Berserker' };
  const clN = clRows.results.reduce((a, r) => a + r.n, 0);
  const clHtml = ['v', 'r', 'a', 'b'].map((c) => { const r = clRows.results.find((x) => x.cl === c) || { n: 0 };
    return `<tr><th>${CLN[c]}</th><td>${r.n}</td><td class="p">${pct(r.n, clN)}</td><td class="p">${pct(r.mob || 0, r.n)}</td><td class="p">${pct(r.done || 0, r.fresh || 0)}</td><td class="p">${pct(r.p10 || 0, r.n)}</td><td>${r.lvl ?? '–'}</td><td class="p">${pct(r.u || 0, r.n)}</td><td>${r.ua ?? '–'}</td><td class="p">${pct(r.f || 0, r.n)}</td><td class="p">${pct(r.u10 || 0, r.u || 0)}</td></tr>`; }).join('');
  const L = lobbyStats || {};

  const dayLabel = (d) => { const t = new Date(d + 'T00:00:00Z'); return (d === today ? 'Today · ' : '') + t.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); };
  const link = (changes) => {
    const params = new URLSearchParams({key:env.DASH_KEY,day:sel,site,build:release,...changes});
    if (includeLocal) params.set('all','1');
    return '?' + esc(params.toString());
  };
  const tabs = (key, value, options) => options.map(([v,label])=>
    `<a class="${v===value?'on':''}" href="${link({[key]:v})}">${esc(label)}</a>`).join('');
  const period = sel==='all'?'Since 1 Dec 2026':sel==='7d'?'Last 7 days':dayLabel(sel);
  const opts = `<div class="tabs">${tabs('day',sel,[[today,'Today'],[sgDay(now-86400000),'Yesterday'],['7d','7 days'],['all','All time']])}
    <form method="get"><input type="hidden" name="key" value="${esc(env.DASH_KEY)}">
    <input type="hidden" name="site" value="${site}"><input type="hidden" name="build" value="${release}">
    ${includeLocal?'<input type="hidden" name="all" value="1">':''}
    <input aria-label="Choose day" type="date" name="day" value="${week?today:sel}" max="${today}"><button>View</button></form></div>
    <div class="tabs">${tabs('site',site,[['','All sites'],['cg','CrazyGames'],['preview','Portal preview'],['web','Website']])}</div>`;
  const versions = builds.filter(r=>/^[a-zA-Z0-9._-]{1,24}$/.test(r.ver)).map(r=>[r.ver,r.ver+' · '+r.n]);
  const buildsHtml = `<details${release?' open':''}><summary>Builds · ${release || 'All versions'}</summary><div class="tabs">${tabs('build',release,[['','All builds'],...versions])}</div></details>`;
  const mins = (s) => (s != null ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : '–');
  // day by day
  const dayHtml = dayRows.results.map((r) => { const mN = r.mob || 0, dN = r.n - mN;
    return `<tr${days.includes(r.day) && !week ? ' class="sel"' : ''}><th>${dayLabel(r.day)}</th><td>${r.n}</td><td>${r.players}</td><td>${r.fresh}</td><td class="p">${pct(r.world || 0, r.fresh || 0)}</td><td class="p">${pct(r.done || 0, r.fresh || 0)}</td><td class="p">${pct(r.ret || 0, r.n)}</td>`
      + `<td>${mN}</td><td>${mins(r.am)}</td><td class="p">${pct(r.m10 || 0, mN)}</td><td>${dN}</td><td>${mins(r.ad)}</td><td class="p">${pct(r.d10 || 0, dN)}</td><td>${r.mp || 0}</td><td>${r.lvl ?? '–'}</td></tr>`; }).join('');
  // countries
  let regionName = (c) => c; try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }); regionName = (c) => { try { return dn.of(c) || c; } catch (e) { return c; } }; } catch (e) { /* codes only */ }
  const ccKnown = ccRows.results.filter((r) => r.cc), ccKnownN = ccKnown.reduce((a, x) => a + x.n, 0);
  const ccHtml = ccKnown.slice(0, 40).map((r) => `<tr><th>${esc(regionName(r.cc))} <span class="sub">${esc(r.cc)}</span></th><td>${r.n}</td><td class="p">${pct(r.n, ccKnownN)}</td><td>${r.players}</td><td class="p">${pct(r.mob || 0, r.n)}</td>`
    + `<td class="p">${pct(r.world || 0, r.fresh || 0)}</td><td class="p">${pct(r.done || 0, r.fresh || 0)}</td><td class="p">${pct(r.ret || 0, r.n)}</td><td>${mins(r.am)}</td><td>${mins(r.ad)}</td><td class="p">${pct(r.p10 || 0, r.n)}</td><td>${r.fps ?? '–'}</td><td>${r.lvl ?? '–'}</td></tr>`).join('')
    || '<tr><th colspan="13" style="text-align:left;color:#8f93a3">No country data for these days yet (recorded from 12 Dec).</th></tr>';
  const ccOld = (ccRows.results.find((r) => !r.cc) || {}).n || 0;

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="60"><title>Chrono-Rift Live</title><style>
:root{color-scheme:dark}body{margin:0;background:#0f1117;color:#e8e6e1;font:14px/1.45 system-ui,Segoe UI,Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:18px 16px 40px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:26px 0 8px;color:#ffd56b;letter-spacing:.04em}
.sub{color:#8f93a3;font-size:12.5px}.tabs{margin:12px 0 4px;display:flex;gap:6px;flex-wrap:wrap}.tabs a{color:#c9ccd6;text-decoration:none;padding:5px 11px;border:1px solid #2a2e3b;border-radius:999px;font-size:12.5px}
.tabs a.on{background:#ffd56b;color:#1a1406;border-color:#ffd56b}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px}
.card{background:#171a23;border:1px solid #262a37;border-radius:12px;padding:12px 14px}.card b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.card span{color:#8f93a3;font-size:12px}
.card.live b{color:#5be39b}table{width:100%;border-collapse:collapse;background:#171a23;border:1px solid #262a37;border-radius:12px;overflow:hidden;font-variant-numeric:tabular-nums}
th,td{padding:7px 10px;text-align:right;border-bottom:1px solid #222634;font-size:13px}th{text-align:left;font-weight:600}thead th{color:#8f93a3;font-weight:600;font-size:12px;text-align:right}
thead th:first-child{text-align:left}td.p{color:#9fd7ff}td.drop{color:#ff9c8a}td i{display:block;height:8px;border-radius:4px;background:#ff9c8a;min-width:2px}
.note{color:#8f93a3;font-size:12px;margin-top:6px}tr.sel th,tr.sel td{background:#2a2410}.wrap{overflow-x:auto}.wrap th,.wrap td{white-space:nowrap}@media(max-width:640px){th,td{padding:6px 6px;font-size:12px}}
${campaignStyle}
</style></head><body><main>
<header><div><small>CHRONO-RIFT &nbsp; / &nbsp; ASHENVALE</small><h1>Player journey</h1></div>
<div class="period">${esc(period)} · Singapore time<br><span class="sub">Refreshes every minute${includeLocal?' · Includes local tests':''}</span></div></header>
<nav>${opts}</nav>${buildsHtml}
${campaignPanel({...campaignRows.results[0],...exitRows.results[0]},T,online.results[0].n,mins,pct)}
<details><summary>Audience, co-op and server capacity</summary>
<div class="cards">
<div class="card live"><b>${online.results[0].n}</b><span>online now (last 2 min)</span></div>
<div class="card"><b>${L.roomsOpen ?? '–'}</b><span>multiplayer rooms open</span></div>
<div class="card"><b>${T.sessions || 0}</b><span>sessions ${sel === 'all' ? '(since launch)' : week ? '(7 days)' : ''}</span></div>
<div class="card"><b>${T.players || 0}</b><span>unique players</span></div>
<div class="card"><b>${pct(T.ret || 0, T.sessions || 0)}</b><span>sessions by returning players</span></div>
<div class="card"><b>${pct(T.mob || 0, T.sessions || 0)}</b><span>on mobile</span></div>
<div class="card"><b>${mins(T.avgplay)}</b><span>avg time in world (all)</span></div>
<div class="card"><b>${mins(T.avgm)}</b><span>avg time · mobile (${T.mob || 0} sessions)</span></div>
<div class="card"><b>${mins(T.avgd)}</b><span>avg time · desktop (${(T.sessions || 0) - (T.mob || 0)} sessions)</span></div>
<div class="card"><b>${mins(T.avgmw)} / ${mins(T.avgdw)}</b><span>avg time if they reached the world · mobile / desktop</span></div>
<div class="card"><b>${T.mp || 0}</b><span>sessions that played together</span></div>
<div class="card"><b>${L.roomMinutesToday ?? '–'}</b><span>room-minutes today / ${L.roomMinutesDailyCap ?? '–'}</span></div>
<div class="card"><b>${L.relayUsedToday ?? '–'}</b><span>relay passes today / ${L.relayDailyCap ?? '–'}</span></div>
<div class="card"><b>${(lvlRow.results[0] || {}).maxlvl ?? '–'}</b><span>highest level seen</span></div>
</div>
</details><h2>Daily sessions since 1 Dec 2026</h2>
<div class="wrap"><table><thead><tr><th>Day</th><th>Sessions</th><th>Players</th><th>New</th><th>new: in world</th><th>new: opening done</th><th>returning</th><th>Mobile</th><th>avg time</th><th>10+ min</th><th>Desktop</th><th>avg time</th><th>10+ min</th><th>played together</th><th>top level</th></tr></thead><tbody>${dayHtml}</tbody></table></div>
<div class="note">Always every day since 5 Dec, whatever is picked above (the picked day is highlighted). "avg time" = average time in the world per session.</div>
<h2>WHERE PLAYERS COME FROM (${sel === 'all' ? 'since launch' : sel === '7d' ? 'last 7 days' : dayLabel(sel)})</h2>
<div class="wrap"><table><thead><tr><th>Country</th><th>Sessions</th><th>share</th><th>Players</th><th>on mobile</th><th>new: in world</th><th>new: opening done</th><th>returning</th><th>avg time mobile</th><th>avg time desktop</th><th>10+ min</th><th>avg fps</th><th>top level</th></tr></thead><tbody>${ccHtml}</tbody></table></div>
<div class="note">Country comes from Cloudflare's network (only the 2-letter code is kept, never the IP); recorded from 12 Dec, so ${ccOld} earlier session${ccOld === 1 ? '' : 's'} in this range have none and are left out of the shares. Small countries swing a lot: read the big rows.</div>
<details><summary>Legacy opening funnel and historical comparisons</summary><h2>NEW PLAYER FUNNEL · where do first-time players get to?</h2>
<div class="wrap"><table><thead><tr><th>Stage reached</th><th>All</th><th>% of opened</th><th>drop</th><th>Mobile</th><th>%</th><th>drop</th><th>Desktop</th><th>%</th><th>drop</th></tr></thead><tbody>${funnelHtml}</tbody></table></div>
<div class="note">"drop" = share of players lost since the previous stage. Big drops show where to improve first.</div>
<h2>Earlier hero selection and Ignaroth sequence</h2>
<div class="wrap"><table><thead><tr><th></th><th>Mobile</th><th>%</th><th>avg time</th><th>Desktop</th><th>%</th><th>avg time</th></tr></thead><tbody>${opHtml}</tbody></table></div>
<div class="note">Times are seconds in the world when it first happened (the pick: seconds after the page opened). Average fps: mobile ${OP.m.fps || '–'}, desktop ${OP.d.fps || '–'}.</div>
<h2>IGNAROTH OPENING (new players: how far into the dragon fight they got)</h2>
<div class="wrap"><table><thead><tr><th>Beat reached</th><th>Mobile</th><th>%</th><th>quit here</th><th>Desktop</th><th>%</th><th>quit here</th></tr></thead><tbody>${obHtml}</tbody></table></div>
<div class="note">Counts sessions from the build that records it. "Quit here" = the session ended at that beat without finishing the opening. Mobile ${ob.m.n} / desktop ${ob.d.n} sessions; played 10+ min: mobile ${pct(ob.m.p10, ob.m.n)}, desktop ${pct(ob.d.p10, ob.d.n)}.</div>
</details><h2>HERO CLASSES (sessions that report a class)</h2>
<div class="wrap"><table><thead><tr><th>Class</th><th>Sessions</th><th>share</th><th>on mobile</th><th>new players: opening done</th><th>played 10+ min</th><th>avg level</th><th>cast R ultimate</th><th>R casts (when used)</th><th>saw a finisher</th><th>R users who stayed 10+ min</th></tr></thead><tbody>${clHtml}</tbody></table></div>
<div class="note">Shows whether one class keeps players better, and whether players find the R ultimate (and its finishers).</div>
<details><summary>Historical combat, loot and engagement</summary><h2>WHERE NEW PLAYERS QUIT (sessions that ended)</h2>
<div class="wrap"><table><thead><tr><th>Last stage reached</th><th>Sessions</th><th>%</th><th style="width:40%"></th></tr></thead><tbody>${quitHtml}</tbody></table></div>
<h2>INSIDE THE FIRST FIGHT (stage 3, new players)</h2>
<div class="wrap"><table><thead><tr><th></th><th>Mobile</th><th>%</th><th>Mobile, quit there</th><th>%</th><th>Desktop</th><th>%</th><th>Desktop, quit there</th><th>%</th></tr></thead><tbody>${fightHtml}</tbody></table></div>
<div class="note">Counts only sessions from the build that records the fight. "Quit there" = the session ended during the fight.</div>
<h2>FIRST HUNT (new players: 6 kills, rare loot at 3)</h2>
<div class="wrap"><table><thead><tr><th></th><th>Mobile</th><th>%</th><th>Desktop</th><th>%</th></tr></thead><tbody>${huntHtml}</tbody></table></div>
<div class="note">Counts only sessions from the build that records the hunt. Average play time when finished: mobile ${H.m.playdone ? mins(H.m.playdone) : '–'}, desktop ${H.d.playdone ? mins(H.d.playdone) : '–'}.</div>
<h2>Session activities and 10-minute retention</h2>
<div class="wrap"><table><thead><tr><th></th><th>Mobile</th><th>%</th><th>stayed 10+ min</th><th>Desktop</th><th>%</th><th>stayed 10+ min</th></tr></thead><tbody>${engHtml}</tbody></table></div>
<div class="note">All players on the build that records this. "Stayed 10+ min" = share of that row's sessions with 10+ minutes in the world. Compare Auto-Hunt vs no Auto-Hunt.</div>
</details><h2>FRAME RATE (new players who reached the first fight)</h2>
<div class="wrap"><table><thead><tr><th>Average fps in the world</th><th>Sessions</th><th>%</th><th>Mobile</th><th>Desktop</th><th>Got past the prologue</th><th>Fight speed</th><th>Graphics auto-lowered</th></tr></thead><tbody>${fpsHtml}</tbody></table></div>
<div class="note">Below 10 fps the game runs in slow motion. "Fight speed" 100% = full speed. Graphics are lowered automatically when a device can't hold ~22 fps.</div>
<h2>HOW LONG PLAYERS STAY (time in the world, all players)</h2>
<div class="wrap"><table><thead><tr><th>Milestone</th><th>All</th><th>%</th><th>Mobile</th><th>%</th><th>Desktop</th><th>%</th></tr></thead><tbody>${playHtml}</tbody></table></div>
<div class="note">Opening rates exclude returning sessions. Avg level of returning players: ${(lvlRow.results[0] || {}).retlvl ?? '–'}.</div>
</main></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy':'no-referrer' } });
}
