/**
 * Local persistence (solo bests, local match history) + Supabase stats reads.
 * Online match results are written by the Worker into party_matches /
 * party_match_players; the profile page reads them from there.
 */

import { getSupabase } from '@/lib/supabase';
import type { ModeId } from '@/lib/types';

export interface SoloBest {
  mode: ModeId;
  packId: string;
  score: number;
  rounds: number;
  at: number;
}

export interface LocalMatchRecord {
  matchId: string;
  mode: ModeId;
  packId: string;
  finishedAt: number;
  players: Array<{ id: string; displayName: string; score: number; isWinner: boolean }>;
  winnerId: string;
  context: 'solo' | 'local' | 'online-mock';
}

const BESTS_KEY = 'elso7ab-solo-bests';
const MATCHES_KEY = 'elso7ab-local-matches';
const NAME_KEY = 'elso7ab-display-name';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full/unavailable — non-fatal
  }
}

export function loadSoloBests(): SoloBest[] {
  if (typeof window === 'undefined') return [];
  return readJson<SoloBest[]>(BESTS_KEY, []);
}

export function soloBestFor(mode: ModeId, packId: string): SoloBest | null {
  return loadSoloBests().find((b) => b.mode === mode && b.packId === packId) ?? null;
}

/** Save a solo score; returns true when it is a new personal best. */
export function saveSoloScore(mode: ModeId, packId: string, score: number, rounds: number): boolean {
  const bests = loadSoloBests();
  const existing = bests.find((b) => b.mode === mode && b.packId === packId);
  if (existing && existing.score >= score) return false;
  const next = bests.filter((b) => !(b.mode === mode && b.packId === packId));
  next.push({ mode, packId, score, rounds, at: Date.now() });
  writeJson(BESTS_KEY, next);
  return true;
}

export function saveLocalMatch(record: LocalMatchRecord): void {
  const matches = readJson<LocalMatchRecord[]>(MATCHES_KEY, []);
  matches.unshift(record);
  writeJson(MATCHES_KEY, matches.slice(0, 30));
}

export function loadLocalMatches(): LocalMatchRecord[] {
  if (typeof window === 'undefined') return [];
  return readJson<LocalMatchRecord[]>(MATCHES_KEY, []);
}

export function loadDisplayName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDisplayName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}

export interface OnlineStats {
  games: number;
  wins: number;
  bestScore: number;
  recent: Array<{
    matchId: string;
    mode: string;
    packId: string;
    score: number;
    rank: number;
    isWinner: boolean;
    finishedAt: string | null;
  }>;
}

export async function loadOnlineStats(userId: string): Promise<OnlineStats> {
  const empty: OnlineStats = { games: 0, wins: 0, bestScore: 0, recent: [] };
  const supabase = getSupabase();
  if (!supabase) return empty;
  const { data, error } = await supabase
    .from('party_match_players')
    .select('match_id, score, rank, is_winner, party_matches(mode, pack_id, finished_at)')
    .eq('player_id', userId)
    .order('match_id', { ascending: false })
    .limit(50);
  if (error || !data) return empty;
  const rows = data as Array<Record<string, unknown>>;
  const recent = rows.map((row) => {
    const match = (typeof row.party_matches === 'object' && row.party_matches !== null
      ? (row.party_matches as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    return {
      matchId: String(row.match_id ?? ''),
      mode: String(match.mode ?? ''),
      packId: String(match.pack_id ?? ''),
      score: Number(row.score ?? 0),
      rank: Number(row.rank ?? 0),
      isWinner: row.is_winner === true,
      finishedAt: typeof match.finished_at === 'string' ? match.finished_at : null,
    };
  }).sort((a, b) => String(b.finishedAt ?? '').localeCompare(String(a.finishedAt ?? '')));
  return {
    games: rows.length,
    wins: rows.filter((r) => r.is_winner === true).length,
    bestScore: rows.reduce((max, r) => Math.max(max, Number(r.score ?? 0)), 0),
    recent: recent.slice(0, 10),
  };
}
