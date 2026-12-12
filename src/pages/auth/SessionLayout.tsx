import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui'
import type { UserProfile } from '../../types/contracts'
import { sessionService, type SessionService } from './session'

export function SessionLayout({ service = sessionService }: { service?: SessionService | null }) {
  const [state, setState] = useState<'loading' | 'error' | UserProfile | null>(service ? 'loading' : null)
  const [attempt, setAttempt] = useState(0)
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname, search])

  useEffect(() => {
    if (!service) return
    let active = true
    let revision = 0
    let unsubscribe: (() => void) | undefined
    function fail() {
      revision++
      if (active) setState('error')
    }
    try {
      unsubscribe = service.subscribe(async uid => {
        if (!active) return
        const request = ++revision
        if (!uid) return setState(null)
        setState('loading')
        try {
          const profile = await service.getUserProfile()
          if (!active || request !== revision) return
          if (profile?.uid !== uid || !['restaurant', 'ngo'].includes(profile.role)) return fail()
          setState(profile)
        } catch {
          if (request === revision) fail()
        }
      }, fail)
    } catch { fail() }
    return () => { active = false; unsubscribe?.() }
  }, [service, attempt])

  if (state === 'loading') return <main className="p-gutter" role="status">Checking your session…</main>
  if (state === 'error') return (
    <main className="p-gutter">
      <p role="alert">We couldn't load your profile. Workspace access is paused.</p>
      <Button className="mt-4" onClick={() => { setState('loading'); setAttempt(n => n + 1) }}>Retry</Button>
      <Link className="action" to="/">Home</Link>
    </main>
  )
  return <Outlet context={{ service, profile: state }} />
}
