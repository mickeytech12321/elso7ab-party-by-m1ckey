/**
 * Realtime transports behind one interface.
 * - CloudflareTransport: production Worker HTTP + WebSocket (contract v1).
 * - MockTransport: full local room simulation with bots, used when
 *   NEXT_PUBLIC_PARTY_WORKER_URL is absent (local dev / demo).
 * UI components only ever talk to RealtimeTransport.
 */

import { getAccessToken, refreshAccessToken } from '@/lib/auth';
import { guestJoin, type GuestSession } from '@/lib/guest';
import { loadContent, bundledContent, findAutobusPack, findTriviaPack } from '@/lib/content';
import {
  BOT_NAMES,
  botAutobusAnswer,
  botTriviaAnswer,
  checkTriviaAnswer,
  drawLetter,
  hueFromSeed,
  scoreAutobusRound,
  shuffle,
  triviaPoints,
} from '@/lib/engine';
import { isFilled } from '@/lib/normalize';
import {
  PROTOCOL_VERSION,
  type ClientIntent,
  type RevealResult,
  type RoomCheckResult,
  type RoomSettings,
  type RoomState,
  type ServerMessage,
} from '@/lib/protocol';
import { generateRoomCode, isValidRoomCode, MAX_PLAYERS } from '@/lib/room-code';
import { PARTY_WORKER_URL, isWorkerConfigured } from '@/lib/supabase';
import type { AutobusCategory, TriviaQuestion } from '@/lib/types';

export interface RealtimeTransport {
  readonly kind: 'cloudflare' | 'mock';
  createRoom(settings: RoomSettings, displayName: string): Promise<{ code: string }>;
  checkRoom(code: string): Promise<RoomCheckResult>;
  joinRoom(code: string, displayName: string): Promise<void>;
  joinAsGuest(input: {
    code: string;
    name: string;
    avatarSeed: string;
    invite?: string;
    turnstileToken: string;
  }): Promise<void>;
  rejoinAsGuest(session: GuestSession): Promise<void>;
  send(intent: ClientIntent): void;
  onMessage(handler: (msg: ServerMessage) => void): () => void;
  disconnect(): void;
}

export class TransportError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/* ================================================================== */
/* Cloudflare transport                                                */
/* ================================================================== */

export class CloudflareTransport implements RealtimeTransport {
  readonly kind = 'cloudflare' as const;
  private ws: WebSocket | null = null;
  private handlers = new Set<(msg: ServerMessage) => void>();
  private code = '';
  private displayName = '';
  private guestToken: string | null = null;
  private closedByUser = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private pingTimer: number | null = null;

  private async authHeaders(): Promise<Record<string, string>> {
    const token = await getAccessToken();
    if (!token) throw new TransportError('UNAUTHORIZED', 'No access token');
    return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  }

