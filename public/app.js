/* ---- Gear opening screen (full screen lives in /fullscreen.js,
   loaded right after the gear markup so even the first gear tap
   enters full screen; Play Other Games -> main page ?gear=1 is
   handled there too). ---- */
(function initSuiteChrome() {
  if (!document.createElement || !document.body || !document.addEventListener) return;
  /* ---- Gear opening screen: ping own /health until awake (quick
     ~1s when already awake), Enter now escape, ~45s safety cap.
     The screen underneath is whatever the normal flow chose: host
     login, remembered-host configuration, or player name-join for a
     QR link — the gear only covers the waking wait. ---- */
  const gearEl = document.getElementById('gear-loading');
  if (!gearEl) return;
  document.body.classList.add('gear-lock');
  const gearStatus = document.getElementById('gearStatus');
  const gearCount = document.getElementById('gearCount');
  const gearBar = document.getElementById('gearBar');
  const gearBarFill = document.getElementById('gearBarFill');
  const gearEnter = document.getElementById('gearEnter');
  const gearShownAt = Date.now();
  let gearDismissed = false;
  let gearCapTimer = null;
  function gearProgress(pct, status, count) {
    if (gearBarFill) gearBarFill.style.width = pct + '%';
    if (gearBar) gearBar.setAttribute('aria-valuenow', String(pct));
    if (status && gearStatus) gearStatus.textContent = status;
    if (count && gearCount) gearCount.textContent = count;
  }
  function dismissGear() {
    if (gearDismissed) return;
    gearDismissed = true;
    if (gearCapTimer) clearTimeout(gearCapTimer);
    gearEl.classList.add('gear-done');
    gearEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('gear-lock');
    setTimeout(() => { gearEl.style.display = 'none'; }, 650);
  }
  function dismissGearWhenReady() {
    const wait = Math.max(0, 1000 - (Date.now() - gearShownAt));
    setTimeout(dismissGear, wait);
  }
  if (gearEnter) gearEnter.addEventListener('click', () => { if (window.__suiteArmFullscreen) window.__suiteArmFullscreen(); dismissGear(); });
  gearCapTimer = setTimeout(dismissGear, 45000);
  let gearTries = 0;
  (async function pingHealth() {
    while (!gearDismissed && Date.now() - gearShownAt < 45000) {
      gearTries++;
      try {
        const res = await fetch('/health', { cache: 'no-store' });
        if (res.ok) {
          gearProgress(100, '⚙️ Ready!', 'Opening your game…');
          dismissGearWhenReady();
          return;
        }
      } catch (e) { /* still waking: retry below */ }
      const elapsed = Date.now() - gearShownAt;
      gearProgress(Math.min(92, 8 + Math.round(elapsed / 450)),
        null, gearTries > 2 ? 'Still waking — a few more seconds…' : 'Opening your game…');
      await new Promise(r => setTimeout(r, 2000));
    }
    dismissGear();
  })();
})();

'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
function toTop() { window.scrollTo({ top: 0 }); }
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

let auth = null;
let session = null;
try { auth = JSON.parse(localStorage.getItem('dt_auth') || 'null'); } catch { auth = null; }
try { session = JSON.parse(localStorage.getItem('dt_session') || 'null'); } catch { session = null; }
let state = null;
let pollTimer = null;
let tickTimer = null;
let serverOffset = 0;
let toastTimer = null;
let joinLanding = false;
let manualJoin = false;
let hostExpanded = false;
let audience = 'family';
let mode = 'fixed';
let computerOn = true;
let lastPhaseKey = '';
let celebratedKey = '';
let replyDraft = '';

function toast(msg, isError) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' err' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}
async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && auth.token) headers['x-auth-token'] = auth.token;
  if (session && session.hostToken) headers['x-host-token'] = session.hostToken;
  if (session && session.playerToken) headers['x-player-token'] = session.playerToken;
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong. Please try again.');
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------------- Home: login, host setup, join ---------------- */

/* Host flow (v1.3 standard Game Theme on host screens only — royal
   navy/gold, presents + gold logo, animated Truth/Dare question-card
   hero, glass/gold login & config cards, gold QR frame + player cards
   + gold START in the host lobby, watermark; player join and playing
   screens unchanged), screen order only:
   Screen 1 = host login ONLY (no join/config section below it; a small
     "Player? Join with room code" link opens the join screen).
   Screen 2 = one line confirming who logged in, then the full game
     configuration below it (audience / mode / questions / seconds /
     Computer Players / host-also-plays; scrollable).
   Screen 3 = Join QR code + room code + players joining + Start
     (the lobby in the game view, after Create room).
   Player QR landing is unchanged: "Join game — No login needed" first,
   host login behind the small "Host? Log in" link. */
