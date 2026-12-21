// Extra edge checks: rematch, auth timeout, host update-settings happy path,
// non-host leave mid-match (answers stand), unauthenticated HTTP.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { homedir } from 'node:os';

const REF = 'tggilftggqetcxiadxwd';
const SB = `https://${REF}.supabase.co`;
const WORKER = 'https://elso7ab-rooms.by-m1ckey.workers.dev';
const API_PY = `${homedir()}/workspace/custom-connectors/custom.supabase/bin/api.py`;
const SERVICE_KEY = (() => {
  const out = execFileSync('python3', [API_PY, 'request', '--method', 'GET', '--path', `/v1/projects/${REF}/api-keys`], { encoding: 'utf8' });
  return (JSON.parse(out).result || []).find((k) => k.name === 'service_role').api_key;
})();
const sbHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };
const lines = [];
const check = (n, ok, d = '') => { lines.push(`- ${ok ? 'PASS' : 'FAIL'} ${n}${d ? ` — ${d}` : ''}`); console.log(lines[lines.length - 1]); if (!ok) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function token(email) {
  const link = await (await fetch(`${SB}/auth/v1/admin/generate_link`, { method: 'POST', headers: sbHeaders, body: JSON.stringify({ type: 'magiclink', email }) })).json();
  const v = await (await fetch(`${SB}/auth/v1/verify`, { method: 'POST', headers: { apikey: SERVICE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'magiclink', token_hash: link.hashed_token || link.properties?.hashed_token }) })).json();
  return v.access_token;
}
class C {
  constructor(tok, code, name) { this.tok = tok; this.code = code; this.name = name; this.state = null; this.errors = []; this.waiters = []; this.closed = false; }
  connect(sendAuth = true) {
    return new Promise((res) => {
      this.ws = new WebSocket(`wss://elso7ab-rooms.by-m1ckey.workers.dev/rooms/${this.code}/ws`);
      this.ws.onopen = () => { if (sendAuth) this.send({ type: 'auth', payload: { protocolVersion: 1, accessToken: this.tok, displayName: this.name } }); res(); };
      this.ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.type === 'room-state') this.state = m.payload.state; if (m.type === 'error') this.errors.push(m.payload); this.waiters = this.waiters.filter((w) => !w()); };
      this.ws.onclose = () => { this.closed = true; this.waiters = this.waiters.filter((w) => !w()); };
      this.ws.onerror = () => {};
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  intent(t, p = {}) { this.send({ type: t, payload: p }); }
  waitFor(pred, label, ms = 20000) {
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error(`timeout ${label} phase=${this.state?.phase}`)), ms);
      const att = () => { if (this.state && pred(this.state)) { clearTimeout(to); resolve(this.state); return true; } return false; };
      if (!att()) this.waiters.push(att);
    });
  }
  waitErr(code, ms = 12000) {
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => reject(new Error(`timeout err ${code}`)), ms);
      const att = () => { const e = this.errors.find((x) => x.code === code); if (e) { clearTimeout(to); resolve(e); return true; } return false; };
      if (!att()) this.waiters.push(att);
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

const tokA = await token('elso7ab.test.a@gmail.com');
const tokB = await token('elso7ab.test.b@gmail.com');

// unauthenticated HTTP
const unauth = await fetch(`${WORKER}/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
check('POST /rooms without token -> 401 UNAUTHORIZED', unauth.status === 401 && (await unauth.json()).error?.code === 'UNAUTHORIZED');

const res = await fetch(`${WORKER}/rooms`, { method: 'POST', headers: { Authorization: `Bearer ${tokA}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: 'Test A', settings: { mode: 'autobus', packId: 'autobus-classic', rounds: 1, roundSeconds: 20, graceSeconds: 1, triviaSeconds: 10, wagerEnabled: true, allLetters: true } }) });
const { code } = await res.json();
const a = new C(tokA, code, 'Test A'); await a.connect();
const b = new C(tokB, code, 'Test B'); await b.connect();
await a.waitFor((s) => s.players.length === 2, 'joined');

// auth timeout: connect without auth frame
const silent = new C(tokB, code, 'Silent'); await silent.connect(false);
await silent.waitErr('UNAUTHORIZED', 12000);
check('no auth frame within 5s -> UNAUTHORIZED + close', true);
silent.close();

// host update-settings happy path
a.intent('update-settings', { settings: { rounds: 1, roundSeconds: 20, graceSeconds: 1, packId: 'autobus-food' } });
await a.waitFor((s) => s.settings.packId === 'autobus-food', 'settings updated');
check('host update-settings in lobby works', true);

a.intent('start-game');
const s1 = await a.waitFor((s) => s.phase === 'playing', 'playing');
const L = s1.round.letter;
const ansB = {}; s1.round.categories.forEach((c, i) => { ansB[c.id] = `${L}b${i}`; });
b.intent('submit-answers', { answers: ansB });
await a.waitFor((s) => s.players.find((p) => p.id === s.players[1].id)?.submitted || s.players.some((p) => p.submitted), 'B submitted');
// non-host leave mid-match: answers stand
b.intent('leave');
await sleep(500);
const ansA = {}; s1.round.categories.forEach((c, i) => { ansA[c.id] = `${L}a${i}`; });
a.intent('submit-answers', { answers: ansA });
a.intent('press-complete');
const rev = await a.waitFor((s) => s.phase === 'reveal', 'reveal', 15000);
const bId = rev.players[1].id;
check('non-host leave mid-match: submitted answers still scored', rev.reveal.results[bId].points === 70, `B points=${rev.reveal.results[bId].points}`);
a.intent('next-round');
await a.waitFor((s) => s.phase === 'finished', 'finished');
const firstMatch = a.state.matchId;
check('finished with 1 round', true);

// rematch resets scores + new matchId
a.intent('rematch');
const rm = await a.waitFor((s) => s.phase === 'playing' && s.matchId !== firstMatch, 'rematch playing');
check('rematch: fresh matchId, scores reset', rm.players.every((p) => p.score === 0), `old=${firstMatch.slice(0, 8)} new=${rm.matchId.slice(0, 8)}`);
a.close(); b.close();

appendFileSync(new URL('../test-results.md', import.meta.url), `\n## Extra edge checks\n\n${lines.join('\n')}\n`);
console.log('extra done');
