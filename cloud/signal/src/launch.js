/* =============================================================================
 * Basic Launch panel: the numbers CrazyGames looks at while a game is on trial.
 *
 *  Basic Launch runs at least 7 days AND 500 plays, and ends after 21 days if the plays
 *  never come. CrazyGames compares average play time, day 1 return, conversion (a visit that
 *  plays 1 minute) and thumbnail clicks. Clicks are only on developer.crazygames.com.
 *  These are our own counts, so they can differ a little from CrazyGames' figures.
 * ============================================================================= */
export const BASIC_START = '2026-12-30';                    // first CrazyGames players on the approved listing
const MIN_DAYS = 7, MAX_DAYS = 21, PLAYS = 500, DAY = 86400000;
const CG = "day >= ?1 AND COALESCE(portal,CASE WHEN host LIKE '%crazygames%' THEN 'cg' END) = 'cg'";
// a touchscreen laptop also answers "touch first": a PC graphics chip counts as desktop (the saved row keeps what was sent)
const PC_CHIP = "COALESCE(gpu LIKE '%intel%' OR gpu LIKE '%nvidia%' OR gpu LIKE '%geforce%' OR gpu LIKE '%radeon%', 0)";
export const MOB = `(dev = 'm' AND NOT ${PC_CHIP})`;
export const DEV = `CASE WHEN ${MOB} THEN 'm' ELSE 'd' END`;
const KIND = `CASE WHEN ${MOB} THEN 'm' WHEN lt IN (0,1) THEN 'w' ELSE 'd' END`;

// Seconds the way CrazyGames counts a play: from the page being open, so our loading and the hero screen count, hidden tabs
// do not, and a play ends after 30 idle minutes. An estimate: time in the world + the time before it, never more than the visit.
const PAGE = '(last - t0) / 1000';
export const CGPLAY = `CASE WHEN COALESCE(play, 0) = 0 THEN MIN(${PAGE}, 1800) ELSE MAX(play, MIN(${PAGE}, play + MIN(1800, COALESCE(toplay / 1000, tp, 0)))) END`;

export function launchQueries(db) {
  return [
    db.prepare(`SELECT ${KIND} AS kind, COUNT(*) AS n, SUM(play >= 60) AS conv, SUM(${CGPLAY}) AS cgsec, SUM(${CGPLAY} >= 60) AS cgconv, ROUND(AVG(play)) AS avgplay, SUM(play >= 600) AS ten,
      ROUND(AVG(fps)) AS fps, SUM(fps < 20) AS slow, COUNT(fps) AS fpsn, SUM(stage >= 2) AS world, SUM(ret = 0 AND journey & 256 > 0) AS done, SUM(ret = 0) AS fresh
      FROM sessions WHERE ${CG} GROUP BY kind`).bind(BASIC_START),
    // day 1 return: new players whose next day is over or running, and who opened the game on that next day
    db.prepare(`SELECT COUNT(*) AS n, SUM(EXISTS (SELECT 1 FROM sessions s WHERE s.pid = f.pid AND s.day = date(f.d, '+1 day'))) AS back
      FROM (SELECT pid, MIN(day) AS d FROM sessions WHERE ${CG} AND ret = 0 GROUP BY pid) f WHERE f.d < ?2`)
      .bind(BASIC_START, new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)),
    // page opened to hands on the controls, milliseconds, every first visit that got there
    db.prepare(`SELECT toplay AS ms FROM sessions WHERE ${CG} AND toplay > 0 ORDER BY toplay LIMIT 5000`).bind(BASIC_START)
  ];
}