function updateHostVisibility() {
  const loggedIn = Boolean(auth && auth.token);
  const joinFirst = (joinLanding || manualJoin) && !hostExpanded;
  // Theme/hero only on host screens (login + config); the player join
  // landing keeps its unchanged look.
  document.body.classList.toggle('host-screen', !joinFirst);
  document.body.classList.remove('in-lobby');
  $('joinCard').hidden = !joinFirst;
  $('loginCard').hidden = joinFirst || loggedIn;
  $('configView').hidden = joinFirst || !loggedIn;
  // v1.9 compact config: How to Play is an overlay sheet opened from
  // the configuration footer, so config fits one phone page.
  $('rulesCard').hidden = !howOpen;
  $('rulesCard').classList.toggle('how-open', howOpen);
  $('playerJoinToggle').hidden = joinFirst || loggedIn;
  const toggle = $('hostToggleBtn');
  toggle.hidden = !(joinLanding || manualJoin);
  toggle.textContent = hostExpanded ? 'Back to join game' : 'Host? Log in';
  toggle.setAttribute('aria-expanded', String(hostExpanded));
}
let howOpen = false;
$('howBtn').onclick = () => { howOpen = true; updateHostVisibility(); };
$('howCloseBtn').onclick = () => {
  howOpen = false;
  const v = document.querySelector('#rulesCard video');
  if (v) v.pause();
  updateHostVisibility();
};
function showJoinError(msg) {
  const box = $('joinError');
  box.textContent = msg;
  box.hidden = !msg;
}
// QR/join link landing: "Join game — No login needed" first, big name
// box + JOIN, host login behind the small link at the bottom.
function showJoinLanding(code) {
  joinLanding = true;
  hostExpanded = false;
  const joinCard = $('joinCard');
  joinCard.classList.add('join-landing');
  $('joinTitle').textContent = 'Join game — No login needed';
  $('joinHint').hidden = false;
  $('joinRoomShown').textContent = `Room ${code}`;
  $('joinRoomShown').hidden = false;
  $('joinCodeInput').value = code;
  $('joinBtn').textContent = 'JOIN';
  joinCard.insertBefore($('joinNameLabel'), $('joinCodeLabel'));
  $('homeView').insertBefore(joinCard, $('homeView').firstChild);
  $('homeView').appendChild($('playerJoinToggle'));
  $('homeView').appendChild($('hostToggleBtn'));
  updateHostVisibility();
  toTop();
}
$('hostToggleBtn').onclick = () => {
  hostExpanded = !hostExpanded;
  updateHostVisibility();
  toTop();
};
$('playerJoinToggle').onclick = () => {
  manualJoin = true;
  hostExpanded = false;
  $('joinCard').classList.remove('join-landing');
  $('joinTitle').textContent = '🎟 Join with Game Code';
  $('joinHint').hidden = true;
  $('joinRoomShown').hidden = true;
  $('joinBtn').textContent = 'Join room';
  updateHostVisibility();
  toTop();
  setTimeout(() => $('joinCodeInput').focus(), 300);
};
function renderAuth() {
  const loggedIn = Boolean(auth && auth.token);
  if (loggedIn) {
    // Screen 2, line 1: one line only confirming who logged in.
    $('loggedInText').textContent = auth.isAdmin
      ? '✅ Super Admin logged in'
      : `✅ ${auth.displayName || auth.username} logged in`;
  }
  updateHostVisibility();
}
$('loginBtn').onclick = async () => {
  try {
    const data = await api('/api/login', {
      method: 'POST',
      body: { username: $('loginUserInput').value.trim(), password: $('loginPassInput').value },
    });
    auth = { token: data.authToken, username: data.username, displayName: data.displayName || '', isAdmin: data.isAdmin };
    localStorage.setItem('dt_auth', JSON.stringify(auth));
    $('loginPassInput').value = '';
    renderAuth();
    toTop();
    toast(data.isAdmin ? 'Welcome, Super Admin 👑' : `Welcome, ${data.displayName || data.username}!`);
  } catch (e) { toast(e.message, true); }
};
$('logoutBtn').onclick = () => {
  if (configOpenFromGame) { toast('Tap \u25b6 Resume Game first \u2014 your game is still running.', true); return; }
  auth = null;
  localStorage.removeItem('dt_auth');
  try { if (window.parent !== window) window.parent.postMessage({ type: 'party-mela-logout' }, '*'); } catch (e) {}
  renderAuth();
  toTop();
};

/* Party Mela master-login SSO (v1.16): only when opened in the main-page
   frame (?sso=party-mela and no QR room param — the join landing still
   wins). The main page sends a one-time code; we exchange it via
   /api/sso-login and store auth exactly like a normal login. */
