// Generates backend/supabase/party-schema.sql (schema + RLS + seed) from the
// takeover TS content files. Run: node scripts/gen-seed.mjs
import { writeFileSync } from 'node:fs';
import { AUTOBUS_CONTENT } from '../../takeover/data/autobus-content.ts';
import { TRIVIA_CONTENT } from '../../takeover/data/trivia-content.ts';

const q = (s) => `'${String(s ?? '').replace(/'/g, "''")}'`;
const j = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;

const schema = `-- Elso7ab Party schema (idempotent). Project tggilftggqetcxiadxwd.
-- Contract: takeover/docs/realtime-contract.md

create table if not exists public.party_packs (
  id text primary key,
  kind text not null check (kind in ('autobus','trivia')),
  name text not null,
  emoji text not null default '',
  blurb text not null default '',
  categories jsonb not null default '[]'::jsonb,
  published boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.party_questions (
  id text primary key,
  pack_id text not null references public.party_packs(id) on delete cascade,
  question text not null,
  answer text not null,
  accepted jsonb not null default '[]'::jsonb,
  hint text,
  sort int not null default 0,
  published boolean not null default true
);

create table if not exists public.party_matches (
  id uuid primary key,
  room_code text not null,
  mode text not null check (mode in ('autobus','trivia')),
  pack_id text not null,
  host_id uuid not null,
  winner_id uuid,
  settings jsonb not null default '{}'::jsonb,
  rounds jsonb not null default '[]'::jsonb,
  started_at timestamptz,
  finished_at timestamptz
);

create table if not exists public.party_match_players (
  match_id uuid not null references public.party_matches(id) on delete cascade,
  player_id uuid not null,
  display_name text not null default '',
  score int not null default 0,
  rank int not null default 0,
  is_winner boolean not null default false,
  primary key (match_id, player_id)
);

create index if not exists party_match_players_player_idx on public.party_match_players(player_id);
create index if not exists party_matches_finished_idx on public.party_matches(finished_at);
create index if not exists party_questions_pack_idx on public.party_questions(pack_id);

alter table public.party_packs enable row level security;
alter table public.party_questions enable row level security;
alter table public.party_matches enable row level security;
alter table public.party_match_players enable row level security;

-- Participant check without RLS recursion (security definer bypasses RLS inside).
create or replace function public.party_is_participant(mid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.party_match_players p where p.match_id = mid and p.player_id = auth.uid()) $$;

drop policy if exists party_packs_read on public.party_packs;
create policy party_packs_read on public.party_packs
  for select to anon, authenticated using (published);

drop policy if exists party_questions_read on public.party_questions;
create policy party_questions_read on public.party_questions
  for select to anon, authenticated using (published);

drop policy if exists party_matches_read on public.party_matches;
create policy party_matches_read on public.party_matches
  for select to authenticated using (public.party_is_participant(id));

drop policy if exists party_match_players_read on public.party_match_players;
create policy party_match_players_read on public.party_match_players
  for select to authenticated using (public.party_is_participant(match_id));
-- No client write policies: all writes go through the Worker service key.

`;

// Content cleanup overrides (frontend track is cleaning the data files in
// parallel; these keep Supabase free of garbage text until that lands).
// Once the data files are clean these overrides become no-ops in effect.
const BLURB_FIX = {
  'autobus-classic': 'الكلاسيكيات اللي كلنا عارفينها: اسم وحيوان ونبات وبلد',
  'autobus-egypt': 'مصري على الآخر: أكلة ومحافظة وفيلم ولاعب كورة',
  'autobus-food': 'كل اللي يتاكل ويتشرب: أكلة ومشروب وفاكهة وحلو',
  'autobus-animal': 'عالم الحيوان كله: بري وطيور وبحري وأليف',
  'autobus-cinema': 'أفلام ومسلسلات وممثلين ومخرجين من مصر والعالم',
};
const CATEGORY_FIX = {
  'autobus-cinema:c7': 'مخرج',
  'autobus-animal:c6': 'حيوان مفترس',
  'autobus-animal:c7': 'طائر مش بيطير',
};
const cleanPack = (p) => ({
  ...p,
  blurb: BLURB_FIX[p.id] ?? p.blurb,
  categories: p.categories.map((c) => ({ ...c, name: CATEGORY_FIX[`${p.id}:${c.id}`] ?? c.name })),
});

let seed = '-- Seed (upsert)\n';
const packRows = [];
AUTOBUS_CONTENT.map(cleanPack).forEach((p, i) => {
  packRows.push(`(${q(p.id)}, 'autobus', ${q(p.name)}, ${q(p.emoji)}, ${q(p.blurb)}, ${j(p.categories)}, true, ${i})`);
});
TRIVIA_CONTENT.forEach((p, i) => {
  packRows.push(`(${q(p.id)}, 'trivia', ${q(p.name)}, ${q(p.emoji)}, ${q(p.blurb)}, '[]'::jsonb, true, ${100 + i})`);
});
seed += `insert into public.party_packs (id, kind, name, emoji, blurb, categories, published, sort) values\n${packRows.join(',\n')}\non conflict (id) do update set kind=excluded.kind, name=excluded.name, emoji=excluded.emoji, blurb=excluded.blurb, categories=excluded.categories, published=excluded.published, sort=excluded.sort;\n\n`;

const qRows = [];
for (const p of TRIVIA_CONTENT) {
  p.questions.forEach((qq, i) => {
    qRows.push(`(${q(`${p.id}-${i + 1}`)}, ${q(p.id)}, ${q(qq.q)}, ${q(qq.a)}, ${j(qq.accepted)}, ${qq.hint ? q(qq.hint) : 'null'}, ${i}, true)`);
  });
}
seed += `insert into public.party_questions (id, pack_id, question, answer, accepted, hint, sort, published) values\n${qRows.join(',\n')}\non conflict (id) do update set pack_id=excluded.pack_id, question=excluded.question, answer=excluded.answer, accepted=excluded.accepted, hint=excluded.hint, sort=excluded.sort, published=excluded.published;\n`;

writeFileSync(new URL('../supabase/party-schema.sql', import.meta.url), schema + seed);
console.log(`packs=${packRows.length} questions=${qRows.length} sqlBytes=${(schema + seed).length}`);
