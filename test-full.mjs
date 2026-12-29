// Dare 2 Truth full multiplayer tests: real server over HTTP with a
// mocked central Manage Host. Run: node test-full.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('./game-logic.js');

let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL:', name); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- mock central Manage Host ---
let centralMode = 'ok';
const central = http.createServer((req, res) => {
  let data = '';
  req.on('data', c => { data += c; });
  req.on('end', () => {
    const body = JSON.parse(data || '{}');
    if (req.url === '/api/host/sso-exchange') {
      if (req.headers['x-central-secret'] !== 'test-central-secret' || body.game !== 'dare-to-truth') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: 'bad exchange' }));
      }
      if (body.code === 'good-code') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: true, username: 'ssofriend', displayName: 'SSO Friend',
          active: true, plan: 'free', tokens: { balance: 4800 } }));
      }
      if (body.code === 'inactive-code') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, active: false, reason: 'deactivated',
          error: 'Your host profile is deactivated.' }));
      }
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, reason: 'expired',
        error: 'This sign-in code has expired.' }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.headers['x-central-secret'] !== 'test-central-secret') {
      res.writeHead(401); return res.end(JSON.stringify({ ok: false, code: 'bad_secret' }));
    }
    if (body.game !== 'dare-to-truth') return res.end(JSON.stringify({ ok: false, error: 'unknown game' }));
    if (body.username === 'inactivefriend') return res.end(JSON.stringify({ ok: false, active: false, code: 'deactivated' }));
    if (req.url === '/api/host/validate' && body.password !== 'goodpass') {
      return res.end(JSON.stringify({ ok: false, valid: false }));
    }
    res.end(JSON.stringify({ ok: true, active: true, username: body.username, displayName: 'Friend Host' }));
  });
});
await new Promise(r => central.listen(0, '127.0.0.1', r));
const centralPort = central.address().port;

