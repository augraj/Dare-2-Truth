# Dare 2 Truth — Christina Augustine's Games

**Full screen everywhere (v1.12):** first tap/click/touch anywhere (gear screen, background, buttons, Enter now, inputs) enters full screen immediately via `/fullscreen.js` (pointerdown+touchstart capture, `navigationUI:'hide'`, click retry); gold “Tap anywhere for full screen” pill on gear + login while windowed; only the gold ⛶ sets a manual exit (browser/OS exit re-enters on next tap; navigation/action and pageshow/visibility/focus return clear it); Play Other Games still goes to `?gear=1`; manifest `display:fullscreen` + navy theme + icons; `/sw.js` network-first HTML, `/api` + `/health` never cached. Nothing else changed.

**Suite update (v1.11):** HD gold gear opening screen (same style as the main page; pings own `/health` until awake, Enter now escape, ~45s cap) before host login / remembered-host configuration / player QR name-join; gold ‹ Back to Configuration icon on Join Room (host returns to Configuration, room cancelled cleanly even with players joined); full screen re-requested on first tap, back/quit/leave/login/create/start/join, Play Other Games, and on return to the page (pageshow/visibility/focus, next tap if the browser needs a gesture; manual ⛶ exit respected until the next such action); Play Other Games goes to the main page gear screen (`?gear=1`); login fields use autocomplete off/new-password with non-credential names so Chrome should not offer to save the password. Nothing else changed.

**Event Name (v1.8):** Configuration field "Event Name (blank = Dare 2 Truth Night)" near the top; sent at room creation, sanitised server-side (max 40 chars), shown to host and players as a compact dark-navy/thick-gold-border/bold-gold banner at the top of the lobby and game screen. Blank = "Dare 2 Truth Night".

**Fullscreen (v1.4, 24 Dec 2026):** first tap/click anywhere enters fullscreen automatically; small gold ⛶ icon exits/re-enters; a manual exit is respected until the next main action (login/create/start/join). Host sequence: Screen 1 login only → Screen 2 logged-in line + configuration → Screen 3 Join Room QR/code + players + START → game. Player QR joining is name-only, no login.

Full multiplayer Version 1.11 (relaxed one-page Configuration — spacing eased a little, leftover height distributed evenly between sections with no big blank gap at the end, still one phone page at 390×844 / 360×740, all options kept; Join Room unchanged). Standard Game Theme host screens (royal navy/gold, presents + gold logo, animated Truth/Dare question-card hero, glass/gold login & config, gold QR frame/player cards/gold START lobby, watermark); player join and playing screens unchanged. Up to 500 players join by QR code or room
code with a name and no player login. System asks a random question;
reply in time with a complete sentence but do NOT answer the question.
Knocked out for answering, no reply, one word/too short, repeated reply,
gibberish, or an incomplete sentence. Safe reply = 100 points + speed
bonus up to 50.

Host (super admin env login, or central Manage Host friend host) chooses
audience (Family/Corporate/Kids), Fixed Questions (all survivors win) or
Till Full Knock Out (1 winner), types seconds per question, and can
switch Computer Players ON to add computer players along with real
QR-joined players (total up to 500). Host can End Game anytime and the
winner is declared by highest points among players still alive.

Run: `npm start` (PORT env). Secrets only via env vars:
HOST_USERNAME, HOST_PASSWORD, HOST_RECOVERY_CODE, CENTRAL_SECRET.
Rooms are in memory and clear on redeploy/restart (free hosting).
