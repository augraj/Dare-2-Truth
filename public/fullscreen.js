/* ---- Suite full screen everywhere (Christina Augustine's Games) ----
   Browsers only allow full screen from a user tap, so the FIRST tap
   anywhere enters it: gear screen (background, gear, Enter now),
   login, inputs, buttons, background — via pointerdown + touchstart
   capture listeners (immediate, passive: typing/focus/clicks are
   never blocked) with a click retry if the first attempt was refused.
   requestFullscreen({navigationUI:'hide'}) on <html>, plain
   requestFullscreen() fallback, then webkit. A gold hint pill shows
   on the gear + login screens while not full screen.
   Manual exit: ONLY tapping the gold ⛶ sets manualExit; ordinary
   taps then stay windowed on this screen until a navigation/action
   tap (login/create/start/join/back/quit/logout/Play Other Games…)
   or returning to the page (pageshow/visibility/focus) clears it,
   tries at once, and arms the very next tap if the browser needs a
   gesture. A browser/OS fullscreen exit (fullscreenchange) is NOT a
   manual exit: the next ordinary tap re-enters. Fresh load resets.
   iPhone Safari has no page full-screen API: attempts no-op and the
   game plays normally (Add to Home Screen hides the bars). ---- */
(function initSuiteFullscreen() {
  'use strict';
  if (window.__suiteFsInit) return;
  window.__suiteFsInit = true;
  var MAIN_PAGE = 'https://augustinesgames.onrender.com/?gear=1';
  var manualExit = false; /* fresh load resets; only ⛶ tap sets this */
  var entering = false;
  var fsBtn = null;
  var hint = null;

  function isFs() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function enterFs() {
    if (isFs() || entering) return Promise.resolve(isFs());
    var el = document.documentElement;
    if (!el) return Promise.resolve(false);
    entering = true;
    var clearTimer = setTimeout(function () { entering = false; }, 1500);
    function done() {
      clearTimeout(clearTimer);
      entering = false;
      syncFs();
      return isFs();
    }
    function plain() {
      try {
        var q = el.requestFullscreen();
        if (q && q.then) return q.then(done, done);
      } catch (e) { /* refused: next tap retries */ }
      return Promise.resolve(done());
    }
    try {
      if (el.requestFullscreen) {
        var p;
        try { p = el.requestFullscreen({ navigationUI: 'hide' }); }
        catch (e1) { return plain(); }
        if (p && p.then) return p.then(done, function (err) {
          return err && err.name === 'TypeError' ? plain() : done();
        });
        return Promise.resolve(done());
      }
      if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (e) { /* iPhone Safari etc: graceful, game still works */ }
    return Promise.resolve(done());
  }
  /* Navigation/action/return: forget any manual exit, try now, and
     (manualExit now false) the very next tap re-enters if blocked. */
  function armFs() {
    manualExit = false;
    return enterFs();
  }
  window.__suiteArmFullscreen = armFs;
  window.__suiteFsArm = armFs;
  window.__suiteFsManualExit = function () { return manualExit; };

  /* ---- gold hint pill: gear + login only, hidden in full screen,
     pointer-events none, fixed overlay (one-page layout untouched) */
  function ensureHint() {
    if (hint || !document.body) return;
    if (!document.getElementById('fs-hint-css')) {
      var st = document.createElement('style');
      st.id = 'fs-hint-css';
      st.textContent =
        '#fsHint{position:fixed;left:50%;transform:translateX(-50%);' +
        'bottom:calc(12px + env(safe-area-inset-bottom));z-index:10002;' +
        'pointer-events:none;white-space:nowrap;max-width:94vw;' +
        'background:linear-gradient(135deg,#f6c945,#e8a812);color:#231a02;' +
        'font:800 13.5px Montserrat,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;' +
        'padding:8px 16px;border-radius:999px;border:1px solid rgba(255,243,196,.9);' +
        'box-shadow:0 8px 24px rgba(0,0,0,.45)}';
      (document.head || document.documentElement).appendChild(st);
    }
    hint = document.createElement('div');
    hint.id = 'fsHint';
    hint.className = 'fs-hint';
    hint.textContent = '⛶ Tap anywhere for full screen';
    hint.setAttribute('aria-hidden', 'true');
    document.body.appendChild(hint);
  }
  function elVisible(el) {
    if (!el || el.hidden) return false;
    var s = window.getComputedStyle ? getComputedStyle(el) : null;
    if (s && (s.display === 'none' || s.visibility === 'hidden')) return false;
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return Boolean(r && r.width > 0 && r.height > 0);
  }
  function updateHint() {
    ensureHint();
    if (!hint) return;
    var gear = document.getElementById('gear-loading');
    var onGear = Boolean(gear && !gear.classList.contains('gear-done') && elVisible(gear));
    var onLogin = ['loginCard', 'loginScreen', 'screen-login', 'loginView']
      .some(function (id) { return elVisible(document.getElementById(id)); });
    hint.style.display = (!isFs() && (onGear || onLogin)) ? '' : 'none';
  }
  function syncFs() {
    var on = isFs();
    if (document.documentElement) {
      document.documentElement.classList.toggle('is-fullscreen', on);
    }
    if (fsBtn) {
      fsBtn.setAttribute('aria-pressed', String(on));
      fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
      fsBtn.title = on ? 'Exit full screen' : 'Full screen';
    }
    updateHint();
  }

  /* ---- gold ⛶ button: reuse the page's own, else create it ---- */
  function bindButton() {
    if (fsBtn) { syncFs(); return; }
    fsBtn = document.getElementById('fullscreenBtn') ||
            document.getElementById('fs-btn');
    if (!fsBtn && document.body) {
      fsBtn = document.createElement('button');
      fsBtn.id = 'fullscreenBtn';
      fsBtn.type = 'button';
      fsBtn.className = 'fullscreen-btn';
      fsBtn.textContent = '⛶';
      document.body.appendChild(fsBtn);
    }
    if (!fsBtn) return;
    fsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (isFs()) {
        /* The ONLY place manualExit is set. */
        manualExit = true;
        try {
          if (document.exitFullscreen) {
            var p = document.exitFullscreen();
            if (p && p.catch) p.catch(function () {});
          } else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch (err) { /* ignore */ }
      } else {
        armFs();
      }
      setTimeout(syncFs, 60);
    });
    syncFs();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindButton);
  } else {
    bindButton();
  }

  /* ---- first tap anywhere (gear, background, buttons, inputs) ---- */
  var MAIN_ACTION = '#loginBtn,#createBtn,#startBtn,#joinBtn,' +
    '#joinBackBtn,#leaveBtn,#logoutBtn,#lobbyLeaveBtn,#quitBtn,#quitYes,' +
    '#lobbyBtn,#menuLobby,#hostToggleBtn,#playerJoinToggle,#gearEnter,' +
    '#forgotBtn,#login-btn,#create-btn,#start-btn,#pj-join,#back-config,' +
    '#lobbyBack,#createRoomBtn,#joinToHost,#loginToJoin,#goto-join-1,' +
    '[data-suite-nav]';
  var NAV_ID = /(login|create|start|join|back|quit|logout|resign|leave|cfg-next|menu-config|pop-end|again)/i;
  var NAV_TEXT = /(log ?in|create room|start game|join|back to configuration|quit|log ?out|resign|end game|play other|enter now)/i;
  function isNavAction(t) {
    var el = t.closest ? t.closest('a,button,[role="button"]') : null;
    if (!el) return false;
    if (el.closest && el.closest(MAIN_ACTION)) return true;
    return NAV_ID.test(el.id || '') || NAV_TEXT.test(el.textContent || '');
  }
  function onTap(e) {
    var t = e.target;
    if (!t || !t.closest) { if (!manualExit) enterFs(); return; }
    if (t.closest('#fullscreenBtn,#fs-btn,#fsHint')) return;
    var link = t.closest('a');
    var href = link && link.getAttribute ? (link.getAttribute('href') || '') : '';
    if (link && href.indexOf('augustinesgames.onrender.com') > -1 &&
        /Play Other Games/.test(link.textContent || '')) {
      manualExit = false;
      if (e.type === 'click' && !e.metaKey && !e.ctrlKey && !e.shiftKey &&
          !e.altKey && e.button !== 1) {
        e.preventDefault();
        /* Full-screen attempt first, then the main page gear screen. */
        var go = function () { location.href = MAIN_PAGE; };
        Promise.race([enterFs(),
          new Promise(function (r) { setTimeout(r, 350); })]).then(go, go);
      } else {
        enterFs();
      }
      return;
    }
    /* Gear tap = full screen, not skip: only Enter now dismisses the
       gear (its own handler); background/gear taps just enter here. */
    if (isNavAction(t)) { manualExit = false; enterFs(); return; }
    if (!manualExit) enterFs();
  }
  document.addEventListener('pointerdown', onTap, { capture: true, passive: true });
  document.addEventListener('touchstart', onTap, { capture: true, passive: true });
  document.addEventListener('click', onTap, { capture: true, passive: false });

  /* Browser/OS exit is not a manual exit: sync only, never set
     manualExit here, so the next ordinary tap re-enters. */
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);

  /* Return to the page: clear manual exit, try at once, next tap
     re-enters if the browser blocks a gesture-less request. */
  function onReturn() { manualExit = false; enterFs(); syncFs(); }
  window.addEventListener('pageshow', onReturn);
  window.addEventListener('focus', onReturn);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && document.visibilityState !== 'hidden') onReturn();
    else updateHint();
  });

  ensureHint();
  syncFs();
  setInterval(updateHint, 600);
  if (window.MutationObserver && document.body) {
    new MutationObserver(updateHint).observe(document.body,
      { attributes: true, attributeFilter: ['class', 'hidden', 'style'], subtree: true });
  }

  /* PWA service worker: network-first HTML, /api + /health never
     cached (see sw.js). Registration only; failures are silent. */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js',
        { scope: '/', updateViaCache: 'none' }).catch(function () {});
    });
  }
})();
