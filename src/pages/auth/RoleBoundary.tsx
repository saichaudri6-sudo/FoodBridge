import { Link, Navigate, Outlet } from 'react-router-dom'
import type { UserProfile } from '../../types/contracts'
import { AppLayout } from '../../layouts/AppLayout'
import { useSession } from './session'

export function RoleBoundary({ role }: { role: UserProfile['role'] }) {
  const { service, profile } = useSession()
  if (service && !profile) return <Navigate to="/login" replace />
  if (profile && profile.role !== role) return <Navigate to={`/${profile.role}`} replace />

  return (
    <AppLayout role={role}>
      {service && profile ? <Outlet key={profile.uid} context={{ service, profile }} /> : (
        <div className="access-note" role="status">
          <h1 className="shell-heading">Workspace unavailable</h1>
          <p>Sign-in is currently unavailable. Workspace content stays private until you sign in.</p>
          <Link className="action primary" to="/">Return home</Link>
        </div>
      )}
    </AppLayout>
  )
}
