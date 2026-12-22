# Dare to Truth — Christina Augustine's Games

Full multiplayer Version 1.0. Up to 500 players join by QR code or room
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
