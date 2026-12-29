'use strict';
const http = require('http');

/* PWA: Add to Home Screen opens true full screen (no address bar).
   Icons ship as base64 text (public/icon-data.js) for text upload. */
const PWA_ICONS = require('./public/icon-data.js');
const PWA_MANIFEST = {"name": "Dare 2 Truth \u2014 Party Mela", "short_name": "Dare 2 Truth", "start_url": "/", "scope": "/", "display": "fullscreen", "display_override": ["fullscreen", "standalone"], "id": "/", "orientation": "portrait", "background_color": "#0a1030", "theme_color": "#0a1030", "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"}, {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]};
function servePwa(pathname, res) {
  if (pathname === '/manifest.webmanifest') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(PWA_MANIFEST));
  }
  const b64 = pathname === '/icon-192.png' ? PWA_ICONS.icon192 : PWA_ICONS.icon512;
  res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
  return res.end(Buffer.from(b64, 'base64'));
}
/* How to Play demo video (36s): ships as base64 text
   (public/how-video-data.js) for text upload, decoded once here.
   Served at /how-to-play.mp4 (with Range for phone seeking) and
   poster at /how-to-play.jpg. */
const HOW_VIDEO = require('./public/how-video-data.js');
const HOW_MP4 = Buffer.from(HOW_VIDEO.mp4, 'base64');
const HOW_POSTER = Buffer.from(HOW_VIDEO.poster, 'base64');
function serveHowVideo(req, pathname, res) {
  const cache = 'public, max-age=86400';
  if (pathname === '/how-to-play.jpg') {
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': cache,
      'Content-Length': HOW_POSTER.length });
    return res.end(req.method === 'HEAD' ? undefined : HOW_POSTER);
  }
  const total = HOW_MP4.length;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
  if (m && (m[1] !== '' || m[2] !== '')) {
    let start, end;
    if (m[1] === '') { start = Math.max(0, total - parseInt(m[2], 10)); end = total - 1; }
    else {
      start = parseInt(m[1], 10);
      end = m[2] === '' ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
    }
    if (start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}`, 'Accept-Ranges': 'bytes' });
      return res.end();
    }
    res.writeHead(206, { 'Content-Type': 'video/mp4', 'Cache-Control': cache,
      'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1 });
    return res.end(req.method === 'HEAD' ? undefined : HOW_MP4.subarray(start, end + 1));
  }
  res.writeHead(200, { 'Content-Type': 'video/mp4', 'Cache-Control': cache,
    'Accept-Ranges': 'bytes', 'Content-Length': total });
  return res.end(req.method === 'HEAD' ? undefined : HOW_MP4);
}
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./game-logic');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const VERSION = '1.17';
const rooms = new Map();

// Host login (central Manage Host, same pattern as Word Antakshari):
// - Super admin (Augustine): local fallback from env vars
//   HOST_USERNAME / HOST_PASSWORD / HOST_RECOVERY_CODE, never code.
// - Friend hosts: one central profile at augustinesgames.onrender.com,
//   validated via POST /api/host/validate and re-checked via
//   POST /api/host/status, carrying CENTRAL_SECRET in x-central-secret.
//   NOTE: 'dare-to-truth' must be added to the central Manage Host games
//   list before friend hosts can use this game; super admin works now.
const HOST_USERNAME = process.env.HOST_USERNAME || '';
const HOST_PASSWORD = process.env.HOST_PASSWORD || '';
const HOST_RECOVERY_CODE = process.env.HOST_RECOVERY_CODE || '';
const CENTRAL_URL = (process.env.CENTRAL_URL || 'https://augustinesgames.onrender.com').replace(/\/+$/, '');
const CENTRAL_SECRET = process.env.CENTRAL_SECRET || '';
const CENTRAL_GAME = 'dare-to-truth';
const CENTRAL_TIMEOUT_MS = Math.min(30000, Math.max(250,
  Number(process.env.CENTRAL_TIMEOUT_MS) || 8000));
const STATUS_CACHE_MS = Math.min(60000, Math.max(0,
  process.env.CENTRAL_STATUS_CACHE_MS === undefined
    ? 30000 : Number(process.env.CENTRAL_STATUS_CACHE_MS) || 0));
const MAX_PLAYERS = 500;
const AUDIENCES = ['family', 'corporate', 'kids'];

let passwordOverrideHash = null;
const authTokens = new Map();
const statusCache = new Map();

function logoutUser(username) {
  const key = String(username || '').toLowerCase();
  for (const [t, entry] of authTokens) {
    if (entry.username.toLowerCase() === key) authTokens.delete(t);
  }
}
function rememberStatus(username, active, displayName) {
  statusCache.set(String(username).toLowerCase(), {
    active: Boolean(active), displayName: displayName || '', checkedAt: Date.now(),
  });
  if (!active) logoutUser(username);
}
function freshStatus(username) {
  const entry = statusCache.get(String(username || '').toLowerCase());
  return entry && Date.now() - entry.checkedAt <= STATUS_CACHE_MS ? entry : null;
}
async function centralPost(pathname, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CENTRAL_TIMEOUT_MS);
  try {
    const res = await fetch(CENTRAL_URL + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-central-secret': CENTRAL_SECRET },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data && typeof data === 'object' ? data : {} };
  } finally { clearTimeout(timer); }
}
function centralOutcome(status, data, { isStatusCheck = false } = {}) {
  const code = String(data.code || '').toLowerCase();
  const error = String(data.error || '');
  if (/secret|setup|not_configured|unauthorized_service/.test(code) ||
      /central secret|shared secret/i.test(error)) return 'setup';
  if (data.active === false || /inactive|deactivated|disabled/.test(code) ||
      /deactivat|inactive|disabled/i.test(error)) return 'inactive';
  if (status >= 200 && status < 300 && data.ok !== false && data.valid !== false) return 'ok';
  if (status === 403) return 'inactive';
  if (isStatusCheck) {
    if (data.ok === false || data.valid === false || /not found/i.test(error)) return 'inactive';
    if (status === 401) return 'setup';
    return 'down';
  }
  if (status === 401 || data.ok === false || data.valid === false) return 'invalid';
  return 'down';
}
async function validateCentralHost(username, password) {
  if (!CENTRAL_SECRET) return { kind: 'setup' };
  let reply;
  try {
    reply = await centralPost('/api/host/validate', { username, password, game: CENTRAL_GAME });
  } catch { return { kind: 'down' }; }
  const kind = centralOutcome(reply.status, reply.data);
  const canonical = String(reply.data.username || username);
  if (kind === 'ok') {
    rememberStatus(canonical, true, reply.data.displayName);
    return { kind, username: canonical, displayName: reply.data.displayName || '' };
  }
  if (kind === 'inactive') rememberStatus(canonical, false);
  return { kind, reason: String(reply.data.reason || ''),
    error: String(reply.data.error || '') };
}
// Free Tokens: hosting one room costs 200 tokens, charged centrally per
// room created by a central (non-admin) host (register free for 5,000
// tokens; refer 3 friends for +1,000; tokens do not expire). Returns a
// block { error, reason } only when the central service replies 403
// (tokens_insufficient / inactive / not allowed; legacy trial_* reasons
// are still passed through). FAIL OPEN on a central outage,
// 5xx or missing setup: a central problem must never spoil a live event
// that has already gathered.
async function centralPlayGate(username) {
  if (!CENTRAL_SECRET) return null;
  let reply;
  try {
    reply = await centralPost('/api/host/play',
      { username, game: CENTRAL_GAME, eventId: crypto.randomUUID() });
  } catch (err) {
    console.warn('central Free Tokens check unreachable, allowing room (fail open):',
      err && err.message);
    return null;
  }
  if (reply && reply.status === 403) {
    return {
      error: (reply.data && reply.data.error) ||
        'Not enough Free Tokens to host a room (200 tokens needed). Go Pro or refer 3 friends to earn 1,000 more tokens.',
      reason: (reply.data && reply.data.reason) || undefined,
    };
  }
  if (!reply || reply.status < 200 || reply.status >= 300) {
    console.warn('central Free Tokens check replied ' + (reply && reply.status) +
      ', allowing room (fail open)');
  }
  return null;
}

async function checkCentralStatus(username, { force = false } = {}) {
  const cached = freshStatus(username);
  if (cached && !force) return { kind: cached.active ? 'ok' : 'inactive', cached: true };
  if (!CENTRAL_SECRET) {
    return cached && cached.active ? { kind: 'ok', cached: true } : { kind: 'setup' };
  }
  let reply;
  try {
    reply = await centralPost('/api/host/status', { username, game: CENTRAL_GAME });
  } catch {
    return cached && cached.active ? { kind: 'ok', cached: true, degraded: true } : { kind: 'down' };
  }
  const kind = centralOutcome(reply.status, reply.data, { isStatusCheck: true });
  if (kind === 'ok') rememberStatus(username, true, reply.data.displayName);
  if (kind === 'inactive') rememberStatus(username, false);
  if ((kind === 'down' || kind === 'setup') && cached && cached.active) {
    return { kind: 'ok', cached: true, degraded: true };
  }
  return { kind, cached: false };
}
const CENTRAL_SETUP_MSG = 'Friend host login is being set up. Please ask the super admin, or try again later.';
const CENTRAL_DOWN_MSG = 'The host login service is temporarily unavailable. Please try again in a minute.';
const CENTRAL_INACTIVE_MSG = 'Your host profile is deactivated. Please ask the super admin to activate it.';
function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
function currentUser(req) {
  const entry = authTokens.get(req.headers['x-auth-token'] || '');
  if (!entry || entry.expiry < Date.now()) return null;
  if (!entry.isAdmin) {
    const known = statusCache.get(entry.username.toLowerCase());
    if (known && known.active === false) return null;
  }
  return entry;
}

/* ---------------- Game logic (server-authoritative) ---------------- */

const id = () => crypto.randomBytes(12).toString('hex');
function roomCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}
function cleanName(v) {
  return String(v || '').trim().replace(/\s+/g, ' ').slice(0, 24);
}
// v1.8 Event Name: host-entered at configuration, shown in gold at
// the top of the lobby + game screen for host and players alike.
const DEFAULT_EVENT_NAME = 'Dare 2 Truth Night';
function cleanEventName(v) {
  return String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>&"'`]/g, '').trim().replace(/\s+/g, ' ').slice(0, 40).trim();
}
function bump(room) { room.version = (room.version || 0) + 1; }
function parseIntIn(value, min, max) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) value = Number(value.trim());
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= min && value <= max ? value : null;
}
function addPlayer(room, name, opts = {}) {
  const player = {
    id: crypto.randomBytes(6).toString('hex'),
    token: opts.computer ? null : id(),
    name,
    isHostPlayer: Boolean(opts.isHostPlayer),
    computer: Boolean(opts.computer),
    alive: !opts.waiting, left: false, waiting: Boolean(opts.waiting),
    wasComputer: Boolean(opts.computer),
    points: 0,
    outRound: 0,
    outReason: '',
    lastReply: '',
  };
  room.players.push(player);
  room.nameSet.add(name.toLowerCase());
  bump(room);
  return player;
}
function botName(room, i) {
  const base = L.BOT_NAMES[i % L.BOT_NAMES.length];
  let name = i < L.BOT_NAMES.length ? base : `${base} ${Math.floor(i / L.BOT_NAMES.length) + 1}`;
  let n = 2;
  while (room.nameSet.has(name.toLowerCase())) name = `${base} ${n++}`;
  return name;
}
function resetGame(room) {
  room.round = 0;
  room.question = null;
  room.deadline = 0;
  room.replies = new Map();
  room.results = [];
  room.outcome = null;
  room.used = new Set();
  room.pool = L.shuffled(L.QUESTIONS[room.audience].map((_, i) => i));
  room.roundsSinceFault = 0;
  for (const p of room.players) {
    p.waiting = false; // late joiners auto-in next game
    p.alive = !p.left; p.points = 0; p.outRound = 0; p.outReason = ''; p.lastReply = '';
  }
}
function drawQuestion(room) {
  if (!room.pool.length) {
    room.pool = L.shuffled(L.QUESTIONS[room.audience].map((_, i) => i));
  }
  return L.QUESTIONS[room.audience][room.pool.pop()];
}
function startQuestion(room) {
  for (const p of room.players) {
    if (p.waiting && !p.left) { p.waiting = false; p.alive = true; }
  }
  room.round += 1;
  room.question = drawQuestion(room);
  room.replies = new Map();
  room.results = [];
  room.phase = 'question';
  room.deadline = Date.now() + room.seconds * 1000;
  bump(room);
}
function botReply(room, bot, fault) {
  if (fault === 'answered') return room.question[3];
  if (fault === 'no-reply') return '';
  if (fault === 'repeated') {
    if (bot.lastReply) return bot.lastReply;
    const used = [...room.used];
    if (used.length) return used[crypto.randomInt(used.length)];
    fault = 'incomplete';
  }
  if (L.FAULT_TEXT[fault]) {
    const a = L.FAULT_TEXT[fault];
    return a[crypto.randomInt(a.length)];
  }
  for (const s of L.shuffled(L.BOT_SENTENCES)) {
    if (L.validateReply(s, room.question, room.used).ok) return s;
  }
  const starts = ['I enjoyed', 'We watched', 'She noticed', 'He carried', 'They painted', 'Mother arranged', 'Father cleaned', 'The children counted', 'Grandmother folded', 'Our neighbour watered'];
  const middles = ['the quiet garden', 'a colourful poster', 'the morning market', 'fresh flowers', 'the old library', 'a gentle river', 'the bright hall', 'small paper boats', 'the village road', 'a wooden chair'];
  const ends = ['yesterday evening', 'this morning', 'after lunch', 'near the gate', 'with great care', 'before sunset', 'during the break', 'last weekend', 'under the tree', 'beside the window'];
  for (const a of L.shuffled(starts)) for (const b of L.shuffled(middles)) for (const c of L.shuffled(ends)) {
    const s = `${a} ${b} ${c}.`;
    if (L.validateReply(s, room.question, room.used).ok) return s;
  }
  return 'We enjoyed the quiet evening together.';
}
function resolveRound(room) {
  if (room.phase !== 'question') return;
  const aliveBefore = room.players.filter(p => p.alive && !p.left && !p.waiting);
  const bots = aliveBefore.filter(p => p.computer);
  const maxFaults = bots.length <= 2 ? bots.length : Math.max(1, Math.floor(bots.length / 3));
  const faultOf = new Map();
  for (const b of L.shuffled(bots)) {
    if (faultOf.size >= maxFaults) break;
    if (Math.random() < L.faultChance(room.mode, room.round)) {
      const r = Math.random();
      faultOf.set(b.id, r < 0.30 ? 'answered' : r < 0.50 ? 'incomplete' : r < 0.65 ? 'gibberish'
        : r < 0.80 ? 'repeated' : r < 0.90 ? 'no-reply' : 'too-short');
    }
  }
  if (!faultOf.size && room.roundsSinceFault >= 3 && bots.length > 2) {
    faultOf.set(bots[crypto.randomInt(bots.length)].id, 'answered');
  }
  room.roundsSinceFault = faultOf.size ? 0 : room.roundsSinceFault + 1;

  // Earliest reply first, so a repeated reply knocks out the later sender.
  const entries = aliveBefore.map(p => {
    if (p.computer) {
      return { p, text: botReply(room, p, faultOf.get(p.id) || null),
        secondsLeft: room.seconds * (0.10 + Math.random() * 0.75) };
    }
    const r = room.replies.get(p.id);
    return { p, text: r ? r.text : '', secondsLeft: r ? r.secondsLeft : 0 };
  }).sort((a, b) => b.secondsLeft - a.secondsLeft);

  const results = [];
  const knockedNow = [];
  for (const e of entries) {
    const verdict = L.validateReply(e.text, room.question, room.used);
    const earned = L.pointsForReply(verdict.ok, e.secondsLeft, room.seconds);
    e.p.points += earned;
    if (L.normalize(e.text)) room.used.add(L.normalize(e.text));
    if (e.text) e.p.lastReply = e.text;
    if (!verdict.ok) {
      e.p.alive = false;
      e.p.outRound = room.round;
      e.p.outReason = verdict.reason;
      knockedNow.push(e.p.name);
    }
    results.push({
      id: e.p.id, name: e.p.name, computer: e.p.computer,
      isHostPlayer: e.p.isHostPlayer, text: e.text,
      ok: verdict.ok, code: verdict.code, reason: verdict.reason,
      earned, points: e.p.points,
    });
  }
  room.results = results;
  room.phase = 'results';
  const aliveNames = room.players.filter(p => p.alive && !p.left && !p.waiting).map(p => p.name);
  if (room.players.length === 1) {
    const solo = L.soloOutcome(room.mode, room.round, room.fixedCount, room.players[0].alive);
    room.outcome = solo ? { ...solo, winners: solo.winners.length ? [room.players[0].name] : [] } : null;
  } else {
    room.outcome = L.gameOutcome(room.mode, room.round, room.fixedCount, aliveNames, knockedNow);
  }
  bump(room);
}
function applyTimeout(room) {
  if (room.phase === 'question' && Date.now() >= room.deadline) resolveRound(room);
}
function maybeResolveEarly(room) {
  if (room.phase !== 'question') return;
  const aliveReal = room.players.filter(p => p.alive && !p.computer && !p.left && !p.waiting);
  if (aliveReal.length && aliveReal.every(p => room.replies.has(p.id))) resolveRound(room);
}
function ranking(room, me) {
  const sorted = L.rankPlayers(room.players);
  const entry = (p, i) => ({
    rank: i + 1, id: p.id, name: p.name, computer: p.computer, left: !!p.left, waiting: !!p.waiting,
    isHostPlayer: p.isHostPlayer, alive: p.alive, points: p.points,
    outRound: p.outRound, outReason: p.outReason, isMe: me === p,
  });
  const top = sorted.slice(0, 25).map(entry);
  let meEntry = null;
  if (me) {
    const i = sorted.indexOf(me);
    meEntry = entry(me, i);
  }
  return { top, me: meEntry, total: room.players.length };
}
function publicState(room, { hostToken, playerToken }) {
  applyTimeout(room);
  const isHost = Boolean(hostToken && hostToken === room.hostToken);
  const me = room.players.find(p => playerToken && p.token === playerToken) || null;
  return {
    version: room.version || 0,
    serverTime: Date.now(),
    code: room.code,
    title: room.title,
    eventName: room.eventName || room.title || DEFAULT_EVENT_NAME,
    phase: room.phase, // lobby | question | results | finished
    isHost,
    hostUsername: room.hostUsername || '',
    maxPlayers: room.maxPlayers,
    playerCount: room.players.length,
    aliveCount: room.players.filter(p => p.alive).length,
    settings: {
      audience: room.audience, mode: room.mode, fixedCount: room.fixedCount,
      seconds: room.seconds, computerPlayers: room.computerCount,
    },
    round: room.round,
    question: (room.phase === 'question' || room.phase === 'results') && room.question
      ? room.question[0] : null,
    deadline: room.phase === 'question' ? room.deadline : 0,
    players: room.phase === 'lobby'
      ? room.players.map(p => ({ id: p.id, name: p.name, computer: p.computer, isHostPlayer: p.isHostPlayer, left: !!p.left, waiting: !!p.waiting }))
      : undefined,
    me: me ? {
      id: me.id, name: me.name, alive: me.alive, points: me.points, left: !!me.left, waiting: !!me.waiting,
      isHostPlayer: me.isHostPlayer,
      replied: room.replies.has(me.id),
      outReason: me.outReason, outRound: me.outRound,
    } : null,
    results: room.phase === 'results' || room.phase === 'finished' ? room.results : undefined,
    outcome: room.outcome || undefined,
    ranking: room.phase !== 'lobby' ? ranking(room, me) : undefined,
  };
}
function hostStillActive(room) {
  if (!room.hostUsername) return true;
  if (HOST_USERNAME && room.hostUsername.toLowerCase() === HOST_USERNAME.toLowerCase()) return true;
  const known = statusCache.get(room.hostUsername.toLowerCase());
  return !(known && known.active === false);
}

