// Local harness for guest QR join (no production traffic): stubs the DO
// storage/websockets and Turnstile siteverify, exercises the real Worker
// code paths: invite issue/rotate/revoke, guest join, duplicate names,
// rate limit, kick/ban, guest WS auth + reconnect, guest cannot create.
import worker, { PartyRoom } from '../worker/worker.js';

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_KEY: 'test-service-key',
  TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
};
let captchaOk = true;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('siteverify')) {
    return Response.json({ success: captchaOk });
  }
  if (u.includes('/rest/v1/profiles')) return Response.json([]);
  if (u.includes('/rest/v1/party_')) return new Response(null, { status: 201 });
  return realFetch(url, init);
};

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
};

function makeRoom() {
  const store = new Map();
  const sockets = [];
  const ctx = {
    storage: {
      get: async (k) => store.get(k),
      put: async (k, v) => store.set(k, v),
      setAlarm: () => {},
    },
    blockConcurrencyWhile: (fn) => fn(),
    acceptWebSocket: (ws) => sockets.push(ws),
    getWebSockets: () => sockets,
  };
  const room = new PartyRoom(ctx, env);
  room._sockets = sockets;
  return room;
}
function fakeWs(room) {
  const ws = {
    sent: [],
    closed: null,
    attachment: { playerId: null, authDeadline: Date.now() + 5000 },
    send(raw) { this.sent.push(JSON.parse(raw)); },
    close(code, reason) { this.closed = { code, reason }; },
    serializeAttachment(a) { this.attachment = a; },
    deserializeAttachment() { return this.attachment; },
  };
  room._sockets.push(ws);
  return ws;
}
const post = (room, path, body) =>
  room.fetch(new Request(`https://do${path}`, { method: 'POST', body: JSON.stringify(body) }));

const room = makeRoom();
await new Promise((r) => setTimeout(r, 10));
let res = await post(room, '/init', { code: 'ABC234', hostId: 'host-1', displayName: 'الهوست', settings: {} });
check('room init', res.status === 200);

res = await post(room, '/invite', { action: 'get', playerId: 'host-1' });
const inv1 = await res.json();
check('invite issued', !!inv1.invite && inv1.maxUses > 0 && inv1.expiresAt === null);

// Front-door guest join (Turnstile stubbed ok)
env.PARTY_ROOM = {
  idFromName: (n) => n,
  get: () => ({ fetch: (url, init) => room.fetch(new Request(url, init)) }),
};
async function guestJoinHttp(name, invite, deviceId = 'dev-1', token = 'tok', ip = null) {
  const r = await worker.fetch(new Request('https://elso7ab-rooms.by-m1ckey.workers.dev/rooms/ABC234/guest-join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://elso7ab-party-by-m1ckey.vercel.app', 'CF-Connecting-IP': ip || `10.0.0.${Math.floor(Math.random()*250)+1}` },
    body: JSON.stringify({ name, avatarSeed: 'portrait-2', invite, turnstileToken: token, deviceId }),
  }), env);
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

captchaOk = false;
let g = await guestJoinHttp('سارة', inv1.invite);
check('captcha failure rejected', g.status === 403 && g.body.error?.code === 'CAPTCHA_FAILED');
captchaOk = true;

g = await guestJoinHttp('سارة', inv1.invite);
check('guest join by name only', g.status === 200 && !!g.body.guestToken, JSON.stringify(g.body).slice(0, 120));
const guestToken = g.body.guestToken;
const guestId = g.body.guestId;

g = await guestJoinHttp('سارة', inv1.invite, 'dev-2');
check('duplicate name suffixed', g.status === 200 && g.body.displayName.includes('(2)'), g.body.displayName);

g = await guestJoinHttp('admin', inv1.invite, 'dev-3');
check('reserved name rejected', g.status === 400 && g.body.error?.code === 'NAME_INVALID');

// Guest WS auth + reconnect (invite-independent)
let ws = fakeWs(room);
await room.webSocketMessage(ws, JSON.stringify({ type: 'auth', payload: { guestToken, displayName: 'سارة' } }));
check('guest WS auth', ws.attachment.playerId === guestId);
const stateMsg = ws.sent.find((m) => m.type === 'room-state');
check('guest in state with badge fields',
  !!stateMsg?.payload.state.players.find((p) => p.id === guestId && p.isGuest && p.avatarSeed === 'portrait-2'));

// Revoke invite: new joins blocked, existing guest reconnect still works
res = await post(room, '/invite', { action: 'revoke', playerId: 'host-1' });
check('host revoke', (await res.json()).revoked === true);
g = await guestJoinHttp('ليلى', inv1.invite, 'dev-4');
check('revoked invite rejected', g.status === 403 && g.body.error?.code === 'INVITE_INVALID');
ws = fakeWs(room);
await room.webSocketMessage(ws, JSON.stringify({ type: 'auth', payload: { guestToken, displayName: 'سارة' } }));
check('guest reconnect after revoke (expiry never kicks inside)', ws.attachment.playerId === guestId);