(function partyMelaSso() {
  const params = new URLSearchParams(location.search);
  if (params.get('sso') !== 'party-mela' || (params.get('room') || params.get('join'))) return;
  const ORIGINS = ['https://augustinesgames.onrender.com', 'https://yourfamilygames.netlify.app', 'https://yourofficegames.netlify.app'];
  let received = false, done = false, tries = 0, timer = null;
  const overlay = document.createElement('div');
  overlay.id = 'party-mela-sso-overlay';
  overlay.textContent = '⚙️ Logging you in… You already logged in on Party Mela — no password needed again.';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;background:#071633;color:#f0d48a;font:700 20px/1.5 system-ui,sans-serif;';
  const showOverlay = () => { if (!done && document.body && !overlay.isConnected) document.body.appendChild(overlay); };
  const hideOverlay = () => { overlay.remove(); };
  if (document.body) showOverlay();
  else document.addEventListener('DOMContentLoaded', showOverlay);
  const ready = () => {
    if (!done && window.parent !== window)
      window.parent.postMessage({ type: 'party-mela-game-ready', game: 'dare-to-truth' }, '*');
  };
  const startPing = () => {
    if (done || timer) return;
    ready();
    timer = setInterval(() => {
      if (done || ++tries >= 120) {
        clearInterval(timer); timer = null;
        if (!done) hideOverlay();
        return;
      }
      ready();
    }, 700);
  };
  startPing();
  window.addEventListener('message', async (event) => {
    if (received || !ORIGINS.includes(event.origin)) return;
    const data = event.data;
    if (!data || data.type !== 'party-mela-sso' || !data.code) return;
    received = true;
    showOverlay();
    try {
      const res = await api('/api/sso-login', { method: 'POST', body: { code: String(data.code) } });
      auth = { token: res.authToken, username: res.username,
        displayName: res.displayName || '', isAdmin: res.isAdmin };
      localStorage.setItem('dt_auth', JSON.stringify(auth));
      $('loginPassInput').value = '';
      joinLanding = false; manualJoin = false; hostExpanded = false;
      renderAuth();
      toTop();
      done = true; clearInterval(timer); timer = null; hideOverlay();
      if (event.source) event.source.postMessage({ type: 'party-mela-sso-done' }, event.origin);
    } catch (e) {
      received = false; tries = 0; hideOverlay(); startPing();
      auth = null;
      localStorage.removeItem('dt_auth');
      joinLanding = false; manualJoin = false; hostExpanded = false;
      renderAuth();
      toast(e.message, true);
    }
  });
})();
$('forgotToggle').onclick = () => { $('forgotForm').hidden = !$('forgotForm').hidden; };
$('forgotBtn').onclick = async () => {
  try {
    const data = await api('/api/forgot-password', {
      method: 'POST',
      body: {
        username: $('loginUserInput').value.trim(),
        recoveryCode: $('recoveryInput').value.trim(),
        newPassword: $('newPassInput').value,
      },
    });
    toast(data.message || 'Password updated.');
    $('forgotForm').hidden = true;
  } catch (e) { toast(e.message, true); }
};
$('hostPlaysInput').onchange = () => {
  $('hostNameWrap').style.display = $('hostPlaysInput').checked ? '' : 'none';
};
$('audienceChips').addEventListener('click', e => {
  const b = e.target.closest('[data-audience]');
  if (!b) return;
  audience = b.dataset.audience;
  [...$('audienceChips').children].forEach(c => c.classList.toggle('on', c === b));
});
$('modeChips').addEventListener('click', e => {
  const b = e.target.closest('[data-mode]');
  if (!b) return;
  mode = b.dataset.mode;
  [...$('modeChips').children].forEach(c => c.classList.toggle('on', c === b));
  $('fixedWrap').hidden = mode !== 'fixed';
  $('modeNote').innerHTML = mode === 'fixed'
    ? 'Fixed Questions: after these questions, <b>all survivors are winners</b>.'
    : 'Till Full Knock Out: questions continue till <b>1 winner</b> remains.';
});
function syncComputerToggle() {
  const t = $('computerToggle');
  t.classList.toggle('on', computerOn);
  t.setAttribute('aria-checked', String(computerOn));
  $('computerState').textContent = computerOn
    ? 'ON — Player vs Computer'
    : 'OFF — Non-Computer (real players only)';
  $('computerWrap').hidden = !computerOn;
}
$('computerToggle').onclick = () => { computerOn = !computerOn; syncComputerToggle(); };

$('createBtn').onclick = async () => {
  if (configOpenFromGame) { toast('Your game is still running \u2014 tap \u25b6 Resume Game to go back, or close that room below to create a new one.', true); syncConfigResumeBar(); window.scrollTo({ top: 0 }); return; }
  if (!auth) { toast('Please log in first to host.', true); return; }
  const maxPlayers = Number($('maxPlayersInput').value);
  if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 500) {
    toast('Please enter number of players between 1 and 500.', true); return;
  }
  const seconds = Number($('secondsInput').value);
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) {
    toast('Please enter seconds per question between 5 and 120.', true); return;
  }
  const fixedCount = Number($('fixedInput').value);
  if (mode === 'fixed' && (!Number.isInteger(fixedCount) || fixedCount < 1 || fixedCount > 100)) {
    toast('Please enter number of questions between 1 and 100.', true); return;
  }
  const computerCount = Number($('computerInput').value);
  if (computerOn && (!Number.isInteger(computerCount) || computerCount < 1 || computerCount > 499)) {
    toast('Please enter number of computer players between 1 and 499.', true); return;
  }
  if ($('hostPlaysInput').checked && !$('hostNameInput').value.trim()) {
    toast('Please enter your name if the host is also playing.', true); return;
  }
  try {
    const data = await api('/api/rooms', {
      method: 'POST',
      body: {
        eventName: $('eventNameInput').value.trim(),
        maxPlayers, audience, mode, fixedCount, seconds,
        computerPlayers: computerOn, computerCount,
        hostPlays: $('hostPlaysInput').checked,
        hostName: $('hostNameInput').value.trim(),
      },
    });
    session = { code: data.code, hostToken: data.hostToken, playerToken: data.playerToken };
    localStorage.setItem('dt_session', JSON.stringify(session));
    enterGame();
    toast(`Room ${data.code} created — share the QR code!`);
  } catch (e) {
    if (/deactivated/i.test(e.message)) {
      auth = null;
      localStorage.removeItem('dt_auth');
      renderAuth();
    }
    toast(e.message, true);
  }
};

