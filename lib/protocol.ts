/**
 * Realtime protocol v1 — mirrors docs/realtime-contract.md exactly.
 * The Cloudflare Worker/PartyRoom Durable Object is authoritative;
 * the client sends intents and renders RoomState snapshots.
 */

export const PROTOCOL_VERSION = 1;

export type RoomPhase = 'lobby' | 'playing' | 'grace' | 'judging' | 'reveal' | 'finished' | 'closed';

export interface RoomSettings {
  mode: 'autobus' | 'trivia';
  packId: string;
  rounds: number;
  roundSeconds: number;
  graceSeconds: number;
  triviaSeconds: number;
  wagerEnabled: boolean;
  allLetters: boolean;
  /** Autobus letter source: Arabic letters (default) or English letters. */
  letterLang: 'ar' | 'en';
}

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: 'autobus',
  packId: 'autobus-classic',
  rounds: 3,
  roundSeconds: 60,
  graceSeconds: 10,
  triviaSeconds: 30,
  wagerEnabled: true,
  allLetters: false,
  letterLang: 'ar',
};

export type PlayerStatus = 'active' | 'waiting';

export interface RoomPlayer {
  id: string;
  displayName: string;
  hue: number;
  isBot: boolean;
  /** Guest joined by QR invite with a name only (no account). */
  isGuest?: boolean;
  avatarSeed?: string | null;
  connected: boolean;
  ready: boolean;
  score: number;
  /** 'waiting' = joined mid-match; becomes 'active' from the next round. */
  status: PlayerStatus;
  submitted: boolean;
}

export type AutobusVerdict = 'unique' | 'duplicate' | 'wrong-letter' | 'invalid' | 'empty';

export interface RevealResult {
  answers?: Record<string, string>;
  answer?: string;
  wager?: number;
  correct?: boolean;
  points: number;
  verdicts?: Record<string, AutobusVerdict>;
  /** AI judge reason per category (Arabic), when AI judged this round. */
  reasons?: Record<string, string>;
  /** AI judge canonical intended answer per category. */
  canonicals?: Record<string, string>;
  overridden?: Record<string, boolean>;
}

export interface RoomState {
  protocolVersion: 1;
  code: string;
  phase: RoomPhase;
  hostId: string;
  selfId: string;
  players: RoomPlayer[];
  waitingCount?: number;
  settings: RoomSettings;
  round: {
    index: number;
    total: number;
    letter?: string;
    categories?: Array<{ id: string; name: string; emoji: string }>;
    question?: { id: string; text: string };
    endsAt: number;
    graceEndsAt?: number;
  };
  reveal?: {
    correctAnswer?: string;
    results: Record<string, RevealResult>;
    leaderboard: Array<{ playerId: string; displayName: string; score: number }>;
    /** Present when the AI judge ran (or fell back) for this Autobus round. */
    judge?: { usedAi: boolean; calls?: number; cached?: number; fallback?: boolean; ms?: number };
  };
  winnerId?: string;
  matchId: string;
  createdAt: number;
  closedReason?: string;
}

export type ClientIntent =
  | { type: 'ready'; payload: { ready: boolean } }
  | { type: 'update-settings'; payload: { settings: RoomSettings } }
  | { type: 'start-game'; payload: Record<string, never> }
  | { type: 'submit-answers'; payload: { answers: Record<string, string> } }
  | { type: 'press-complete'; payload: Record<string, never> }
  | { type: 'submit-answer'; payload: { answer: string; wager: number } }
  | { type: 'host-override'; payload: { playerId: string; categoryId?: string; valid: boolean } }
  | { type: 'next-round'; payload: Record<string, never> }
  | { type: 'rematch'; payload: Record<string, never> }
  | { type: 'leave'; payload: Record<string, never> }
  | { type: 'kick-player'; payload: { playerId: string } }
  | { type: 'ping'; payload: Record<string, never> };

export type ServerErrorCode =
  | 'UNAUTHORIZED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_CLOSED'
  | 'NOT_HOST'
  | 'BAD_PHASE'
  | 'INVALID_MESSAGE'
  | 'SERVICE_BUSY'
  | 'NETWORK'
  | 'UNKNOWN';

export type ServerMessage =
  | { type: 'room-state'; payload: { state: RoomState } }
  | { type: 'error'; payload: { code: ServerErrorCode | string; message: string } }
  | { type: 'pong'; payload: Record<string, never> };

export interface RoomCheckResult {
  code: string;
  exists: true;
  phase: RoomPhase;
  playerCount: number;
  waitingCount?: number;
  maxPlayers: number;
  full: boolean;
  settings: RoomSettings;
}
