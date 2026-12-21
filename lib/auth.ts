/**
 * Authentication stub.
 * In production, this will fetch a Supabase access token.
 * For now, returns a demo token so the transport can connect.
 * 
 * Never trust client-supplied user id or display name as identity.
 * Player identity in state comes from the server side (mock server for now).
 */

export async function getAccessToken(): Promise<string> {
  // Demo mode: return a static token so the transport can connect
  // In production, this will call: supabase.auth.getAccessToken()
  return 'demo-token-elso7ab-party-' + Math.random().toString(36).slice(2, 12)
}

/** Get the current player's identity from the auth token.
 * In demo mode, returns a synthetic identity.
 * In production, the backend decodes the Supabase JWT and returns the real player record. */
export interface AuthResult {
  playerId: string
  displayName: string
  hue: number
  isBot: boolean
}

export async function getPlayerIdentity(): Promise<AuthResult> {
  const token = await getAccessToken()
  // Demo: derive synthetic identity from token
  // Production: the Cloudflare Worker decodes the Supabase JWT
  // and returns the real player record
  const hash = Buffer.from(token).toString('hex').slice(0, 8)
  return {
    playerId: `player-${hash}`,
    displayName: `User-${hash.slice(0, 4)}`,
    hue: parseInt(hash, 16) % 360,
    isBot: false,
  }
}

/** Check if the user is authenticated.
 * In demo mode always returns true.
 * In production, checks Supabase session validity. */
export async function isAuthenticated(): Promise<boolean> {
  // Demo: always authenticated
  return true
}

/** Sign out — clears any local auth state.
 * In production, redirects to Supabase sign-out flow. */
export async function signOut(): Promise<void> {
  // Demo: no-op
  // Production: supave.auth.signOut()
}
