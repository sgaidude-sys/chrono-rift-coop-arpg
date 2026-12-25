// Fast travel and death: the loading screen is painted before anything heavy, the move itself is immediate,
// and shaders link in the background. Run with node tools/test_veil_travel.cjs (no browser).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');
const three = read('../public/assets/js/three-r128.js'), src = read('build_three_prelink.js');
const firstSight = src.slice(src.indexOf('function firstSight() {'), src.indexOf('\nconst swaps'));
assert.ok(three.includes(firstSight), 'three-r128.js must be rebuilt with tools/build_three_prelink.js');

// ---- linkSome: bounded programs a frame, no wait, half-prepared materials are looked at again
{
  let now = 0;
  const props = new Map(), Z = { get: m => props.get(m) || props.set(m, {}).get(m) };
  const linked = new Set(), made = [];
  const f = {};
  const state = { init() {}, pushLight() {}, pushShadow() {}, setupLights() {} };
  const ctx = vm.createContext({
    performance: { now: () => now }, f, Z, rt: { get: () => state }, d: 'before',
    pt: { getExtension: () => ({}), getProgramParameter(p, k) { assert.equal(k, 0x91B1); now += .1; return linked.has(p); } }
  });
  vm.runInContext(`function Pt(m, scene, o) {
      const i = Z.get(m); let h = i.prog;
      if (!h) { if (f.linkLater && !f.linkMake(o)) return null; h = i.prog = m.shared || (m.shared = { program: m.id, cacheKey: '', _lkF: f.linkStats.frame }); f.linkStats.made++; f.made(m.id); }
      if (f.linkLater && !f.linkReady(h, o, m, i, 'lights')) return null;
      i.currentProgram = h; return h;
    }
    f.debug = { checkShaderErrors: true }; f.made = null; (${firstSight.replace('function firstSight', 'function')}).call(f);`, ctx);
  f.made = id => { made.push(id); now += 1; };
  const scene = { traverseVisible() {} };
  const mats = Array.from({ length: 8 }, (_, id) => ({ id: 'p' + id }));
  // every object is already on screen under other lights: the case that used to stop the page
  const jobs = { todo: mats.map(m => [{ _lk: 1 }, m]), wait: [] };
  let steps = 0, left = 8;
  while (left && steps < 60) {
    f.linkStats.frame++; const before = made.length;
    left = f.linkSome(scene, {}, jobs, 5, 3);
    assert.ok(made.length - before <= 3, 'too many new programs in one frame');
    assert.equal(f.debug.checkShaderErrors, true); assert.equal(f.linkLater, false); assert.ok(!f.linkVeil);
    for (const job of jobs.wait) assert.equal(props.get(job[1]).__version, -1);
    if (steps === 10) { assert.equal(left, 8, 'nothing is linked yet'); mats.slice(0, 7).forEach(m => linked.add(m.id)); }
    if (steps === 20) { assert.equal(left, 1, 'a slow program must not hold the others'); linked.add('p7'); }
    steps++;
  }
  assert.equal(left, 0); assert.equal(made.length, 8); assert.equal(f.linkStats.blocked, 0);
  assert.equal(vm.runInContext('d', ctx), 'before', 'render state restored');
}

// ---- the travel veil, the real file on a tiny page
function world(parallel) {
  const log = [];
  const el = () => { const c = new Set(), q = {}; return { classList: { add: (...k) => k.forEach(x => c.add(x)), remove: (...k) => k.forEach(x => c.delete(x)), contains: k => c.has(k) }, style: {}, addEventListener() {}, appendChild() {}, querySelector: s => q[s] || (q[s] = { style: {}, textContent: '' }) }; };
  let veil = null; const body = el(); body.appendChild = v => { veil = v; };
  const document = { body, head: { appendChild() {} }, createElement: el, getElementById: id => id === 'cr-lveil' ? veil : null, querySelector: () => null };
  class Game {
    warpToZone(id) { log.push('move'); this.player.pos.x = 50; this.ensureNearbyOutposts(true); this.updatePropStreaming(true); return 'moved ' + id; }
    updatePropStreaming(force) { log.push('props' + (this._lvOffscreen ? '' : ' uncovered')); }
    ensureNearbyOutposts() { log.push('walls'); }
    cameraCollisionT() { return 1; }
    terrainVisualHeight() { return 0; }
  }
  const window = { CR_SMOOTH: { veil: false } };
  const ctx = vm.createContext({ ChronoRiftCoOpGame: Game, window, document, location: { search: '' }, performance, console, setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: fn => setTimeout(() => { log.push('frame'); fn(); }, 2), THREE: { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } }, NoToneMapping: 0, ACESFilmicToneMapping: 4 } });
  vm.runInContext(read('../public/assets/js/mmo_loadveil.js'), ctx);
  const g = new Game();
  let calls = 0;
  Object.assign(g, { isInWorld: true, player: { pos: { x: 0, y: 0, z: 0 } }, camera: {}, cameraYaw: 0, cameraZoom: 16,
    scene: { traverseVisible(f) { f({ material: { id: 1 } }); }, children: [] },
    renderer: { linkStats: { waits: 0 }, linkParallel: parallel, getContext: () => ({ isContextLost: () => false }), initTexture() {}, compile() { log.push('compile'); },
      linkSome(s, c, jobs) { assert.equal(g._lvOffscreen, true, 'drawing waits for the shaders');  log.push('link'); if (++calls < 5) return 1; jobs.todo.length = 0; return 0; } } });
  return { g, log, window, isOn: () => veil.classList.contains('on') };
}
(async () => {
  for (const parallel of [true, false]) {
    const { g, log, window, isOn } = world(parallel);
    assert.equal(g.warpToZone('town'), 'moved town', 'callers get the return value');
    assert.equal(g.player.pos.x, 50, 'the hero has already moved');
    assert.ok(isOn() && g._lv);
    if (parallel) {
      assert.equal(g._lvOffscreen, true);
      assert.deepEqual(log, ['move'], 'nothing is built before the paint');
    } else {
      assert.ok(!g._lvOffscreen); assert.deepEqual(log, ['move', 'walls', 'props uncovered'], 'the old way without background links');
    }
    await g._lv; await new Promise(r => setTimeout(r, 5));
    assert.equal(g._lv, null); assert.ok(!isOn()); assert.ok(!g._lvOffscreen); assert.equal(window.CR_SMOOTH.veil, false);
    for (const k of ['updatePropStreaming', 'ensureNearbyOutposts', 'cameraCollisionT']) assert.ok(!Object.hasOwn(g, k), k + ' given back');
    if (parallel) {
      const two = log.indexOf('walls'); assert.ok(log.slice(0, two).filter(x => x === 'frame').length >= 2, 'two frames first');
      assert.ok(log.includes('props') && log.lastIndexOf('props') < log.indexOf('link'));
      assert.ok(!log.includes('compile'), 'no blocking compile');
    } else assert.ok(log.includes('compile') && !log.includes('link'));
  }
  console.log('PASS immediate move, paint before work, background links, bounded programs a frame, fallback without parallel links');
})().catch(e => { console.error(e); process.exitCode = 1; });