$('joinBtn').onclick = async () => {
  const code = $('joinCodeInput').value.trim().toUpperCase();
  const name = $('joinNameInput').value.trim();
  showJoinError('');
  if (!code) { showJoinError('Please enter the room code.'); toast('Please enter the room code.', true); return; }
  if (!name) { showJoinError('Please enter your name, then tap JOIN.'); toast('Please enter your name.', true); $('joinNameInput').focus(); return; }
  const btn = $('joinBtn');
  btn.disabled = true;
  btn.textContent = joinLanding ? 'JOINING…' : 'Joining…';
  try {
    const data = await api(`/api/rooms/${encodeURIComponent(code)}/join`, {
      method: 'POST', body: { name },
    });
    session = { code: data.code, hostToken: data.hostToken || null, playerToken: data.playerToken };
    localStorage.setItem('dt_session', JSON.stringify(session));
    enterGame();
    toast(data.message || `Welcome, ${name}!`);
  } catch (e) {
    showJoinError(e.message);
    toast(e.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = joinLanding ? 'JOIN' : 'Join room';
  }
};
for (const id of ['joinNameInput', 'joinCodeInput']) {
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
}

/* ---------------- Game screen ---------------- */

function enterGame() {
  howOpen = false;
  $('configView').hidden = true;
  $('rulesCard').hidden = true;
  $('homeView').hidden = true;
  $('gameView').hidden = false;
  document.body.classList.remove('host-screen', 'in-lobby');
  state = null;
  lastPhaseKey = '';
  celebratedKey = '';
  replyDraft = '';
  refreshState(true);
  clearInterval(pollTimer);
  pollTimer = setInterval(() => refreshState(false), 1000);
  clearInterval(tickTimer);
  tickTimer = setInterval(tick, 250);
  toTop();
}
async function refreshState(force) {
  if (!session) return;
  try {
    const v = !force && state && state.version !== undefined ? `?v=${state.version}` : '';
    const data = await api(`/api/rooms/${encodeURIComponent(session.code)}/state${v}`);
    if (data.serverTime) serverOffset = data.serverTime - Date.now();
    if (data.unchanged) return;
    state = data;
    renderGame();
  } catch (e) {
    if (/(Game code not found|Room not found)/i.test(e.message) && session && session.code) {
      const goneCode = session.code;
      leaveGame();
      showJoinLanding(goneCode);
      showJoinError('That room was not found — it may have ended. Check the code, or ask the host for a fresh QR code.');
      toast('Room not found. Ask the host for a fresh QR code.', true);
      return;
    }
    if (force) toast(e.message, true);
  }
}
function leaveGame() {
  configOpenFromGame = false;
  const rb = $('configResumeBar'); if (rb) rb.style.display = 'none';
  clearInterval(pollTimer);
  clearInterval(tickTimer);
  session = null;
  state = null;
  document.body.classList.remove('playing');
  $('endConfirm').hidden = true;
  localStorage.removeItem('dt_session');
  $('eventBanner').hidden = true;
  $('gameView').hidden = true;
  $('homeView').hidden = false;
  renderAuth();
  toTop();
}
$('leaveBtn').onclick = leaveGame;

/* v1.19 Configuration resume (Augustine 2026-12-30): pressing
   Configuration (Join Room \u2039 back, or \u2699 Configuration during play)
   only changes the VIEW. The room, seats, scores and turn keep running
   on the server and polling continues; \u25b6 Resume Game returns to the
   exact same game. Closing the room is a separate, labelled choice. */
let configOpenFromGame = false;
function ensureConfigResumeBar() {
  let bar = $('configResumeBar');
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'configResumeBar';
  bar.style.cssText = 'display:none;position:sticky;top:6px;z-index:80;background:#0a1030;' +
    'border:2px solid #d4af37;border-radius:16px;padding:10px;margin:0 0 10px;text-align:center;' +
    'box-shadow:0 10px 28px rgba(0,0,0,.45)';
  bar.innerHTML =
    '<button type="button" id="configResumeBtn" style="width:100%;background:linear-gradient(180deg,#ffec9e,#f5c542 55%,#d99a12);' +
    'color:#3a2400;border:0;border-radius:999px;font-weight:950;font-size:17px;padding:12px;cursor:pointer">\u25b6 Resume Game</button>' +
    '<div id="configResumeNote" style="color:#fff;font-size:13px;margin:7px 2px 2px"></div>' +
    '<button type="button" id="configCloseRoomBtn" style="background:none;border:0;color:#fca5a5;' +
    'font-weight:700;font-size:12.5px;padding:5px;cursor:pointer;text-decoration:underline">Close this room to change settings</button>';
  $('homeView').insertBefore(bar, $('homeView').firstChild);
  bar.querySelector('#configResumeBtn').onclick = resumeGameFromConfiguration;
  bar.querySelector('#configCloseRoomBtn').onclick = closeRoomFromConfiguration;
  return bar;
}
function syncConfigResumeBar() {
  const bar = ensureConfigResumeBar();
  bar.style.display = configOpenFromGame ? 'block' : 'none';
  if (!configOpenFromGame) return;
  const lobby = state && state.phase === 'lobby';
  bar.querySelector('#configResumeBtn').textContent =
    lobby ? '\u25b6 Resume \u2014 Back to Join Room' : '\u25b6 Resume Game';
  bar.querySelector('#configResumeNote').textContent =
    'Your ' + (lobby ? 'Join Room' : 'game') + ' (code ' +
    ((session && session.code) || (state && state.code) || '') +
    ') is still running \u2014 nothing is reset.';
}
function openConfigurationFromGame() {
  if (!session || !session.code) return;
  if (window.__suiteArmFullscreen) window.__suiteArmFullscreen();
  configOpenFromGame = true;
  document.body.classList.remove('playing', 'in-lobby'); document.body.classList.add('host-screen');
  $('gameView').hidden = true;
  $('homeView').hidden = false;
  renderAuth();
  syncConfigResumeBar();
  window.scrollTo({ top: 0 });
}
function resumeGameFromConfiguration() {
  configOpenFromGame = false;
  syncConfigResumeBar();
  if (window.__suiteArmFullscreen) window.__suiteArmFullscreen();
  // configView must hide again: #homeView:has(#configView:not([hidden]))
  // is display:flex in CSS and would override homeView[hidden].
  $('configView').hidden = true;
  $('homeView').hidden = true;
  $('gameView').hidden = false;
  
  if (state) renderGame();
  refreshState(true);
  window.scrollTo({ top: 0 });
}
async function closeRoomFromConfiguration() {
  const code = session && session.code;
  if (!confirm('Close room ' + (code || '') + ' for everyone so you can change settings and create a new room?')) return;
  try {
    if (code) await api('/api/rooms/' + encodeURIComponent(code) + '/quit', { method: 'POST', body: { cancel: true } });
  } catch (e) { /* already gone */ }
  configOpenFromGame = false;
  joinLanding = false; manualJoin = false; hostExpanded = false;
  leaveGame();
  toast('Room closed \u2014 change settings and create a new room.');
}
// Join Room \u2039 back icon -> Configuration view (room keeps running).
function backToConfiguration() { openConfigurationFromGame(); }

function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colours = ['#f0d48a', '#c9a45c', '#7fc97f', '#e06a4f', '#6aa8e0'];
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colours[i % colours.length];
    p.style.animationDelay = (Math.random() * 0.7) + 's';
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3800);
}
function playerLabel(p) {
  return esc(p.name) + (p.computer ? ' 🤖' : '') + (p.isHostPlayer ? ' 👑' : '') + (p.left ? ' (left)' : '') + (p.waiting ? ' (waiting)' : '');
}
function settingsLine() {
  const s = state.settings;
  const aud = { family: '👨‍👩‍👧 Family', corporate: '💼 Corporate', kids: '🧒 Kids' }[s.audience];
  const md = s.mode === 'fixed' ? `🏆 Fixed ${s.fixedCount} questions` : '👑 Till Full Knock Out';
  const comp = s.computerPlayers ? ` · 🤖 ${s.computerPlayers} computer` : '';
  return `${aud} · ${md} · ⏱ ${s.seconds}s${comp}`;
}
function tick() {
  if (!state || state.phase !== 'question') return;
  const left = Math.max(0, (state.deadline - (Date.now() + serverOffset)) / 1000);
  const bar = $('timerbar');
  const secs = $('hudSeconds');
  if (bar) {
    bar.style.width = Math.min(100, (left / state.settings.seconds) * 100) + '%';
    bar.classList.toggle('low', left <= 5);
  }
  if (secs) secs.textContent = Math.ceil(left);
  if (left <= 0) refreshState(true);
}
async function hostAction(action, confirmMsg) {
  try {
    await api(`/api/rooms/${encodeURIComponent(session.code)}/${action}`, { method: 'POST', body: {} });
    await refreshState(true);
  } catch (e) { toast(e.message, true); }
}
function bindHostButtons() {
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('startBtn', () => hostAction('start'));
  on('joinBackBtn', backToConfiguration);
  on('nextBtn', () => hostAction('next'));
  on('restartBtn', () => hostAction('restart'));
  on('lobbyBtn', () => hostAction('back-to-lobby'));
  on('endBtn', () => { $('endConfirm').hidden = false; });
  document.querySelectorAll('[data-remove]').forEach(b => {
    b.onclick = async () => {
      try {
        await api(`/api/rooms/${encodeURIComponent(session.code)}/remove`, {
          method: 'POST', body: { playerId: b.dataset.remove },
        });
        await refreshState(true);
      } catch (e) { toast(e.message, true); }
    };
  });
  const copy = $('copyLinkBtn');
  if (copy) copy.onclick = async () => {
    const url = `${location.origin}/?room=${state.code}`;
    try { await navigator.clipboard.writeText(url); toast('Join link copied!'); }
    catch { toast(url); }
  };
}
$('endNoBtn').onclick = () => { $('endConfirm').hidden = true; };
$('endYesBtn').onclick = async () => {
  $('endConfirm').hidden = true;
  await hostAction('end');
};

