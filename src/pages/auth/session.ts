import { useOutletContext } from 'react-router-dom'
import type { AuthService } from '../../services/contracts'
import type { UserProfile } from '../../types/contracts'

// The backend adapter restores persistence before its first notification.
export interface SessionService extends AuthService {
  subscribe(next: (uid: string | null) => void, error: () => void): () => void
}

export const sessionService: SessionService | null = null

export type Session = {
  service: SessionService | null
  profile: UserProfile | null
}

export function useSession() {
  return useOutletContext<Session>()
}
