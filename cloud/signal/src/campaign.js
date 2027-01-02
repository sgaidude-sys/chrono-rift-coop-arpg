// Append only. mmo_track.js uses the same bit positions across builds.
export const campaignColumns = ['journey','frames','slow','impmax','wyrmmax','fungmax','active','cold','film','filmsec','lastbeat','discoveries','toplay'];
// Low six bits of mmo_track.lastbeat. Only compare new, inactive visits.
// A final recorded location is not proof of why someone left.
export const beats = ['', 'Opening','Hero picker','Loading','Waiting for art','Beach wake',
  'First steps','Sprint','First Imp','Whelps','Imp pack','Broodmother','Potion','Signal',
  'Ignaroth','Portal','Town loading','Bastion','First Hunt','Windmill','Old Mossbelly',
  'Fairy Ring','Fungaron','Road to Meadow Watch','Ambush','Ledger','Whisperwood','Catacombs',
  'Badlands','Frostpeak','Breach','Infernal','Citadel','Ending','Rift Depths','Cinematic','Patrol'];
const tests=['Air combo hint','First aerial hit','Finished patrol','5 min gift','15 min gift','30 min gift',"Saw tomorrow's gift","Opened the day 2 gift",'Took the rift to Whisperwood'];
const inactive="ret=0 AND lastbeat>0 AND last < (unixepoch()-120)*1000";
const milestones = [
  'Entered the world','First Ember Imp','Imp pack','Broodmother','Potion prompt','Drank the potion','Potion timed out',
  'Fought Ignaroth','Rift gate opened','Episode I · Bastion','Windmill','Old Mossbelly','Fought Fungaron','Defeated Fungaron',
  'Episode II · Ambush','Reached the ledger','Finished Meadow Watch','Whisperwood','Defeated Grimtooth',
  'III · Catacombs','IV · Badlands','V · Frostpeak','VI · Breach','VII · Infernal','VIII · Malakor',
  'Chose an ending','Rift Depths','Went swimming'
];
const battles = [['impmax','Ember Imps'],['wyrmmax','Ignaroth'],['fungmax','Fungaron']];
// Keep the two result sets below the hosted database column limit.
export const exitSummary = [
  `SUM(CASE WHEN ${inactive} THEN 1 ELSE 0 END) AS stopped`,
  ...beats.map((_,i)=>`SUM(CASE WHEN ${inactive} AND (lastbeat & 63)=${i} THEN 1 ELSE 0 END) AS stop${i}`),
  'SUM(ret=0 AND lastbeat>0) AS instrumented',
  ...tests.map((_,i)=>`SUM(${i===7 ? '' : 'ret=0 AND '}lastbeat>0 AND (discoveries & ${1<<i})!=0) AS tried${i}`),
].join(', ');
export const campaignSummary = [
  'COUNT(journey) AS tracked','COUNT(CASE WHEN ret=0 THEN journey END) AS fresh',
  'SUM(play>=300) AS five','SUM(play>=1200) AS twenty','SUM(play>=1800) AS thirty',
  'COUNT(active) AS measured','ROUND(AVG(active)) AS activeavg','SUM(active>=1800) AS active30',
  'SUM(frames) AS frames','SUM(slow) AS slow',
  ...[1,2].flatMap(k=>[
    `SUM(ret=0 AND cold=${k}) AS cold${k}`,
    `ROUND(AVG(CASE WHEN ret=0 AND cold=${k} THEN play END)) AS avg${k}`,
    ...[1,5,20].map(m=>`SUM(ret=0 AND cold=${k} AND play>=${m*60}) AS r${k}m${m}`)]),
  'SUM(film>0) AS filmstart','SUM(film=4) AS filmend','SUM(film=2) AS filmfail',
  'SUM(film=3) AS filmskip','ROUND(AVG(CASE WHEN film=3 THEN filmsec END)) AS skipat',
  ...milestones.map((_,i)=>`SUM((journey & ${1<<i}) != 0) AS m${i}`),
  ...milestones.slice(0,17).map((_,i)=>`SUM(ret=0 AND (journey & ${1<<i}) != 0) AS f${i}`),
  ...battles.flatMap(([k])=>[`SUM(${k}>0) AS ${k}n`,`SUM(${k}>=50) AS ${k}50`,`SUM(${k}>=100) AS ${k}100`,`MAX(${k}) AS ${k}`])
].join(', ');