function renderLobby() {
  document.body.classList.remove('playing');
  // Gold Game Theme lobby is a host screen; a player's waiting lobby
  // keeps its previous look.
  document.body.classList.toggle('host-screen', Boolean(state.isHost));
  document.body.classList.toggle('in-lobby', Boolean(state.isHost));
  const joinUrl = `${location.origin}/?room=${state.code}`;
  const players = state.players || [];
  const cardColours = ['#ef4444', '#2563eb', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];
  let html = `<div class="panel${state.isHost ? ' host-lobby glass' : ''}" data-compact-join="1">
    ${state.isHost ? '<button id="joinBackBtn" class="join-back-btn" type="button" title="Back to Configuration" aria-label="Back to Configuration">‹</button>' : ''}
    <h3 class="lobby-title" style="text-align:center">${state.isHost ? '📱 Scan · Join · Play — room code' : 'Room code'}</h3>`;
  if (state.isHost) {
    html += `<div class="lobby-top"><div class="qrframe"><div class="qr" id="qrBox"></div></div>
      <div class="lobby-side"><div class="roomcode">${esc(state.code)}</div>
      <p class="lobby-scan">Players scan to join (Android &amp; iPhone) — no login needed</p>
      <p class="sharelink">${esc(joinUrl)}</p>
      <div class="btnrow"><button id="copyLinkBtn" type="button">Copy join link</button></div></div></div>`;
  } else {
    html += `<div class="roomcode">${esc(state.code)}</div>`;
  }
  html += `<h3 class="joined-title">Players joined (${state.playerCount}/${state.maxPlayers})</h3>
    <ul class="players">${players.map((p, i) => state.isHost
      ? `<li class="player-card" style="--c:${cardColours[i % cardColours.length]}"><span class="avatar" aria-hidden="true">${esc((p.name || '?').trim().charAt(0).toUpperCase() || '?')}</span><span class="grow">${playerLabel(p)}${state.me && p.id === state.me.id ? ' (you)' : ''}<small>${p.computer ? 'Computer' : p.isHostPlayer ? '👑 Host · playing' : 'Joined ✓'}</small></span>${
        !p.isHostPlayer && !p.computer
          ? `<button type="button" data-remove="${esc(p.id)}">Remove</button>` : ''}</li>`
      : `<li><span class="grow">${playerLabel(p)}${state.me && p.id === state.me.id ? ' (you)' : ''}</span></li>`).join('')
      || '<li><span class="grow note">No players yet.</span></li>'}</ul>`;
  if (state.isHost) {
    html += `<button id="startBtn" class="primary big gold-btn start-gold" ${state.playerCount < 1 ? 'disabled' : ''}>
      ${state.playerCount < 1 ? 'Waiting for at least 1 player…' : `🚀 &nbsp;START GAME (${state.playerCount}/${state.maxPlayers} joined)`}</button>
      <p class="note lobby-note" style="text-align:center">Players can still join after you start, up to ${state.maxPlayers}.</p>
      <div class="watermark">Christina Augustine Presents · Party Mela — Dare 2 Truth game!</div>`;
  } else {
    html += '<p class="waiting">⏳ Waiting for the host to start…<br>Reply with a complete sentence — but don\'t answer the question!</p>';
  }
  html += '<a class="other-games-link" href="https://augustinesgames.onrender.com/?gear=1">🏠 Play Other Games</a></div>';
  $('playBox').innerHTML = html;
  $('panelBox').innerHTML = '';
  const qrBox = $('qrBox');
  if (qrBox) {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(joinUrl);
      qr.make();
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 16, scalable: true });
    } catch {
      qrBox.innerHTML = '<p class="note">QR code unavailable — share the room code or link below.</p>';
    }
  }
  bindHostButtons();
}

