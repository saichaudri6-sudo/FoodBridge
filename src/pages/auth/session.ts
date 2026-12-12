import { useOutletContext } from 'react-router-dom'
import type { AuthService } from '../../services/contracts'
import type { UserProfile } from '../../types/contracts'

// The backend adapter restores persistence before its first notification.
export interface SessionService extends AuthService {
  subscribe(next: (uid: string | null) => void, error: () => void): () => void
}

// Firebase initializes at module evaluation. Keep that boundary off the public route.
export async function loadSessionService(env = import.meta.env): Promise<SessionService | null> {
  const fields = [
    env.VITE_FIREBASE_API_KEY, env.VITE_FIREBASE_AUTH_DOMAIN, env.VITE_FIREBASE_PROJECT_ID,
    env.VITE_FIREBASE_STORAGE_BUCKET, env.VITE_FIREBASE_MESSAGING_SENDER_ID, env.VITE_FIREBASE_APP_ID,
  ]
  if (fields.some(value => typeof value !== 'string' || !value.trim() || /^your[_-]/i.test(value.trim()))) return null
  if (fields.some(value => /\s/.test(value)) ||
      !/^\d+$/.test(env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
      env.VITE_FIREBASE_APP_ID.split(':')[1] !== env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
      !/^1:\d+:web:[\da-f]+$/i.test(env.VITE_FIREBASE_APP_ID) ||
      !/^[\w.-]+$/.test(env.VITE_FIREBASE_AUTH_DOMAIN)) return null
  try {
    return (await import('../../services/auth')).authService
  } catch {
    return null
  }
}

export type SessionState = 'loading' | 'error' | UserProfile | null

// Discard profile reads from superseded accounts and unmounted listeners.
export function observeSession(service: SessionService, update: (state: SessionState) => void) {
  let active = true
  let revision = 0
  let unsubscribe: (() => void) | undefined
  function fail() {
    revision++
    if (active) update('error')
  }
  try {
    unsubscribe = service.subscribe(async uid => {
      if (!active) return
      const request = ++revision
      if (!uid) return update(null)
      update('loading')
      try {
        const profile = await service.getUserProfile()
        if (!active || request !== revision) return
        if (profile?.uid !== uid || !['restaurant', 'ngo'].includes(profile.role)) return fail()
        update(profile)
      } catch {
        if (request === revision) fail()
      }
    }, fail)
  } catch { fail() }
  return () => { active = false; unsubscribe?.() }
}

export type Session = {
  service: SessionService | null
  profile: UserProfile | null
}

export function useSession() {
  return useOutletContext<Session>()
}
