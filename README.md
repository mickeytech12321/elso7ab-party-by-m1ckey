# Elso7ab Party — الصحاب Party by m1ckey

An Arabic party-game platform in the spirit of Sporcle Party: friends join a room with a 6-character code, pick a mode and a content pack, and compete in fast, funny rounds. Arabic (Egyptian dialect) is the default UI language with full RTL; an EN toggle flips the interface to English while game content stays Arabic.

## Modes

- **Autobus Complete (أتوبيس كومبليت)** — a letter drops, fill every category, first to finish presses «أتوبيس كومبليت!» and starts a 10-second grace countdown. Unique answer = 10, duplicate = 5, empty/wrong-letter = 0 (Arabic normalization: diacritics/tatweel ignored, ة/ه, ي/ى, إ/ا/آ, ؤ/و, ئ/ي unified, leading «ال» ignored). The host can override any answer's validity and scores recompute.
- **Trivia Wager (رهان المعرفة)** — write-in answers with a 1–10 confidence wager. Correct = +wager, wrong = −wager. The host can override correctness on the reveal screen.

Play online (rooms up to 12 players), solo against the clock with personal bests, or pass-the-phone with 2–6 players on one device.

## How to run

```bash
npm install
cp .env.example .env.local   # fill in Supabase + Turnstile + Worker values
npm run dev                  # http://localhost:3000
npm run build                # production build
npm run lint                 # eslint (flat config)
npm run typecheck            # tsc --noEmit
npx tsx scripts/verify-engine.ts   # engine + mock-match verification
```

Without `NEXT_PUBLIC_PARTY_WORKER_URL`, `/play` falls back to a local MockTransport with bots so the full online flow is demoable offline. Without Supabase env vars the app runs in demo mode (solo/local/landing fully work; online uses the mock).

## Architecture

Hybrid backend: **Supabase** for accounts and persistent data, **Cloudflare Workers + Durable Objects** for realtime rooms (one DO per room). The binding client/backend contract is `docs/realtime-contract.md`.

- `lib/protocol.ts` — contract v1 types: `RoomSettings`, `RoomState`, client intents, server messages.
- `lib/transport.ts` — `RealtimeTransport` interface with `CloudflareTransport` (HTTP create/check + WebSocket with auth first frame, reconnect with token refresh) and `MockTransport` (complete local room simulation with bots). UI only talks to the interface.
- `lib/engine.ts` — pure shared game logic: Autobus scoring, trivia checking, letter pool (excludes ظ ذ ث ض unless allLetters), bot brains. The Worker runs the same rules server-side.
- `lib/normalize.ts` — Arabic text normalization for answer matching.
- `lib/supabase.ts`, `lib/auth.ts`, `lib/auth-context.tsx` — Supabase browser client, Turnstile-aware auth helpers (captchaToken in signIn/signUp options), profiles-row ensuring, `/auth/callback` handling PKCE `?code=` and `?token_hash=` magiclink/signup/recovery flows.
- `lib/content.ts` — loads packs/questions from Supabase `party_packs`/`party_questions` when available, falling back to bundled seed data in `data/`.
- `lib/persistence.ts` — solo bests + local match history in localStorage; online stats read from `party_match_players`/`party_matches` (written by the Worker).
- `lib/i18n.tsx` — AR (Egyptian dialect, RTL, default) + EN (LTR) dictionary and language context. Game content stays Arabic in both languages.
- `lib/room-code.ts` — 6-character unambiguous room codes, `MAX_PLAYERS = 12`.

## Routes

`/` landing with interactive mini-demo · `/play` online rooms · `/solo` · `/local` pass-and-play · `/how-to-play` · `/login` `/signup` `/auth/callback` · `/profile` · `/offline` + PWA manifest/icons/service worker · branded 404.

## Adding a mode or pack

- **Pack:** add an entry to `data/autobus-content.ts` or `data/trivia-content.ts` (stable ids), or insert published rows into Supabase `party_packs`/`party_questions` — the client picks them up automatically.
- **Mode:** add the mode id to `lib/types.ts`, settings handling in `lib/protocol.ts`, scoring in `lib/engine.ts`, round/reveal views under `components/play/`, and wire intents in `lib/transport.ts` + the Worker.

## Environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (gaming project) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable anon key (never the service key) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key; email auth is disabled without it |
| `NEXT_PUBLIC_PARTY_WORKER_URL` | Realtime Worker base URL; absent = mock demo mode |