function sendJson(req, res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 100000) req.destroy(); });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('Bad JSON')); }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  const hostToken = req.headers['x-host-token'] || '';
  const playerToken = req.headers['x-player-token'] || '';

  if (req.method === 'POST' && url.pathname === '/api/login') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) {
      return sendJson(req, res, 400, { error: 'Please enter your user ID and password.' });
    }
    const isAdminLogin = Boolean(HOST_USERNAME) &&
      safeEqual(username.toLowerCase(), HOST_USERNAME.toLowerCase());
    let user;
    if (isAdminLogin) {
      if (!HOST_PASSWORD) return sendJson(req, res, 503, { error: 'Host login is not configured on the server yet.' });
      const ok = passwordOverrideHash
        ? safeEqual(crypto.createHash('sha256').update(password).digest('hex'), passwordOverrideHash)
        : safeEqual(password, HOST_PASSWORD);
      if (!ok) return sendJson(req, res, 401, { error: 'Incorrect user ID or password.' });
      user = { username: HOST_USERNAME, displayName: '', isAdmin: true };
    } else {
      const result = await validateCentralHost(username, password);
      if (result.kind === 'setup') return sendJson(req, res, 503, { error: CENTRAL_SETUP_MSG, code: 'setup_pending' });
      if (result.kind === 'down') return sendJson(req, res, 503, { error: CENTRAL_DOWN_MSG, code: 'central_unavailable', retry: true });
      if (result.kind === 'inactive') return sendJson(req, res, 403, { error: (String(result.reason || '') === 'tokens_insufficient' || String(result.reason || '').startsWith('trial_')) && result.error
            ? result.error : CENTRAL_INACTIVE_MSG,
          code: 'deactivated', reason: result.reason || undefined });
      if (result.kind !== 'ok') return sendJson(req, res, 401, { error: 'Incorrect user ID or password.' });
      user = { username: result.username, displayName: result.displayName || '', isAdmin: false };
    }
    const authToken = id();
    authTokens.set(authToken, { ...user, expiry: Date.now() + 12 * 60 * 60 * 1000 });
    return sendJson(req, res, 200, { authToken, ...user });
  }

  // Party Mela master-login SSO: the main page (already logged in) mints a
  // one-time code and passes it to this game in its frame; exchange it
  // centrally for the same local host token a central /api/login issues.
  if (req.method === 'POST' && url.pathname === '/api/sso-login') {
    const body = await readBody(req);
    const code = String((body && body.code) || '').trim();
    if (!code) return sendJson(req, res, 400,
      { error: 'Missing sign-in code. Please open the game again from Party Mela.' });
    if (!CENTRAL_SECRET) return sendJson(req, res, 503,
      { error: CENTRAL_SETUP_MSG, code: 'setup_pending' });
    let reply;
    try {
      reply = await centralPost('/api/host/sso-exchange', { code, game: CENTRAL_GAME });
    } catch {
      return sendJson(req, res, 503,
        { error: CENTRAL_DOWN_MSG, code: 'central_unavailable', retry: true });
    }
    const data = reply.data || {};
    if (reply.status !== 200 || data.ok === false || !data.username || data.active === false) {
      if (data.username && data.active === false) rememberStatus(String(data.username), false);
      if (reply.status >= 500) return sendJson(req, res, 503,
        { error: CENTRAL_DOWN_MSG, code: 'central_unavailable', retry: true });
      const status = (reply.status === 401 || reply.status === 403) ? reply.status
        : (data.active === false ? 403 : 401);
      return sendJson(req, res, status, {
        error: String(data.error || '') ||
          (status === 403 ? CENTRAL_INACTIVE_MSG
            : 'This sign-in code has expired. Please open the game again from Party Mela.'),
        code: status === 403 ? 'deactivated' : 'sso_invalid',
        reason: String(data.reason || '') || undefined,
      });
    }
    const user = { username: String(data.username),
      displayName: String(data.displayName || ''), isAdmin: false, central: true };
    rememberStatus(user.username, true, user.displayName);
    const authToken = id();
    authTokens.set(authToken, { ...user, expiry: Date.now() + 12 * 60 * 60 * 1000 });
    return sendJson(req, res, 200, { authToken, ...user,
      ...(data.tokens ? { tokens: data.tokens } : {}),
      ...(data.plan ? { plan: data.plan } : {}) });
  }

  if (req.method === 'GET' && url.pathname === '/api/me') {
    const user = currentUser(req);
    if (!user) return sendJson(req, res, 401, { error: 'Please log in first.' });
    if (!user.isAdmin) {
      const result = await checkCentralStatus(user.username);
      if (result.kind === 'inactive') {
        return sendJson(req, res, 401, { error: CENTRAL_INACTIVE_MSG, code: 'deactivated' });
      }
      return sendJson(req, res, 200, {
        username: user.username, displayName: user.displayName || '',
        isAdmin: false, centralStatus: result.kind === 'ok' ? 'active' : 'unknown',
      });
    }
    return sendJson(req, res, 200, { username: user.username, displayName: '', isAdmin: true });
  }

  if (url.pathname === '/api/users' || url.pathname.startsWith('/api/users/')) {
    return sendJson(req, res, 410, {
      error: 'Friend host profiles are now managed centrally at augustinesgames.onrender.com.',
      code: 'managed_centrally',
    });
  }

  if (req.method === 'POST' && url.pathname === '/api/forgot-password') {
    const body = await readBody(req);
    if (!HOST_RECOVERY_CODE) {
      return sendJson(req, res, 503, { error: 'Password reset is not set up yet. The password can be changed in the hosting settings.' });
    }
    if (!safeEqual(String(body.username || '').toLowerCase(), HOST_USERNAME.toLowerCase()) ||
        !safeEqual(body.recoveryCode || '', HOST_RECOVERY_CODE)) {
      return sendJson(req, res, 401, { error: 'Incorrect user ID or recovery code.' });
    }
    const newPassword = String(body.newPassword || '');
    if (newPassword.length < 6) return sendJson(req, res, 400, { error: 'New password must be at least 6 characters.' });
    passwordOverrideHash = crypto.createHash('sha256').update(newPassword).digest('hex');
    authTokens.clear();
    return sendJson(req, res, 200, { ok: true, message: 'Password updated. Please log in with your new password.' });
  }

  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const hostUser = currentUser(req);
    if (!hostUser) return sendJson(req, res, 401, { error: 'Please log in first to host a game.' });
    const body = await readBody(req);
    const maxPlayers = body.maxPlayers === undefined ? MAX_PLAYERS
      : parseIntIn(body.maxPlayers, 1, MAX_PLAYERS);
    if (maxPlayers === null) {
      return sendJson(req, res, 400, { error: 'Please enter number of players between 1 and 500.' });
    }
    const audience = AUDIENCES.includes(body.audience) ? body.audience : null;
    if (!audience) return sendJson(req, res, 400, { error: 'Please select Family, Corporate or Kids.' });
    const mode = body.mode === 'knockout' ? 'knockout' : body.mode === 'fixed' ? 'fixed' : null;
    if (!mode) return sendJson(req, res, 400, { error: 'Please select Fixed Questions or Till Full Knock Out.' });
    const fixedCount = mode === 'fixed' ? parseIntIn(body.fixedCount, 1, 100) : 0;
    if (mode === 'fixed' && fixedCount === null) {
      return sendJson(req, res, 400, { error: 'Please enter number of questions between 1 and 100.' });
    }
    const seconds = parseIntIn(body.seconds, 5, 120);
    if (seconds === null) {
      return sendJson(req, res, 400, { error: 'Please enter seconds per question between 5 and 120.' });
    }
    const computerOn = Boolean(body.computerPlayers);
    const computerCount = computerOn ? parseIntIn(body.computerCount, 1, MAX_PLAYERS - 1) : 0;
    if (computerOn && computerCount === null) {
      return sendJson(req, res, 400, { error: 'Please enter number of computer players between 1 and 499.' });
    }
    if (body.hostPlays && !cleanName(body.hostName)) {
      return sendJson(req, res, 400, { error: 'Please enter your name if the host is also playing.' });
    }
    const reserved = computerCount + (body.hostPlays ? 1 : 0);
    if (reserved > maxPlayers) {
      return sendJson(req, res, 400, {
        error: `Computer players${body.hostPlays ? ' plus you' : ''} (${reserved}) are more than the number of players (${maxPlayers}). Please increase number of players or reduce computer players.`,
      });
    }
    if (!hostUser.isAdmin) {
      const result = await checkCentralStatus(hostUser.username, { force: true });
      if (result.kind === 'inactive') return sendJson(req, res, 403, { error: CENTRAL_INACTIVE_MSG, code: 'deactivated' });
      if (result.kind === 'setup') return sendJson(req, res, 503, { error: CENTRAL_SETUP_MSG, code: 'setup_pending' });
      if (result.kind !== 'ok') return sendJson(req, res, 503, { error: CENTRAL_DOWN_MSG, code: 'central_unavailable', retry: true });
    }
    const eventName = cleanEventName(body.eventName !== undefined ? body.eventName : body.title)
      || DEFAULT_EVENT_NAME;
    const room = {
      code: roomCode(),
      hostToken: id(),
      eventName,
      title: eventName,
      maxPlayers, audience, mode, fixedCount, seconds, computerCount,
      version: 0,
      nameSet: new Set(),
      phase: 'lobby',
      players: [],
      round: 0,
      question: null,
      deadline: 0,
      replies: new Map(),
      results: [],
      outcome: null,
      used: new Set(),
      pool: [],
      roundsSinceFault: 0,
      createdAt: Date.now(),
      hostUsername: hostUser.username,
      hostName: cleanName(body.hostName) || cleanName(hostUser.displayName) || cleanName(hostUser.username) || 'Host', hostLeft: false,
    };
    if (!hostUser.isAdmin) {
      const playBlock = await centralPlayGate(hostUser.username);
      if (playBlock) return sendJson(req, res, 403,
        { error: playBlock.error, reason: playBlock.reason });
    }
    rooms.set(room.code, room);
    let hostPlayer = null;
    if (body.hostPlays) hostPlayer = addPlayer(room, cleanName(body.hostName), { isHostPlayer: true });
    for (let i = 0; i < computerCount; i++) {
      addPlayer(room, botName(room, i), { computer: true });
    }
    resetGame(room);
    room.phase = 'lobby';
    bump(room);
    return sendJson(req, res, 201, {
      code: room.code,
      hostToken: room.hostToken,
      playerToken: hostPlayer ? hostPlayer.token : null,
      playerId: hostPlayer ? hostPlayer.id : null,
      eventName: room.eventName,
      maxPlayers: room.maxPlayers,
    });
  }

  if (parts[0] !== 'api' || parts[1] !== 'rooms' || !parts[2]) {
    return sendJson(req, res, 404, { error: 'Not found.' });
  }
  const room = rooms.get(parts[2].toUpperCase());
  if (!room) return sendJson(req, res, 404, { error: 'Game code not found. Please check the code and try again.' });
  const action = parts[3] || '';
  const isHost = Boolean(hostToken && hostToken === room.hostToken);
  const me = room.players.find(p => playerToken && p.token === playerToken) || null;
  const hostOk = isHost && hostStillActive(room);

  if (req.method === 'GET' && action === 'state') {
    applyTimeout(room);
    const since = Number(url.searchParams.get('v'));
    if (Number.isFinite(since) && url.searchParams.has('v') && since === (room.version || 0)) {
      return sendJson(req, res, 200, { unchanged: true, version: room.version || 0, serverTime: Date.now() });
    }
    return sendJson(req, res, 200, publicState(room, { hostToken, playerToken }));
  }

  if (req.method === 'POST' && action === 'join') {
    // v1.17 Join with Game Code (name + code, no login): join-back
    // same name resumes points/alive; mid-game new name watches the
    // current question and plays from the next; full/finished waits.
    const body = await readBody(req);
    const name = cleanName(body.name);
    if (!name) return sendJson(req, res, 400, { error: 'Please enter your name.' });
    applyTimeout(room);
    const existing = room.players.find(p => !p.wasComputer &&
      p.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.token = id(); existing.left = false;
      if (existing.isHostPlayer) room.hostLeft = false;
      bump(room);
      return sendJson(req, res, 200, { code: room.code, playerToken: existing.token,
        playerId: existing.id, hostToken: existing.isHostPlayer ? room.hostToken : null,
        phase: room.phase, rejoined: true, waiting: Boolean(existing.waiting),
        message: 'Welcome back, ' + existing.name + '! Your seat and score are restored.' });
    }
    if (room.hostLeft && room.hostName &&
        room.hostName.toLowerCase() === name.toLowerCase()) {
      room.hostLeft = false;
      const hp = addPlayer(room, name, { isHostPlayer: true, waiting: room.phase !== 'lobby' });
      return sendJson(req, res, 200, { code: room.code, playerToken: hp.token,
        playerId: hp.id, hostToken: room.hostToken, phase: room.phase,
        rejoined: true, waiting: hp.waiting,
        message: 'Welcome back, host! You can watch this game and start the next one.' });
    }
    const active = room.players.filter(p => !p.waiting).length;
    if (room.phase === 'lobby' && active >= room.maxPlayers) {
      return sendJson(req, res, 409, { error: `This game is full (${room.maxPlayers} players). Please ask the host.` });
    }
    const waiting = room.phase !== 'lobby' || active >= room.maxPlayers;
    const player = addPlayer(room, name, { waiting });
    return sendJson(req, res, 201, { code: room.code, playerToken: player.token,
      playerId: player.id, phase: room.phase, waiting,
      message: waiting
        ? 'You joined in between — watch this question, you play from the next one!'
        : 'Welcome, ' + name + '!' });
  }

  if (req.method === 'POST' && action === 'remove') {
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can remove a player.' });
    const body = await readBody(req);
    if (room.phase !== 'lobby') return sendJson(req, res, 409, { error: 'Players can only be removed before the game starts.' });
    const removed = room.players.find(p => p.id === body.playerId && !p.isHostPlayer && !p.computer);
    room.players = room.players.filter(p => p !== removed);
    if (removed) { room.nameSet.delete(removed.name.toLowerCase()); bump(room); }
    return sendJson(req, res, 200, { ok: true });
  }

  if (req.method === 'POST' && action === 'start') {
    await readBody(req).catch(() => ({}));
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can start the game.' });
    if (room.phase !== 'lobby') return sendJson(req, res, 409, { error: 'The game has already started.' });
    if (room.players.length < 1) {
      return sendJson(req, res, 409, { error: 'At least 1 player is needed. Wait for players to join by QR code, tick "host also plays", or switch Computer Players ON.' });
    }
    resetGame(room);
    startQuestion(room);
    return sendJson(req, res, 200, { ok: true });
  }

  if (req.method === 'POST' && action === 'reply') {
    const body = await readBody(req);
    applyTimeout(room);
    if (!me) return sendJson(req, res, 403, { error: 'Player not recognised.' });
    if (room.phase !== 'question') return sendJson(req, res, 409, { error: 'No question is open right now.' });
    if (me.waiting) return sendJson(req, res, 409, { error: 'You are watching this question — you play from the next one!' });
    if (!me.alive) return sendJson(req, res, 409, { error: 'You are knocked out — watch who survives.' });
    if (room.replies.has(me.id)) return sendJson(req, res, 409, { error: 'Your reply is already sent for this question.' });
    const text = String(body.text || '').trim().slice(0, 300);
    if (!text) return sendJson(req, res, 400, { error: 'Please type your reply first.' });
    const secondsLeft = Math.max(0, (room.deadline - Date.now()) / 1000);
    room.replies.set(me.id, { text, secondsLeft, at: Date.now() });
    bump(room);
    maybeResolveEarly(room);
    return sendJson(req, res, 200, { ok: true, phase: room.phase });
  }

  if (req.method === 'POST' && action === 'next') {
    await readBody(req).catch(() => ({}));
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can move to the next question.' });
    applyTimeout(room);
    if (room.phase !== 'results') return sendJson(req, res, 409, { error: 'The question is still running.' });
    if (room.outcome) {
      room.phase = 'finished';
      bump(room);
    } else {
      startQuestion(room);
    }
    return sendJson(req, res, 200, { ok: true, phase: room.phase });
  }

  if (req.method === 'POST' && action === 'end') {
    await readBody(req).catch(() => ({}));
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can end the game.' });
    if (room.phase === 'lobby') return sendJson(req, res, 409, { error: 'No game is in progress.' });
    if (room.phase === 'finished') return sendJson(req, res, 200, { ok: true, phase: room.phase });
    // Unfinished current question is ignored: no points, no knockouts.
    room.outcome = room.phase === 'results' && room.outcome
      ? room.outcome : L.endGameOutcome(room.players);
    room.phase = 'finished';
    bump(room);
    return sendJson(req, res, 200, { ok: true, phase: room.phase });
  }

  if (req.method === 'POST' && action === 'restart') {
    await readBody(req).catch(() => ({}));
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can start a fresh game.' });
    if (room.players.length < 1) {
      resetGame(room);
      room.phase = 'lobby';
      bump(room);
    } else {
      resetGame(room);
      startQuestion(room);
    }
    return sendJson(req, res, 200, { ok: true, phase: room.phase });
  }

  // Join Room back icon sends {cancel:true}. Plain quit (v1.17,
  // player or host): seat/points held, round never waits for them;
  // join back with same name + game code.
  if (req.method === 'POST' && action === 'quit') {
    const body = await readBody(req).catch(() => ({}));
    if (body && body.cancel) {
      if (!isHost) return sendJson(req, res, 403, { error: 'Only the host can close this room.' });
      rooms.delete(room.code);
      return sendJson(req, res, 200, { ok: true, closed: true });
    }
    if (!me && !isHost) return sendJson(req, res, 403, { error: 'You are not in this game.' });
    if (isHost) room.hostLeft = true;
    if (me && room.phase === 'lobby' && !me.isHostPlayer) {
      room.players = room.players.filter(p => p !== me);
      room.nameSet.delete(me.name.toLowerCase());
    } else if (me) {
      me.left = true; me.token = null;
    }
    bump(room);
    maybeResolveEarly(room);
    return sendJson(req, res, 200, { ok: true, code: room.code,
      message: 'You quit the game. Join back any time with game code ' + room.code + '.' });
  }

  if (req.method === 'POST' && action === 'back-to-lobby') {
    await readBody(req).catch(() => ({}));
    if (!hostOk) return sendJson(req, res, 403, { error: 'Only the host can do that.' });
    resetGame(room);
    room.phase = 'lobby';
    bump(room);
    return sendJson(req, res, 200, { ok: true });
  }

  return sendJson(req, res, 404, { error: 'Not found.' });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/health') return sendJson(req, res, 200, {
      ok: true, game: 'Dare 2 Truth', version: VERSION,
      centralHostConfigured: Boolean(CENTRAL_SECRET),
    });
    if (url.pathname === '/manifest.webmanifest' || url.pathname === '/icon-192.png' || url.pathname === '/icon-512.png')
      return servePwa(url.pathname, res);
    if (url.pathname === '/how-to-play.mp4' || url.pathname === '/how-to-play.jpg')
      return serveHowVideo(req, url.pathname, res);
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.join(PUBLIC, path.normalize(file));
    if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(full).pipe(res);
  } catch (err) {
    sendJson(req, res, 500, { error: 'Something went wrong. Please try again.' });
  }
});

setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms) if (room.createdAt < cutoff) rooms.delete(code);
}, 30 * 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log(`Dare 2 Truth listening on http://localhost:${PORT}`));
}
module.exports = { server, __test: { rooms, resolveRound, startQuestion, resetGame, cleanEventName, DEFAULT_EVENT_NAME } };
