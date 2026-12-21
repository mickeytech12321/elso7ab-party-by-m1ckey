# Elso7ab Party realtime contract v1

This is the binding contract between the Next.js client and the Cloudflare Worker/PartyRoom Durable Object.

## HTTP

Base URL comes from `NEXT_PUBLIC_PARTY_WORKER_URL` (for example `https://elso7ab-rooms.<subdomain>.workers.dev`). All HTTP calls require `Authorization: Bearer <Supabase access token>` and return JSON. CORS allows the production/preview app origins and localhost during development.

- `POST /rooms` body `{ displayName: string, settings: RoomSettings }` → `201 { code: string }`. The code is exactly 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no 0/O/1/I/l). The caller becomes host.
- `GET /rooms/:code` → `{ code, exists: true, phase, playerCount, maxPlayers: 12, full, settings }`, or 404 `{ error: { code: "ROOM_NOT_FOUND", message } }`.
- `GET /health` → `{ ok: true, service: "elso7ab-rooms", protocolVersion: 1 }` (no auth needed).

## WebSocket

Connect to `wss://<worker>/rooms/:code/ws`. The browser cannot set an Authorization header on WebSocket, so the first frame must arrive within 5 seconds:

```json
{ "type": "auth", "payload": { "protocolVersion": 1, "accessToken": "...", "displayName": "..." } }
```

The Worker/DO verifies the JWT via Supabase JWKS (`iss`, `aud`, `exp`, signature), derives `playerId` only from the token `sub`, loads the unified profile display name as fallback, then sends a personalized `room-state`. Invalid/expired token → `error` code `UNAUTHORIZED` and close. Full room → `error` code `ROOM_FULL` and close. Nonexistent/closed room → `ROOM_NOT_FOUND` / `ROOM_CLOSED`.

Reconnect: same flow with a fresh token; the DO restores the same player seat/score/submission state and marks the player connected again. Reconnecting players have priority over new joins when the room is at cap.

## Client intents

All are `{ type, payload }`. The server ignores any client-supplied player id.

- `ready` `{ ready: boolean }`
- `update-settings` `{ settings: RoomSettings }` (host only, lobby phase only)
- `start-game` `{}` (host only; uses current room settings)
- `submit-answers` `{ answers: Record<categoryId, string> }` (Autobus; may be sent repeatedly during the round; latest wins)
- `press-complete` `{}` (Autobus; only when the sender has every category non-empty; starts the grace countdown once)
- `submit-answer` `{ answer: string, wager: number }` (Trivia; wager integer 1–10, or 1 when wagering disabled; one submission per question, latest before deadline wins)
- `host-override` `{ playerId: string, categoryId?: string, valid: boolean }` (host only, reveal phase; Autobus uses categoryId, Trivia omits it; scores recompute)
- `next-round` `{}` (host only, reveal phase; advances or finishes)
- `rematch` `{}` (host only, finished phase; resets scores and starts a fresh match with same settings)
- `leave` `{}`
- `ping` `{}` → server replies `pong`

## Server messages

- `room-state` `{ state: RoomState }` — full personalized snapshot after every change.
- `error` `{ code: string, message: string }` — codes include `UNAUTHORIZED`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `ROOM_CLOSED`, `NOT_HOST`, `BAD_PHASE`, `INVALID_MESSAGE`, `SERVICE_BUSY`.
- `pong` `{}`

## RoomState

```ts
interface RoomState {
  protocolVersion: 1;
  code: string;
  phase: 'lobby' | 'playing' | 'grace' | 'reveal' | 'finished' | 'closed';
  hostId: string;
  selfId: string;
  players: Array<{
    id: string;
    displayName: string;
    hue: number;
    isBot: boolean;
    connected: boolean;
    ready: boolean;
    score: number;
    submitted: boolean;
  }>;
  settings: {
    mode: 'autobus' | 'trivia';
    packId: string;
    rounds: number;
    roundSeconds: number;
    graceSeconds: number;
    triviaSeconds: number;
    wagerEnabled: boolean;
    allLetters: boolean;
  };
  round: {
    index: number; // 1-based current round/question; 0 in lobby
    total: number;
    letter?: string;
    categories?: Array<{ id: string; name: string; emoji: string }>;
    question?: { id: string; text: string };
    endsAt: number; // epoch ms; 0 when no timer
    graceEndsAt?: number;
  };
  reveal?: {
    correctAnswer?: string; // trivia only, reveal phase only
    results: Record<string, {
      answers?: Record<string, string>;
      answer?: string;
      wager?: number;
      correct?: boolean;
      points: number;
      verdicts?: Record<string, 'unique' | 'duplicate' | 'wrong-letter' | 'invalid' | 'empty'>;
      overridden?: Record<string, boolean>;
    }>;
    leaderboard: Array<{ playerId: string; displayName: string; score: number }>;
  };
  winnerId?: string;
  matchId: string;
  createdAt: number;
  closedReason?: string;
}
```

Rules:
- Correct trivia answers and accepted variants never appear before reveal.
- Deadlines are server epoch-ms; clients only render `endsAt - Date.now()`.
- Autobus scoring: normalized answer must start with the round letter (after normalization, ignoring leading «ال»); unique normalized answer = 10, duplicate = 5, empty/wrong-letter/invalid = 0. Host override flips a category answer between valid and invalid; duplicate groups recompute among valid answers.
- Trivia scoring: normalized write-in checked against accepted variants; correct = +wager, wrong = −wager. Host override flips correctness.
- Host leaves → room closes (`phase: 'closed'`, reason `host-left`) per Mickey's standing rule for party rooms. Non-host leaves → seat removed in lobby; during a match the player is marked disconnected/left and their submitted answers stand.
- Match end: DO writes `party_matches` + `party_match_players` to Supabase idempotently by `matchId`, then broadcasts `finished`.
- Capacity: there is no visible queue. If admission fails with `ROOM_FULL`/`SERVICE_BUSY`, the client keeps the play screen open, retries in the background, and offers solo/local meanwhile.
- Late joins: a new player who joins after the match started is admitted with `status: 'waiting'` (the 12-player cap counts waiting players). Waiting players receive state snapshots and spectate (round progress, standings) but cannot submit answers, press complete, or be host-overridden, and they never block trivia early reveal. At the next round boundary (next Autobus letter / next trivia question) they become `active` automatically with score 0; joining during the final round keeps them waiting through the results, and they become active in the rematch. Only players who played at least one round get a `party_match_players` row and can win the match. Reconnecting restores the same status (waiting stays waiting until its round arrives).

## Supabase tables (project tggilftggqetcxiadxwd)

- `party_packs(id text pk, kind text, name text, emoji text, blurb text, categories jsonb, published boolean, sort int, created_at timestamptz)`
- `party_questions(id text pk, pack_id text fk, question text, answer text, accepted jsonb, hint text, sort int, published boolean)`
- `party_matches(id uuid pk, room_code text, mode text, pack_id text, host_id uuid, winner_id uuid, settings jsonb, rounds jsonb, started_at timestamptz, finished_at timestamptz)`
- `party_match_players(match_id uuid fk, player_id uuid, display_name text, score int, rank int, is_winner bool, primary key(match_id, player_id))`

RLS: packs/questions readable when published; matches/match_players readable by participants; all writes server-side only (service key in the Worker).
