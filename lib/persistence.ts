/**
 * Persistence stubs.
 * In production, these will talk to Supabase.
 * For now, they use localStorage so the app works offline/demo.
 * Each function is marked // TODO(backend): Supabase to guide the backend integration.
 */

// TODO(backend): Supabase — replace localStorage with Supabase tables
export async function saveMatchResult(result: {
  roomId: string
  mode: 'autobus' | 'trivia'
  finalScores: Record<string, number>
  durationMs: number
  players: Array<{ id: string; name: string; hue: number; isBot: boolean }>
}): Promise<void> {
  // Demo: save to localStorage
  try {
    const key = `elso7ab-match-${result.roomId}`
    const stored = JSON.stringify(result)
    localStorage.setItem(key, stored)
    console.log('Match result saved (localStorage demo)', key)
  } catch (e) {
    console.warn('Could not save match result', e)
  }
}

// TODO(backend): Supabase — replace localStorage with Supabase player profiles table
export async function loadPlayerStats(playerId: string): Promise<{
  totalGames: number
  gamesWon: number
  bestScore: number
  totalRounds: number
}> {
  // Demo: load from localStorage
  try {
    const key = `elso7ab-stats-${playerId}`
    const stored = localStorage.getItem(key)
    if (stored) {
      return JSON.parse(stored)
    }
    // Return defaults
    return { totalGames: 0, gamesWon: 0, bestScore: 0, totalRounds: 0 }
  } catch (e) {
    console.warn('Could not load player stats', e)
    return { totalGames: 0, gamesWon: 0, bestScore: 0, totalRounds: 0 }
  }
}

// TODO(backend): Supabase — replace localStorage with Supabase rooms table
export async function createRoomRecord(roomId: string, mode: 'autobus' | 'trivia', playerCount: number, settings: any): Promise<void> {
  // Demo: save to localStorage
  try {
    const key = `elso7ab-room-${roomId}`
    const record = { roomId, mode, playerCount, settings, createdAt: Date.now() }
    localStorage.setItem(key, JSON.stringify(record))
    console.log('Room record saved (localStorage demo)', key)
  } catch (e) {
    console.warn('Could not create room record', e)
  }
}

// TODO(backend): Supabase — replace localStorage with Supabase player stats
export async function updatePlayerStats(playerId: string, stats: Partial<{
  totalGames: number
  gamesWon: number
  bestScore: number
  totalRounds: number
}>): Promise<void> {
  // Demo: update localStorage
  try {
    const existing = await loadPlayerStats(playerId)
    const updated = {
      totalGames: (existing.totalGames || 0) + (stats.totalGames || 0),
      gamesWon: (existing.gamesWon || 0) + (stats.gamesWon || 0),
      bestScore: Math.max(existing.bestScore || 0, stats.bestScore || 0),
      totalRounds: (existing.totalRounds || 0) + (stats.totalRounds || 0),
    }
    const key = `elso7ab-stats-${playerId}`
    localStorage.setItem(key, JSON.stringify(updated))
    console.log('Player stats updated (localStorage demo)', key)
  } catch (e) {
    console.warn('Could not update player stats', e)
  }
}

// TODO(backend): Supabase — these functions will query Supabase for
// room history, player leaderboards, match analytics, etc.
export async function loadRoomHistory(roomId: string): Promise<Array<{
  roomId: string
  mode: 'autobus' | 'trivia'
  players: number
  winnerId: string
  finalScores: Record<string, number>
  createdAt: number
}>>> {
  // Demo: return empty array
  return []
}

export async function loadLeaderboard(mode: 'autobus' | 'trivia', limit: number = 10): Promise<Array<{
  playerId: string
  displayName: string
  totalGames: number
  gamesWon: number
  avgScore: number
}>>> {
  // Demo: return empty leaderboard
  return []
}

// Export a combined persistence module for easy importing
export const persistence = {
  saveMatchResult,
  loadPlayerStats,
  createRoomRecord,
  updatePlayerStats,
  loadRoomHistory,
  loadLeaderboard,
}
