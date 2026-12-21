/**
 * Shared domain types for Elso7ab Party.
 * Content types are used by the bundled seed data and by the Supabase
 * party_packs / party_questions mapping in lib/content.ts.
 */

export type Lang = 'ar' | 'en';

export type ModeId = 'autobus' | 'trivia';

export type PackKind = 'autobus' | 'trivia';

/** Coarse buckets used by the demo bots to pick believable answers. */
export type CategoryGroup =
  | 'name'
  | 'animal'
  | 'plant'
  | 'object'
  | 'country'
  | 'job'
  | 'food'
  | 'drink'
  | 'fruit'
  | 'veg'
  | 'dessert'
  | 'movie'
  | 'series'
  | 'person'
  | 'song'
  | 'place'
  | 'misc';

export interface AutobusCategory {
  id: string;
  name: string;
  emoji: string;
  group: CategoryGroup;
}

export interface AutobusPack {
  id: string;
  kind: 'autobus';
  name: string;
  emoji: string;
  blurb: string;
  categories: AutobusCategory[];
}

export interface TriviaQuestion {
  id: string;
  /** Question text — game content stays Arabic in both UI languages. */
  q: string;
  /** Canonical answer, shown on the reveal screen. */
  a: string;
  /** Accepted variants for the write-in checker. */
  accepted: string[];
  hint?: string;
}

export interface TriviaPack {
  id: string;
  kind: 'trivia';
  name: string;
  emoji: string;
  blurb: string;
  questions: TriviaQuestion[];
}

export type ContentPack = AutobusPack | TriviaPack;

export const POINTS = {
  unique: 10,
  duplicate: 5,
  invalid: 0,
} as const;

export type Verdict = 'unique' | 'duplicate' | 'wrong-letter' | 'invalid' | 'empty';
