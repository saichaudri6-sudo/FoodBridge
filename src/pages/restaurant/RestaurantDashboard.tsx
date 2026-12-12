import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, PackageCheck, Plus, AlertCircle } from 'lucide-react'
import type { FoodListing } from '../../types/contracts'
import { Button, SectionLabel, StatusBadge } from '../../components/ui'
import { useListingDeadlines } from './useListingDeadlines'
import { useRestaurant } from './adapter'

function formatTimeRange(startIso: string, endIso: string) {
  const fmt = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  })
  return `${fmt.format(new Date(startIso))} – ${fmt.format(new Date(endIso))}`
}

export function RestaurantDashboard() {
  const { service, profile } = useRestaurant()
  const [snapshot, setListings] = useState<FoodListing[]>([])
  const listings = useListingDeadlines(snapshot)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let sequence = 0
    function refresh() {
      const request = ++sequence
      void service.getRestaurantListings()
        .then(items => {
          if (cancelled || request !== sequence) return
          setListings(items.filter(item => item.restaurantId === profile.uid))
          setError(null)
        })
        .catch((err: unknown) => {
          if (cancelled || request !== sequence) return
          setError(err instanceof Error ? err.message : 'Failed to load dashboard data.')
        })
        .finally(() => {
          if (!cancelled && request === sequence) setLoading(false)
        })
    }
    refresh()
    let poll: number | undefined
    const stop = service.watchChanges?.(refresh, () => {
      if (cancelled || poll !== undefined) return
      setError('Live updates interrupted. Retrying every 30 seconds.')
      poll = window.setInterval(() => { if (!document.hidden) refresh() }, 30000)
    })
    window.addEventListener('focus', refresh)
    return () => {
      stop?.()
      window.clearInterval(poll)
      window.removeEventListener('focus', refresh)
      cancelled = true
    }
  }, [service, profile.uid])

  async function handleConfirmPickup(id: string) {
    setBusyId(id)
    setFeedback(null)
    setError(null)
    try {
      const updated = await service.markAsPickedUp(id)
      setListings((prev) => prev.map((item) => (item.id === id ? updated : item)))
      setFeedback(`Confirmed pickup for "${updated.foodName}". Impact totals updated.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm pickup.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div role="status" className="border border-line bg-surface p-8 text-sm text-herb">
        Loading restaurant dashboard...
      </div>
    )
  }

  const claimedItems = listings.filter((item) => item.status === 'claimed')
  const availableItems = listings.filter((item) => item.status === 'available')
  const pickedUpItems = listings.filter((item) => item.status === 'picked_up')

  // Count only picked_up donations toward impact; keep units strictly separate
  const impactByUnit = pickedUpItems.reduce(
    (acc, item) => {
      acc[item.quantityUnit] += item.quantity
      return acc
    },
    { servings: 0, kg: 0, packets: 0 }
  )

  return (
    <div className="space-y-stack">
      {error && (
        <div role="alert" className="flex items-center gap-2 border border-red-700 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div role="status" className="flex items-center gap-2 border border-forest bg-surface p-4 text-sm text-forest">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <header className="rest-heading">
        <div>
          {profile?.verified && <SectionLabel>Verified donor</SectionLabel>}
          <h1>{profile?.name ?? 'Restaurant'}</h1>
          <p>{profile?.address}</p>
        </div>
        <Link className="action primary" to="/restaurant/create">
          <Plus size={20} aria-hidden /> Create donation
        </Link>
      </header>

      <section className="impact-band" aria-labelledby="impact-heading">
        <h2 className="meta" id="impact-heading">Impact / Confirmed pickups</h2>
        <dl>
          {([['servings', 'Servings'], ['kg', 'Kilograms'], ['packets', 'Packets']] as const).map(([unit, label]) => (
            <div key={unit}>
              <dt>{label}</dt>
              <dd>{impactByUnit[unit]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="rest-queues">
        <section aria-labelledby="claimed-heading">
          <h2 id="claimed-heading">Awaiting pickup <span>{claimedItems.length}</span></h2>
          {claimedItems.length === 0 && <p className="py-5">No donations awaiting pickup.</p>}
          {claimedItems.map(item => (
            <article key={item.id} className="rest-row" data-status={item.status}>
              <StatusBadge status={item.status} />
              <h3>{item.foodName}</h3>
              <strong>{item.quantity} {item.quantityUnit}</strong>
              <p>NGO ID <span className="font-mono">{item.claimedBy}</span></p>
              <p className="rest-time"><Clock size={16} aria-hidden />
                Pickup {formatTimeRange(item.pickupStart, item.pickupEnd)}
              </p>
              <Button disabled={busyId === item.id} onClick={() => void handleConfirmPickup(item.id)}
                aria-label={`Confirm pickup of ${item.foodName}`}>
                <PackageCheck size={18} aria-hidden />
                {busyId === item.id ? 'Confirming…' : 'Confirm pickup'}
              </Button>
            </article>
          ))}
        </section>
        <section aria-labelledby="available-heading">
          <h2 id="available-heading">Available <span>{availableItems.length}</span></h2>
          {availableItems.length === 0 && <p className="py-5">No open listings. Create a donation to offer surplus food.</p>}
          {availableItems.map(item => (
            <article key={item.id} className="rest-row" data-status={item.status}>
              <div className="flex items-center flex-wrap gap-3">
                <StatusBadge status={item.status} />
                <span className="meta">{item.isVegetarian ? 'Veg' : 'Non-veg'} · {item.category}</span>
              </div>
              <h3>{item.foodName}</h3>
              <strong>{item.quantity} {item.quantityUnit}</strong>
              <p>{item.description}</p>
              <p className="rest-time"><Clock size={16} aria-hidden />
                Pickup {formatTimeRange(item.pickupStart, item.pickupEnd)}
              </p>
            </article>
          ))}
          <Link className="quiet-link" to="/restaurant/donations">Manage all donations →</Link>
        </section>
      </div>
    </div>
  )
}
