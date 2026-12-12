import { Navigate, Outlet } from 'react-router-dom'
import type { UserProfile } from '../../types/contracts'

type Role = UserProfile['role']
type Session = 'preview' | 'loading' | null | Pick<UserProfile, 'role'>

export function RoleBoundary({ role, session }: { role: Role, session: Session }) {
  // Only public placeholders may use preview. Replace with observed auth before integration.
  if (session === 'preview') return <Outlet />
  if (session === 'loading') return <p role="status">Loading profile...</p>
  if (!session) return <Navigate to="/login" replace />
  return session.role === role ? <Outlet /> : <Navigate to="/" replace />
}
