import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, MapPin } from 'lucide-react'
import { Button, Input, SectionLabel, Select, StatusBadge } from '../../components/ui'
import type { DiscoveryListing, FoodListing } from '../../types/contracts'
import type { NgoService } from './adapter'
import { deadline, defaults, eligible, filterMatches, type Filters, type Match, type Organisation } from './matching'

const formatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
})
function when(iso: string) {
  const time = Date.parse(iso)
  return Number.isFinite(time) ? formatter.format(time) : 'Time unavailable'
}

export function PickupWindow({ item }: { item: DiscoveryListing | FoodListing }) {
  return <p className="ngo-line"><Clock size={16} aria-hidden />
    <span>Pickup {when(item.pickupStart)} – {when(item.pickupEnd)}</span>
  </p>
}

function Details({ item, ownClaim = false }: { item: DiscoveryListing | FoodListing, ownClaim?: boolean }) {
  return (
    <div className="ngo-details">
      <PickupWindow item={item} />
      <p className="ngo-line"><MapPin size={16} aria-hidden />{ownClaim && 'pickupAddress' in item ? item.pickupAddress : 'Exact address available after claiming.'}</p>
      <dl>
        <div><dt>Prepared</dt><dd>{when(item.preparedAt)}</dd></div>
        <div><dt>Best before</dt><dd>{when(item.bestBefore)}</dd></div>
        <div><dt>Allergens</dt><dd>{item.allergens.join(', ') || 'None listed. Check with the restaurant.'}</dd></div>
      </dl>
    </div>
  )
}

export function ClaimList({ items, now, compact = false }: { items: FoodListing[], now: number, compact?: boolean }) {
  if (!items.length) return <p>No active claims.</p>
  return items.map(item => {
    const completed = item.status === 'picked_up'
    const next = !(deadline(item) > now) ? 'Pickup window closed. Contact the restaurant to resolve this claim.'
      : Date.parse(item.pickupStart) > now ? 'Upcoming pickup. Arrange collection with the restaurant.'
      : 'Pickup open. The restaurant confirms collection at handover.'
    return (
      <article key={item.id} className={compact ? 'ngo-brief' : 'ngo-record'}>
        <div>
          <StatusBadge status={!completed && deadline(item) <= now ? 'expired' : item.status} />
          <h3>{item.foodName}</h3>
          <p>{item.restaurantName} · {item.quantity} {item.quantityUnit}</p>
          {!completed && <p className="ngo-next">{next}</p>}
        </div>
        {compact ? <PickupWindow item={item} /> : <Details item={item} ownClaim />}
      </article>
    )
  })
}

function Confirmation({ item, busy, unavailable, close, confirm, demo }: {
  item: DiscoveryListing
  busy: boolean
  unavailable: boolean
  close: () => void
  confirm: () => void
  demo: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className="ngo-dialog" aria-labelledby="claim-title"
      onCancel={event => { event.preventDefault(); if (!busy) close() }}>
      <SectionLabel>{demo ? 'Development only / Local claim' : 'Confirm collection plan'}</SectionLabel>
      <h2 id="claim-title">Claim {item.foodName}?</h2>
      <p>{item.restaurantName} · {item.quantity} {item.quantityUnit}</p>
      <Details item={item} />
      {unavailable && !busy && <p role="alert">This offer changed or is no longer available. Close and review the current list.</p>}
      <div className="ngo-actions">
        <Button variant="secondary" onClick={close} disabled={busy}>Cancel</Button>
        <Button onClick={confirm} disabled={busy || unavailable}>{busy ? 'Claiming…' : 'Confirm claim'}</Button>
      </div>
    </dialog>
  )
}

