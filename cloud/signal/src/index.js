import { track, dashboard } from './stats.js';
import { worldLoad, worldSince, worldPost } from './world.js';
import { famePost, fameGet, pulseGet } from './fame.js';

/* =============================================================================
 * Chrono-Rift matchmaking / signaling (Cloudflare Worker + Durable Object, free tier)
 *
 *  Players never send game traffic through here. A room is one Durable Object holding the
 *  WebSockets of the players in it; it only relays the short WebRTC "introduction" messages
 *  (offer / answer / ICE candidates) between them. After that the players talk directly.
 *
 *  GET /status            -> { enabled, cap }
 *  GET /room/<CODE>?id=X[&pub=1&title=T]
 *                         -> WebSocket. Client sends { to?, msg }, receives { from, msg }.
 *                            Server sends { from: 'server', msg: { k: 'full' | 'off' } }.
 *                            The first player in an empty room decides public / title.
 *  GET /rooms             -> { rooms: [{ code, n, title }] } public rooms with space (cached 10 s)
 *  GET /quick             -> { code | null } the busiest public room with space, for Quick Play
 *  Rooms report their player count to one Lobby object whenever someone joins or leaves; empty,
 *  full and stale rooms drop off the list.
 *  Presence (solo heroes, no room needed):
 *  POST /world { id, n, l, c, m }  world chat (src/world.js): limits, word filter, last 30 lines kept;
 *                            the address is kept only as a one-way hash, for 5 minutes.
 *                            New lines come back on /here when the ping carries w (last line seen).
 *  POST /here  { id, open, code, title }  every 20 s while a hero is in the world (in memory only,
 *                            nothing stored). -> { online, knock }: heroes in the world right now
 *                            (seen in the last 50 s), and whether someone asked to join this
 *                            hero's open world. A hero with open=1 is listed by /heroes under the
 *                            room code it will open when someone knocks.
 *  GET  /heroes           -> { heroes: [{ code, title }] } open heroes not in a room (cached 10 s)
 *  POST /knock { code }   -> { ok } asks that hero to open its room (it answers within ~20 s)
 *  Switch: HERE_ENABLED ("false" turns presence off; MP_ENABLED off also turns it off).
 *  Relay fallback: when two players' networks block a direct link (common on mobile data), their
 *  game messages ({ to, msg: { k: 'r', d } }) pass through the room instead. Each player needs a
 *  relay pass: RELAY_DAILY_CAP passes per UTC day (default 30), each good for 1 hour, at most
 *  15 messages/s and 64 KB per message. This keeps relaying well inside the free plan, so
 *  matchmaking itself always has room; with no card on the account it can never be billed.
 *  Presence: clients send the text 'ping' every 25 s; the platform answers 'pong' without waking
 *  the room (free). While a room has players, an alarm about once a minute removes anyone silent
 *  for over 70 s (a phone closed or backgrounded without a clean disconnect) and updates the list.
 *  Capacity (stays inside the free plan, never "crashes"): opening a NEW room is paused when
 *  ROOMS_CONCURRENT_CAP rooms are already open or today's room time (ROOM_MINUTES_DAILY_CAP,
 *  counted by the per-minute sweep) is used up; the player gets { k: 'busy' } and a friendly
 *  "realms are busy" note. Rooms already open, and joining them, are never affected.
 *  GET /turn              -> { iceServers: [...] } relay credentials (Cloudflare TURN) for players
 *                            whose networks block direct links (mobile carriers). Short-lived (2 h)
 *                            and capped per day (TURN_DAILY_CAP, default 300) so usage stays far
 *                            inside the free 1,000 GB / month. Empty list when not configured,
 *                            over the cap, or switched off. Secrets: TURN_KEY_ID, TURN_KEY_API_TOKEN.
 *
 *  Safety rails: MP_ENABLED switch (set it to "false" in the Cloudflare dashboard to turn
 *  multiplayer off without touching the game), 4 players per room, 16 KB per message,
 *  40 messages per 10 s per player, room codes A-Z 0-9 - (3-16 chars).
 *  WebSockets use the hibernation API, so idle rooms cost nothing.
 * ============================================================================= */
const CAP = 4;
const MAX_MSG = 16 * 1024;
const RATE_N = 40, RATE_MS = 10000;
const RELAY_MAX = 64 * 1024, RELAY_N = 150, RELAY_MS = 60 * 60 * 1000;
const STALE_SOCKET_MS = 70 * 1000, SWEEP_MS = 60 * 1000;

