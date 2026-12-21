/**
 * Shared domain types for the whole platform.
 * Everything the UI, the engines and the (future) backend all agree on.
 */

export type Lang = 'ar' | 'en';

/** Mode ids. Adding a mode = add an id here, a data pack kind, and a route. */
export type ModeId = 'autobus' | 'trivia' | 'impostor' | 'drawguess' | 'wordchain';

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
  /** The canonical answer, shown on the reveal screen. */
  a: string;
  /** Accepted variants for the write-in checker. */
  accepted: string[];
  /** Optional flavour line revealed together with the answer. */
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

export interface Player {
  id: string;
  name: string;
  /** Hue 0-360 used to color the avatar; stable per player. */
  hue: number;
  isBot: boolean;
  isHost: boolean;
}

export interface RoomSettings {
  modeId: ModeId;
  packId: string;
  /** Autobus rounds / trivia questions. */
  rounds: number;
  /** Seconds for a normal Autobus round. */
  roundSeconds: number;
  /** Seconds per Autobus grace countdown. */
  graceSeconds: number;
  /** Seconds per Trivia question. */
  triviaSeconds: number;
  /** Trivia: wagering on/off. */
  wagerEnabled: boolean;
  /** Autobus: include the hard letters (ث ذ ض ظ). */
  allLetters: boolean;
}

export interface Room {
  code: string;
  hostId: string;
  settings: RoomSettings;
  players: Player[];
  createdAt: number;
}

/** How a game got started — drives bots, turn-taking and where scores are saved. */
export type PlayContext = 'online-demo' | 'solo' | 'local';

/** The "one game we are inside right now" record, kept in localStorage. */
export interface ActiveSession {
  code: string;
  context: PlayContext;
  settings: RoomSettings;
  players: Player[];
  hostId: string;
  /** The player id that belongs to the person holding this device. */
  selfId: string;
  startedAt: number;
}

export const POINTS = {
  unique: 10,
  duplicate: 5,
  invalid: 0,
} as const;

export type Verdict = 'unique' | 'duplicate' | 'wrong-letter' | 'invalid' | 'empty';
