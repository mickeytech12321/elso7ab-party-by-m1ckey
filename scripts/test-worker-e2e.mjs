// End-to-end test of the deployed elso7ab-rooms Worker against real Supabase.
// Creates test users via Auth admin API (service key fetched at runtime, never
// printed), plays full Autobus + Trivia matches over WebSocket, checks room
// cap / reconnect / host-leave, and verifies match rows landed in Supabase.
// Output: console + ../test-results.md
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { TRIVIA_CONTENT } from '../../takeover/data/trivia-content.ts';

const REF = 'tggilftggqetcxiadxwd';
const SB = `https://${REF}.supabase.co`;
const WORKER = 'https://elso7ab-rooms.by-m1ckey.workers.dev';
const API_PY = `${homedir()}/workspace/custom-connectors/custom.supabase/bin/api.py`;

function fetchServiceKey() {
  const out = execFileSync('python3', [API_PY, 'request', '--method', 'GET', '--path', `/v1/projects/${REF}/api-keys`], { encoding: 'utf8' });
  const keys = JSON.parse(out).result || [];
  const pick = keys.find((k) => k.name === 'service_role' && k.api_key) || keys.find((k) => k.type === 'secret' && k.api_key);
  if (!pick) throw new Error('no service key');
  return pick.api_key;
}
const SERVICE_KEY = fetchServiceKey();
const sbHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function makeUser(email, displayName) {
  // create (or find) user
  let res = await fetch(`${SB}/auth/v1/admin/users`, {
    method: 'POST', headers: sbHeaders,
    body: JSON.stringify({ email, email_confirm: true, user_metadata: { display_name: displayName } }),
  });
  let user = await res.json().catch(() => ({}));
  if (!user.id) {
    const list = await (await fetch(`${SB}/auth/v1/admin/users?per_page=200`, { headers: sbHeaders })).json();
    user = (list.users || []).find((u) => u.email === email);
    if (!user) throw new Error(`cannot create/find ${email}: ${JSON.stringify(user).slice(0, 200)}`);
  }
  // profile row
  await fetch(`${SB}/rest/v1/profiles`, {
    method: 'POST', headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: user.id, username: email.split('@')[0].replace(/[^a-z0-9_]/gi, '_'), display_name: displayName }),
  });
  // magiclink -> token_hash -> access token
  const link = await (await fetch(`${SB}/auth/v1/admin/generate_link`, {
    method: 'POST', headers: sbHeaders, body: JSON.stringify({ type: 'magiclink', email }),
  })).json();
  const tokenHash = link.hashed_token || link.properties?.hashed_token;
  if (!tokenHash) throw new Error(`no hashed_token for ${email}`);
  const verify = await (await fetch(`${SB}/auth/v1/verify`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', token_hash: tokenHash }),
  })).json();
  if (!verify.access_token) throw new Error(`verify failed for ${email}: ${JSON.stringify(verify).slice(0, 200)}`);
  return { id: user.id, email, displayName, token: verify.access_token };
}

async function createRoom(user, settings) {
  const res = await fetch(`${WORKER}/rooms`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: user.displayName, settings }),
  });
  const body = await res.json();
  if (res.status !== 201) throw new Error(`create room ${res.status}: ${JSON.stringify(body)}`);
  return body.code;
}
async function getRoom(user, code) {
  const res = await fetch(`${WORKER}/rooms/${code}`, { headers: { Authorization: `Bearer ${user.token}` } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

class Client {
  constructor(user, code) {
    this.user = user; this.code = code; this.state = null; this.errors = []; this.closed = false;
    this.waiters = [];
  }
  connect(tokenOverride) {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`wss://elso7ab-rooms.by-m1ckey.workers.dev/rooms/${this.code}/ws`);
      const to = setTimeout(() => reject(new Error('ws connect timeout')), 15000);
      this.ws.onopen = () => {
        clearTimeout(to);
        this.send({ type: 'auth', payload: { protocolVersion: 1, accessToken: tokenOverride || this.user.token, displayName: this.user.displayName } });
        resolve();
      };
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'room-state') { this.state = msg.payload.state; this.flushWaiters(); }
        if (msg.type === 'error') { this.errors.push(msg.payload); this.flushWaiters(); }
        if (msg.type === 'pong') this.ponged = true;
      };
      this.ws.onclose = () => { this.closed = true; this.flushWaiters(); };
      this.ws.onerror = () => {};
    });
  }
  flushWaiters() {
    this.waiters = this.waiters.filter((w) => !w());
  }
  send(obj) { this.ws.send(JSON.stringify(obj)); }
  intent(type, payload = {}) { this.send({ type, payload }); }
  waitFor(pred, label, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error(`timeout waiting: ${label}; last phase=${this.state?.phase} errors=${JSON.stringify(this.errors)}`)), timeoutMs);
      const attempt = () => {
        if (this.state && pred(this.state)) { clearTimeout(to); resolve(this.state); return true; }
        return false;
      };
      if (attempt()) return;
      this.waiters.push(attempt);
    });
  }
  waitError(code, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error(`timeout waiting error ${code}; got ${JSON.stringify(this.errors)}`)), timeoutMs);
      const attempt = () => {
        const e = this.errors.find((x) => x.code === code);
        if (e) { clearTimeout(to); resolve(e); return true; }
        return false;
      };
      if (attempt()) return;
      this.waiters.push(attempt);
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