  async createRoom(settings: RoomSettings, displayName: string): Promise<{ code: string }> {
    const res = await fetch(`${PARTY_WORKER_URL}/rooms`, {
      method: 'POST',
      headers: await this.authHeaders(),
      body: JSON.stringify({ displayName, settings }),
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const err = (body.error ?? {}) as Record<string, unknown>;
      throw new TransportError(String(err.code ?? 'UNKNOWN'), String(err.message ?? 'Create failed'));
    }
    const code = String(body.code ?? '');
    await this.connect(code, displayName);
    return { code };
  }

  async checkRoom(code: string): Promise<RoomCheckResult> {
    const token = await getAccessToken();
    const res = await fetch(`${PARTY_WORKER_URL}/rooms/${encodeURIComponent(code)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const err = (body.error ?? {}) as Record<string, unknown>;
      throw new TransportError(String(err.code ?? 'ROOM_NOT_FOUND'), String(err.message ?? 'Room not found'));
    }
    return body as unknown as RoomCheckResult;
  }

  async joinRoom(code: string, displayName: string): Promise<void> {
    this.guestToken = null;
    await this.checkRoom(code);
    await this.connect(code, displayName);
  }

  async joinAsGuest(input: {
    code: string;
    name: string;
    avatarSeed: string;
    invite?: string;
    turnstileToken: string;
  }): Promise<void> {
    const session = await guestJoin(input);
    this.guestToken = session.guestToken;
    await this.connect(session.code, session.displayName);
  }

  async rejoinAsGuest(session: GuestSession): Promise<void> {
    this.guestToken = session.guestToken;
    await this.connect(session.code, session.displayName);
  }

  private async connect(code: string, displayName: string): Promise<void> {
    this.code = code;
    this.displayName = displayName;
    this.closedByUser = false;
    const token = this.guestToken ? null : await getAccessToken();
    if (!this.guestToken && !token) throw new TransportError('UNAUTHORIZED', 'No access token');
    const wsBase = PARTY_WORKER_URL.replace(/^http/, 'ws');
    const ws = new WebSocket(`${wsBase}/rooms/${encodeURIComponent(code)}/ws`);
    this.ws = ws;
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new TransportError('NETWORK', 'Connect timeout')), 10000);
      ws.onopen = () => {
        window.clearTimeout(timeout);
        ws.send(JSON.stringify({
          type: 'auth',
          payload: this.guestToken
            ? { protocolVersion: PROTOCOL_VERSION, guestToken: this.guestToken, displayName }
            : { protocolVersion: PROTOCOL_VERSION, accessToken: token, displayName },
        }));
        this.startPing();
        resolve();
      };
      ws.onerror = () => {
        window.clearTimeout(timeout);
        reject(new TransportError('NETWORK', 'WebSocket error'));
      };
    });
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        this.emit(msg);
        if (msg.type === 'room-state') this.reconnectAttempts = 0;
      } catch {
        // ignore malformed frames
      }
    };
    ws.onclose = () => {
      this.stopPing();
      if (!this.closedByUser) this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(15000, 1000 * 2 ** Math.min(this.reconnectAttempts, 4));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void (async () => {
        if (!this.guestToken) await refreshAccessToken();
        try {
          await this.connect(this.code, this.displayName);
        } catch {
          this.scheduleReconnect();
        }
      })();
    }, delay);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => this.send({ type: 'ping', payload: {} }), 25000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private emit(msg: ServerMessage): void {
    for (const handler of this.handlers) handler(msg);
  }

  send(intent: ClientIntent): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(intent));
    }
  }

  onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  disconnect(): void {
    this.closedByUser = true;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      this.send({ type: 'leave', payload: {} });
    } catch {
      // ignore
    }
    this.ws?.close();
    this.ws = null;
  }
}

/* ================================================================== */
/* Mock transport — complete local room with bots                      */
/* ================================================================== */

interface MockPlayer {
  id: string;
  displayName: string;
  hue: number;
  isBot: boolean;
  connected: boolean;
  ready: boolean;
  score: number;
  status: 'active' | 'waiting';
}

interface MockRoom {
  code: string;
  hostId: string;
  selfId: string;
  settings: RoomSettings;
  players: MockPlayer[];
  phase: RoomState['phase'];
  matchId: string;
  createdAt: number;
  roundIndex: number;
  letter: string;
  usedLetters: string[];
  categories: AutobusCategory[];
  questions: TriviaQuestion[];
  endsAt: number;
  graceEndsAt: number;
  autobusAnswers: Record<string, Record<string, string>>;
  triviaAnswers: Record<string, { answer: string; wager: number }>;
  overrides: Record<string, Record<string, boolean>>;
  triviaOverrides: Record<string, boolean>;
  reveal: RoomState['reveal'];
  winnerId?: string;
  closedReason?: string;
  timers: number[];
}

const SELF_ID = 'self-player';

export class MockTransport implements RealtimeTransport {
  readonly kind = 'mock' as const;
  private handlers = new Set<(msg: ServerMessage) => void>();
  private room: MockRoom | null = null;
  private botCounter = 0;

  async createRoom(settings: RoomSettings, displayName: string): Promise<{ code: string }> {
    const code = generateRoomCode();
    this.room = this.newRoom(code, settings, displayName, true);
    this.emitState();
    this.scheduleBotsJoin(3);
    return { code };
  }

  async checkRoom(code: string): Promise<RoomCheckResult> {
    if (!isValidRoomCode(code)) throw new TransportError('ROOM_NOT_FOUND', 'Room not found');
    if (this.room && this.room.code === code) {
      return {
        code,
        exists: true,
        phase: this.room.phase,
        playerCount: this.room.players.length,
        maxPlayers: MAX_PLAYERS,
        full: this.room.players.length >= MAX_PLAYERS,
        settings: this.room.settings,
      };
    }
    // Any well-formed code joins a fresh demo room hosted by a bot.
    return {
      code,
      exists: true,
      phase: 'lobby',
      playerCount: 1,
      maxPlayers: MAX_PLAYERS,
      full: false,
      settings: { mode: 'autobus', packId: 'autobus-classic', rounds: 3, roundSeconds: 60, graceSeconds: 10, triviaSeconds: 30, wagerEnabled: true, allLetters: false, letterLang: 'ar' },
    };
  }

  async joinAsGuest(input: { code: string; name: string }): Promise<void> {
    return this.joinRoom(input.code, input.name);
  }

  async rejoinAsGuest(session: GuestSession): Promise<void> {
    return this.joinRoom(session.code, session.displayName);
  }

  async joinRoom(code: string, displayName: string): Promise<void> {
    if (!isValidRoomCode(code)) throw new TransportError('ROOM_NOT_FOUND', 'Room not found');
    const settings: RoomSettings = { mode: 'autobus', packId: 'autobus-classic', rounds: 3, roundSeconds: 60, graceSeconds: 10, triviaSeconds: 30, wagerEnabled: true, allLetters: false, letterLang: 'ar' };
    this.room = this.newRoom(code, settings, displayName, false);
    this.emitState();
    this.scheduleBotsJoin(2);
    // Bot host auto-starts once the lobby settles.
    this.later(6000, () => {
      if (this.room && this.room.phase === 'lobby' && this.room.hostId !== SELF_ID) this.startGame();
    });
  }

  private newRoom(code: string, settings: RoomSettings, displayName: string, selfIsHost: boolean): MockRoom {
    const self: MockPlayer = {
      id: SELF_ID,
      displayName: displayName || 'لاعب',
      hue: hueFromSeed(displayName || SELF_ID),
      isBot: false,
      connected: true,
      ready: false,
      score: 0,
      status: 'active',
    };
    const players: MockPlayer[] = [self];
    let hostId = SELF_ID;
    if (!selfIsHost) {
      const host = this.makeBot();
      host.ready = true;
      players.unshift(host);
      hostId = host.id;
    }
    return {
      code,
      hostId,
      selfId: SELF_ID,
      settings: { ...settings },
      players,
      phase: 'lobby',
      matchId: `mock-${Date.now().toString(36)}`,
      createdAt: Date.now(),
      roundIndex: 0,
      letter: '',
      usedLetters: [],
      categories: [],
      questions: [],
      endsAt: 0,
      graceEndsAt: 0,
      autobusAnswers: {},
      triviaAnswers: {},
      overrides: {},
      triviaOverrides: {},
      reveal: undefined,
      timers: [],
    };
  }

  private makeBot(): MockPlayer {
    const name = BOT_NAMES[this.botCounter % BOT_NAMES.length] ?? `بوت ${this.botCounter + 1}`;
    this.botCounter += 1;
    return {
      id: `bot-${this.botCounter}-${Date.now().toString(36)}`,
      displayName: name,
      hue: hueFromSeed(name),
      isBot: true,
      connected: true,
      ready: false,
      score: 0,
      status: 'active',
    };
  }

  private scheduleBotsJoin(count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.later(700 + i * 900 + Math.random() * 500, () => {
        const room = this.room;
        if (!room || room.phase !== 'lobby') return;
        if (room.players.length >= MAX_PLAYERS) return;
        const bot = this.makeBot();
        room.players.push(bot);
        this.emitState();
        this.later(600 + Math.random() * 1200, () => {
          bot.ready = true;
          this.emitState();
        });
      });
    }
  }

  private later(ms: number, fn: () => void): void {
    const room = this.room;
    const id = window.setTimeout(fn, ms);
    if (room) room.timers.push(id);
  }

  private clearTimers(): void {
    if (!this.room) return;
    for (const id of this.room.timers) window.clearTimeout(id);
    this.room.timers = [];
  }

  send(intent: ClientIntent): void {
    const room = this.room;
    if (!room) return;
    switch (intent.type) {
      case 'ping':
        this.emit({ type: 'pong', payload: {} });
        return;
      case 'ready': {
        const self = room.players.find((p) => p.id === SELF_ID);
        if (self) self.ready = intent.payload.ready;
        this.emitState();
        return;
      }
      case 'update-settings': {
        if (room.hostId !== SELF_ID || room.phase !== 'lobby') return;
        room.settings = { ...intent.payload.settings };
        this.emitState();
        return;
      }
      case 'start-game': {
        if (room.hostId !== SELF_ID) return;
        this.startGame();
        return;
      }
      case 'submit-answers': {
        if (room.phase !== 'playing' && room.phase !== 'grace') return;
        room.autobusAnswers[SELF_ID] = { ...intent.payload.answers };
        this.emitState();
        return;
      }
      case 'press-complete': {
        if (room.phase !== 'playing') return;
        const answers = room.autobusAnswers[SELF_ID] ?? {};
        const complete = room.categories.every((c) => isFilled(answers[c.id] ?? ''));
        if (!complete) return;
        this.startGrace();
        return;
      }
      case 'submit-answer': {
        if (room.phase !== 'playing') return;
        room.triviaAnswers[SELF_ID] = { answer: intent.payload.answer, wager: intent.payload.wager };
        this.emitState();
        this.maybeFinishTriviaEarly();
        return;
      }
      case 'host-override': {
        if (room.hostId !== SELF_ID || room.phase !== 'reveal') return;
        const { playerId, categoryId, valid } = intent.payload;
        if (room.settings.mode === 'autobus' && categoryId) {
          const map = room.overrides[playerId] ?? {};
          map[categoryId] = valid;
          room.overrides[playerId] = map;
        } else {
          room.triviaOverrides[playerId] = valid;
        }
        this.computeReveal(true);
        this.emitState();
        return;
      }
      case 'next-round': {
        if (room.hostId !== SELF_ID || room.phase !== 'reveal') return;
        this.advance();
        return;
      }
      case 'rematch': {
        if (room.hostId !== SELF_ID || room.phase !== 'finished') return;
        for (const p of room.players) {
          p.score = 0;
          p.ready = p.isBot;
        }
        room.matchId = `mock-${Date.now().toString(36)}`;
        room.usedLetters = [];
        this.startGame();
        return;
      }
      case 'leave': {
        if (room.hostId === SELF_ID) {
          room.phase = 'closed';
          room.closedReason = 'host-left';
          this.emitState();
        }
        this.disconnect();
        return;
      }
      default:
        return;
    }
  }

  private startGame(): void {
    const room = this.room;
    if (!room) return;
    void (async () => {
      const content = await loadContent().catch(() => bundledContent());
      if (!this.room) return;
      const r = this.room;
      for (const p of r.players) p.score = 0;
      r.roundIndex = 0;
      r.usedLetters = [];
      if (r.settings.mode === 'autobus') {
        r.categories = findAutobusPack(content, r.settings.packId).categories;
        r.questions = [];
      } else {
        const pack = findTriviaPack(content, r.settings.packId);
        r.questions = shuffle(pack.questions).slice(0, Math.max(1, r.settings.rounds));
        r.categories = [];
      }
      this.nextRound();
    })();
  }

  private nextRound(): void {
    const room = this.room;
    if (!room) return;
    this.clearTimers();
    room.roundIndex += 1;
    room.autobusAnswers = {};
    room.triviaAnswers = {};
    room.overrides = {};
    room.triviaOverrides = {};
    room.reveal = undefined;
    room.phase = 'playing';
    if (room.settings.mode === 'autobus') {
      room.letter = drawLetter(room.settings.allLetters, room.usedLetters, Math.random, room.settings.letterLang ?? 'ar');
      room.usedLetters.push(room.letter);
      room.endsAt = Date.now() + room.settings.roundSeconds * 1000;
      room.graceEndsAt = 0;
      this.scheduleBotAutobus();
      this.later(room.settings.roundSeconds * 1000, () => this.finishAutobusRound());
    } else {
      room.endsAt = Date.now() + room.settings.triviaSeconds * 1000;
      this.scheduleBotTrivia();
      this.later(room.settings.triviaSeconds * 1000, () => this.finishTriviaRound());
    }
    this.emitState();
  }

  private scheduleBotAutobus(): void {
    const room = this.room;
    if (!room) return;
    const totalMs = room.settings.roundSeconds * 1000;
    for (const bot of room.players.filter((p) => p.isBot)) {
      const delay = totalMs * (0.35 + Math.random() * 0.45);
      this.later(delay, () => {
        const r = this.room;
        if (!r || (r.phase !== 'playing' && r.phase !== 'grace')) return;
        const answers: Record<string, string> = {};
        for (const cat of r.categories) {
          if (Math.random() < 0.82) answers[cat.id] = botAutobusAnswer(cat, r.letter);
          else answers[cat.id] = '';
        }
        r.autobusAnswers[bot.id] = answers;
        this.emitState();
        const complete = r.categories.every((c) => isFilled(answers[c.id] ?? ''));
        if (complete && r.phase === 'playing' && Math.random() < 0.4) this.startGrace();
      });
    }
  }

  private scheduleBotTrivia(): void {
    const room = this.room;
    if (!room) return;
    const totalMs = room.settings.triviaSeconds * 1000;
    const question = room.questions[room.roundIndex - 1];
    if (!question) return;
    for (const bot of room.players.filter((p) => p.isBot)) {
      const delay = totalMs * (0.25 + Math.random() * 0.5);
      this.later(delay, () => {
        const r = this.room;
        if (!r || r.phase !== 'playing') return;
        r.triviaAnswers[bot.id] = botTriviaAnswer(question);
        this.emitState();
        this.maybeFinishTriviaEarly();
      });
    }
  }

  private startGrace(): void {
    const room = this.room;
    if (!room || room.phase !== 'playing') return;
    room.phase = 'grace';
    room.graceEndsAt = Date.now() + room.settings.graceSeconds * 1000;
    room.endsAt = room.graceEndsAt;
    this.emitState();
    // Bots rush to finish during the grace countdown.
    const graceMs = room.settings.graceSeconds * 1000;
    for (const bot of room.players.filter((p) => p.isBot && !room.autobusAnswers[p.id])) {
      this.later(graceMs * (0.25 + Math.random() * 0.5), () => {
        const r = this.room;
        if (!r || r.phase !== 'grace') return;
        const answers: Record<string, string> = {};
        for (const cat of r.categories) {
          answers[cat.id] = Math.random() < 0.75 ? botAutobusAnswer(cat, r.letter) : '';
        }
        r.autobusAnswers[bot.id] = answers;
        this.emitState();
      });
    }
    this.later(room.settings.graceSeconds * 1000, () => this.finishAutobusRound());
  }

  private finishAutobusRound(): void {
    const room = this.room;
    if (!room || (room.phase !== 'playing' && room.phase !== 'grace')) return;
    this.clearTimers();
    for (const p of room.players) {
      if (!room.autobusAnswers[p.id]) room.autobusAnswers[p.id] = {};
    }
    this.computeReveal(false);
    room.phase = 'reveal';
    room.endsAt = 0;
    this.emitState();
    this.scheduleBotHostAdvance();
  }

  private maybeFinishTriviaEarly(): void {
    const room = this.room;
    if (!room || room.phase !== 'playing') return;
    const allIn = room.players.every((p) => room.triviaAnswers[p.id] !== undefined);
    if (allIn) this.later(900, () => this.finishTriviaRound());
  }

  private finishTriviaRound(): void {
    const room = this.room;
    if (!room || room.phase !== 'playing') return;
    this.clearTimers();
    this.computeReveal(false);
    room.phase = 'reveal';
    room.endsAt = 0;
    this.emitState();
    this.scheduleBotHostAdvance();
  }

  private computeReveal(isOverrideRecompute: boolean): void {
    const room = this.room;
    if (!room) return;
    const results: Record<string, RevealResult> = {};
    if (room.settings.mode === 'autobus') {
      const scored = scoreAutobusRound(room.autobusAnswers, room.categories, room.letter, room.overrides);
      for (const p of room.players) {
        const delta = scored.totals[p.id] ?? 0;
        if (!isOverrideRecompute) p.score += delta;
        const overridden: Record<string, boolean> = {};
        for (const cat of room.categories) {
          if (room.overrides[p.id]?.[cat.id] !== undefined) overridden[cat.id] = true;
        }
        results[p.id] = {
          answers: { ...(room.autobusAnswers[p.id] ?? {}) },
          points: delta,
          verdicts: scored.verdicts[p.id] ?? {},
          overridden,
        };
      }
      if (isOverrideRecompute) this.reapplyAutobusScores(scored.totals);
    } else {
      const question = room.questions[room.roundIndex - 1];
      for (const p of room.players) {
        const sub = room.triviaAnswers[p.id] ?? { answer: '', wager: 1 };
        const baseCorrect = question ? checkTriviaAnswer(sub.answer, question) : false;
        const correct = room.triviaOverrides[p.id] ?? baseCorrect;
        const delta = triviaPoints(correct, sub.wager, room.settings.wagerEnabled);
        if (!isOverrideRecompute) p.score += delta;
        results[p.id] = {
          answer: sub.answer,
          wager: room.settings.wagerEnabled ? sub.wager : 1,
          correct,
          points: delta,
          overridden: room.triviaOverrides[p.id] !== undefined ? { trivia: true } : {},
        };
      }
      if (isOverrideRecompute) this.reapplyTriviaScores(results);
    }
    const leaderboard = [...room.players]
      .map((p) => ({ playerId: p.id, displayName: p.displayName, score: p.score }))
      .sort((a, b) => b.score - a.score);
    room.reveal = {
      correctAnswer: room.settings.mode === 'trivia' ? room.questions[room.roundIndex - 1]?.a : undefined,
      results,
      leaderboard,
    };
  }

  /** Override recompute: swap the previously applied round delta for the new one. */
  private lastAppliedDelta: Record<string, number> = {};

  private reapplyAutobusScores(totals: Record<string, number>): void {
    const room = this.room;
    if (!room) return;
    for (const p of room.players) {
      const prev = this.lastAppliedDelta[p.id] ?? 0;
      const next = totals[p.id] ?? 0;
      p.score += next - prev;
      this.lastAppliedDelta[p.id] = next;
    }
  }

  private reapplyTriviaScores(results: Record<string, RevealResult>): void {
    const room = this.room;
    if (!room) return;
    for (const p of room.players) {
      const prev = this.lastAppliedDelta[p.id] ?? 0;
      const next = results[p.id]?.points ?? 0;
      p.score += next - prev;
      this.lastAppliedDelta[p.id] = next;
    }
  }

  private scheduleBotHostAdvance(): void {
    const room = this.room;
    if (!room || room.hostId === SELF_ID) return;
    this.later(7000, () => {
      if (this.room && this.room.phase === 'reveal') this.advance();
    });
  }

  private advance(): void {
    const room = this.room;
    if (!room) return;
    this.lastAppliedDelta = {};
    const total = room.settings.mode === 'trivia' ? room.questions.length : room.settings.rounds;
    if (room.roundIndex >= total) {
      room.phase = 'finished';
      const sorted = [...room.players].sort((a, b) => b.score - a.score);
      room.winnerId = sorted[0]?.id;
      room.endsAt = 0;
      this.emitState();
      return;
    }
    this.nextRound();
  }

  private emit(msg: ServerMessage): void {
    for (const handler of this.handlers) handler(msg);
  }

  private emitState(): void {
    const room = this.room;
    if (!room) return;
    // Track applied deltas on first reveal so overrides can re-apply cleanly.
    if (room.phase === 'reveal' && room.reveal) {
      for (const p of room.players) {
        if (this.lastAppliedDelta[p.id] === undefined) {
          this.lastAppliedDelta[p.id] = room.reveal.results[p.id]?.points ?? 0;
        }
      }
    }
    const total = room.settings.mode === 'trivia' ? Math.max(room.questions.length, room.settings.rounds) : room.settings.rounds;
    const question = room.settings.mode === 'trivia' ? room.questions[room.roundIndex - 1] : undefined;
    const state: RoomState = {
      protocolVersion: 1,
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      selfId: SELF_ID,
      players: room.players.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        hue: p.hue,
        isBot: p.isBot,
        connected: p.connected,
        ready: p.ready,
        score: p.score,
        status: p.status,
        submitted:
          room.settings.mode === 'autobus'
            ? Object.values(room.autobusAnswers[p.id] ?? {}).some((v) => isFilled(v))
            : room.triviaAnswers[p.id] !== undefined,
      })),
      settings: { ...room.settings },
      round: {
        index: room.roundIndex,
        total,
        letter: room.settings.mode === 'autobus' && room.phase !== 'lobby' ? room.letter : undefined,
        categories:
          room.settings.mode === 'autobus' && room.phase !== 'lobby'
            ? room.categories.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }))
            : undefined,
        question:
          question && (room.phase === 'playing' || room.phase === 'reveal' || room.phase === 'finished')
            ? { id: question.id, text: question.q }
            : undefined,
        endsAt: room.endsAt,
        graceEndsAt: room.phase === 'grace' ? room.graceEndsAt : undefined,
      },
      reveal: room.phase === 'reveal' || room.phase === 'finished' ? room.reveal : undefined,
      winnerId: room.winnerId,
      matchId: room.matchId,
      createdAt: room.createdAt,
      closedReason: room.closedReason,
    };
    this.emit({ type: 'room-state', payload: { state } });
  }

  onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  disconnect(): void {
    this.clearTimers();
    this.room = null;
  }
}

export function createTransport(): RealtimeTransport {
  return isWorkerConfigured ? new CloudflareTransport() : new MockTransport();
}