const STALE_MS = 2 * 60 * 60 * 1000;
const HERE_MS = 50 * 1000, HERE_CAP = 2000;   // presence: seen in the last 50 s; at most 2,000 heroes kept in memory      // a room that stopped reporting for 2 h is dropped
const BAD = /(fuck|shit|cunt|nigg|fag|rape|nazi|hitler|porn|sex|dick|pussy|whore|slut|bitch|kill\s*your)/i;
const cleanTitle = (t) => { t = String(t || '').replace(/[^\p{L}\p{N} '!.,:-]/gu, '').trim().slice(0, 40); return !t || BAD.test(t) ? "A Hero's Realm" : t; };

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...cors } });
const enabled = (env) => String(env.MP_ENABLED ?? 'true').toLowerCase() !== 'false';

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (url.pathname === '/status') {
      const t = await (await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/turnstats')).json().catch(() => ({}));
      const rl = await (await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/relaystats')).json().catch(() => ({}));
      const cs = await (await env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch('https://lobby/capstats')).json().catch(() => ({}));
      return json({ enabled: enabled(env), cap: CAP,
        roomsOpen: cs.roomsOpen || 0, roomsConcurrentCap: parseInt(env.ROOMS_CONCURRENT_CAP || '25', 10),
        roomMinutesToday: cs.roomMinutesToday || 0, roomMinutesDailyCap: parseInt(env.ROOM_MINUTES_DAILY_CAP || '6000', 10), relayUsedToday: rl.used || 0, relayDailyCap: parseInt(env.RELAY_DAILY_CAP || '30', 10),
        turn: !!(env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN), turnUsedToday: t.used || 0, turnDailyCap: parseInt(env.TURN_DAILY_CAP || '300', 10) });
    }
    const lobby = () => env.LOBBY.get(env.LOBBY.idFromName('lobby'));
    if (url.pathname === '/t' && req.method === 'POST') return track(req, env, cors);
    if (url.pathname === '/pulse') return pulseGet(req, env, cors, ctx);
    if (url.pathname === '/fame') return req.method === 'POST' ? famePost(req, env, cors) : fameGet(req, env, cors, ctx);
    if (url.pathname === '/dash') {
      const L = env.LOBBY.get(env.LOBBY.idFromName('lobby'));
      const cs = await (await L.fetch('https://lobby/capstats')).json().catch(() => ({}));
      const rl = await (await L.fetch('https://lobby/relaystats')).json().catch(() => ({}));
      return dashboard(req, env, { roomsOpen: cs.roomsOpen, roomMinutesToday: cs.roomMinutesToday, roomMinutesDailyCap: parseInt(env.ROOM_MINUTES_DAILY_CAP || '6000', 10),
        relayUsedToday: rl.used, relayDailyCap: parseInt(env.RELAY_DAILY_CAP || '30', 10) });
    }
    if (url.pathname === '/turn') return turnServers(env, lobby);
    if (url.pathname === '/here' || url.pathname === '/knock' || url.pathname === '/heroes') {
      if (!enabled(env) || String(env.HERE_ENABLED ?? 'true').toLowerCase() === 'false') return json(url.pathname === '/heroes' ? { heroes: [], off: true } : { off: true });
      if (url.pathname === '/heroes') {
        const cache = caches.default, key = new Request('https://lobby/heroes-cache');
        let res = await cache.match(key);
        if (!res) {
          const body = await (await lobby().fetch('https://lobby/heroes')).text();
          res = new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=10', ...cors } });
          await cache.put(key, res.clone());
        }
        return res;
      }
      if (req.method !== 'POST') return json({ error: 'POST expected' }, 405);
      const t = await req.text();
      if (t.length > 400) return json({ ok: false }, 413);
      return lobby().fetch('https://lobby' + url.pathname, { method: 'POST', body: t });
    }
    if (url.pathname === '/world') {
      if (!enabled(env) || String(env.WORLD_CHAT ?? 'true').toLowerCase() === 'false') return json({ ok: false, off: true });
      if (req.method !== 'POST') return json({ error: 'POST expected' }, 405);
      const t = await req.text();
      if (t.length > 600) return json({ ok: false }, 413);
      let b; try { b = JSON.parse(t); } catch (e) { return json({ ok: false }, 400); }
      b.ip = req.headers.get('CF-Connecting-IP') || '';
      return lobby().fetch('https://lobby/world', { method: 'POST', body: JSON.stringify(b) });
    }
    if (url.pathname === '/rooms' || url.pathname === '/quick') {
      if (!enabled(env)) return json(url.pathname === '/rooms' ? { rooms: [], off: true } : { code: null, off: true });
      if (url.pathname === '/quick') return lobby().fetch('https://lobby/quick');
      // the list is shared by everyone: cache it at the edge for 10 s
      const cache = caches.default, key = new Request('https://lobby/rooms-cache');
      let res = await cache.match(key);
      if (!res) {
        const body = await (await lobby().fetch('https://lobby/list')).text();
        res = new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=10', ...cors } });
        await cache.put(key, res.clone());
      }
      return res;
    }
    const m = /^\/room\/([A-Za-z0-9-]{3,16})$/.exec(url.pathname);
    if (!m) return json({ error: 'not found' }, 404);
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket expected' }, 426);
    const id = url.searchParams.get('id') || '';
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(id)) return json({ error: 'bad id' }, 400);
    const code = m[1].toUpperCase();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(req);
  }
};