export function launchPanel([kinds, back, loads], today, mins, pct) {
  const K = { d: {}, w: {}, m: {} };
  for (const r of kinds.results) K[r.kind] = r;
  const sum = (k) => ['d', 'w', 'm'].reduce((a, x) => a + (K[x][k] || 0), 0);
  const plays = sum('n'), day = Math.floor((Date.parse(today) - Date.parse(BASIC_START)) / DAY) + 1;
  const avg = plays ? ['d', 'w', 'm'].reduce((a, x) => a + (K[x].avgplay || 0) * (K[x].n || 0), 0) / plays : null;
  const ms = loads.results.map((r) => r.ms), median = ms.length ? ms[ms.length >> 1] : null;
  const b = back.results[0] || {}, share = (a, n) => (n ? a / n * 100 : null);
  const date = (d) => new Date(Date.parse(BASIC_START) + d * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const state = plays >= PLAYS && day > MIN_DAYS ? 'Minimum reached: CrazyGames can decide any day now'
    : day > MAX_DAYS ? 'The 21 days are over' : `Day ${day} · earliest result ${date(MIN_DAYS)}, last day ${date(MAX_DAYS)}`;
  // too few visits say nothing: no verdict under 30
  const row = (label, value, goal, n, ok) => `<tr><th>${label}</th><td><b>${value}</b></td><td>${goal}</td><td class="${n < 30 ? '' : ok ? 'good' : 'bad'}">${n < 30 ? `too early (${n})` : ok ? 'on target' : 'below'}</td></tr>`;
  const cgavg = plays ? sum('cgsec') / plays : null, cgconv = share(sum('cgconv'), plays), conv = share(sum('conv'), plays), d1 = share(b.back || 0, b.n);
  const kind = (label, k) => { const r = K[k]; return `<tr><th>${label}</th><td>${r.n || 0}</td><td>${pct(r.world || 0, r.n)}</td><td>${pct(r.conv || 0, r.n)}</td><td>${mins(r.avgplay)}</td><td>${pct(r.ten || 0, r.n)}</td><td>${pct(r.done || 0, r.fresh)}</td><td>${r.fps ?? '–'}</td><td>${pct(r.slow || 0, r.fpsn)}</td></tr>`; };
  return `<section class="launch"><h2>CrazyGames Basic Launch</h2>
    <div class="meter"><span>Plays so far</span><b>${plays}</b><meter min="0" max="${PLAYS}" value="${Math.min(plays, PLAYS)}" aria-label="Plays so far"></meter><em>of ${PLAYS}</em></div>
    <p>${state}. Always counts every CrazyGames play since ${date(0)}, whatever is picked above.</p>
    <div class="wrap"><table><thead><tr><th>What CrazyGames looks at</th><th>Now</th><th>Strong games</th><th></th></tr></thead><tbody>
    ${row('Average play time, counted like CrazyGames (estimate)', mins(cgavg), '10 min or more', plays, cgavg >= 600)}
    ${row('Stayed at least 1 minute, counted like CrazyGames (estimate)', cgconv == null ? '–' : Math.round(cgconv) + '%', '80% or more', plays, cgconv >= 80)}
    <tr><th>Average time in the world only</th><td>${mins(avg)}</td><td>–</td><td></td></tr>
    <tr><th>At least 1 minute in the world</th><td>${conv == null ? '–' : Math.round(conv) + '%'}</td><td>–</td><td></td></tr>
    ${row('Came back the next day', d1 == null ? '–' : Math.round(d1) + '%', '10–15%', b.n || 0, d1 >= 10)}
    ${row('Page opened to playing (half are faster)', median == null ? '–' : (median / 1000).toFixed(1) + ' s', 'under 10 s', ms.length, median < 10000)}
    </tbody></table></div>
    <h2>By type of device</h2><div class="wrap"><table><thead><tr><th></th><th>Plays</th><th>Reached the world</th><th>1+ min</th><th>avg time</th><th>10+ min</th><th>new: finished the beach</th><th>avg fps</th><th>under 20 fps</th></tr></thead><tbody>
    ${kind('Computers with a graphics card', 'd')}${kind('Basic laptops and PCs', 'w')}${kind('Phones and tablets', 'm')}</tbody></table></div>
    <p>CrazyGames starts counting when the page opens, so the loading and the hero screen count too, also for someone who stepped away. Their own page has the real number.</p>
    <p>Thumbnail clicks are only shown on developer.crazygames.com. Loading time is recorded from the 30 Dec build on. Our own test plays on the CrazyGames page are counted too.</p></section>`;
}
export const launchStyle = '.launch{border-color:#a88f59;margin:16px 0}.launch td.good{color:#84e4d2}.launch td.bad{color:#ff9c8a}.launch td b{color:#fff1d6}';
