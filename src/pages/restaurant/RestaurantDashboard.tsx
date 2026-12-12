import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Clock, PackageCheck, Plus, AlertCircle } from 'lucide-react'
import type { FoodListing, UserProfile } from '../../types/contracts'
import { Button, GridContainer, SectionLabel, StatusBadge } from '../../components/ui'
import { restaurantMockApi } from './mockRestaurantService'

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
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [listings, setListings] = useState<FoodListing[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      restaurantMockApi.getProfile(),
      restaurantMockApi.getRestaurantListings(),
    ])
      .then(([prof, items]) => {
        if (cancelled) return
        setProfile(prof)
        setListings(items)
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load dashboard data.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleConfirmPickup(id: string) {
    setBusyId(id)
    setFeedback(null)
    setError(null)
    try {
      const updated = await restaurantMockApi.markAsPickedUp(id)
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
    <div className="space-y-8">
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

      {/* Restaurant Header & Primary CTA */}
      <div className="flex flex-col justify-between gap-4 border border-line bg-surface p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold text-forest">{profile?.name ?? 'Restaurant'}</h2>
            {profile?.verified && (
              <span className="meta border border-forest px-2 py-0.5 text-xs text-forest">
                VERIFIED DONOR
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-herb">{profile?.address}</p>
        </div>

        <Link
          to="/restaurant/create"
          className="action primary inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          List Surplus Food
        </Link>
      </div>

      {/* KPI Strip: Active counts + Separated Picked-Up Impact Units */}
      <GridContainer className="gap-4">
        <div className="border border-line bg-surface p-5 md:col-span-3">
          <SectionLabel>AWAITING PICKUP</SectionLabel>
          <p className="mt-2 text-3xl font-bold text-forest">{claimedItems.length}</p>
          <p className="mt-1 text-xs text-herb">Claimed by NGOs</p>
        </div>

        <div className="border border-line bg-surface p-5 md:col-span-3">
          <SectionLabel>OPEN LISTINGS</SectionLabel>
          <p className="mt-2 text-3xl font-bold text-forest">{availableItems.length}</p>
          <p className="mt-1 text-xs text-herb">Visible to nearby NGOs</p>
        </div>

        <div className="border border-line bg-surface p-5 md:col-span-6">
          <SectionLabel>VERIFIED IMPACT (PICKED UP ONLY)</SectionLabel>
          <div className="mt-2 grid grid-cols-3 gap-3">
            <div>
              <p className="text-2xl font-bold text-forest">{impactByUnit.servings}</p>
              <p className="text-xs text-herb">Servings</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-forest">{impactByUnit.kg}</p>
              <p className="text-xs text-herb">Kilograms (kg)</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-forest">{impactByUnit.packets}</p>
              <p className="text-xs text-herb">Packets</p>
            </div>
          </div>
        </div>
      </GridContainer>

      {/* Section 1: Claimed Listings (Handover & Collection Confirmation) */}
      <section aria-labelledby="claimed-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="claimed-heading" className="text-lg font-semibold text-forest">
            Claimed Listings — Confirm Handover ({claimedItems.length})
          </h3>
        </div>

        {claimedItems.length === 0 ? (
          <div className="border border-line bg-surface p-6 text-sm text-herb">
            No listings are currently waiting for NGO pickup.
          </div>
        ) : (
          <div className="space-y-3">
            {claimedItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-4 border border-forest bg-surface p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="text-base font-semibold text-forest">{item.foodName}</span>
                    <span className="text-sm font-medium text-herb">
                      ({item.quantity} {item.quantityUnit})
                    </span>
                  </div>
                  <p className="text-sm text-herb">
                    Claimed by NGO ID: <span className="font-mono text-forest">{item.claimedBy}</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-herb">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Pickup window: {formatTimeRange(item.pickupStart, item.pickupEnd)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  disabled={busyId === item.id}
                  onClick={() => void handleConfirmPickup(item.id)}
                  className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm"
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  {busyId === item.id ? 'Confirming...' : 'Confirm Picked Up'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Active Available Listings */}
      <section aria-labelledby="available-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="available-heading" className="text-lg font-semibold text-forest">
            Active Available Listings ({availableItems.length})
          </h3>
          <Link to="/restaurant/donations" className="text-sm font-semibold text-forest underline underline-offset-4">
            Manage or edit all donations
          </Link>
        </div>

        {availableItems.length === 0 ? (
          <div className="border border-line bg-surface p-6 text-sm text-herb">
            No open listings right now. Click &ldquo;List Surplus Food&rdquo; to publish a donation.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {availableItems.map((item) => (
              <div key={item.id} className="flex flex-col justify-between border border-line bg-surface p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={item.status} />
                    <span className="meta text-xs text-herb">
                      {item.isVegetarian ? 'VEG' : 'NON-VEG'} · {item.category}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-semibold text-forest">{item.foodName}</h4>
                  <p className="mt-1 text-sm text-herb">{item.description}</p>
                </div>

                <div className="mt-4 border-t border-line pt-3 text-xs text-herb">
                  <div className="flex justify-between">
                    <span>Quantity:</span>
                    <strong className="text-forest">
                      {item.quantity} {item.quantityUnit}
                    </strong>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>Window:</span>
                    <span>{formatTimeRange(item.pickupStart, item.pickupEnd)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}