/**
 * Real-time transport abstraction.
 * All communication between client and backend goes through this interface.
 * The frontend never touches WebSockets directly — only this interface.
 * Two implementations:
 *   - MockTransport: bots + local simulation (for demo, offline, solo)
 *   - RealTransport: WebSocket to Cloudflare Worker (production)
 *
 * Usage: import { transport } from '@/lib/transport'
 *       transport.connect(roomId, accessToken)
 *       transport.onMessage(handleServerMessage)
 *       transport.send(clientMessage)
 *       transport.disconnect()
 */

export interface ClientMessage {
  type: 'join' | 'ready' | 'start-game' | 'submit-answers' | 'submit-answer' |
       'press-complete' | 'host-override' | 'rematch' | 'leave' | 'ping'
  payload?: Record<string, any>
}

export interface ServerMessage {
  type: 'room-state' | 'round-started' | 'reveal' | 'scores' |
       'player-joined' | 'player-left' | 'match-ended' | 'error' | 'pong'
  payload: Record<string, any>
  roomId: string
}

export interface RealtimeTransport {
  connect(roomId: string, accessToken: string): Promise<void>
  send(message: ClientMessage): void
  onMessage(handler: (msg: ServerMessage) => void): void
  disconnect(): void
}

/** Mock implementation: simulates a room with bot players.
 *  UI components must use this via the RealtimeTransport interface only.
 *  In production, the real implementation will be a WebSocket connection
 *  to a Cloudflare Worker that hosts Durable Objects. */
export class MockTransport implements RealtimeTransport {
  private roomId: string = ''
  private accessToken: string = ''
  private messageQueue: ServerMessage[] = []
  private listeners: ((msg: ServerMessage) => void)[] = []
  private isConnected: boolean = false
  private players: Map<string, { id: string; name: string; hue: number; isBot: boolean }> = new Map()
  private hostId: string = ''
  private gameMode: string = 'autobus'
  private currentRound: number = 0
  private endsAt: number = 0

  async connect(roomId: string, accessToken: string): Promise<void> {
    this.roomId = roomId
    this.accessToken = accessToken
    this.isConnected = true
    this.players.clear()
    this.hostId = ''
    this.gameMode = 'autobus'
    this.currentRound = 0
    this.endsAt = 0

    // Simulate bot players joining
    this.players.set('bot-1', { id: 'bot-1', name: 'mohamed', hue: 240, isBot: true })
    this.players.set('bot-2', { id: 'bot-2', name: 'ali', hue: 180, isBot: true })
    this.players.set('bot-3', { id: 'bot-3', name: 'omen', hue: 300, isBot: true })
    this.hostId = 'bot-1'

    // Send initial room state
    this.sendRoomState()
  }

  send(message: ClientMessage): void {
    if (!this.isConnected) throw new Error('Transport not connected')
    // Queue the message and simulate processing
    const processed = this.processMessage(message)
    if (processed) {
      this.broadcastRoomState()
    }
  }

  onMessage(handler: (msg: ServerMessage) => void): void {
    this.listeners.push(handler)
    // Immediately deliver any queued messages
    for (const msg of this.messageQueue) {
      handler(msg)
    }
  }

  disconnect(): void {
    this.isConnected = false
    this.listeners = []
    this.messageQueue = []
  }

  private processMessage(message: ClientMessage): boolean {
    switch (message.type) {
      case 'join':
        const playerName = message.payload?.name || 'player'
        const hue = message.payload?.hue % 360
        const newId = `player-${Math.random().toString(36).slice(2, 9)}`
        this.players.set(newId, { id: newId, name: playerName, hue, isBot: false })
        if (!this.hostId) this.hostId = newId
        return true

      case 'ready':
        // Player is ready to start
        return true

      case 'start-game':
        this.currentRound = (message.payload?.roundNumber || 1) as number
        this.endsAt = Date.now() + (message.payload?.roundDurationMs || 30000) as number
        return true

      case 'submit-answers':
        // Autobus: submit answers for all categories
        const answers = message.payload?.answers || {}
        // Store answers, check for completion
        return true

      case 'submit-answer':
        // Trivia: single answer + wager
        const wager = message.payload?.wager || 0
        return true

      case 'press-complete':
        // Autobus: one player completed, start grace countdown
        this.endsAt = Date.now() + 10000 // 10s grace
        return true

      case 'host-override':
        // Host overrides a player's correctness
        return true

      case 'rematch':
        // Start a new round
        this.currentRound++
        this.endsAt = Date.now() + 30000
        return true

      case 'leave':
        const leftId = message.payload?.playerId
        this.players.delete(leftId)
        if (this.hostId === leftId && this.players.size > 0) {
          // Promote new host (first non-bot player)
          for (const [id] of this.players) {
            if (!this.players.get(id)?.isBot) {
              this.hostId = id
              break
            }
          }
          if (!this.hostId) {
            // Fall back to first player
            this.hostId = Array.from(this.players.keys())[0]
          }
        }
        return true

      case 'ping':
        return true

      default:
        console.warn('Unknown message type', message.type)
        return false
    }
  }

  private sendRoomState(): void {
    const playerList = Array.from(this.players).map(([id, player]) => ({
      id: player.id,
      name: player.name,
      hue: player.hue,
      isBot: player.isBot,
    }))

    const message: ServerMessage = {
      type: 'room-state',
      payload: {
        roomId: this.roomId,
        mode: this.gameMode,
        players: playerList,
        hostId: this.hostId,
        currentRound: this.currentRound,
        endsAt: this.endsAt,
        // Autobus-specific
        letter: 'A', // would be set by game logic
        categoriesFilled: 0, // would be computed
        // Trivia-specific
        currentQuestionIndex: 0,
        wagerEnabled: false,
      },
      roomId: this.roomId,
    }

    this.deliver(message)
  }

  private broadcastRoomState(): void {
    this.sendRoomState()
  }

  private deliver(message: ServerMessage): void {
    this.messageQueue.push(message)
    for (const listener of this.listeners) {
      try {
        listener(message)
      } catch (e) {
        console.error('Error in message listener', e)
      }
    }
  }
}

/** Global transport instance - UI uses this singleton */
let transportInstance: MockTransport | null = null

export function getTransport(): MockTransport {
  if (!transportInstance) {
    transportInstance = new MockTransport()
  }
  return transportInstance
}

export const transport = getTransport()