const triviaByQuestion = new Map();
for (const p of TRIVIA_CONTENT) for (const q of p.questions) triviaByQuestion.set(q.q, q);

async function main() {
  // health
  const health = await (await fetch(`${WORKER}/health`)).json();
  check('health', health.ok === true && health.protocolVersion === 1, JSON.stringify(health));

  const A = await makeUser('elso7ab.test.a@gmail.com', 'Test A');
  const B = await makeUser('elso7ab.test.b@gmail.com', 'Test B');
  check('test users created + tokens', !!A.token && !!B.token);

  /* ---------- Autobus ---------- */
  const code = await createRoom(A, { mode: 'autobus', packId: 'autobus-classic', rounds: 2, roundSeconds: 30, graceSeconds: 2, triviaSeconds: 30, wagerEnabled: true, allLetters: false });
  check('create room code format', /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code), code);
  const info = await getRoom(B, code);
  check('GET room exists', info.status === 200 && info.body.exists === true && info.body.phase === 'lobby', JSON.stringify(info.body));
  const missing = await getRoom(B, 'ZZZZZZ');
  check('GET missing room 404', missing.status === 404 && missing.body.error?.code === 'ROOM_NOT_FOUND');

  // invalid token rejected
  const bad = new Client(B, code);
  await bad.connect('not-a-token');
  await bad.waitError('UNAUTHORIZED');
  check('invalid token -> UNAUTHORIZED', true);
  bad.close();

  const a = new Client(A, code); await a.connect();
  const b = new Client(B, code); await b.connect();
  await a.waitFor((s) => s.players.length === 2, 'two players');
  check('both joined, personalized selfId', a.state.selfId === A.id && b.state.selfId === B.id);
  check('host is creator', a.state.hostId === A.id);

  a.intent('ping'); await sleep(300);
  check('ping -> pong', a.ponged === true);

  b.intent('update-settings', { settings: { rounds: 3 } });
  await b.waitError('NOT_HOST');
  check('non-host update-settings -> NOT_HOST', true);

  a.intent('ready', { ready: true }); b.intent('ready', { ready: true });
  await a.waitFor((s) => s.players.every((p) => p.ready), 'all ready');
  check('ready flags propagate', true);

  a.intent('start-game');
  const s1 = await a.waitFor((s) => s.phase === 'playing' && s.round.index === 1, 'round 1 playing');
  const letter = s1.round.letter;
  const cats = s1.round.categories;
  check('autobus round 1: letter + 7 categories', !!letter && cats.length === 7, `letter=${letter}`);
  check('no hard letters by default', !['ظ', 'ذ', 'ث', 'ض'].includes(letter));

  const wrongLetter = letter === 'ب' ? 'ت' : 'ب';
  const answersA = {}; const answersB = {};
  cats.forEach((c, i) => {
    answersA[c.id] = `${letter}word${i}`;
    answersB[c.id] = `${letter}other${i}`;
  });
  answersB[cats[0].id] = answersA[cats[0].id]; // duplicate on c1
  answersB[cats[1].id] = `${wrongLetter}word`; // wrong letter on c2
  answersB[cats[2].id] = `ال${letter}word2`; // definite article variant of A's c3 -> duplicate after normalization
  a.intent('submit-answers', { answers: answersA });
  b.intent('submit-answers', { answers: answersB });
  await a.waitFor((s) => s.players.every((p) => p.submitted), 'both submitted');
  check('submitted flags', true);

  a.intent('press-complete');
  await a.waitFor((s) => s.phase === 'grace', 'grace phase');
  check('press-complete -> grace with graceEndsAt', a.state.round.graceEndsAt > Date.now());

  const rev = await a.waitFor((s) => s.phase === 'reveal', 'reveal after grace', 15000);
  const ra = rev.reveal.results[A.id]; const rb = rev.reveal.results[B.id];
  // A: c1 dup 5, c2 unique 10, c3 dup (ال variant) 5, c4-c7 unique 10x4 = 60
  // B: c1 dup 5, c2 wrong-letter 0, c3 dup 5, c4-c7 unique 10x4 = 50
  check('autobus scoring A=60', ra.points === 60, `got ${ra.points} verdicts=${JSON.stringify(ra.verdicts)}`);
  check('autobus scoring B=50', rb.points === 50, `got ${rb.points} verdicts=${JSON.stringify(rb.verdicts)}`);
  check('wrong-letter verdict', rb.verdicts[cats[1].id] === 'wrong-letter');
  check('duplicate verdict via ال normalization', rb.verdicts[cats[2].id] === 'duplicate');

  // host override B c2 -> valid (unique now) => B +10 = 60
  a.intent('host-override', { playerId: B.id, categoryId: cats[1].id, valid: true });
  await a.waitFor((s) => s.reveal.results[B.id].points === 60, 'override recompute');
  check('host override recompute B=60', true);
  // override A c4 -> invalid => A 60-10=50
  a.intent('host-override', { playerId: A.id, categoryId: cats[3].id, valid: false });
  await a.waitFor((s) => s.reveal.results[A.id].points === 50, 'override invalid');
  check('host override invalid A=50, verdict invalid', a.state.reveal.results[A.id].verdicts[cats[3].id] === 'invalid');

  // reconnect restores seat + score
  b.close(); await sleep(600);
  const b2 = new Client(B, code); await b2.connect();
  await b2.waitFor((s) => s.phase === 'reveal', 'reconnect state');
  const bSeat = b2.state.players.find((p) => p.id === B.id);
  check('reconnect restores seat/score', bSeat.score === 60 && bSeat.connected === true, `score=${bSeat.score}`);

  a.intent('next-round');
  const s2 = await a.waitFor((s) => s.phase === 'playing' && s.round.index === 2, 'round 2');
  check('round 2 letter differs (no repeat)', s2.round.letter !== letter, `${letter} -> ${s2.round.letter}`);
  const L2 = s2.round.letter;
  const ans2 = {}; s2.round.categories.forEach((c, i) => { ans2[c.id] = `${L2}zz${i}`; });
  a.intent('submit-answers', { answers: ans2 });
  a.intent('press-complete');
  await a.waitFor((s) => s.phase === 'reveal' && s.round.index === 2, 'round2 reveal', 15000);
  check('round 2 reveal (B empty=0)', a.state.reveal.results[B.id].points === 0);
  a.intent('next-round');
  const fin = await a.waitFor((s) => s.phase === 'finished', 'finished');
  check('autobus finished + winner', fin.winnerId === A.id, `winner=${fin.winnerId} A=${fin.players.find(p=>p.id===A.id).score} B=${fin.players.find(p=>p.id===B.id).score}`);
  const matchId = fin.matchId;
  a.close(); b2.close();

  /* ---------- Trivia ---------- */
  const tcode = await createRoom(A, { mode: 'trivia', packId: 'trivia-general', rounds: 2, roundSeconds: 30, graceSeconds: 2, triviaSeconds: 3, wagerEnabled: true, allLetters: false });
  const ta = new Client(A, tcode); await ta.connect();
  const tb = new Client(B, tcode); await tb.connect();
  await ta.waitFor((s) => s.players.length === 2, 'trivia two players');
  ta.intent('start-game');
  const tq1 = await ta.waitFor((s) => s.phase === 'playing' && s.round.question, 'trivia q1');
  check('trivia question has no answer leak', !JSON.stringify(tq1).includes('correctAnswer') && !('answer' in tq1.round.question));
  const q1 = triviaByQuestion.get(tq1.round.question.text);
  check('trivia q1 recognized from seed', !!q1, tq1.round.question.text);
  ta.intent('submit-answer', { answer: q1.accepted[0], wager: 5 });
  tb.intent('submit-answer', { answer: 'إجابة غلط خالص', wager: 3 });
  const trev = await ta.waitFor((s) => s.phase === 'reveal', 'trivia early reveal');
  check('trivia early reveal when all submitted', true);
  check('trivia correctAnswer at reveal', trev.reveal.correctAnswer === q1.a, trev.reveal.correctAnswer);
  check('trivia scoring A=+5 B=-3', trev.reveal.results[A.id].points === 5 && trev.reveal.results[B.id].points === -3,
    `A=${trev.reveal.results[A.id].points} B=${trev.reveal.results[B.id].points}`);
  ta.intent('host-override', { playerId: B.id, valid: true });
  await ta.waitFor((s) => s.reveal.results[B.id].points === 3, 'trivia override');
  check('trivia override flips B to +3', true);
  ta.intent('next-round');
  const tq2 = await ta.waitFor((s) => s.phase === 'playing' && s.round.index === 2, 'trivia q2');
  const q2 = triviaByQuestion.get(tq2.round.question.text);
  ta.intent('submit-answer', { answer: q2.accepted[0], wager: 10 });
  const trev2 = await ta.waitFor((s) => s.phase === 'reveal' && s.round.index === 2, 'trivia q2 deadline reveal', 15000);
  check('trivia deadline reveal, B no-answer=0', trev2.reveal.results[B.id].points === 0 && trev2.reveal.results[A.id].points === 10);
  ta.intent('next-round');
  const tfin = await ta.waitFor((s) => s.phase === 'finished', 'trivia finished');
  check('trivia finished winner A (15 vs 3)', tfin.winnerId === A.id && tfin.players.find(p=>p.id===A.id).score === 15 && tfin.players.find(p=>p.id===B.id).score === 3);
  const tMatchId = tfin.matchId;
  ta.close(); tb.close();

  /* ---------- verify DB rows ---------- */
  await sleep(1500);
  for (const [label, mid] of [['autobus', matchId], ['trivia', tMatchId]]) {
    const m = await (await fetch(`${SB}/rest/v1/party_matches?id=eq.${mid}&select=*`, { headers: sbHeaders })).json();
    const ps = await (await fetch(`${SB}/rest/v1/party_match_players?match_id=eq.${mid}&select=*&order=rank.asc`, { headers: sbHeaders })).json();
    check(`${label} match row in Supabase`, m.length === 1 && m[0].winner_id === A.id && Array.isArray(m[0].rounds) && m[0].rounds.length === 2,
      m.length ? `mode=${m[0].mode} rounds=${m[0].rounds.length}` : 'missing');
    check(`${label} match_players rows`, ps.length === 2 && ps[0].is_winner === true && ps[0].rank === 1, JSON.stringify(ps.map(p => ({ s: p.score, r: p.rank, w: p.is_winner }))));
  }

  /* ---------- room full + reconnect priority + host leave ---------- */
  const fcode = await createRoom(A, { mode: 'autobus', packId: 'autobus-classic', rounds: 1, roundSeconds: 30, graceSeconds: 2, triviaSeconds: 30, wagerEnabled: true, allLetters: false });
  const fillers = [];
  const host = new Client(A, fcode); await host.connect(); fillers.push(host);
  const extraUsers = [];
  for (let i = 0; i < 11; i++) {
    const u = await makeUser(`elso7ab.test.f${i}@gmail.com`, `Filler ${i}`);
    extraUsers.push(u);
    const c = new Client(u, fcode); await c.connect(); fillers.push(c);
  }
  await host.waitFor((s) => s.players.length === 12, 'room at cap 12');
  check('room filled to 12', true);
  const late = await makeUser('elso7ab.test.late@gmail.com', 'Late');
  const lateC = new Client(late, fcode); await lateC.connect();
  await lateC.waitError('ROOM_FULL');
  check('13th join -> ROOM_FULL', true);
  lateC.close();
  // disconnect a seated player; new join still full; seated reconnect gets priority
  fillers[5].close(); await sleep(600);
  const late2 = new Client(late, fcode); await late2.connect();
  await late2.waitError('ROOM_FULL');
  check('seat held while disconnected (still full)', true);
  late2.close();
  const back = new Client(extraUsers[4], fcode); await back.connect();
  await back.waitFor((s) => s.players.length === 12, 'reconnect at cap');
  check('reconnect priority over new joins at cap', back.state.selfId === extraUsers[4].id);
  // host leave closes room
  host.intent('leave');
  await back.waitFor((s) => s.phase === 'closed', 'closed after host leave');
  check('host leave -> phase closed, reason host-left', back.state.closedReason === 'host-left');
  const after = await getRoom(A, fcode);
  check('GET closed room reports closed phase', after.body.phase === 'closed');
  const joinClosed = new Client(B, fcode); await joinClosed.connect();
  await joinClosed.waitError('ROOM_CLOSED');
  check('join closed room -> ROOM_CLOSED', true);
  for (const c of fillers) c.close();
  back.close(); joinClosed.close();

  const failed = results.filter((r) => !r.ok);
  const md = `# Elso7ab Party backend test results\n\nRun: ${new Date().toISOString()}\nWorker: ${WORKER}\n\n` +
    results.map((r) => `- ${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`).join('\n') +
    `\n\nTotal: ${results.length - failed.length}/${results.length} passed.\n`;
  writeFileSync(new URL('../test-results.md', import.meta.url), md);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
}

main().catch((e) => { console.error('TEST ERROR', e); process.exitCode = 1; });