const PORT = 18741;
const child = spawn('node', ['server.js'], {
  cwd: new URL('.', import.meta.url).pathname,
  env: {
    ...process.env, PORT: String(PORT),
    HOST_USERNAME: 'augustine', HOST_PASSWORD: 'adminpass', HOST_RECOVERY_CODE: 'recover1',
    CENTRAL_URL: `http://127.0.0.1:${centralPort}`, CENTRAL_SECRET: 'test-central-secret',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
child.stdout.on('data', d => { serverLog += d; });
child.stderr.on('data', d => { serverLog += d; });
const base = `http://127.0.0.1:${PORT}`;
async function req(path, { method = 'GET', body, auth, host, player } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers['x-auth-token'] = auth;
  if (host) headers['x-host-token'] = host;
  if (player) headers['x-player-token'] = player;
  const res = await fetch(base + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
try {
  for (let i = 0; i < 50; i++) {
    try { const h = await req('/health'); if (h.status === 200) break; } catch { /* wait */ }
    await sleep(100);
  }
  const health = await req('/health');
  t('health ok + version', health.status === 200 && health.data.version === '1.19' && health.data.centralHostConfigured === true);
  const home = await req('/');
  t('home stamp', typeof home.data === 'string' && home.data.includes('Dare 2 Truth') && home.data.includes('Version 1.19') && home.data.includes('Party Mela') && home.data.includes('Christina Augustine Presents') && !home.data.includes("Christina Augustine's Games") && !home.data.includes('Version 1.12') && !home.data.includes('Version 1.9') && !home.data.includes('Version 1.8') && !home.data.includes('Version 1.7') && !home.data.includes('Version 1.6 ·'));
  /* How to Play demo video (v1.7): video + brief points replace long text. */
  t('home How to Play video tag', home.data.includes('<video class="how-video" controls playsinline preload="none" poster="/how-to-play.jpg" src="/how-to-play.mp4">'));
  t('home How to Play brief points', home.data.includes('Scan the QR code') && home.data.includes('tricky question') && home.data.includes('Knocked out') && home.data.includes('Points for safe replies') && home.data.includes('Last player standing wins'));
  t('home long How to Play text gone', !home.data.includes('favourite colour is blue') && !home.data.includes('gibberish text, or an incomplete sentence'));
  const howMp4 = await fetch(base + '/how-to-play.mp4');
  const howBytes = Buffer.from(await howMp4.arrayBuffer());
  t('how-to-play.mp4 200 video/mp4 ranges+cache', howMp4.status === 200 && howMp4.headers.get('content-type') === 'video/mp4' && howMp4.headers.get('accept-ranges') === 'bytes' && (howMp4.headers.get('cache-control') || '').includes('max-age=86400') && howBytes.length > 1000000 && howBytes.subarray(4, 8).toString() === 'ftyp');
  const howRange = await fetch(base + '/how-to-play.mp4', { headers: { Range: 'bytes=0-99' } });
  t('how-to-play.mp4 Range 206', howRange.status === 206 && howRange.headers.get('content-range') === `bytes 0-99/${howBytes.length}` && Buffer.from(await howRange.arrayBuffer()).length === 100);
  const howPoster = await fetch(base + '/how-to-play.jpg');
  const posterBytes = Buffer.from(await howPoster.arrayBuffer());
  t('how-to-play.jpg poster jpeg', howPoster.status === 200 && howPoster.headers.get('content-type') === 'image/jpeg' && posterBytes[0] === 0xff && posterBytes[1] === 0xd8);
  t('screen1 login only markers', home.data.includes('id="loginCard"') && home.data.includes('🎟 Join with Game Code') && home.data.includes('id="configView" hidden'));
  const appJsFlow = await req('/app.js');
  t('host flow screens in app.js', typeof appJsFlow.data === 'string' && appJsFlow.data.includes('✅ Super Admin logged in') && appJsFlow.data.includes('Screen 3 = Join QR code') && appJsFlow.data.includes('Join game — No login needed'));
  t('v1.10 relaxed config / compact join markers + How to Play overlay', home.data.includes('data-compact-config="1"') && home.data.includes('id="howBtn"') && appJsFlow.data.includes('data-compact-join="1"'));
  t('home computer toggle + host setup', home.data.includes('computerToggle') && home.data.includes('Till Full Knock Out'));
  /* Event Name (v1.8): config field near top, banner atop game view. */
  t('v1.8 event name field exact label + maxlength 40 + placeholder',
    home.data.includes('Event Name (blank = Dare 2 Truth Night)') &&
    home.data.includes('id="eventNameInput" maxlength="40" placeholder="Dare 2 Truth Night"') &&
    home.data.indexOf('eventNameInput') < home.data.indexOf('audienceChips'));
  t('v1.8 event banner element above status bar',
    home.data.includes('<div id="eventBanner" class="event-banner" hidden></div>') &&
    home.data.indexOf('eventBanner') < home.data.indexOf('statusBar'));
  const styles = await req('/styles.css');
  t('v1.10 relaxed config distributes space, no pooled blank gap',
    styles.data.includes('v1.10 relaxed one-page Configuration') &&
    styles.data.includes('justify-content:space-between'));
  t('v1.8 event banner style dark navy thick gold bold gold',
    styles.data.includes('.event-banner{') && styles.data.includes('border:3px solid #f5c542') &&
    styles.data.includes('color:#ffd54f') && styles.data.includes('#071633'));
  const appJs = await req('/app.js');
  t('join landing text in client', appJs.data.includes('Join game — No login needed') && appJs.data.includes('Host? Log in'));
  t('v1.8 client sends eventName + renders banner from state',
    appJs.data.includes("eventName: $('eventNameInput').value.trim()") &&
    appJs.data.includes("banner.textContent = state.eventName || state.title || 'Dare 2 Truth Night'"));
  t('new join link wins over saved room', appJs.data.includes("session.code !== joinCode"));
  t('v1.19 Configuration resume (view only, Resume Game, close-room separate)', appJs.data.includes('configResumeBtn') && appJs.data.includes('openConfigurationFromGame') && appJs.data.includes('pmConfigBtn') && appJs.data.includes('Close this room to change settings'));
  const fsJs = (await req('/fullscreen.js')).data;
  t('v1.12 fullscreen first-tap anywhere + gold icon + hint pill', home.data.includes('<script src="/fullscreen.js"></script>') && fsJs.includes('fullscreenBtn') && fsJs.includes('⛶') && fsJs.includes('manualExit') && fsJs.includes('#loginBtn,#createBtn,#startBtn,#joinBtn') && fsJs.includes("'pointerdown'") && fsJs.includes("'touchstart'") && fsJs.includes('capture: true') && fsJs.includes("navigationUI: 'hide'") && fsJs.includes('Tap anywhere for full screen') && fsJs.includes('pointer-events:none'));
  t('v1.12 fullscreenchange is not manual exit; return clears it', fsJs.includes("addEventListener('fullscreenchange', syncFs)") && fsJs.includes('pageshow') && fsJs.includes('visibilitychange') && fsJs.includes("'focus'") && !appJs.data.includes('manualExit'));
  const manifest = await req('/manifest.webmanifest');
  t('v1.12 manifest fullscreen/navy/icons/start_url', manifest.data.display === 'fullscreen' && manifest.data.start_url === '/' && manifest.data.theme_color === '#0a1030' && manifest.data.icons.length === 2);
  const swJs = (await req('/sw.js')).data;
  t('v1.12 sw network-first, no api/health cache, registered', swJs.includes('dare-2-truth-v1.19') && swJs.includes("url.pathname.indexOf('/api/') === 0") && swJs.includes("url.pathname === '/health'") && fsJs.includes("serviceWorker.register('/sw.js'"));
  t('v1.12 icons served', (await fetch(base + '/icon-192.png')).status === 200 && (await fetch(base + '/icon-512.png')).status === 200);
  t('v1.11 suite gear/back/no-save-password (fullscreen-return in fullscreen.js)', home.data.includes('id="gear-loading"') && home.data.includes('gear-title">Dare 2 Truth') && appJs.data.includes('id="joinBackBtn"') && appJs.data.includes('Back to Configuration') && fsJs.includes('pageshow') && fsJs.includes('visibilitychange') && home.data.includes('name="host_ref_a"') && !home.data.includes('autocomplete="current-password"'));
  t('v1.6 Play Other Games: login+config same-tab, in-game new-tab (home)', (home.data.match(/other-games-link" href="https:\/\/augustinesgames\.onrender\.com\/\?gear=1">🏠 Play Other Games/g) || []).length === 2 && home.data.includes('other-games-link" href="https://augustinesgames.onrender.com/?gear=1" target="_blank" rel="noopener">🏠 Play Other Games'));
  t('v1.6 Play Other Games: lobby same-tab + hidden in lobby in-game slot', appJs.data.includes('other-games-link" href="https://augustinesgames.onrender.com/?gear=1">🏠 Play Other Games') && appJs.data.includes("og.hidden = state.phase === 'lobby'"));

  // --- auth: super admin + central friend ---
  t('admin wrong password 401', (await req('/api/login', { method: 'POST', body: { username: 'augustine', password: 'nope' } })).status === 401);
  const admin = await req('/api/login', { method: 'POST', body: { username: 'augustine', password: 'adminpass' } });
  t('admin login', admin.status === 200 && admin.data.isAdmin === true);
  const auth = admin.data.authToken;
  const friend = await req('/api/login', { method: 'POST', body: { username: 'friend1', password: 'goodpass' } });
  t('central friend login', friend.status === 200 && friend.data.isAdmin === false);
  t('central inactive blocked', (await req('/api/login', { method: 'POST', body: { username: 'inactivefriend', password: 'goodpass' } })).status === 403);
  /* Party Mela master-login SSO (v1.16) via mocked central exchange */
  const sso = await req('/api/sso-login', { method: 'POST', body: { code: 'good-code' } });
  t('sso-login exchanges code for local token', sso.status === 200 && !!sso.data.authToken &&
    sso.data.username === 'ssofriend' && sso.data.isAdmin === false && sso.data.central === true &&
    sso.data.tokens && sso.data.tokens.balance === 4800);
  t('sso token works on /api/me', (await req('/api/me', { auth: sso.data.authToken })).status === 200);
  const ssoBad = await req('/api/sso-login', { method: 'POST', body: { code: 'stale-code' } });
  t('sso-login expired code passes central 401 + error', ssoBad.status === 401 &&
    /expired/.test(ssoBad.data.error || ''));
  const ssoInact = await req('/api/sso-login', { method: 'POST', body: { code: 'inactive-code' } });
  t('sso-login deactivated passes central 403', ssoInact.status === 403);
  t('sso-login missing code 400', (await req('/api/sso-login', { method: 'POST', body: {} })).status === 400);
  t('create without login 401', (await req('/api/rooms', { method: 'POST', body: {} })).status === 401);
  t('maxPlayers 501 rejected', (await req('/api/rooms', { method: 'POST', auth, body: { maxPlayers: 501, audience: 'family', mode: 'fixed', fixedCount: 2, seconds: 20 } })).status === 400);
  t('seconds typed validation', (await req('/api/rooms', { method: 'POST', auth, body: { audience: 'family', mode: 'fixed', fixedCount: 2, seconds: 3 } })).status === 400);

  const safeFor = (qText, used) => {
    const q = Object.values(L.QUESTIONS).flat().find(x => x[0] === qText);
    return L.BOT_SENTENCES.find(s => L.validateReply(s, q, used).ok);
  };
  const sampleAnswer = qText => Object.values(L.QUESTIONS).flat().find(x => x[0] === qText)[3];

  // --- fixed mode, host + computer + real QR players ---
  const room1 = await req('/api/rooms', { method: 'POST', auth, body: {
    eventName: 'Family Night', maxPlayers: 500, audience: 'family', mode: 'fixed',
    fixedCount: 2, seconds: 30, computerPlayers: true, computerCount: 2,
    hostPlays: true, hostName: 'Augustine',
  } });
  t('room created', room1.status === 201 && room1.data.code.length === 6);
  t('v1.8 create response carries eventName', room1.data.eventName === 'Family Night');
  const c1 = room1.data.code, h1 = room1.data.hostToken, hostPlayer = room1.data.playerToken;
  const j1 = await req(`/api/rooms/${c1}/join`, { method: 'POST', body: { name: 'Priya' } });
  const j2 = await req(`/api/rooms/${c1}/join`, { method: 'POST', body: { name: 'Raj' } });
  t('players join by code', j1.status === 201 && j2.status === 201);
  const dupPriya = await req(`/api/rooms/${c1}/join`, { method: 'POST', body: { name: 'priya' } });
  t('v1.17 same name+code joins back', dupPriya.data.rejoined === true); j1.data.playerToken = dupPriya.data.playerToken;
  let st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('lobby count host+2computer+2real=5', st.playerCount === 5 && st.phase === 'lobby');
  t('v1.8 host state eventName (+title alias)', st.eventName === 'Family Night' && st.title === 'Family Night');
  const stPriya = (await req(`/api/rooms/${c1}/state`, { player: j1.data.playerToken })).data;
  t('v1.8 player state eventName', stPriya.eventName === 'Family Night' && stPriya.isHost === false);
  t('non-host cannot start', (await req(`/api/rooms/${c1}/start`, { method: 'POST', body: {}, player: j1.data.playerToken })).status === 403);
  t('host starts', (await req(`/api/rooms/${c1}/start`, { method: 'POST', body: {}, host: h1 })).status === 200);
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('question open', st.phase === 'question' && !!st.question && st.round === 1);
  t('v1.8 eventName still in state during game', st.eventName === 'Family Night');
  const used = new Set();
  const sHost = safeFor(st.question, used); used.add(L.normalize(sHost));
  const sPriya = safeFor(st.question, used); used.add(L.normalize(sPriya));
  await req(`/api/rooms/${c1}/reply`, { method: 'POST', body: { text: sHost }, player: hostPlayer });
  await req(`/api/rooms/${c1}/reply`, { method: 'POST', body: { text: sPriya }, player: j1.data.playerToken });
  // Raj answers the question directly -> knocked out, round resolves early
  await req(`/api/rooms/${c1}/reply`, { method: 'POST', body: { text: sampleAnswer(st.question) }, player: j2.data.playerToken });
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('round resolved when all real replied', st.phase === 'results');
  const raj = st.results.find(r => r.name === 'Raj');
  t('direct answer knocked out 0 pts', raj && !raj.ok && raj.code === 'answered' && raj.earned === 0);
  const aug = st.results.find(r => r.name === 'Augustine');
  t('safe reply points 100-150', aug && aug.ok && aug.earned >= 100 && aug.earned <= 150);
  t('ranking present', st.ranking && st.ranking.total === 5);
  await req(`/api/rooms/${c1}/next`, { method: 'POST', body: {}, host: h1 });
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('question 2 open, different question pool', st.phase === 'question' && st.round === 2);
  const aliveReal = [[hostPlayer, 'Augustine'], [j1.data.playerToken, 'Priya']];
  for (const [tok] of aliveReal) {
    const s = safeFor(st.question, used); used.add(L.normalize(s));
    await req(`/api/rooms/${c1}/reply`, { method: 'POST', body: { text: s }, player: tok });
  }
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('fixed outcome survivors', st.phase === 'results' && st.outcome && st.outcome.kind !== 'host-ended');
  await req(`/api/rooms/${c1}/next`, { method: 'POST', body: {}, host: h1 });
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('finished with winners', st.phase === 'finished' && st.outcome.winners.length >= 1);
  t('v1.17 join finished = waiting auto-in next', (await req(`/api/rooms/${c1}/join`, { method: 'POST', body: { name: 'Late' } })).data.waiting === true);
  t('play again restarts', (await req(`/api/rooms/${c1}/restart`, { method: 'POST', body: {}, host: h1 })).status === 200);
  st = (await req(`/api/rooms/${c1}/state`, { host: h1, player: hostPlayer })).data;
  t('restart question 1 points reset', st.phase === 'question' && st.round === 1 && st.me.points === 0);

  // --- knockout reasons + no-reply timeout ---
  const room2 = await req('/api/rooms', { method: 'POST', auth, body: {
    audience: 'kids', mode: 'knockout', seconds: 5,
    computerPlayers: false, hostPlays: false, maxPlayers: 500,
  } });
  const c2 = room2.data.code, h2 = room2.data.hostToken;
  const names = ['Safe', 'Repeat', 'Gib', 'Incomp', 'Short', 'Silent'];
  const toks = {};
  for (const n of names) toks[n] = (await req(`/api/rooms/${c2}/join`, { method: 'POST', body: { name: n } })).data.playerToken;
  await req(`/api/rooms/${c2}/start`, { method: 'POST', body: {}, host: h2 });
  st = (await req(`/api/rooms/${c2}/state`, { host: h2 })).data;
  const safeSentence = safeFor(st.question, new Set());
  await req(`/api/rooms/${c2}/reply`, { method: 'POST', body: { text: safeSentence }, player: toks.Safe });
  await req(`/api/rooms/${c2}/reply`, { method: 'POST', body: { text: safeSentence }, player: toks.Repeat });
  await req(`/api/rooms/${c2}/reply`, { method: 'POST', body: { text: 'ssdkkj vggcss hhh hhsar' }, player: toks.Gib });
  await req(`/api/rooms/${c2}/reply`, { method: 'POST', body: { text: 'I am planning to' }, player: toks.Incomp });
  await req(`/api/rooms/${c2}/reply`, { method: 'POST', body: { text: 'Blue' }, player: toks.Short });
  await sleep(5400); // Silent never replies -> deadline resolves
  st = (await req(`/api/rooms/${c2}/state`, { host: h2 })).data;
  const byName = Object.fromEntries(st.results.map(r => [r.name, r]));
  t('timeout resolves round', st.phase === 'results');
  t('safe survives', byName.Safe.ok === true);
  t('repeated knocked out', byName.Repeat.code === 'repeated');
  t('gibberish knocked out', byName.Gib.code === 'gibberish');
  t('incomplete knocked out', byName.Incomp.code === 'incomplete');
  t('too-short knocked out', byName.Short.code === 'too-short');
  t('no-reply knocked out', byName.Silent.code === 'no-reply');
  t('knockout last winner outcome', st.outcome && st.outcome.winners.join() === 'Safe');

  // --- end game anytime by highest points ---
  const room3 = await req('/api/rooms', { method: 'POST', auth, body: {
    audience: 'corporate', mode: 'knockout', seconds: 60,
    computerPlayers: false, hostPlays: false, maxPlayers: 500,
  } });
  const c3 = room3.data.code, h3 = room3.data.hostToken;
  const aTok = (await req(`/api/rooms/${c3}/join`, { method: 'POST', body: { name: 'Fast' } })).data.playerToken;
  const bTok = (await req(`/api/rooms/${c3}/join`, { method: 'POST', body: { name: 'Slow' } })).data.playerToken;
  await req(`/api/rooms/${c3}/start`, { method: 'POST', body: {}, host: h3 });
  st = (await req(`/api/rooms/${c3}/state`, { host: h3 })).data;
  const used3 = new Set();
  const sa = safeFor(st.question, used3); used3.add(L.normalize(sa));
  await req(`/api/rooms/${c3}/reply`, { method: 'POST', body: { text: sa }, player: aTok });
  await sleep(1200);
  const sb = safeFor(st.question, used3);
  await req(`/api/rooms/${c3}/reply`, { method: 'POST', body: { text: sb }, player: bTok });
  st = (await req(`/api/rooms/${c3}/state`, { host: h3 })).data;
  t('faster reply more points', st.results.find(r => r.name === 'Fast').earned >= st.results.find(r => r.name === 'Slow').earned);
  await req(`/api/rooms/${c3}/next`, { method: 'POST', body: {}, host: h3 });
  // end during unfinished question 2
  await req(`/api/rooms/${c3}/end`, { method: 'POST', body: {}, host: h3 });
  st = (await req(`/api/rooms/${c3}/state`, { host: h3 })).data;
  t('end anytime host-ended winner highest points',
    st.phase === 'finished' && st.outcome.kind === 'host-ended' && st.outcome.winners.includes('Fast'));

  // --- 500 cap incl computer + host; 501st rejected ---
  const room4 = await req('/api/rooms', { method: 'POST', auth, body: {
    audience: 'family', mode: 'fixed', fixedCount: 5, seconds: 20, maxPlayers: 500,
    computerPlayers: true, computerCount: 499, hostPlays: true, hostName: 'Augustine',
  } });
  t('500 room created (499 computer + host)', room4.status === 201);
  st = (await req(`/api/rooms/${room4.data.code}/state`, { host: room4.data.hostToken })).data;
  t('500 players in room', st.playerCount === 500);
  const over = await req(`/api/rooms/${room4.data.code}/join`, { method: 'POST', body: { name: 'OneMore' } });
  t('501st join rejected full', over.status === 409 && /full/i.test(over.data.error));
  t('start 500 room', (await req(`/api/rooms/${room4.data.code}/start`, { method: 'POST', body: {}, host: room4.data.hostToken })).status === 200);
  await req(`/api/rooms/${room4.data.code}/reply`, {
    method: 'POST', body: { text: 'I enjoy walking in the park.' }, player: room4.data.playerToken,
  });
  st = (await req(`/api/rooms/${room4.data.code}/state`, { host: room4.data.hostToken })).data;
  t('500-player round resolves', st.phase === 'results' && st.results.length === 500);

  // --- Event Name default / blank / sanitise / max 40 / legacy title ---
  const mkRoom = body => req('/api/rooms', { method: 'POST', auth, body: {
    audience: 'family', mode: 'fixed', fixedCount: 1, seconds: 20,
    computerPlayers: false, hostPlays: true, hostName: 'Augustine', ...body } });
  const rDefault = await mkRoom({});
  let stD = (await req(`/api/rooms/${rDefault.data.code}/state`, { host: rDefault.data.hostToken })).data;
  t('v1.8 blank eventName defaults to Dare 2 Truth Night',
    rDefault.data.eventName === 'Dare 2 Truth Night' && stD.eventName === 'Dare 2 Truth Night');
  const rBlank = await mkRoom({ eventName: '   ' });
  t('v1.8 whitespace-only eventName defaults', rBlank.data.eventName === 'Dare 2 Truth Night');
  const rMessy = await mkRoom({ eventName: '  <b>Christina</b>   &  "Birthday"  Night!!!  ' });
  t('v1.8 eventName sanitised (tags/quotes stripped, spaces collapsed)',
    rMessy.data.eventName === 'bChristina/b Birthday Night!!!');
  const rLong = await mkRoom({ eventName: 'A'.repeat(80) });
  t('v1.8 eventName capped at 40 chars', rLong.data.eventName === 'A'.repeat(40));
  const rLegacy = await mkRoom({ title: 'Legacy Title Night' });
  t('v1.8 legacy title still accepted as eventName', rLegacy.data.eventName === 'Legacy Title Night');

  // friend host can create room (central status ok)
  const room5 = await req('/api/rooms', { method: 'POST', auth: friend.data.authToken, body: {
    audience: 'family', mode: 'fixed', fixedCount: 3, seconds: 20,
    computerPlayers: false, hostPlays: true, hostName: 'Friend',
  } });
  t('friend host creates room', room5.status === 201);
} finally {
  child.kill();
  central.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.log(serverLog.slice(-2000)); process.exit(1); }
