import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Button, SectionLabel, StatusBadge } from '../../components/ui'
import type { DiscoveryListing, FoodListing } from '../../types/contracts'
import { useSession } from '../auth/session'
import { connect, type NgoService } from './adapter'
import { collections, deadline, defaults, eligible, filterMatches, validPoint, type Organisation } from './matching'
import { ClaimList, Discover, PickupWindow } from './Listings'
import './ngo.css'

type View = 'overview' | 'discover' | 'claims'
type Connection = { org: Organisation, service: NgoService, demo: boolean }
const titles = { overview: 'Overview', discover: 'Discover food', claims: 'My claims' }

export default function NgoPage({ view }: { view: View }) {
  const { profile: org } = useSession()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    async function load() {
      if (!org || org.role !== 'ngo' || !org.uid) throw new Error()
      const { service, demo } = await connect(org)
      if (!active) return
      if (!service) setError('The donation service is currently unavailable.')
      else setConnection({ org, service, demo })
    }
    load().catch(() => { if (active) setError('Could not load your NGO workspace.') })
    return () => { active = false }
  }, [attempt, org])

  if (error) return <div role="alert">{error} <Button variant="secondary" onClick={() => {
    setError('')
    retry(n => n + 1)
  }}>Retry</Button></div>
  if (!connection || connection.org !== org) return <p role="status">Loading NGO profile…</p>
  return <NgoWorkspace {...connection} view={view} />
}

// Presentational entry for isolated component tests. Only NgoPage is routed.
export function NgoWorkspace({ org, service, demo, view }: Connection & { view: View }) {
  const [snapshot, setSnapshot] = useState<{ offers: DiscoveryListing[], claims: FoodListing[] } | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(Date.now)
  const sequence = useRef(0)

  const invalidate = useCallback(() => { sequence.current++ }, [])
  const refresh = useCallback(async () => {
    const request = ++sequence.current
    setLoading(true)
    try {
      const [offers, claims] = await Promise.all([
        view === 'claims' ? [] : service.getAvailableListings(),
        view === 'discover' ? [] : service.getClaimedListings(),
      ])
      if (request !== sequence.current) return
      setSnapshot({ offers, claims })
      setError(false)
      setNow(Date.now())
    } catch {
      if (request === sequence.current) setError(true)
    } finally {
      if (request === sequence.current) setLoading(false)
    }
  }, [service, view])

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0)
    const update = () => { if (!document.hidden) void refresh() }
    let poll: number | undefined
    function startPolling() {
      poll ??= window.setInterval(update, 30000)
    }
    const stop = service.watchChanges?.(update, () => {
      setError(true)
      startPolling()
    })
    if (!stop) startPolling()
    window.addEventListener('focus', update)
    return () => {
      stop?.()
      invalidate()
      window.clearTimeout(initial)
      window.clearInterval(poll)
      window.removeEventListener('focus', update)
    }
  }, [refresh, invalidate, service])

  useEffect(() => {
    if (!snapshot) return
    const next = [...snapshot.offers, ...snapshot.claims]
      .flatMap(item => [item.pickupStart, item.pickupEnd, item.bestBefore])
      .map(Date.parse).filter(time => time > now)
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, next.reduce((first, time) => Math.min(first, time), now + 60000) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [snapshot, now])

  const { active: claims, completed, totals } = collections(snapshot?.claims ?? [], org.uid)
  const matches = eligible(snapshot?.offers ?? [], org, now)
  const nearby = filterMatches(matches, defaults).slice(0, 3)
  const active = claims.filter(item => deadline(item) > now)
  const missed = claims.filter(item => deadline(item) <= now)
  const upcoming = active.filter(item => Date.parse(item.pickupStart) > now)
  const canLocate = validPoint(org)

  return (
    <div className="ngo">
      {demo && <p className="ngo-notice" role="note">Development data · Claims stay in this browser tab until reload.</p>}
      <header className="ngo-head">
        <h1>{titles[view]}</h1>
        {view === 'overview' ? <Link className="action primary" to="/ngo/discover">Discover food <ArrowUpRight aria-hidden /></Link> :
          <Button variant="secondary" disabled={loading} onClick={refresh}><RefreshCw size={17} aria-hidden />Refresh</Button>}
      </header>
      {error && <div className="ngo-notice" role="alert">
        Could not refresh donations. {snapshot && 'Showing the last available information.'}
        <Button variant="secondary" onClick={refresh} disabled={loading}>Retry</Button>
      </div>}
      {!snapshot && loading && <p role="status">Loading donations…</p>}
      {view !== 'claims' && !canLocate && <p role="alert">Your NGO needs a valid location before matching donations.</p>}
      {snapshot && view === 'overview' && <>
        <section className="ngo-impact" aria-label="Confirmed impact">
          <div><SectionLabel>Impact / Picked up</SectionLabel>
            <p>{completed.length} completed {completed.length === 1 ? 'collection' : 'collections'}</p>
          </div>
          {(['servings', 'kg', 'packets'] as const).map(unit => (
            <div key={unit}><strong>{totals[unit]}</strong><span>{unit === 'kg' ? 'Kilograms' : unit === 'packets' ? 'Packets' : 'Servings'}</span></div>
          ))}
        </section>
        <div className="ngo-columns">
          <section>
            <h2>Nearby donations <span>{matches.length}</span></h2>
            {nearby.length === 0 && <p>No eligible donations nearby.</p>}
            {nearby.map(({ item, km }) => <article className="ngo-brief" key={item.id}>
              <SectionLabel>{km.toFixed(1)} km / {item.quantity} {item.quantityUnit}</SectionLabel>
              <h3>{item.foodName}</h3><p>{item.restaurantName}</p>
              <PickupWindow item={item} />
            </article>)}
            <Link className="quiet-link" to="/ngo/discover">Explore all donations <ArrowUpRight aria-hidden /></Link>
          </section>
          <section>
            <h2>Active claims <span>{active.length}</span></h2>
            <p>{upcoming.length} upcoming {upcoming.length === 1 ? 'collection' : 'collections'}</p>
            <ClaimList items={active.slice(0, 3)} now={now} compact />
            <Link className="quiet-link" to="/ngo/claims">My claims <ArrowUpRight aria-hidden /></Link>
            <h2>Collection history</h2>
            {completed.slice(0, 2).map(item => <article className="ngo-brief" key={item.id}>
              <StatusBadge status={item.status} />
              <h3>{item.foodName}</h3><p>{item.restaurantName} · {item.quantity} {item.quantityUnit}</p>
            </article>)}
            {!completed.length && <p>No collections confirmed yet.</p>}
          </section>
        </div>
      </>}
      {snapshot && view === 'discover' && <Discover matches={matches} org={org} service={service}
        refresh={refresh} offline={error} demo={demo} />}
      {snapshot && view === 'claims' && <>
        <section><h2>Active claims <span>{active.length}</span></h2>
          <ClaimList items={active} now={now} />
          <Link className="quiet-link" to="/ngo/discover">Discover food <ArrowUpRight aria-hidden /></Link>
        </section>
        {missed.length > 0 && <section><h2>Closed pickup windows</h2>
          <ClaimList items={missed} now={now} />
        </section>}
        <section><h2>Collection history <span>{completed.length}</span></h2>
          {completed.length ? <ClaimList items={completed} now={now} /> : <p>No collections confirmed yet.</p>}
        </section>
      </>}
    </div>
  )
}
