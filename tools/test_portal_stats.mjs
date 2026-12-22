// Offline regression for portal session upserts and the campaign report.
// Run with Node 22.13+ from the repository root. No remote D1 access.
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { track, dashboard } from '../cloud/signal/src/stats.js';
const sql = new DatabaseSync(':memory:');
const STATS = {
  prepare(query) {
    assert.ok((query.match(/ AS /gi)||[]).length<=100,'Oversized reporting query');
    let params = [];
    return {
      bind(...args) {
        params = /\?\d/.test(query) ? [Object.fromEntries(args.map((v,i)=>[i+1,v]))] : args;
        return this;
      },
      all() { return {results:sql.prepare(query).all(...params)}; },
      run() { return sql.prepare(query).run(...params); }
    };
  },
  batch: list => list.map(statement => statement.all())
};
const env={DASH_KEY:'local-test',STATS};
const send = (n, updates) => track(new Request('http://localhost/t',{
  method:'POST',body:JSON.stringify({sid:'session123'+n,pid:'player123'+n,host:'game.crazygames.com',
    portal:'cg',dev:'d',lvl:1,ver:'test',ret:0,...updates})
}),env,{});
const view = query => dashboard(new Request('http://localhost/dash?'+query),env,{});
assert.equal((await view('')).status,404);
await send(1,{journey:3,lastbeat:3*64+8,discoveries:3,play:70});
await send(1,{journey:1,lastbeat:2*64+5,discoveries:1,play:40});
await send(2,{journey:2,lastbeat:2*64+8,ret:1});
await send(3,{journey:1}); // legacy client
sql.exec('UPDATE sessions SET last=last-200000');
await send(4,{lastbeat:4*64+8,discoveries:0}); // still active
const snapshot=sql.prepare("SELECT * FROM sessions WHERE sid='session1231'").get();
assert.equal(snapshot.lastbeat,200);
assert.equal(snapshot.discoveries,3);
assert.equal(snapshot.play,70);
for(const day of ['','&day=7d','&day=all&site=cg&build=test']) {
  const response=await view('key=local-test'+day);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes('Last seen · 1 inactive first visit</h2>'));
  assert.ok(html.includes('First Imp</span><b>1</b>'));
  assert.ok(html.includes('First aerial hit</span><b>1</b>'));
  assert.ok(!html.includes('NaN%'));
}
console.log('PASS local D1, out-of-order beacons, legacy, returning and active session filters, dashboard access and daily/weekly/all-time views');