function stripHtml() {
  if (!state.ranking) return '';
  const rows = state.ranking.top.slice(0, 20);
  return `<div class="strip">${rows.map(p =>
    `<span class="pchip${p.alive ? '' : ' out'}${p.isMe ? ' me' : ''}">${playerLabel(p)} · ${p.points}</span>`).join('')}
    ${state.ranking.total > 20 ? `<span class="pchip">+${state.ranking.total - 20} more</span>` : ''}</div>`;
}
function rankingHtml() {
  if (!state.ranking) return '';
  const rows = state.ranking.top;
  const meRow = state.ranking.me && !rows.some(p => p.isMe) ? [state.ranking.me] : [];
  return `<div class="panel"><h3>⭐ Points ranking</h3><ol class="rank">${
    rows.concat(meRow).map(p => `<li class="${p.rank === 1 ? 'first' : ''}${p.isMe ? ' me' : ''}">
      <span>${p.rank}.</span><span class="grow">${playerLabel(p)}${p.isMe ? ' (you)' : ''} ${p.alive ? '✅' : '💀'}</span>
      <b>${p.points} pts</b></li>`).join('')}</ol>
    ${state.ranking.total > rows.length ? `<p class="note">Showing top ${rows.length} of ${state.ranking.total} players.</p>` : ''}</div>`;
}
function resultsHtml() {
  const results = state.results || [];
  const knocked = results.filter(r => !r.ok).length;
  const mine = state.me ? results.find(r => r.id === state.me.id) : null;
  const shown = results.slice(0, 100);
  let html = '';
  if (mine) {
    html += `<div id="statusLine" class="${mine.ok ? 'good' : 'bad'}">${mine.ok ? '✅' : '💀'} ${esc(mine.reason)} +${mine.earned} pts (total ${mine.points})</div>`;
  }
  html += `<div class="panel"><h3>Question ${state.round} — ${knocked} knocked out, ${state.aliveCount} alive</h3>${
    shown.map(r => `<div class="rrow"><span class="nm">${playerLabel(r)}</span> ${
      r.text ? `<span>“${esc(r.text)}”</span>` : '<span>(no reply)</span>'}<br>
      <span class="why ${r.ok ? 'ok' : 'ko'}">${r.ok ? '✅ Safe' : '💀 ' + esc(r.reason)}</span>
      <span class="pts">+${r.earned} pts · total ${r.points}</span></div>`).join('')}
    ${results.length > shown.length ? `<p class="note">Showing ${shown.length} of ${results.length} replies.</p>` : ''}</div>`;
  return html;
}

