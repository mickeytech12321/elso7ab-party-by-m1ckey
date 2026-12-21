/**
 * Real-time message protocol for Elso7ab Party.
 * Version 1 — production-ready foundation.
 *
 * All messages sent over the RealtimeTransport must conform to this schema.
 * The frontend never constructs raw WebSocket frames — only these typed messages.
 *
 * Message flow:
 *   1. Handshake: client connects with roomId + accessToken
 *   2. Client sends intents: join, ready, start-game, submit-answers/submit-answer,
 *      press-complete, host-override, rematch, leave
 *   3. Server responds with: room-state, round-started, reveal, scores,
 *      player-joined, player-left, match-ended, error
 *
 * Important: protocolVersion is included in the handshake/connect payload.
 * When updating protocolVersion, also update the real backend worker logic.
 */

export const protocolVersion = 1

/** Client → Server intents (actions the client can initiate) */
export type ClientIntent =
  | { type: 'join'; payload: { roomId: string; accessToken: string; playerName: string; hue: number } }
  | { type: 'ready'; payload: { roomId: string } }
  | { type: 'start-game'; payload: { roomId: string; mode: 'autobus' | 'trivia'; initialLetter?: string; questionIndex?: number } }
  | { type: 'submit-answers'; payload: { roomId: string; answers: Record<string, string> } }
  | { type: 'submit-answer'; payload: { roomId: string; answer: string; wager: number } }
  | { type: 'press-complete'; payload: { roomId: string } }
  | { type: 'host-override'; payload: { roomId: string; playerId: string; correct: boolean } }
  | { type: 'rematch'; payload: { roomId: string } }
  | { type: 'leave'; payload: { roomId: string; playerId: string } }
  | { type: 'ping'; payload: {} }

/** Server → Client responses (state deltas the client must handle) */
export type ServerResponse =
  | { type: 'room-state'; payload: { roomState: RoomState } }
  | { type: 'round-started'; payload: { roomId: string; mode: 'autobus' | 'trivia'; endsAt: number; letter?: string; questionIndex?: number; wagerEnabled?: boolean } }
  | { type: 'reveal'; payload: { roomId: string; correctAnswers: string[]; playerAnswers: Record<string, { answer: string; correct: boolean; wager?: number } }; scores: Record<string, number>; newRound: boolean } }
  | { type: 'scores'; payload: { scores: Record<string, number>; ranking: Array<{ playerId: string; name: string; hue: number; score: number }> } }
  | { type: 'player-joined'; payload: { player: { id: string; name: string; hue: number; isBot: boolean } } }
  | { type: 'player-left'; payload: { playerId: string } }
  | { type: 'match-ended'; payload: { finalScores: Record<string, number>; winnerId: string; rank: Array<{ playerId: string; position: number; name: string; score: number }> } }
  | { type: 'error'; payload: { code: string; message: string } }
  | { type: 'pong'; payload: {} }

/** Room state — fully serializable snapshot sent on every change */
export interface RoomState {
  roomId: string
  mode: 'autobus' | 'trivia'
  players: PlayerState[]
  hostId: string
  currentRound: number
  endsAt: number
  // Autobus-specific fields
  letter: string
  categoriesFilled: number
  // Trivia-specific fields
  currentQuestionIndex: number
  wagerEnabled: boolean
  // Shared
  gameStarted: boolean
  createdAt: number
}

/** Individual player state within a room */
export interface PlayerState {
  id: string
  name: string
  hue: number
  isBot: boolean
  score: number
  ready: boolean
}

/** Player identity — comes from the server side (token-verified),
 * never trust client-supplied id or display name as authoritative. */
export interface PlayerIdentity {
  /** Supabase access token — verified server-side */
  accessToken: string
  /** Derived from token by the backend; never sent by client as identity */
  playerId: string
  /** Display name as shown in the UI */
  displayName: string
  /** Color hue for avatar */
  hue: number
}

/** Document: realtime-protocol.md
 *  This file documents every message type, the room-state shape,
 *  and the handshake protocol for the Cloudflare Workers + Durable Objects backend.
 *
 *  Located at: docs/realtime-protocol.md
 *  Generated from: lib/protocol.ts
 *
 *  When the protocol evolves (new message types, field changes),
 *  increment protocolVersion in lib/protocol.ts and update the backend worker.
 */