export function campaignPanel(r,t,online,mins,pct) {
  const card=(value,label)=>`<div class="metric"><span>${label}</span><strong>${value}</strong></div>`;
  const bar=(label,value,total)=>`<div class="meter"><span>${label}</span><b>${value||0}</b>
    <meter min="0" max="${total||1}" value="${value||0}" aria-label="${label}"></meter><em>${pct(value||0,total)}</em></div>`;
  const metrics=`<div class="metrics">${card(online,'Online · 2 min')}${card(t.sessions,'Sessions')}
    ${card(t.players,'Players')}${card(mins(t.avgplay),'Avg. time in world')}${card(pct(r.thirty,t.sessions),'Reached 30 min')}</div>
    <section><h2>SDK gameplay · ${r.measured} measured</h2>
    ${bar('30 minutes of play',r.active30,r.measured)}
    <p>Average gameplay ${mins(r.activeavg)} · Uses the game’s SDK start and stop state. Loading, menus and hidden tabs pause this timer.</p>
    <h2>Time in world</h2>${bar('5 minutes',r.five,t.sessions)}${bar('20 minutes',r.twenty,t.sessions)}${bar('30 minutes',r.thirty,t.sessions)}
    <p>All sessions including zero play time. Active sessions are still accumulating time.</p></section>`;
  if (!r.tracked) return metrics+`<section><h2>Campaign tracking</h2><p>${t.sessions?'These sessions predate campaign tracking. Historical stats are available below.':'No sessions for these filters.'}</p></section>`;
  const group=(title,ids,newOnly=false)=>`<section><h2>${title}</h2>
    ${ids.map(i=>bar(milestones[i],r[(newOnly?'f':'m')+i],newOnly?r.fresh:r.tracked)).join('')}</section>`;
  return metrics+`<h2>Campaign · ${r.tracked} reporting session${r.tracked===1?"":"s"}</h2>
    <p>Opening percentages use ${r.fresh} new sessions. Later milestones use all ${r.tracked} reporting sessions. Each step counts once per session, including resumed encounters. Victories count on the first clear. Earlier saves do not fill in skipped steps.</p>
    <div class="panels">
    ${r.instrumented?`<section><h2>Last seen · ${r.stopped} inactive first visit${r.stopped===1?'':'s'}</h2>
    ${beats.map((label,i)=>[label,r['stop'+i]]).filter(a=>a[1]).sort((a,b)=>b[1]-a[1]).map(([name,n])=>bar(name,n,r.stopped)).join('')}
    <p>Last recorded activity after two minutes without a heartbeat. Sessions can resume. The reason for leaving is unknown.</p></section>
    <section><h2>New heroes · ${r.instrumented} visits</h2>
    ${tests.map((name,i)=>bar(name,r['tried'+i],r.instrumented)).join('')}</section>`:'<section><h2>Last seen</h2><p>Waiting for first visits from a build with exit reporting enabled.</p></section>'}
    ${group('Shipwreck Cove',[0,1,2,3,4,5,6,7,8],true)}
    ${group('Episodes I & II',[9,10,11,12,13,14,15,16])}
    ${group('Journey to Malakor',[17,18,19,20,21,22,23,24,25])}
    ${r.cold1||r.cold2?[1,2].map(k=>`<section><h2>${k===1?'Beach only':'Loading whisper'} · ${r['cold'+k]||0} new sessions</h2>
    ${[1,5,20].map(m=>bar(m+' min in world',r['r'+k+'m'+m],r['cold'+k])).join('')}
    <p>Average time in world ${mins(r['avg'+k]||0)}</p></section>`).join(''):''}
    ${r.filmstart?`<section><h2>The Last Time · ${r.filmstart} first views</h2>
    ${bar('Completed',r.filmend,r.filmstart)}${bar('Skipped',r.filmskip,r.filmstart)}
    <p>Average skip at ${r.skipat??'—'} s · ${r.filmfail||0} load or playback failures</p></section>`:''}
    <section><h2>Exploration</h2>${bar('Entered Rift Depths',r.m26,r.tracked)}${bar('Swam in deep water',r.m27,r.tracked)}
    <h2>Potion tutorial</h2>${bar('Used potion',r.f5,r.f4)}${bar('Timed out',r.f6,r.f4)}
    <p>Of new sessions shown the prompt. Unresolved prompts include players who left or are still playing.</p></section></div>
    <section><h2>Combat frame times</h2><div class="wrap"><table>
    <thead><tr><th>Encounter</th><th>Sessions</th><th>≥ 50 ms</th><th>≥ 100 ms</th><th>Worst frame</th></tr></thead><tbody>
    ${battles.map(([k,label])=>`<tr><th>${label}</th><td>${r[k+'n']||0}</td><td>${pct(r[k+'50'],r[k+'n'])}</td><td>${pct(r[k+'100'],r[k+'n'])}</td><td>${r[k]?r[k]+' ms':'–'}</td></tr>`).join('')}
    </tbody></table></div><p>Each percentage counts sessions with at least one slow frame during that encounter. Across all sampled gameplay, ${pct(r.slow,r.frames)} of frames took 50 ms or more. Loading screens, hidden tabs, menus and gaps of a second or longer are excluded.</p></section>`;
}
export const campaignStyle = `
body{background:radial-gradient(ellipse at 80% 0,#28243b 0,transparent 580px),#0a0f17;color:#ebe9df}
main{max-width:1180px;padding-top:32px;font-variant-numeric:tabular-nums}
header,nav{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}
header{border-bottom:1px solid #a88f5940;padding-bottom:20px}
header small{font-weight:700;color:#d6b375;letter-spacing:.22em}
h1{font:normal 40px Georgia,serif;letter-spacing:-.03em;margin:6px 0 0;color:#fff3d9}
.period{text-align:right;color:#dce6ee}.sub,.note,p,.card span,thead th{color:#aebbd0}
h2{color:#e9ca95;font-size:15px;letter-spacing:.03em}
form{display:flex;gap:4px}button,input,.tabs a{border-radius:4px;border:1px solid #394353;background:#101823;color:#d3e0ed;padding:7px 10px;font:inherit;font-size:13px}
button,.tabs a,summary{cursor:pointer}.tabs a.on,button:hover,.tabs a:hover{background:#efcc8f;color:#182031;border-color:#efcc8f}
details{margin-top:16px;border-top:1px solid #2a384b;padding:12px 0}
summary{color:#c7d5e6}.panels,.metrics{display:grid;gap:14px;grid-template-columns:repeat(2,minmax(0,1fr));margin:14px 0}
.metrics{grid-template-columns:repeat(auto-fit,minmax(154px,1fr))}
.metric,section,.card{border:1px solid #29374b;background:#111a26;border-radius:7px;padding:20px;min-width:0}
.metric span{color:#bccadd;font-size:13px}.metric strong{display:block;font-size:28px;margin-top:6px;color:#fff1d6}
.metric:last-child{border-color:#42766d;background:#112429}.metric:last-child strong,.metric:first-child strong{color:#84e4d2}
section h2:first-child{margin-top:0}p{font-size:13px;margin:12px 0 0}
.meter{display:grid;grid-template-columns:minmax(145px,1.4fr) minmax(30px,auto) 1fr 60px;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #243043;font-size:13px}
.meter b,.meter em{text-align:right}.meter em{color:#9adedc;font-style:normal}
meter{width:100%;height:10px;border:none;background:none;accent-color:#72caba}
meter::-webkit-meter-bar{border:0;background:#283747}meter::-webkit-meter-optimum-value{background:#76cebc}
@media(max-width:820px){.panels{grid-template-columns:1fr}.period{text-align:left}nav{gap:0}.metric,section{padding:13px}.meter{grid-template-columns:1.5fr auto 1fr 48px;font-size:12px}.metrics{grid-template-columns:repeat(2,1fr)}}
`;