function renderQuestion() {
  document.body.classList.add('playing');
  document.body.classList.remove('host-screen', 'in-lobby');
  const s = state.settings;
  const me = state.me;
  let html = `<div class="hud">
      <div class="box"><div class="k">Question</div><div class="v">${s.mode === 'fixed' ? `${state.round} / ${s.fixedCount}` : state.round}</div></div>
      <div class="box"><div class="k">Seconds</div><div class="v" id="hudSeconds">${s.seconds}</div></div>
      <div class="box"><div class="k">Alive · My pts</div><div class="v">${state.aliveCount} · ${me ? me.points : 0}</div></div>
    </div>
    <div class="timerwrap"><div id="timerbar"></div></div>
    <div class="question">${esc(state.question || '')}</div>
    <p class="qhint">Reply with a complete sentence — but <b>don't answer!</b></p>`;
  if (me && me.alive && !me.replied) {
    html += `<input id="replyBox" maxlength="300" placeholder="Type a complete sentence…" autocomplete="off" value="${esc(replyDraft)}">
      <button id="sendBtn" class="primary big" type="button">SEND</button>
      <div id="statusLine"></div>`;
  } else if (me && me.alive && me.replied) {
    html += '<div id="statusLine" class="good">✅ Reply sent — waiting for others…</div>';
  } else if (me && !me.alive) {
    html += `<div id="statusLine" class="bad">💀 You are knocked out — watch who survives…</div>`;
  } else {
    html += '<div id="statusLine">👀 Watching — players are replying…</div>';
  }
  html += stripHtml();
  if (state.isHost) {
    html += '<button id="endBtn" class="ghost" type="button">⏹ End Game — Declare Winner</button>';
  }
  $('playBox').innerHTML = html;
  $('panelBox').innerHTML = '';
  const box = $('replyBox');
  if (box) {
    box.addEventListener('input', () => { replyDraft = box.value; });
    box.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); $('sendBtn').click(); }
    });
    setTimeout(() => box.focus({ preventScroll: true }), 60);
  }
  const send = $('sendBtn');
  if (send) send.onclick = async () => {
    const text = box.value.trim();
    if (!text) { toast('Please type your reply first.', true); return; }
    send.disabled = true;
    try {
      await api(`/api/rooms/${encodeURIComponent(session.code)}/reply`, {
        method: 'POST', body: { text },
      });
      replyDraft = '';
      await refreshState(true);
    } catch (e) {
      toast(e.message, true);
      send.disabled = false;
      refreshState(true);
    }
  };
  bindHostButtons();
  tick();
}

function renderResults() {
  document.body.classList.add('playing');
  document.body.classList.remove('host-screen', 'in-lobby');
  let html = `<div class="question">${esc(state.question || '')}</div>` + resultsHtml() + stripHtml();
  if (state.isHost) {
    html += `<button id="nextBtn" class="primary big" type="button">${
      state.outcome ? '🏆 SEE WINNERS' : 'NEXT QUESTION ➤'}</button>`;
    if (!state.outcome) {
      html += '<button id="endBtn" class="ghost" type="button">⏹ End Game — Declare Winner</button>';
    }
  } else {
    html += '<p class="waiting">⏳ Waiting for the host…</p>';
  }
  $('playBox').innerHTML = html;
  $('panelBox').innerHTML = rankingHtml();
  bindHostButtons();
}

function renderFinished() {
  document.body.classList.remove('playing', 'host-screen', 'in-lobby');
  const outcome = state.outcome || { winners: [], message: 'Game finished.' };
  const winners = outcome.winners || [];
  const pointsOf = name => {
    const all = (state.ranking ? state.ranking.top : []);
    const p = all.find(x => x.name === name);
    return p ? p.points : (outcome.points || 0);
  };
  let html = `<div class="panel">
    <div class="winner-banner">${winners.length ? '👑 Winner' + (winners.length > 1 ? 's' : '') : '💀 Game Over'}</div>
    <p class="note" style="text-align:center;font-size:15px">${esc(outcome.message || '')}</p>
    ${winners.map(n => `<div class="winner-banner" style="font-size:20px">👑 ${esc(n)} — ${pointsOf(n)} pts</div>`).join('')}
    </div>`;
  html += resultsHtml();
  if (state.isHost) {
    html += `<button id="restartBtn" class="primary big" type="button">▶ Play again — fresh game</button>
      <button id="lobbyBtn" class="ghost" type="button">Back to lobby (same players)</button>`;
  } else {
    html += '<p class="waiting">Thanks for playing! 🎉</p>';
  }
  $('playBox').innerHTML = html;
  $('panelBox').innerHTML = rankingHtml();
  bindHostButtons();
  const key = state.code + ':' + state.round + ':' + winners.join(',');
  if (winners.length && celebratedKey !== key) {
    celebratedKey = key;
    confetti();
    if (state.me && winners.includes(state.me.name) && navigator.vibrate) navigator.vibrate([120, 60, 120]);
  }
}

function renderGame() {
  if (!state) return;
  const banner = $('eventBanner');
  banner.textContent = state.eventName || state.title || 'Dare 2 Truth Night';
  banner.hidden = false;
  $('statusBar').innerHTML =
    `Room <b>${esc(state.code)}</b> · ${state.playerCount}/${state.maxPlayers} players<br>${settingsLine()}`;
  const phaseKey = state.phase + ':' + state.round;
  const phaseChanged = phaseKey !== lastPhaseKey;
  const og = $('otherGamesInGame'); if (og) og.hidden = state.phase === 'lobby';
  if (state.phase === 'lobby') renderLobby();
  else if (state.phase === 'question') {
    // Keep the player's typed reply across polls of the same question.
    const box = $('replyBox');
    if (box) replyDraft = box.value;
    renderQuestion();
  } else if (state.phase === 'results') renderResults();
  else renderFinished();
  if (phaseChanged) {
    lastPhaseKey = phaseKey;
    replyDraft = '';
    if (!configOpenFromGame) toTop();
  }
  if (configOpenFromGame) {
    // Configuration view over a running game: keep host-screen config
    // styling while polling re-renders the hidden game underneath.
    document.body.classList.remove('playing', 'in-lobby');
    document.body.classList.add('host-screen');
    syncConfigResumeBar();
  }
}

