/**
 * Content loading: Supabase party_packs / party_questions when available,
 * bundled seed data as offline fallback.
 */

import { AUTOBUS_PACKS } from '@/data/autobus-content';
import { TRIVIA_PACKS } from '@/data/trivia-content';
import { getSupabase } from '@/lib/supabase';
import type { AutobusCategory, AutobusPack, CategoryGroup, TriviaPack, TriviaQuestion } from '@/lib/types';

export interface PartyContent {
  autobusPacks: AutobusPack[];
  triviaPacks: TriviaPack[];
  source: 'supabase' | 'bundled';
}

const BUNDLED: PartyContent = { autobusPacks: AUTOBUS_PACKS, triviaPacks: TRIVIA_PACKS, source: 'bundled' };

let cache: PartyContent | null = null;
let inflight: Promise<PartyContent> | null = null;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** DB pack names may carry an emoji suffix; the UI renders emoji separately. */
function cleanPackName(name: string): string {
  return name.replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim() || name;
}

function parseCategories(raw: unknown): AutobusCategory[] {
  if (!Array.isArray(raw)) return [];
  const groups: CategoryGroup[] = ['name', 'animal', 'plant', 'object', 'country', 'job', 'food', 'drink', 'fruit', 'veg', 'dessert', 'movie', 'series', 'person', 'song', 'place', 'misc'];
  return raw.flatMap((item, i) => {
    const rec = asRecord(item);
    if (!rec) return [];
    const groupRaw = asString(rec.group, 'misc');
    const group = (groups as string[]).includes(groupRaw) ? (groupRaw as CategoryGroup) : 'misc';
    return [{
      id: asString(rec.id, `c${i + 1}`),
      name: asString(rec.name),
      emoji: asString(rec.emoji, '🎲'),
      group,
    }];
  }).filter((c) => c.name.length > 0);
}

function parseAccepted(raw: unknown, fallback: string): string[] {
  if (Array.isArray(raw)) {
    const list = raw.filter((v): v is string => typeof v === 'string' && v.length > 0);
    if (list.length > 0) return list;
  }
  return fallback ? [fallback] : [];
}

async function loadFromSupabase(): Promise<PartyContent | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const [packsRes, questionsRes] = await Promise.all([
    supabase.from('party_packs').select('id,kind,name,emoji,blurb,categories,sort').eq('published', true).order('sort', { ascending: true }),
    supabase.from('party_questions').select('id,pack_id,question,answer,accepted,hint,sort').eq('published', true).order('sort', { ascending: true }),
  ]);
  if (packsRes.error || !packsRes.data || packsRes.data.length === 0) return null;

  const questionsByPack = new Map<string, TriviaQuestion[]>();
  if (!questionsRes.error && questionsRes.data) {
    for (const row of questionsRes.data) {
      const rec = row as Record<string, unknown>;
      const packId = asString(rec.pack_id);
      const answer = asString(rec.answer);
      const list = questionsByPack.get(packId) ?? [];
      list.push({
        id: asString(rec.id),
        q: asString(rec.question),
        a: answer,
        accepted: parseAccepted(rec.accepted, answer),
        hint: asString(rec.hint) || undefined,
      });
      questionsByPack.set(packId, list);
    }
  }

  const autobusPacks: AutobusPack[] = [];
  const triviaPacks: TriviaPack[] = [];
  for (const row of packsRes.data) {
    const rec = row as Record<string, unknown>;
    const id = asString(rec.id);
    const kind = asString(rec.kind);
    const name = cleanPackName(asString(rec.name));
    const emoji = asString(rec.emoji, '🎲');
    const blurb = asString(rec.blurb);
    if (kind === 'autobus') {
      const categories = parseCategories(rec.categories);
      if (categories.length > 0) autobusPacks.push({ id, kind: 'autobus', name, emoji, blurb, categories });
    } else if (kind === 'trivia') {
      const questions = questionsByPack.get(id) ?? [];
      if (questions.length > 0) triviaPacks.push({ id, kind: 'trivia', name, emoji, blurb, questions });
    }
  }
  if (autobusPacks.length === 0 && triviaPacks.length === 0) return null;
  return {
    autobusPacks: autobusPacks.length > 0 ? autobusPacks : AUTOBUS_PACKS,
    triviaPacks: triviaPacks.length > 0 ? triviaPacks : TRIVIA_PACKS,
    source: 'supabase',
  };
}

export async function loadContent(): Promise<PartyContent> {
  if (cache) return cache;
  if (!inflight) {
    inflight = (async () => {
      try {
        const remote = await loadFromSupabase();
        cache = remote ?? BUNDLED;
      } catch {
        cache = BUNDLED;
      }
      return cache;
    })();
  }
  return inflight;
}

export function bundledContent(): PartyContent {
  return BUNDLED;
}

export function findAutobusPack(content: PartyContent, packId: string): AutobusPack {
  return content.autobusPacks.find((p) => p.id === packId) ?? content.autobusPacks[0] ?? AUTOBUS_PACKS[0] as AutobusPack;
}

export function findTriviaPack(content: PartyContent, packId: string): TriviaPack {
  return content.triviaPacks.find((p) => p.id === packId) ?? content.triviaPacks[0] ?? TRIVIA_PACKS[0] as TriviaPack;
}
