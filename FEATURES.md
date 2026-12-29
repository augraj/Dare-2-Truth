# Dare 2 Truth — feature checklist (Version 1.12)

Version 1.19 · 30 Dec 2026 — Configuration resume: Join Room ‹ back / ⚙ Configuration during play opens Configuration as a view over the running game with ▶ Resume Game (same room/seats/scores/question); closing the room is a separate labelled choice.

- [x] QR/room-code join landing first: "Join game — No login needed", big name box, host login behind small link, new join link wins over saved room
- [x] Up to 500 total players (real + computer + host), unique names, full-room message
- [x] Super admin env login + central Manage Host friend hosts (game id: dare-to-truth — add to central list before friend hosts use it)
- [x] Host also plays option
- [x] Audience Family/Corporate/Kids, 32 safe questions each, random no repeats (reshuffle if game outlasts bank)
- [x] Fixed Questions (host types count, all survivors win) / Till Full Knock Out (1 winner, joint if all fall together)
- [x] Host types seconds per question (5–120)
- [x] Computer Players toggle ON (host types count, added with real players) / OFF Non-Computer
- [x] Server-authoritative timer, replies, knockouts, points
- [x] Knockout: answered, no reply, one word/too short, repeated (own+others), gibberish, incomplete sentence
- [x] Points: safe 100 + speed bonus up to 50; knockout/no reply 0; ranking shown
- [x] Host End Game anytime (confirm), winner by highest points among alive, tie joint, unfinished question ignored
- [x] Winner confetti, ranking, play again / back to lobby, remove player in lobby
- [x] Compact one-screen phone layout, top-of-page on load/screen change, navy/gold royal, Version 1.12 stamp
- [x] v1.3 standard Game Theme on host screens only: royal navy/gold, "Christina Augustine Presents" + gold DARE 2 TRUTH logo, animated Truth/Dare question-card hero, glass/gold login & config cards/chips/toggles, host lobby gold QR frame + player cards + gold START, watermark; exact host flow, player join and playing screens unchanged
- [ ] Add to Party Mela webpage + Manage Host list (after live link verified)
- [x] v1.9 compact one-page Configuration + Join Room (no page scroll 390×844 / 360×740, all options kept, How to Play overlay, joined-names box scrolls only)
- [x] v1.12 full screen everywhere: first tap anywhere (gear/inputs/buttons) via fullscreen.js, gold hint pill on gear+login, only ⛶ manual exit, manifest fullscreen + sw.js network-first (no /api,/health cache)
- [x] v1.11 suite: gear opening, Join Room back icon, full-screen everywhere, Play Other Games gear, no save-password; rules/one-page unchanged
- [x] v1.10 relaxed one-page Configuration (spacing eased, leftover height distributed evenly between sections, no big blank gap at the end, still one phone page, all options kept; Join Room unchanged)
- [x] v1.8 Event Name: config field "Event Name (blank = Dare 2 Truth Night)" (max 40, sanitised server-side), gold banner atop lobby + game screen for host and players
