// v2.18 quit + game code + join-back + mid-game join tests.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
const PORT = 3923;
const env = { ...process.env, PORT: String(PORT), HOST_USERNAME: 'augustine',
  HOST_PASSWORD: 'test-admin-pass', HOST_RECOVERY_CODE: 'test-recovery',
 };
delete env.CENTRAL_SECRET;
const srv = spawn('node', ['server.js'], { env, stdio: 'ignore' });
const base = `http://127.0.0.1:${PORT}`;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
async function call(path, { method = 'GET', body, auth, host, player } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) headers['x-auth-token'] = auth;
  if (host) headers['x-host-token'] = host;
  if (player) headers['x-player-token'] = player;
  const res = await fetch(base + path, { method, headers,
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
try {
  for (let i = 0; i < 50; i++) { try { if ((await call('/health')).data.ok) break; } catch {} await new Promise(r => setTimeout(r, 100)); }
  const wrong = await call('/api/rooms/ZZZZZZ/join', { method: 'POST', body: { name: 'Bala' } });
  ok(wrong.status === 404 && /Game code not found/.test(wrong.data.error), 'wrong code friendly error');
  const admin = await call('/api/login', { method: 'POST', body: { username: 'augustine', password: 'test-admin-pass' } });
  const room = await call('/api/rooms', { method: 'POST', auth: admin.data.authToken,
    body: { maxPlayers: 10, audience: 'family', mode: 'fixed', fixedCount: 5, seconds: 20, hostPlays: true, hostName: 'Hosty' } });
  ok(room.status === 201, 'room created');
  const { code, hostToken, playerToken: hostPlayer } = room.data;
  const bala = await call(`/api/rooms/${code}/join`, { method: 'POST', body: { name: 'Bala' } });
  ok(bala.status === 201, 'player joins by code');
  ok((await call(`/api/rooms/${code}/start`, { method: 'POST', host: hostToken, body: {} })).data.ok, 'host starts');
  const late = await call(`/api/rooms/${code}/join`, { method: 'POST', body: { name: 'Chitra' } });
  ok(late.status === 201 && late.data.waiting === true, 'late join mid-game watches current question, plays next');
  const q = await call(`/api/rooms/${code}/quit`, { method: 'POST', body: {}, player: bala.data.playerToken });
  ok(q.data.ok && q.data.message.includes(code), 'player quit mentions code');
  let st = (await call(`/api/rooms/${code}/state`, { host: hostToken })).data;
  ok(st.phase === 'question' && st.ranking.top.find(p => p.name === 'Bala').left === true, 'left labelled, game continues');
  const back = await call(`/api/rooms/${code}/join`, { method: 'POST', body: { name: 'Bala' } });
  ok(back.status === 200 && back.data.rejoined && back.data.playerToken !== bala.data.playerToken, 'join back same name+code resumes');
  st = (await call(`/api/rooms/${code}/state`, { player: back.data.playerToken })).data;
  ok(st.me.left === false, 'rejoined seat restored');
  const hq = await call(`/api/rooms/${code}/quit`, { method: 'POST', body: {}, host: hostToken, player: hostPlayer });
  ok(hq.data.ok, 'host quit ok');
  st = (await call(`/api/rooms/${code}/state`, { player: back.data.playerToken })).data;
  ok(st.phase === 'question', 'room continues after host quit');
  const hback = await call(`/api/rooms/${code}/join`, { method: 'POST', body: { name: 'Hosty' } });
  ok(hback.data.rejoined && hback.data.hostToken === hostToken, 'host joins back, controls restored');
  ok((await call(`/api/rooms/${code}/end`, { method: 'POST', host: hback.data.hostToken, body: {} })).data.ok, 'host controls work after join-back');
  console.log(`test-quit-join: ${n} checks passed`);
} finally { srv.kill(); }
