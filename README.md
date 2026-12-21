# Elso7ab Party — الصحاب Party

An Arabic party-game platform in the spirit of Sporcle Party: friends join a room with a code, pick a game mode and a content pack, and compete in fast, funny rounds. It is a platform with multiple modes, not a single game.

## Two Modes Shipped in v1

### 🚌 Autobus Complete (أتوبيس كومبليت)
The classic Egyptian paper game, online. Pick a letter, fill 7 categories (Boy name, Girl name, Animal, Plant, Object, Country, Job), be the first to complete your autobus and shout "أتوبيس كومبليت!" to start the 10-second grace countdown.

### 🧠 Trivia Wager (رهان المعرفة)
Sporcle Party-style trivia with confidence wagering. Each question: a write-in answer input, a wager selector 1–10 ("قد إيه واثق؟"), and a 30-second timer. Correct answer earns the wagered points; wrong answer loses them. Host can override any player's correctness on the reveal screen.

## How to Run

```bash
npm install
npm run dev     # starts dev server at http://localhost:3000
npm run build   # produces production build
```

## Architecture

- **Next.js 15 App Router** with TypeScript strict mode
- **All game/content data** in editable data files under `data/` (packs, questions, categories)
- **Game logic** in pure functions under `lib/` (normalization, scoring, round state machines), separate from UI components
- **Room/session state** behind `lib/transport.ts` abstraction with:
  - `MockTransport` — bots + local simulation (for demo, offline, solo)
  - `TODO(backend)` marker where real WebSocket → Cloudflare Workers + Durable Objects will plug in
- **`lib/protocol.ts`** — Versioned, typed message format (ClientIntent ↔ ServerResponse, protocolVersion: 1)
- **`lib/auth.ts`** — Auth stubs marked `// TODO(backend): Supabase` (getAccessToken, getPlayerIdentity, isAuthenticated, signOut)
- **`lib/persistence.ts`** — Persistence stubs marked `// TODO(backend): Supabase` (saveMatchResult, loadPlayerStats, createRoomRecord, updatePlayerStats)
- **`components/shared/Navbar.tsx`** — Language toggle (AR↔EN, persists in localStorage)
- **`app/layout.tsx`** — RootLayout provides `<html lang="ar" dir="rtl">`; page content in `app/page.tsx`

## Known Gaps (v1)

- `/play` — lobby flow stubbed (create-room, code input, mock bots, host controls — WIP)
- `/solo` — solo practice stubbed (both modes, clock, scoring — WIP)
- `/local` — pass-the-phone for 2–6 players on one device, both modes (WIP)
- `/how-to-play` — real rules content for both modes (WIP)
- Styling under repair from recent layout fixes

## Live Demo

A mini Autobus Complete round is embedded in the landing page: pick a letter, fill 7 categories, press "Start" and watch the 10-second grace countdown. Both modes can be demoed end-to-end with mock bot players.