/* ---------------- Start ---------------- */
renderAuth();
syncComputerToggle();
const roomParam = new URLSearchParams(location.search).get('room');
const joinCode = roomParam ? roomParam.trim().toUpperCase().slice(0, 6) : '';
if (joinCode && (!session || session.code !== joinCode)) {
  // QR/join link for a NEW room: never auto-enter an old saved room,
  // even if this browser is signed in as host. Join landing first.
  session = null;
  try { localStorage.removeItem('dt_session'); } catch { /* ignore */ }
  showJoinLanding(joinCode);
} else if (session && session.code &&
    new URLSearchParams(location.search).get('sso') !== 'party-mela') {
  enterGame();
} else if (joinCode) {
  showJoinLanding(joinCode);
}
toTop();
requestAnimationFrame(toTop);
window.addEventListener('load', toTop);

/* v1.17 Quit + Game Code + Join Back + Mid-Game Join (Augustine
   2026-12-30, Carrom pattern): visible tap-to-copy code chip + Quit
   during play; confirm popup mentions the code; quit exits to the
   Party Mela main page clearing the local room session; join back /
   join in between with name + game code from the first screen. */
(function () {
  var bar = document.createElement('div');
  bar.id = 'pmCodeBar';
  bar.style.cssText = 'display:none;align-items:center;gap:6px;justify-content:space-between;' +
    'background:#0a1030;border:1.5px solid #d4af37;border-radius:999px;padding:4px 48px 4px 10px;' +
    'margin:6px auto;max-width:520px;position:relative;z-index:55;flex-wrap:wrap';
  bar.innerHTML = '<button type="button" id="pmCodeChip" title="Tap to copy game code" ' +
    'style="background:none;border:0;color:#f6c945;font-weight:800;font-size:13px;cursor:pointer;padding:4px 0">🎟 Code -----</button>' +
    '<span id="pmWaitMsg" style="color:#fff;font-size:12px;text-align:center;flex:1"></span>' +
    '<button type="button" id="pmConfigBtn" style="display:none;background:#1b2450;color:#f6c945;border:1px solid #d4af37;' +
    'border-radius:999px;font-weight:800;font-size:12px;padding:6px 8px;cursor:pointer;white-space:nowrap">\u2699 Configuration</button>' +
    '<button type="button" id="pmQuitBtn" style="background:#8f1220;color:#fff;border:1px solid #f6c945;' +
    'border-radius:999px;font-weight:800;font-size:13px;padding:6px 10px;cursor:pointer;white-space:nowrap">✕ Quit</button>';
  document.body.appendChild(bar);
  function curCode() { try { return (session && session.code) || ''; } catch (e) { return ''; } }
  function isWaiting() { try { return Boolean(state && state.me && state.me.waiting); } catch (e) { return false; } }
  bar.querySelector('#pmCodeChip').onclick = async function () {
    var code = curCode(); if (!code) return;
    try { await navigator.clipboard.writeText(code); this.textContent = '🎟 Code ' + code + ' copied ✓'; }
    catch (e) { this.textContent = '🎟 Code ' + code; }
  };
  function doQuit() {
    var code = curCode();
    var m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(4,6,24,.72);display:flex;align-items:center;justify-content:center;padding:20px';
    m.innerHTML = '<div style="background:#0a1030;border:2px solid #d4af37;border-radius:18px;padding:22px;max-width:340px;width:100%;text-align:center;color:#fff">' +
      '<h2 style="color:#f6c945;margin:0 0 10px">✕ Quit game?</h2>' +
      '<p style="font-size:16px;line-height:1.45;margin:0 0 16px">Quit game? You can join back with game code <b>' + code + '</b> using the same name.</p>' +
      '<button type="button" id="pmQuitYes" style="background:#8f1220;color:#fff;border:1px solid #f6c945;border-radius:999px;font-weight:800;padding:11px 22px;margin:4px;cursor:pointer">✕ Quit</button>' +
      '<button type="button" id="pmQuitNo" style="background:#1b2450;color:#fff;border:1px solid #d4af37;border-radius:999px;font-weight:800;padding:11px 22px;margin:4px;cursor:pointer">Keep playing</button></div>';
    document.body.appendChild(m);
    m.querySelector('#pmQuitNo').onclick = function () { m.remove(); };
    m.querySelector('#pmQuitYes').onclick = async function () {
      this.disabled = true; this.textContent = 'Quitting…';
      try { await api('/api/rooms/' + encodeURIComponent(code) + '/quit', { method: 'POST', body: {} }); } catch (e) { /* exit anyway */ }
      try { localStorage.removeItem('dt_session'); } catch (e) {}
      location.href = 'https://augustinesgames.onrender.com/?gear=1';
    };
  }
  bar.querySelector('#pmQuitBtn').onclick = doQuit;
  bar.querySelector('#pmConfigBtn').onclick = function () { openConfigurationFromGame(); };
  window.pmQuitGame = doQuit;
  var leave = document.getElementById('leaveBtn');
  if (leave) { leave.textContent = '✕ Quit game'; leave.onclick = doQuit; }
  setInterval(function () {
    var code = curCode();
    var host = null;
    var gv=document.getElementById('gameView'); if(gv && !gv.hidden) host=gv;
    if (!code || !host) { bar.style.display = 'none'; return; }
    if (bar.parentNode !== host) host.insertBefore(bar, host.firstChild);
    bar.style.display = 'flex';
    var chip = bar.querySelector('#pmCodeChip');
    if (!/copied/.test(chip.textContent) || chip.textContent.indexOf(code) < 0)
      chip.textContent = '🎟 Code ' + code;
    var cfgBtn = bar.querySelector('#pmConfigBtn'); if (cfgBtn) cfgBtn.style.display = (state && state.isHost) ? '' : 'none';
    bar.querySelector('#pmWaitMsg').textContent = isWaiting()
      ? '👀 Watching — you play in the next game' : '';
  }, 400);
})();