// Rotate: old invite dead, new works
res = await post(room, '/invite', { action: 'rotate', playerId: 'host-1' });
const inv2 = await res.json();
g = await guestJoinHttp('ليلى', inv1.invite, 'dev-4');
check('old invite dead after rotate', g.status === 403);
g = await guestJoinHttp('ليلى', inv2.invite, 'dev-4');
check('new invite joins', g.status === 200);

// Non-host cannot rotate
res = await post(room, '/invite', { action: 'rotate', playerId: guestId });
check('guest cannot rotate invite', res.status === 403);

// Guest cannot create a room (front door requires Supabase JWT)
{
  const r = await worker.fetch(new Request('https://elso7ab-rooms.by-m1ckey.workers.dev/rooms', {
    method: 'POST',
    headers: { Authorization: `Bearer ${guestToken}`, 'Content-Type': 'application/json', Origin: 'https://elso7ab-party-by-m1ckey.vercel.app' },
    body: JSON.stringify({ displayName: 'سارة' }),
  }), env);
  check('guest cannot create room', r.status === 401, `status ${r.status}`);
}

// Kick + ban
const hostWs = fakeWs(room);
hostWs.attachment = { playerId: 'host-1', authDeadline: 0 };
await room.webSocketMessage(hostWs, JSON.stringify({ type: 'kick-player', payload: { playerId: guestId } }));
check('kick removes guest', !room.room.players[guestId]);
g = await guestJoinHttp('سارة', inv2.invite, 'dev-1');
check('kicked guest can rejoin (removal only, no ban)', g.status === 200, JSON.stringify(g.body).slice(0, 80));

// Rate limit: same device many joins
let limited = false;
for (let i = 0; i < 8; i += 1) {
  g = await guestJoinHttp(`زائر${i}`, inv2.invite, 'dev-spam', 'tok', '9.9.9.9');
  if (g.body.error?.code === 'RATE_LIMITED') { limited = true; break; }
}
check('rate limit kicks in', limited);


// Regression (2026-12-24): ordinary names must pass — the blocklist once
// contained 'mickey'/'m1ckey' as substrings, rejecting Mickey himself,
// and 'host' as a substring rejected e.g. 'Ghost'. Fresh room so seat
// count/rate limits from earlier checks cannot mask name validation.
{
  const room3 = makeRoom();
  await new Promise((r) => setTimeout(r, 10));
  await post(room3, '/init', { code: 'REG234', hostId: 'host-3', displayName: 'الهوست', settings: {} });
  const inv3 = await (await post(room3, '/invite', { action: 'get', playerId: 'host-3' })).json();
  const jti = JSON.parse(Buffer.from(inv3.invite.split('.')[1], 'base64url').toString()).jti;
  let n = 0;
  const join3 = async (name) => {
    n += 1;
    const r = await post(room3, '/guest-join', {
      jti, name, avatarSeed: 'portrait-2', deviceHash: `d${n}`, ipHash: `i${n}`,
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  for (const name of ['Mickey', 'M1ckey', 'Ahmed', 'ميكي', 'Ghost']) {
    const r = await join3(name);
    check(`ordinary name passes: ${name}`, r.status === 200 && !!r.body.guestToken, JSON.stringify(r.body).slice(0, 80));
  }
  for (const name of ['host', 'system', 'admin2']) {
    const r = await join3(name);
    check(`reserved role name rejected: ${name}`, r.status === 400 && r.body.error?.code === 'NAME_INVALID');
  }
}

// Host kick is general: account player kicked + banned from this room
{
  const room2 = makeRoom();
  await new Promise((r) => setTimeout(r, 10));
  await post(room2, '/init', { code: 'XYZ789', hostId: 'host-9', displayName: 'الهوست', settings: {} });
  room2.room.players['acct-1'] = room2.newPlayer('acct-1', 'صاحب حساب');
  room2.room.playerOrder.push('acct-1');
  const hws = fakeWs(room2);
  hws.attachment = { playerId: 'host-9', authDeadline: 0 };
  await room2.webSocketMessage(hws, JSON.stringify({ type: 'kick-player', payload: { playerId: 'acct-1' } }));
  check('host kicks account player (removal only)', !room2.room.players['acct-1']);
  // host cannot kick self
  await room2.webSocketMessage(hws, JSON.stringify({ type: 'kick-player', payload: { playerId: 'host-9' } }));
  check('host cannot kick self', !!room2.room.players['host-9']);
}

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