// relay credentials: one capped "pass" per room join, valid 2 hours
const TURN_TTL = 7200;
async function turnServers(env, lobby) {
  const none = (why) => json({ iceServers: [], why });
  if (!enabled(env)) return none('off');
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return none('not configured');
  const cap = Math.max(0, parseInt(env.TURN_DAILY_CAP || '300', 10) || 0);
  const slot = await (await lobby().fetch('https://lobby/turnslot', { method: 'POST', body: JSON.stringify({ cap }) })).json();
  if (!slot.ok) return none('daily cap');
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TURN_TTL })
    });
    if (!r.ok) return none('turn api ' + r.status);
    const j = await r.json();
    // browsers block port 53; keep the rest (UDP 3478/443, TCP 3478/80, TLS 5349/443)
    const ice = (j.iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls || []).filter((u) => !/:53\b/.test(u)) })).filter((s) => s.urls.length);
    return json({ iceServers: ice, ttl: TURN_TTL });
  } catch (e) { return none('turn error'); }
}

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.pruned = new Set();
    // keep-alive pings are answered by the platform without waking the object
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch (e) { /* older runtime */ }
  }

  // when did we last hear from this socket (message, keep-alive ping, or joining)?
  lastHeard(ws) {
    let t = 0;
    try { const d = this.ctx.getWebSocketAutoResponseTimestamp(ws); if (d) t = d.getTime(); } catch (e) { /* none yet */ }
    const a = ws.deserializeAttachment() || {};
    return Math.max(t, a.seen || 0, a.j || 0);
  }

  async alarm() {
    const now = Date.now();
    let changed = false, live = 0;
    for (const w of this.ctx.getWebSockets()) {
      if (this.pruned.has(w) || !this.idOf(w)) continue;
      if (now - this.lastHeard(w) > STALE_SOCKET_MS) {
        this.pruned.add(w); changed = true;
        this.bye(w);
        try { w.close(4004, 'stale'); } catch (e) { /* gone */ }
      } else live++;
    }
    if (changed) await this.report(null);
    if (live > 0) {
      // room-time accounting: each sweep is about a minute of an open room
      const ticks = ((await this.ctx.storage.get('ticks')) || 0) + 1;
      await this.ctx.storage.put('ticks', ticks % 10);
      if (ticks >= 10) {
        try { await this.lobby().fetch('https://lobby/minutes', { method: 'POST', body: JSON.stringify({ m: 10 }) }); } catch (e) { /* best effort */ }
        if (!changed) await this.report(null);                         // keeps the lobby entry fresh during long sessions
      }
      await this.ctx.storage.setAlarm(now + SWEEP_MS);
    }
  }

  lobby() { return this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby')); }

  async fetch(req) {
    const u = new URL(req.url);
    const id = u.searchParams.get('id');
    this.code = (/^\/room\/([A-Za-z0-9-]{3,16})$/.exec(u.pathname) || [])[1];
    if (this.code) { this.code = this.code.toUpperCase(); await this.ctx.storage.put('code', this.code); }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [id]);
    server.serializeAttachment({ id, n: 0, t0: Date.now(), j: Date.now() });
    if (!enabled(this.env)) {
      server.serializeAttachment({ id, rejected: true });
      server.send(JSON.stringify({ from: 'server', msg: { k: 'off' } }));
      server.close(4001, 'multiplayer off');
    } else {
      // same player reconnecting: drop the stale socket; otherwise enforce the room cap
      const others = this.ctx.getWebSockets().filter((w) => w !== server);
      others.filter((w) => this.idOf(w) === id).forEach((w) => { try { w.close(4002, 'replaced'); } catch (e) { /* gone */ } });
      const live = others.filter((w) => { const wid = this.idOf(w); return wid && wid !== id; });
      if (live.length >= CAP) {
        server.serializeAttachment({ id, rejected: true });
        server.send(JSON.stringify({ from: 'server', msg: { k: 'full' } }));
        server.close(4003, 'room full');
      } else {
        // opening a new room: only if there's capacity left today (joining an open room is always fine)
        if (!live.length) {
          let gate = { ok: true };
          try { gate = await (await this.lobby().fetch('https://lobby/open', { method: 'POST', body: JSON.stringify({ code: this.code }) })).json(); } catch (e) { gate = { ok: true }; }
          if (!gate.ok) {
            server.serializeAttachment({ id, rejected: true });
            server.send(JSON.stringify({ from: 'server', msg: { k: 'busy', why: gate.why } }));
            server.close(4005, 'busy');
            return new Response(null, { status: 101, webSocket: client });
          }
        }
        // the first player in an empty room decides whether it is listed, and its title
        if (!live.length) await this.ctx.storage.put('meta', { pub: u.searchParams.get('pub') === '1', title: cleanTitle(u.searchParams.get('title')) });
        await this.report(null);
        if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + SWEEP_MS);
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // turned-away sockets (room full / switched off) don't count as players
  idOf(ws) { try { const a = ws.deserializeAttachment() || {}; return a.rejected ? null : a.id; } catch (e) { return null; } }

  async webSocketMessage(ws, data) {
    if (typeof data !== 'string' || data.length > RELAY_MAX) return;
    const a = ws.deserializeAttachment() || {};
    if (a.rejected) return;
    const now = Date.now();
    a.seen = now;
    // relayed game traffic (players whose networks block direct links)
    if (data.length > 40 && data.indexOf('"k":"r"') !== -1) {
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (m && m.msg && m.msg.k === 'r' && typeof m.to === 'string') return this.relay(ws, a, m, now);
    }
    if (data.length > MAX_MSG) return;
    if (now - (a.t0 || 0) > RATE_MS) { a.t0 = now; a.n = 0; }
    a.n = (a.n || 0) + 1;
    ws.serializeAttachment(a);
    if (a.n > RATE_N) { if (a.n === RATE_N + 1) ws.send(JSON.stringify({ from: 'server', msg: { k: 'slow' } })); return; }
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m.msg !== 'object') return;
    const out = JSON.stringify({ from: a.id, msg: m.msg });
    for (const w of this.ctx.getWebSockets()) {
      if (w === ws) continue;
      const wid = this.idOf(w);
      if (m.to && wid !== m.to) continue;
      try { w.send(out); } catch (e) { /* closing */ }
    }
  }

  async relay(ws, a, m, now) {
    const deny = (why) => { if (!a.relayToldNo) { a.relayToldNo = true; ws.serializeAttachment(a); ws.send(JSON.stringify({ from: 'server', msg: { k: 'norelay', why } })); } };
    if (a.relayDenied) return deny('cap');
    if (!a.relayUntil) {
      // one pass per player: messages arriving while the pass is being granted are skipped, not re-asked
      this.pending = this.pending || new Set();
      if (this.pending.has(a.id)) return;
      this.pending.add(a.id);
      const cap = Math.max(0, parseInt(this.env.RELAY_DAILY_CAP || '30', 10) || 0);
      let ok = false;
      try { ok = (await (await this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby')).fetch('https://lobby/relayslot', { method: 'POST', body: JSON.stringify({ cap }) })).json()).ok; } catch (e) { ok = false; }
      this.pending.delete(a.id);
      const cur = ws.deserializeAttachment() || a;                     // other messages may have updated it meanwhile
      if (!ok) { cur.relayDenied = true; ws.serializeAttachment(cur); a.relayToldNo = cur.relayToldNo; return deny('cap'); }
      cur.relayUntil = now + RELAY_MS; ws.serializeAttachment(cur);
      Object.assign(a, cur);
    }
    if (now > a.relayUntil) { ws.serializeAttachment(a); return deny('time'); }
    if (now - (a.rt0 || 0) > RATE_MS) { a.rt0 = now; a.rn = 0; }
    a.rn = (a.rn || 0) + 1;
    ws.serializeAttachment(a);
    if (a.rn > RELAY_N) return;
    const out = JSON.stringify({ from: a.id, msg: m.msg });
    for (const w of this.ctx.getWebSockets()) {
      if (w !== ws && this.idOf(w) === m.to) { try { w.send(out); } catch (e) { /* closing */ } }
    }
  }

  async webSocketClose(ws) { if (!this.pruned.has(ws)) this.bye(ws); await this.report(ws); }
  async webSocketError(ws) { if (!this.pruned.has(ws)) this.bye(ws); await this.report(ws); }

  // players in the room right now (one per id; turned-away and closing sockets excluded)
  count(except) {
    const ids = new Set();
    for (const w of this.ctx.getWebSockets()) { if (w === except || this.pruned.has(w)) continue; const id = this.idOf(w); if (id) ids.add(id); }
    return ids.size;
  }

  async report(except) {
    try {
      const code = this.code || (await this.ctx.storage.get('code'));
      if (!code) return;
      const meta = (await this.ctx.storage.get('meta')) || { pub: false, title: '' };
      const n = this.count(except);
      await this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby')).fetch('https://lobby/report', {
        method: 'POST', body: JSON.stringify({ code, n, pub: !!meta.pub, title: meta.title })
      });
    } catch (e) { /* the list is best-effort */ }
  }

  bye(ws) {
    const id = this.idOf(ws);
    if (!id) return;
    const out = JSON.stringify({ from: id, msg: { k: 'bye' } });
    for (const w of this.ctx.getWebSockets()) { if (w !== ws) { try { w.send(out); } catch (e) { /* closing */ } } }
  }
}

// One Lobby object: which public rooms exist, how full they are
export class Lobby {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.rooms = null; this.here = new Map(); }

  // heroes in the world right now (memory only: if the object sleeps, the next pings fill it again)
  herePrune() {
    const now = Date.now();
    this.here.forEach((h, id) => { if (now - h.at > HERE_MS) this.here.delete(id); });
  }

  async load() {
    if (this.rooms) return;
    this.rooms = new Map();
    const all = await this.ctx.storage.list({ prefix: 'r:' });
    all.forEach((v, k) => this.rooms.set(k.slice(2), v));
  }

  open() {
    const now = Date.now(), out = [];
    this.rooms.forEach((r, code) => {
      if (now - r.at > STALE_MS) { this.rooms.delete(code); this.ctx.storage.delete('r:' + code); return; }
      if (r.pub && r.n > 0 && r.n < CAP) out.push({ code, n: r.n, title: r.title });
    });
    return out.sort((a, b) => b.n - a.n).slice(0, 20);
  }

  async fetch(req) {
    await this.load();
    const path = new URL(req.url).pathname;
    if (path === '/report' && req.method === 'POST') {
      let r; try { r = await req.json(); } catch (e) { return json({ ok: false }, 400); }
      if (!r || !/^[A-Z0-9-]{3,16}$/.test(r.code)) return json({ ok: false }, 400);
      if (!r.n || r.n <= 0) { this.rooms.delete(r.code); await this.ctx.storage.delete('r:' + r.code); }
      else { const v = { n: r.n, pub: !!r.pub, title: cleanTitle(r.title), at: Date.now() }; this.rooms.set(r.code, v); await this.ctx.storage.put('r:' + r.code, v); }
      return json({ ok: true });
    }
    if (path === '/list') return json({ rooms: this.open() });
    if (path === '/here' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
      if (!b || !/^[a-z0-9]{8,32}$/.test(b.id || '')) return json({ ok: false }, 400);
      this.herePrune();
      const old = this.here.get(b.id);
      const code = /^[A-Z0-9-]{3,24}$/.test(b.code || '') ? b.code : '';
      if (!old && this.here.size >= HERE_CAP) return json({ online: this.here.size, knock: false });
      const knock = !!(old && old.knock && old.code === code && Date.now() - old.knock < 60000);
      this.here.set(b.id, { at: Date.now(), open: !!(b.open && code), code, title: cleanTitle(b.title), knock: 0 });
      if (b.w == null || String(this.env.WORLD_CHAT ?? 'true').toLowerCase() === 'false') return json({ online: this.here.size, knock });
      await worldLoad(this);
      return json({ online: this.here.size, knock, world: worldSince(this, b.w), wseq: this.wseq });
    }
    if (path === '/world' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
      await worldLoad(this);
      return json(await worldPost(this, b));
    }
    if (path === '/knock' && req.method === 'POST') {
      let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
      this.herePrune();
      for (const h of this.here.values()) { if (h.open && h.code && h.code === b.code) { h.knock = Date.now(); return json({ ok: true }); } }
      return json({ ok: false });
    }
    if (path === '/heroes') {
      this.herePrune();
      const out = [];
      this.here.forEach((h) => { if (h.open && h.code && !this.rooms.has(h.code)) out.push({ code: h.code, title: h.title }); });
      return json({ heroes: out.slice(-20).reverse() });
    }
    if (path === '/turnslot' && req.method === 'POST') {
      // a per-UTC-day counter of relay passes handed out
      let b = {}; try { b = await req.json(); } catch (e) { /* default cap */ }
      const day = 't:' + new Date().toISOString().slice(0, 10);
      const used = (await this.ctx.storage.get(day)) || 0;
      if (used >= (b.cap ?? 300)) return json({ ok: false, used });
      await this.ctx.storage.put(day, used + 1);
      return json({ ok: true, used: used + 1 });
    }
    if (path === '/open' && req.method === 'POST') {
      let b = {}; try { b = await req.json(); } catch (e) { /* none */ }
      const now = Date.now();
      if (b.code && this.rooms.has(b.code) && now - this.rooms.get(b.code).at < 15 * 60 * 1000) return json({ ok: true, why: 'existing' });
      let active = 0; this.rooms.forEach((r) => { if (r.n > 0 && now - r.at < 15 * 60 * 1000) active++; });
      const conc = parseInt(this.env.ROOMS_CONCURRENT_CAP || '25', 10) || 25;
      if (active >= conc) return json({ ok: false, why: 'busy' });
      const day = 'm-' + new Date().toISOString().slice(0, 10);
      const used = (await this.ctx.storage.get(day)) || 0;
      if (used >= (parseInt(this.env.ROOM_MINUTES_DAILY_CAP || '6000', 10) || 6000)) return json({ ok: false, why: 'daily' });
      return json({ ok: true });
    }
    if (path === '/minutes' && req.method === 'POST') {
      let b = {}; try { b = await req.json(); } catch (e) { /* none */ }
      const day = 'm-' + new Date().toISOString().slice(0, 10);
      await this.ctx.storage.put(day, ((await this.ctx.storage.get(day)) || 0) + Math.max(0, Math.min(60, b.m || 0)));
      return json({ ok: true });
    }
    if (path === '/capstats') {
      const now = Date.now(); let active = 0; this.rooms.forEach((r) => { if (r.n > 0 && now - r.at < 15 * 60 * 1000) active++; });
      return json({ roomsOpen: active, roomMinutesToday: (await this.ctx.storage.get('m-' + new Date().toISOString().slice(0, 10))) || 0 });
    }
    if (path === '/relayslot' && req.method === 'POST') {
      let b = {}; try { b = await req.json(); } catch (e) { /* default cap */ }
      const day = 'r-' + new Date().toISOString().slice(0, 10);
      const used = (await this.ctx.storage.get(day)) || 0;
      if (used >= (b.cap ?? 30)) return json({ ok: false, used });
      await this.ctx.storage.put(day, used + 1);
      return json({ ok: true, used: used + 1 });
    }
    if (path === '/relaystats') { const day = 'r-' + new Date().toISOString().slice(0, 10); return json({ used: (await this.ctx.storage.get(day)) || 0 }); }
    if (path === '/turnstats') { const day = 't:' + new Date().toISOString().slice(0, 10); return json({ day, used: (await this.ctx.storage.get(day)) || 0 }); }
    if (path === '/quick') { const list = this.open(); return json({ code: list.length ? list[0].code : null }); }
    return json({ error: 'not found' }, 404);
  }
}
