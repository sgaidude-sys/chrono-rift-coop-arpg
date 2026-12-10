/* =============================================================================
 * World chat: short announcements every hero online can read, across all rooms
 *
 *  Kept in the Lobby object (one place for the whole game). Heroes post with POST /world; new
 *  lines ride back on the presence ping every hero already sends (POST /here every 20 s), so
 *  reading costs no extra requests.
 *  Limits (checked here, not trusted from the game):
 *   • 2 messages per hero and 3 per connection (IP) every 5 minutes, 20 for the whole game every 5 minutes
 *   • 120 characters, no repeats of your last line, Level 5+ (as reported)
 *   • bad words masked with the same filter as the game (mmo_chat.js); names cleaned the same way
 *  The limits are saved with each post (the address only as a one-way hash, kept 5 minutes), so they
 *  hold even when the lobby object sleeps and wakes.
 *  The last 30 lines from the past 30 minutes are kept (Durable Object storage); a hero arriving
 *  gets the last 3 from the past 10 minutes.
 *  Off switch: WORLD_CHAT = "false" in wrangler.toml / dashboard variables.
 * ============================================================================= */
export const W = { LEN: 120, PER_ID: 2, PER_IP: 3, GLOBAL: 20, WIN: 5 * 60 * 1000, KEEP: 30, KEEP_MS: 30 * 60 * 1000, CATCHUP: 3, CATCHUP_MS: 10 * 60 * 1000, MIN_LVL: 5 };

// same list and rules as public/assets/js/mmo_chat.js (keep the two in step)
const ROOTS = ['fuck', 'fuk', 'fck', 'fucker', 'motherfucker', 'shit', 'bullshit', 'bitch', 'cunt', 'dick', 'cock',
  'pussy', 'asshole', 'arsehole', 'bastard', 'slut', 'whore', 'wanker', 'twat', 'prick', 'dildo', 'porn', 'porno',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'spastic', 'tranny', 'chink', 'gook', 'kike', 'spic',
  'wetback', 'coon', 'paki', 'dyke', 'rape', 'rapist', 'pedo', 'pedophile', 'nazi', 'hitler', 'kys', 'killyourself',
  'stfu', 'wtf', 'milf', 'cum', 'jizz', 'penis', 'vagina', 'boobs', 'tits', 'horny', 'sex', 'sexy', 'nude', 'nudes',
  'puta', 'mierda', 'pendejo', 'cabron', 'scheisse', 'merde', 'putain', 'connard', 'cazzo', 'vaffanculo', 'kontol',
  'anjing', 'puki', 'lanjiao', 'cibai', 'pukimak'];
const SWAP = { a: '[a@4]', e: '[e3]', i: '[i1!l|]', o: '[o0]', s: '[s$5z]', t: '[t7+]', u: '[uv]', g: '[g9]', b: '[b8]' };
const ENDINGS = '(?:s|es|ed|er|ers|ing|in|y|ies|z)?';
const rootRe = (w) => w.split('').map((c) => (SWAP[c] || c.replace(/[^a-z0-9]/g, '\\$&')) + '+').join('[\\W_]*');
const EXACT = new Set(['spic', 'fag', 'coon', 'paki', 'cum', 'kys', 'gook']);
const BAD = new RegExp('(^|[^a-z0-9])(?:(?:' + ROOTS.filter((w) => !EXACT.has(w)).map(rootRe).join('|') + ')' + ENDINGS
  + '|(?:' + [...EXACT].map(rootRe).join('|') + '))(?=$|[^a-z0-9])', 'gi');
export function cleanText(t, max) {
  return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim()
    .replace(BAD, (m, pre) => pre + '*'.repeat(Math.max(3, m.length - pre.length))).slice(0, max);
}

// the world-chat part of the Lobby object (state lives on it: lobby.world, lobby.wlim)
export async function worldLoad(lobby) {
  if (lobby.world) return;
  lobby.world = (await lobby.ctx.storage.get('world')) || [];
  lobby.wseq = (await lobby.ctx.storage.get('wseq')) || 0;
  // limits survive the object going to sleep (a quiet lobby is unloaded after a minute or two)
  lobby.wlim = new Map(Object.entries((await lobby.ctx.storage.get('wlim')) || {}));
}

// lines newer than `since` (a sequence number); a first ping (since 0) gets a short catch-up
export function worldSince(lobby, since) {
  if (!lobby.world || !lobby.world.length) return [];
  const now = Date.now();
  const fresh = lobby.world.filter((x) => now - x.at < W.KEEP_MS);
  const s = Number(since) || 0;
  const out = s > 0 ? fresh.filter((x) => x.id > s).slice(-10) : fresh.filter((x) => now - x.at < W.CATCHUP_MS).slice(-W.CATCHUP);
  return out.map((x) => ({ id: x.id, n: x.n, l: x.l, c: x.c, m: x.m, t: Math.round((now - x.at) / 1000) }));
}

async function sha(t) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('chrono-world:' + t));
  return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

function hit(lobby, key, max, now) {
  const list = (lobby.wlim.get(key) || []).filter((t) => now - t < W.WIN);
  if (list.length >= max) { lobby.wlim.set(key, list); return Math.ceil((W.WIN - (now - list[0])) / 1000); }
  return 0;
}
function take(lobby, key, now) { const list = (lobby.wlim.get(key) || []).filter((t) => now - t < W.WIN); list.push(now); lobby.wlim.set(key, list); }

export async function worldPost(lobby, b) {
  const now = Date.now();
  if (!b || !/^[a-z0-9]{8,32}$/.test(b.id || '')) return { ok: false, why: 'bad' };
  if ((Number(b.l) || 0) < W.MIN_LVL) return { ok: false, why: 'level', lvl: W.MIN_LVL };
  const m = cleanText(b.m, W.LEN);
  if (m.replace(/[*\s]/g, '').length < 2) return { ok: false, why: 'empty' };
  const n = cleanText(b.n, 24) || 'Hero';
  // the connection address only as a one-way hash (it is saved with the limits for 5 minutes)
  const ip = b.ip ? await sha(String(b.ip).slice(0, 64)) : '';
  if (lobby.wlim.size > 5000) lobby.wlim.forEach((v, k) => { if (!v.length || now - v[v.length - 1] > W.WIN) lobby.wlim.delete(k); });
  const wait = hit(lobby, 'id:' + b.id, W.PER_ID, now) || (ip && hit(lobby, 'ip:' + ip, W.PER_IP, now)) || hit(lobby, 'all', W.GLOBAL, now);
  if (wait) return { ok: false, why: 'wait', wait };
  const last = [...lobby.world].reverse().find((x) => x.h === b.id);
  if (last && last.m.toLowerCase() === m.toLowerCase() && now - last.at < 30 * 60 * 1000) return { ok: false, why: 'repeat' };
  take(lobby, 'id:' + b.id, now); if (ip) take(lobby, 'ip:' + ip, now); take(lobby, 'all', now);
  const c = /^(vanguard|ranger|arcanist|berserker)$/.test(b.c || '') ? b.c : '';
  const line = { id: ++lobby.wseq, h: b.id, n, l: Math.max(1, Math.min(999, Number(b.l) || 1)), c, m, at: now };
  lobby.world = lobby.world.filter((x) => now - x.at < W.KEEP_MS).concat(line).slice(-W.KEEP);
  const lim = {}; lobby.wlim.forEach((v, k) => { const keep = v.filter((t) => now - t < W.WIN); if (keep.length) lim[k] = keep; });
  await lobby.ctx.storage.put({ world: lobby.world, wseq: lobby.wseq, wlim: lim });
  return { ok: true, id: line.id, m };
}
