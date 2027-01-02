import { beats, exitSummary, campaignSummary, campaignColumns, campaignPanel, campaignStyle } from './campaign.js';
import { BASIC_START, launchQueries, launchPanel, launchStyle, MOB, DEV } from './launch.js';
/* =============================================================================
 * Chrono-Rift play statistics (Cloudflare D1, free plan) + a private dashboard
 *
 *  POST /t      anonymous session beacon (sendBeacon, text body JSON):
 *               { sid, pid, dev: 'm'|'d', ret: 0|1, host, stage, play, mp, lvl, ver }
 *               sid = one play session (survives the hero-creation reload), pid = random anonymous
 *               player id kept with the save. One row per session (upsert on sid): no duplicates.
 *  GET  /dash?key=DASH_KEY[&day=YYYY-MM-DD|7d]
 *               the Basic Launch goals (launch.js), then online now, how far first-time players get, the campaign,
 *               days, countries, classes, frame rate and play time. Totals start with the launch, 30 Dec 2026.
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
// totals start with the Basic Launch listing; earlier days describe a different opening and only open with the date box
const LAUNCH_DAY = BASIC_START;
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
  const asked = u.searchParams.get('site');
  const site = asked === null ? 'cg' : ['cg','web','preview'].includes(asked) ? asked : '';   // CrazyGames first; 'All sites' sends site=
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
  const [online, totals, startRows, playRows, lvlRow, fpsRows, engRows, obRows, clRows, dayRows, ccRows, campaignRows, exitRows, liveRows, ...launch] = await db.batch([
    report(`SELECT COUNT(DISTINCT pid) AS n FROM sessions WHERE last > ?1${filter}`, now - 120000),
    report(`SELECT COUNT(*) AS sessions, COUNT(DISTINCT pid) AS players, SUM(ret) AS ret, SUM(mp) AS mp, SUM(CASE WHEN ${MOB} THEN 1 ELSE 0 END) AS mob,
        ROUND(AVG(play)) AS avgplay, ROUND(AVG(CASE WHEN ${MOB} THEN play END)) AS avgm, ROUND(AVG(CASE WHEN NOT ${MOB} THEN play END)) AS avgd,
        ROUND(AVG(CASE WHEN ${MOB} AND stage >= 2 THEN play END)) AS avgmw, ROUND(AVG(CASE WHEN NOT ${MOB} AND stage >= 2 THEN play END)) AS avgdw
        FROM sessions WHERE ${inDays}${filter}`, ...days),
    // first visits: from the opened page to the end of the beach (journey bit 8 = the Rift gate opened)
    report(`SELECT ${DEV} AS dev, COUNT(*) AS n, SUM(tp IS NOT NULL) AS picked, ROUND(AVG(tp)) AS tp, SUM(stage >= 2) AS world, SUM(journey & 2 > 0) AS imp,
        SUM(journey & 128 > 0) AS wyrm, SUM(journey & 256 > 0) AS gate, SUM(journey & 512 > 0) AS town
        FROM sessions WHERE ${inDays} AND ret = 0${filter} GROUP BY 1`, ...days),
    report(`SELECT ${DEV} AS dev, ${PLAY_MARKS.map(([s], i) => `SUM(CASE WHEN play >= ${s} THEN 1 ELSE 0 END) AS p${i}`).join(', ')}, COUNT(*) AS n
        FROM sessions WHERE ${inDays}${filter} GROUP BY 1`, ...days),
    report(`SELECT MAX(lvl) AS maxlvl, ROUND(AVG(CASE WHEN ret=1 THEN lvl END)) AS retlvl FROM sessions WHERE ${inDays}${filter}`, ...days),
    // frame rate of new players
    report(`SELECT CASE WHEN fps < 10 THEN 0 WHEN fps < 20 THEN 1 WHEN fps < 30 THEN 2 ELSE 3 END AS b, COUNT(*) AS n,
        SUM(${MOB}) AS mob, SUM(journey & 256 > 0) AS past, ROUND(AVG(play)) AS play, SUM(aq > 0) AS aq
        FROM sessions WHERE ${inDays} AND ret = 0 AND fps IS NOT NULL${filter} GROUP BY b`, ...days),
    // things players try (all players); t = also played 10+ min
    report(`SELECT ${DEV} AS dev, COUNT(*) AS n, SUM(play >= 600) AS n_t,
        ${[['ah', 8], ['cp', 16], ['sp', 128], ['c1', 1], ['c2', 2], ['c3', 4], ['c4', 1024], ['sg', 256], ['sw', 512]].map(([k, b]) => `SUM(en & ${b} > 0) AS ${k}, SUM(en & ${b} > 0 AND play >= 600) AS ${k}_t`).join(', ')}
        FROM sessions WHERE ${inDays} AND en IS NOT NULL${filter} GROUP BY 1`, ...days),
    // the Ignaroth opening (new players on the build that records it): furthest beat, quit there, how the stand ended
    report(`SELECT ${DEV} AS dev, ob, obe, CASE WHEN last < ${now - 300000} THEN 1 ELSE 0 END AS gone, COUNT(*) AS n,
        SUM(play >= 600) AS p10 FROM sessions WHERE ${inDays} AND ret = 0 AND ob IS NOT NULL${filter} GROUP BY 1, ob, obe, gone`, ...days),
    // hero classes (every session that reports one): how each class keeps players
    report(`SELECT cl, COUNT(*) AS n, SUM(ret = 0) AS fresh, SUM(ret = 0 AND journey & 256 > 0) AS done, SUM(play >= 600) AS p10, ROUND(AVG(lvl)) AS lvl,
        SUM(ult > 0) AS u, ROUND(AVG(CASE WHEN ult > 0 THEN ult END), 1) AS ua, SUM(fin > 0) AS f, SUM(ult > 0 AND play >= 600) AS u10,
        SUM(${MOB}) AS mob FROM sessions WHERE ${inDays} AND cl IS NOT NULL${filter} GROUP BY cl`, ...days),
    // day by day since the launch (always every day, whatever is picked above)
    report(`SELECT day, COUNT(*) AS n, COUNT(DISTINCT pid) AS players, SUM(ret = 0) AS fresh, SUM(ret = 0 AND stage >= 2) AS world,
        SUM(ret = 0 AND journey & 256 > 0) AS done, SUM(ret) AS ret, SUM(${MOB}) AS mob,
        ROUND(AVG(CASE WHEN ${MOB} THEN play END)) AS am, ROUND(AVG(CASE WHEN NOT ${MOB} THEN play END)) AS ad,
        SUM(${MOB} AND play >= 600) AS m10, SUM(NOT ${MOB} AND play >= 600) AS d10, MAX(lvl) AS lvl, SUM(mp) AS mp
        FROM sessions WHERE day >= ?1${filter} GROUP BY day ORDER BY day DESC`, LAUNCH_DAY),
    // where players come from (country, recorded from 12 Dec)
    report(`SELECT COALESCE(cc, '') AS cc, COUNT(*) AS n, COUNT(DISTINCT pid) AS players, SUM(${MOB}) AS mob, SUM(ret = 0) AS fresh,
        SUM(ret = 0 AND stage >= 2) AS world, SUM(ret = 0 AND journey & 256 > 0) AS done, SUM(ret) AS ret,
        ROUND(AVG(CASE WHEN ${MOB} THEN play END)) AS am, ROUND(AVG(CASE WHEN NOT ${MOB} THEN play END)) AS ad,
        SUM(play >= 600) AS p10, ROUND(AVG(fps)) AS fps, MAX(lvl) AS lvl
        FROM sessions WHERE ${inDays}${filter} GROUP BY COALESCE(cc, '') ORDER BY n DESC`, ...days),
    report(`SELECT ${campaignSummary} FROM sessions WHERE ${inDays}${filter}`,...days),
    report(`SELECT ${exitSummary} FROM sessions WHERE ${inDays}${filter}`,...days),
    // who is here: every site, whatever day is picked. A player counts once, by their newest visit.
    q(`SELECT COALESCE(cc, '') AS cc, ${source} AS src, ${DEV} AS dev, cl, lvl, play, ret, COALESCE(lastbeat, 0) & 63 AS beat, MAX(last) AS last
        FROM sessions WHERE last > ?1${includeLocal ? '' : " AND host NOT LIKE 'localhost%' AND host NOT LIKE '127.%'"} GROUP BY pid ORDER BY last DESC LIMIT 40`, now - 900000),
    ...launchQueries(db)
  ]);
  const T = totals.results[0] || {};
  const mins = (s) => (s != null ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : '–');
  const ST = { m: {}, d: {} }; startRows.results.forEach((x) => { ST[x.dev === 'm' ? 'm' : 'd'] = x; });
  const STEPS = [['n', 'Opened the page'], ['picked', 'Picked a hero'], ['world', 'Woke on the beach'], ['imp', 'Met the first Imp'], ['wyrm', 'Fought Ignaroth'], ['gate', 'Finished the beach'], ['town', 'Reached Ashenvale']];
  const startHtml = STEPS.map(([k, label], i) => { const v = (d) => ST[d][k] || 0, all = v('m') + v('d'), first = (ST.m.n || 0) + (ST.d.n || 0), pk = i && STEPS[i - 1][0], was = i ? (ST.m[pk] || 0) + (ST.d[pk] || 0) : 0;
    return `<tr><th>${label}</th><td>${all}</td><td class="p">${pct(all, first)}</td><td class="drop">${was > all ? '−' + (was - all) : ''}</td><td>${v('m')}</td><td class="p">${pct(v('m'), ST.m.n)}</td><td>${v('d')}</td><td class="p">${pct(v('d'), ST.d.n)}</td></tr>`; }).join('');
  const playBy = { m: null, d: null }; playRows.results.forEach((r) => { playBy[r.dev === 'm' ? 'm' : 'd'] = r; });
  const playHtml = PLAY_MARKS.map(([, label], i) => {
    const c = (r) => (r ? `<td>${r['p' + i]}</td><td class="p">${pct(r['p' + i], r.n)}</td>` : '<td>0</td><td class="p">–</td>');
    const sum = { n: (playBy.m ? playBy.m.n : 0) + (playBy.d ? playBy.d.n : 0) }; sum['p' + i] = (playBy.m ? playBy.m['p' + i] : 0) + (playBy.d ? playBy.d['p' + i] : 0);
    return `<tr><th>Played ${label}+</th>${c(sum)}${c(playBy.m)}${c(playBy.d)}</tr>`;
  }).join('');
  const FPSB = ['Under 10 fps (slow motion)', '10–19 fps', '20–29 fps', '30+ fps'];
  const fpsBy = {}; fpsRows.results.forEach((r) => { fpsBy[r.b] = r; });
  const fpsN = fpsRows.results.reduce((a, r) => a + r.n, 0);
  const fpsHtml = FPSB.map((label, b) => { const r = fpsBy[b] || { n: 0, mob: 0, past: 0, play: null, aq: 0 };
    return `<tr><th>${label}</th><td>${r.n}</td><td class="p">${pct(r.n, fpsN)}</td><td>${r.mob}</td><td>${r.n - r.mob}</td><td class="p">${pct(r.past, r.n)}</td><td>${mins(r.play)}</td><td>${r.aq}</td></tr>`; }).join('');
  const E = { m: {}, d: {} }; engRows.results.forEach((r) => { E[r.dev === 'm' ? 'm' : 'd'] = r; });
  const ENGR = [['n', 'All sessions'], ['ah', 'Used Auto-Hunt'], ['cp', 'Brought companions'], ['sp', 'Found an armor set piece'], ['sg', 'Entered the first Rift Surge'], ['sw', 'Won it'],
    ['c1', 'Opened the 45 s chest'], ['c2', 'Opened the 2.5 min chest'], ['c3', 'Opened the 5 min chest'], ['c4', 'Opened the 10 min chest']];
  const engHtml = ENGR.map(([k, label]) => `<tr><th>${label}</th>${['m', 'd'].map((dv) => { const r = E[dv]; const v = r[k] || 0, t = r[k + '_t'] || 0;
    return `<td>${v}</td><td class="p">${k === 'n' ? '' : pct(v, r.n || 0)}</td><td class="p">${pct(t, v)}</td>`; }).join('')}</tr>`).join('');
  // Ignaroth opening: reach per beat (a session counts for every beat up to its furthest), quits, endings
  const OBN = ['Embers fell', 'The Rift tore open', 'Ignaroth arrived', 'Fought it (the stand)', 'Broke its wing', 'Rift sealing', 'It retreated', 'Opening fight done'];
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
  const period = sel==='all'?'Since the launch, 30 Dec':sel==='7d'?'Last 7 days':dayLabel(sel);
  const opts = `<div class="tabs">${tabs('day',sel,[[today,'Today'],[sgDay(now-86400000),'Yesterday'],['7d','7 days'],['all','Since launch']])}
    <form method="get"><input type="hidden" name="key" value="${esc(env.DASH_KEY)}">
    <input type="hidden" name="site" value="${site}"><input type="hidden" name="build" value="${release}">
    ${includeLocal?'<input type="hidden" name="all" value="1">':''}
    <input aria-label="Choose day" type="date" name="day" value="${week?today:sel}" max="${today}"><button>View</button></form></div>
    <div class="tabs">${tabs('site',site,[['','All sites'],['cg','CrazyGames'],['preview','Portal preview'],['web','Website']])}</div>`;
  const versions = builds.filter(r=>/^[a-zA-Z0-9._-]{1,24}$/.test(r.ver)).map(r=>[r.ver,r.ver+' · '+r.n]);
  const buildsHtml = `<details${release?' open':''}><summary>Builds · ${release || 'All versions'}</summary><div class="tabs">${tabs('build',release,[['','All builds'],...versions])}</div></details>`;
  // day by day
  const dayHtml = dayRows.results.map((r) => { const mN = r.mob || 0, dN = r.n - mN;
    return `<tr${days.includes(r.day) && !week ? ' class="sel"' : ''}><th>${dayLabel(r.day)}</th><td>${r.n}</td><td>${r.players}</td><td>${r.fresh}</td><td class="p">${pct(r.world || 0, r.fresh || 0)}</td><td class="p">${pct(r.done || 0, r.fresh || 0)}</td><td class="p">${pct(r.ret || 0, r.n)}</td>`
      + `<td>${mN}</td><td>${mins(r.am)}</td><td class="p">${pct(r.m10 || 0, mN)}</td><td>${dN}</td><td>${mins(r.ad)}</td><td class="p">${pct(r.d10 || 0, dN)}</td><td>${r.mp || 0}</td><td>${r.lvl ?? '–'}</td></tr>`; }).join('');
  // countries
  let regionName = (c) => c; try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }); regionName = (c) => { try { return dn.of(c) || c; } catch (e) { return c; } }; } catch (e) { /* codes only */ }
  const ccKnown = ccRows.results.filter((r) => r.cc), ccKnownN = ccKnown.reduce((a, x) => a + x.n, 0);
  const ccHtml = ccKnown.slice(0, 40).map((r) => `<tr><th>${esc(regionName(r.cc))} <span class="sub">${esc(r.cc)}</span></th><td>${r.n}</td><td class="p">${pct(r.n, ccKnownN)}</td><td>${r.players}</td><td class="p">${pct(r.mob || 0, r.n)}</td>`
    + `<td class="p">${pct(r.world || 0, r.fresh || 0)}</td><td class="p">${pct(r.done || 0, r.fresh || 0)}</td><td class="p">${pct(r.ret || 0, r.n)}</td><td>${mins(r.am)}</td><td>${mins(r.ad)}</td><td class="p">${pct(r.p10 || 0, r.n)}</td><td>${r.fps ?? '–'}</td><td>${r.lvl ?? '–'}</td></tr>`).join('')
    || '<tr><th colspan="13" style="text-align:left;color:#8f93a3">No country data for these days yet.</th></tr>';

  // online now: the game reports about every 45 s while its tab is on screen, so 2 minutes of silence = gone
  const SITE = { cg: 'CrazyGames', web: 'Website', preview: 'Portal preview' };
  const liveRow = (x, gone) => { const s = Math.max(0, Math.round((now - x.last) / 1000));
    return `<tr${gone ? ' class="gone"' : ''}><th>${x.cc ? `${esc(regionName(x.cc))} <span class="sub">${esc(x.cc)}</span>` : 'Unknown'}</th><td>${CLN[x.cl] || '–'}</td><td>${x.lvl || '–'}</td><td>${esc(beats[x.beat] || '–')}</td><td>${mins(x.play || 0)}</td>`
      + `<td>${x.ret ? 'Returning' : 'New'}</td><td>${x.dev === 'm' ? 'Mobile' : 'Desktop'}</td><td>${esc(SITE[x.src] || x.src)}</td><td>${s < 60 ? s + ' s ago' : Math.round(s / 60) + ' min ago'}</td></tr>`; };
  const here = liveRows.results.filter((x) => now - x.last < 120000), left = liveRows.results.filter((x) => now - x.last >= 120000);
  const LH = '<thead><tr><th>Country</th><th>Hero</th><th>Level</th><th>Where in the game</th><th>Time played</th><th>Player</th><th>Device</th><th>Site</th><th>Last seen</th></tr></thead>';
  const liveHtml = `<h2 class="live"><i></i>ONLINE NOW · ${here.length}</h2>`
    + (here.length ? `<div class="wrap"><table>${LH}<tbody>${here.map((x) => liveRow(x)).join('')}</tbody></table></div>` : '<div class="note">Nobody is playing right now.</div>')
    + (left.length ? `<details class="left"><summary>Left in the last 15 minutes · ${left.length}</summary><div class="wrap"><table>${LH}<tbody>${left.map((x) => liveRow(x, 1)).join('')}</tbody></table></div></details>` : '')
    + '<div class="note">All sites, whatever day is picked below. Someone who switches to another tab drops off after 2 minutes.</div>';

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
${launchStyle}
h2.live{color:#5be39b}h2.live i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#5be39b;margin-right:8px}tr.gone th,tr.gone td{color:#8f93a3}details.left{margin-top:8px}
</style></head><body><main>
<header><div><small>CHRONO-RIFT &nbsp; / &nbsp; ASHENVALE</small><h1>Player journey</h1></div>
<div class="period">${esc(period)} · Singapore time<br><span class="sub">Refreshes every minute${includeLocal?' · Includes local tests':''}</span></div></header>
${liveHtml}
${launchPanel(launch,today,mins,pct)}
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
</details><h2>HOW FAR FIRST-TIME PLAYERS GET</h2>
<div class="wrap"><table><thead><tr><th>Step</th><th>All</th><th>%</th><th>lost here</th><th>Mobile</th><th>%</th><th>Desktop</th><th>%</th></tr></thead><tbody>${startHtml}</tbody></table></div>
<div class="note">Hero picked after about ${ST.d.tp ?? '–'} s on desktop, ${ST.m.tp ?? '–'} s on mobile. A loss between "Picked a hero" and "Woke on the beach" means the loading was too long.</div>
<h2>THE IGNAROTH FIGHT (first-time players)</h2>
<div class="wrap"><table><thead><tr><th>Moment reached</th><th>Mobile</th><th>%</th><th>left here</th><th>Desktop</th><th>%</th><th>left here</th></tr></thead><tbody>${obHtml}</tbody></table></div>
<h2>DAY BY DAY SINCE THE LAUNCH</h2>
<div class="wrap"><table><thead><tr><th>Day</th><th>Sessions</th><th>Players</th><th>New</th><th>new: in world</th><th>new: finished the beach</th><th>returning</th><th>Mobile</th><th>avg time</th><th>10+ min</th><th>Desktop</th><th>avg time</th><th>10+ min</th><th>played together</th><th>top level</th></tr></thead><tbody>${dayHtml}</tbody></table></div>
<div class="note">Every day since 30 Dec, whatever is picked above (the picked day is highlighted). "avg time" = average time in the world per session.</div>
<h2>WHERE PLAYERS COME FROM (${sel === 'all' ? 'since launch' : sel === '7d' ? 'last 7 days' : dayLabel(sel)})</h2>
<div class="wrap"><table><thead><tr><th>Country</th><th>Sessions</th><th>share</th><th>Players</th><th>on mobile</th><th>new: in world</th><th>new: finished the beach</th><th>returning</th><th>avg time mobile</th><th>avg time desktop</th><th>10+ min</th><th>avg fps</th><th>top level</th></tr></thead><tbody>${ccHtml}</tbody></table></div>
<div class="note">Country comes from Cloudflare's network (only the 2-letter code is kept, never the IP). Small countries swing a lot: read the big rows.</div>
<h2>HERO CLASSES (sessions that report a class)</h2>
<div class="wrap"><table><thead><tr><th>Class</th><th>Sessions</th><th>share</th><th>on mobile</th><th>new players: finished the beach</th><th>played 10+ min</th><th>avg level</th><th>cast R ultimate</th><th>R casts (when used)</th><th>saw a finisher</th><th>R users who stayed 10+ min</th></tr></thead><tbody>${clHtml}</tbody></table></div>
<div class="note">Shows whether one class keeps players better, and whether players find the R ultimate (and its finishers).</div>
<h2>WHAT PLAYERS TRY</h2>
<div class="wrap"><table><thead><tr><th></th><th>Mobile</th><th>%</th><th>stayed 10+ min</th><th>Desktop</th><th>%</th><th>stayed 10+ min</th></tr></thead><tbody>${engHtml}</tbody></table></div>
<h2>FRAME RATE (first-time players)</h2>
<div class="wrap"><table><thead><tr><th>Average fps in the world</th><th>Sessions</th><th>%</th><th>Mobile</th><th>Desktop</th><th>Finished the beach</th><th>avg time</th><th>Graphics auto-lowered</th></tr></thead><tbody>${fpsHtml}</tbody></table></div>
<div class="note">Below 10 fps the game runs in slow motion. Graphics are lowered automatically when a device can't hold ~22 fps.</div>
<h2>HOW LONG PLAYERS STAY (time in the world, all players)</h2>
<div class="wrap"><table><thead><tr><th>Milestone</th><th>All</th><th>%</th><th>Mobile</th><th>%</th><th>Desktop</th><th>%</th></tr></thead><tbody>${playHtml}</tbody></table></div>
<div class="note">Avg level of returning players: ${(lvlRow.results[0] || {}).retlvl ?? '–'}.</div>
</main></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy':'no-referrer' } });
}