export function Discover({ matches, org, service, refresh, offline, demo }: {
  matches: Match[]
  org: Organisation
  service: NgoService
  refresh: () => Promise<void>
  offline: boolean
  demo: boolean
}) {
  const [filters, setFilters] = useState<Filters>(defaults)
  const [selected, setSelected] = useState<DiscoveryListing | null>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [feedback, setFeedback] = useState<{ message: string, success: boolean } | null>(null)
  const notice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (feedback && !selected) notice.current?.focus()
  }, [feedback, selected])
  const [removed, setRemoved] = useState<string[]>([])
  const offers = matches.filter(({ item }) => !removed.includes(item.id))
  const categories = [...new Set(offers.map(({ item }) => item.category).concat(filters.category).filter(Boolean))].sort()
  const results = filterMatches(offers, filters)
  const current = offers.find(({ item }) => item.id === selected?.id)?.item
  const unavailable = offline || !current || !selected ||
    (Object.keys(selected) as (keyof DiscoveryListing)[]).some(key =>
      key === 'allergens' ? current.allergens.join('\n') !== selected.allergens.join('\n') : current[key] !== selected[key]
    )

  async function claim() {
    if (!selected || lock.current || unavailable) return
    lock.current = true
    setBusy(true)
    try {
      if (!eligible([selected], org, Date.now()).length) {
        setFeedback({ success: false, message: 'This offer has expired. Choose another donation.' })
        return
      }
      const result = await service.claimFoodListing(selected.id)
      if (result.id !== selected.id || result.status !== 'claimed' || result.claimedBy !== org.uid) throw new Error()
      setRemoved(ids => [...ids, selected.id])
      setFeedback({ success: true, message: demo ? 'Local development claim recorded.' : 'Donation claimed. Arrange pickup with the restaurant.' })
    } catch {
      let message = 'Could not confirm this claim. Check My claims before retrying.'
      try {
        const latest = eligible(await service.getAvailableListings(), org, Date.now())
        if (!latest.some(({ item }) => item.id === selected.id)) {
          message = 'This donation is no longer available. It may have been claimed or expired.'
          setRemoved(ids => [...ids, selected.id])
        }
      } catch { /* Keep the original uncertain result when the service is unreachable. */ }
      setFeedback({ success: false, message })
    } finally {
      setSelected(null)
      setBusy(false)
      lock.current = false
      void refresh()
    }
  }

  return (
    <>
      <p className="ngo-explainer">
        Approximate straight-line distance from your NGO{org.serviceArea !== null ? `, within ${org.serviceArea} km` : ''}.
        {' '}Only open offers with time left for pickup are shown.{' '}
        {org.capacity !== null ? `Up to ${org.capacity} servings per pickup. Check kilograms and packets separately.` : 'Check the quantity against your capacity.'}
      </p>
      <div className="ngo-filters">
        <label>Search<Input type="search" placeholder="Food or restaurant" value={filters.search}
          onChange={e => setFilters({ ...filters, search: e.target.value })} /></label>
        <label>Category<Select value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}>
          <option value="">All categories</option>
          {categories.map(c => <option key={c}>{c}</option>)}
        </Select></label>
        <label>Diet<Select value={filters.diet} onChange={e => setFilters({ ...filters, diet: e.target.value as Filters['diet'] })}>
          <option value="all">Any diet</option><option value="veg">Vegetarian</option><option value="non-veg">Non-vegetarian</option>
        </Select></label>
        <label>Distance<Select value={filters.distance} onChange={e => setFilters({ ...filters, distance: e.target.value })}>
          <option value="">Any distance</option>
          {[1, 2, 5, 10, 20, 50].map(km => <option key={km} value={km}>Within {km} km</option>)}
        </Select></label>
        <label>Sort by<Select value={filters.sort} onChange={e => setFilters({ ...filters, sort: e.target.value as Filters['sort'] })}>
          <option value="distance">Nearest first</option><option value="urgency">Pickup urgency</option>
        </Select></label>
      </div>
      {feedback && <div ref={notice} tabIndex={-1} className="ngo-notice" role={feedback.success ? 'status' : 'alert'}>
        {feedback.message}<Link className="quiet-link" to="/ngo/claims">My claims <ArrowUpRight aria-hidden /></Link>
      </div>}
      <section>
        <div className="ngo-results">
          <p role="status" className="meta">{results.length} {results.length === 1 ? 'match' : 'matches'}</p>
          <Button variant="secondary" onClick={() => setFilters(defaults)}>Reset filters</Button>
        </div>
        {!results.length && <p>{offers.length ? 'No offers match these filters.' : 'No eligible donations right now. Check again later.'}</p>}
        {results.map(({ item, km }) => (
          <article className="ngo-record" key={item.id}>
            <div>
              <SectionLabel>{km.toFixed(1)} km / {item.category} / {item.isVegetarian ? 'Vegetarian' : 'Non-vegetarian'}</SectionLabel>
              <h3>{item.foodName}</h3>
              <p>{item.restaurantName}</p>
              <strong>{item.quantity} {item.quantityUnit}</strong>
              <p>{item.description}</p>
            </div>
            <Details item={item} />
            <Button disabled={offline || busy} aria-label={`Claim donation: ${item.foodName}`}
              onClick={() => { setFeedback(null); setSelected(item) }}>Claim donation <ArrowUpRight aria-hidden /></Button>
          </article>
        ))}
      </section>
      {selected && <Confirmation item={selected} busy={busy} unavailable={unavailable} demo={demo}
        close={() => setSelected(null)} confirm={claim} />}
    </>
  )
}
