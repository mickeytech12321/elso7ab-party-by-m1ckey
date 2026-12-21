# Elso7ab Party backend (hybrid)

- **Supabase** (`tggilftggqetcxiadxwd`, "m1ckey real time gaming"): unified accounts, `profiles`, content (`party_packs`, `party_questions`), results (`party_matches`, `party_match_players`). Schema + seed: `supabase/party-schema.sql` (idempotent; regenerate seed with `node scripts/gen-seed.mjs` after editing `data/`).
- **Cloudflare Worker** `elso7ab-rooms` + **PartyRoom** Durable Object (SQLite): one DO per room, hibernatable WebSockets, server-authoritative scoring/timers. Source: `worker/worker.js`; deploy: `node scripts/deploy-worker.mjs` (fetches the Supabase service key via the Management API at deploy time and sets it as a Worker secret; never commit it).
- Contract: `docs/realtime-contract.md`. Frontend env: `NEXT_PUBLIC_PARTY_WORKER_URL=https://elso7ab-rooms.by-m1ckey.workers.dev`.
- Tests: `node scripts/test-worker-e2e.mjs` and `node scripts/test-worker-extra.mjs` (create test users via Auth admin; verify matches land in Supabase).

Rules enforced server-side: 6-char unambiguous room codes, 12-player cap, per-room display names, host override, host-leave closes the room, trivia answers never sent before reveal, results written idempotently by matchId.
