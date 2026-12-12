import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Button } from '../../components/ui'
import { loadSessionService, observeSession, type SessionService, type SessionState } from './session'

export function SessionLayout() {
  const [service, setService] = useState<SessionService | null>()
  useEffect(() => {
    let active = true
    void loadSessionService().then(result => { if (active) setService(result) })
    return () => { active = false }
  }, [])
  if (service === undefined) return <main className="p-gutter" role="status">Checking sign-in availability…</main>
  return <SessionObserver service={service} />
}

function SessionObserver({ service }: { service: SessionService | null }) {
  const [state, setState] = useState<SessionState>(service ? 'loading' : null)
  const [signedOutOnce, setSignedOutOnce] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { pathname, search } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname, search])

  useEffect(() => {
    if (service) return observeSession(service, next => {
      if (next === null) setSignedOutOnce(true)
      setState(next)
    })
  }, [service, attempt])

  // Auth emits a UID before registration finishes its profile write. Keep the
  // submitted public form mounted through rollback, never a protected outlet.
  if (state === 'loading' && signedOutOnce && /^\/(login|register)\/?$/i.test(pathname)) {
    return <Outlet context={{ service, profile: null }} />
  }
  if (state === 'loading') return <main className="p-gutter" role="status">Checking your session…</main>
  if (state === 'error') return (
    <main className="p-gutter">
      <p role="alert">We couldn't load your profile. Workspace access is paused.</p>
      <Button className="mt-4" onClick={() => { setState('loading'); setAttempt(n => n + 1) }}>Retry</Button>
      <Button onClick={async () => {
        try { await service?.logoutUser(); setAttempt(n => n + 1) }
        catch { setState('error') }
      }}>Sign out</Button>
      <Link className="action" to="/">Home</Link>
    </main>
  )
  return <Outlet context={{ service, profile: state }} />
}
