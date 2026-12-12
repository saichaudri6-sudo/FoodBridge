import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, Edit3, PackageCheck, XCircle } from 'lucide-react'
import type { FoodListing } from '../../types/contracts'
import { Button, Input, SectionLabel, Select, StatusBadge, Textarea } from '../../components/ui'
import { restaurantMockApi } from './mockRestaurantService'

const STATUS_FILTERS: Array<'all' | FoodListing['status']> = [
  'all',
  'available',
  'claimed',
  'picked_up',
  'expired',
  'cancelled',
]

function toLocalInputValue(iso: string) {
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function DonationsHistoryPage() {
  const [listings, setListings] = useState<FoodListing[]>([])
  const [filter, setFilter] = useState<'all' | FoodListing['status']>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Inline edit state for an 'available' listing
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editFoodName, setEditFoodName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editQuantity, setEditQuantity] = useState('')
  const [editQuantityUnit, setEditQuantityUnit] = useState<'servings' | 'kg' | 'packets'>('servings')
  const [editPickupEnd, setEditPickupEnd] = useState('')
  const [editBestBefore, setEditBestBefore] = useState('')

  useEffect(() => {
    let cancelled = false
    restaurantMockApi
      .getRestaurantListings()
      .then((items) => {
        if (cancelled) return
        setListings(items)
        setError(null)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Could not load donation history.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function startEditing(item: FoodListing) {
    setEditingId(item.id)
    setEditFoodName(item.foodName)
    setEditDescription(item.description)
    setEditQuantity(String(item.quantity))
    setEditQuantityUnit(item.quantityUnit)
    setEditPickupEnd(toLocalInputValue(item.pickupEnd))
    setEditBestBefore(toLocalInputValue(item.bestBefore))
    setError(null)
    setFeedback(null)
  }

  async function handleSaveEdit(e: FormEvent, item: FoodListing) {
    e.preventDefault()
    setError(null)
    const parsedQty = Number(editQuantity)
    const endDate = new Date(editPickupEnd)
    const expiryDate = new Date(editBestBefore)

    if (!editFoodName.trim() || !editDescription.trim()) {
      setError('Food name and description cannot be empty.')
      return
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Quantity must be greater than 0.')
      return
    }
    if (new Date(item.pickupStart).getTime() >= endDate.getTime()) {
      setError('Pickup End must remain after Pickup Start.')
      return
    }
    if (endDate.getTime() > expiryDate.getTime()) {
      setError('Best Before must be at or after Pickup End.')
      return
    }

    setBusyId(item.id)
    try {
      const updated = await restaurantMockApi.updateFoodListing(item.id, {
        foodName: editFoodName.trim(),
        description: editDescription.trim(),
        quantity: parsedQty,
        quantityUnit: editQuantityUnit,
        pickupEnd: endDate.toISOString(),
        bestBefore: expiryDate.toISOString(),
      })
      setListings((prev) => prev.map((l) => (l.id === item.id ? updated : l)))
      setEditingId(null)
      setFeedback(`Updated "${updated.foodName}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update listing.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancelListing(item: FoodListing) {
    const confirmed = window.confirm(`Cancel donation "${item.foodName}"? NGOs will no longer see it.`)
    if (!confirmed) return

    setBusyId(item.id)
    setError(null)
    setFeedback(null)
    try {
      const updated = await restaurantMockApi.cancelFoodListing(item.id)
      setListings((prev) => prev.map((l) => (l.id === item.id ? updated : l)))
      if (editingId === item.id) setEditingId(null)
      setFeedback(`Cancelled "${updated.foodName}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel listing.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarkPickedUp(item: FoodListing) {
    setBusyId(item.id)
    setError(null)
    setFeedback(null)
    try {
      const updated = await restaurantMockApi.markAsPickedUp(item.id)
      setListings((prev) => prev.map((l) => (l.id === item.id ? updated : l)))
      setFeedback(`Confirmed collection for "${updated.foodName}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm pickup.')
    } finally {
      setBusyId(null)
    }
  }

  const filtered = filter === 'all' ? listings : listings.filter((item) => item.status === filter)

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <SectionLabel>AUDIT &amp; MANAGEMENT</SectionLabel>
          <h2 className="mt-1 text-xl font-semibold text-forest">Donation History &amp; Active Management</h2>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter donations by status">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              aria-pressed={filter === status}
              className={`min-h-11 border px-3 py-1.5 text-xs font-semibold uppercase ${
                filter === status
                  ? 'border-forest bg-forest text-ivory'
                  : 'border-line bg-surface text-forest hover:border-forest'
              }`}
            >
              {status.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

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

      {loading ? (
        <div role="status" className="border border-line bg-surface p-8 text-sm text-herb">
          Loading donation history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-line bg-surface p-8 text-sm text-herb">
          No donations match the selected filter ({filter.replace('_', ' ')}).
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const isEditing = editingId === item.id

            return (
              <article key={item.id} className="border border-line bg-surface p-5">
                {isEditing ? (
                  <form onSubmit={(e) => void handleSaveEdit(e, item)} className="space-y-4">
                    <SectionLabel>EDITING AVAILABLE LISTING</SectionLabel>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div className="md:col-span-2">
                        <label htmlFor={`edit-name-${item.id}`} className="block text-xs font-semibold text-forest">
                          Food Item Name
                        </label>
                        <Input
                          id={`edit-name-${item.id}`}
                          value={editFoodName}
                          onChange={(e) => setEditFoodName(e.target.value)}
                          className="mt-1 w-full"
                        />
                      </div>

                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label htmlFor={`edit-qty-${item.id}`} className="block text-xs font-semibold text-forest">
                            Quantity
                          </label>
                          <Input
                            id={`edit-qty-${item.id}`}
                            type="number"
                            min="1"
                            step="any"
                            value={editQuantity}
                            onChange={(e) => setEditQuantity(e.target.value)}
                            className="mt-1 w-full"
                          />
                        </div>
                        <div className="w-28">
                          <label htmlFor={`edit-unit-${item.id}`} className="block text-xs font-semibold text-forest">
                            Unit
                          </label>
                          <Select
                            id={`edit-unit-${item.id}`}
                            value={editQuantityUnit}
                            onChange={(e) => setEditQuantityUnit(e.target.value as 'servings' | 'kg' | 'packets')}
                            className="mt-1 w-full"
                          >
                            <option value="servings">servings</option>
                            <option value="kg">kg</option>
                            <option value="packets">packets</option>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor={`edit-desc-${item.id}`} className="block text-xs font-semibold text-forest">
                        Description
                      </label>
                      <Textarea
                        id={`edit-desc-${item.id}`}
                        rows={2}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label htmlFor={`edit-end-${item.id}`} className="block text-xs font-semibold text-forest">
                          Pickup End
                        </label>
                        <Input
                          id={`edit-end-${item.id}`}
                          type="datetime-local"
                          value={editPickupEnd}
                          onChange={(e) => setEditPickupEnd(e.target.value)}
                          className="mt-1 w-full"
                        />
                      </div>
                      <div>
                        <label htmlFor={`edit-best-${item.id}`} className="block text-xs font-semibold text-forest">
                          Best Before
                        </label>
                        <Input
                          id={`edit-best-${item.id}`}
                          type="datetime-local"
                          value={editBestBefore}
                          onChange={(e) => setEditBestBefore(e.target.value)}
                          className="mt-1 w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" variant="primary" disabled={busyId === item.id} className="min-h-11 px-4 text-sm">
                        {busyId === item.id ? 'Saving...' : 'Save Changes'}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busyId === item.id}
                        onClick={() => setEditingId(null)}
                        className="min-h-11 px-4 text-sm"
                      >
                        Discard
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={item.status} />
                        <h3 className="text-base font-semibold text-forest">{item.foodName}</h3>
                        <span className="text-sm font-medium text-forest">
                          — {item.quantity} {item.quantityUnit}
                        </span>
                        <span className="meta text-xs text-herb">
                          ({item.isVegetarian ? 'VEG' : 'NON-VEG'} · {item.category})
                        </span>
                      </div>

                      <p className="text-sm text-herb">{item.description}</p>

                      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-herb">
                        <span>
                          Pickup: {new Date(item.pickupStart).toLocaleString('en-IN')} –{' '}
                          {new Date(item.pickupEnd).toLocaleString('en-IN')}
                        </span>
                        <span>Best before: {new Date(item.bestBefore).toLocaleString('en-IN')}</span>
                        {item.allergens.length > 0 && <span>Allergens: {item.allergens.join(', ')}</span>}
                        {item.claimedBy && (
                          <span className="font-mono text-forest">Claimed by: {item.claimedBy}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {item.status === 'available' && (
                        <>
                          <Button
                            variant="secondary"
                            disabled={busyId === item.id}
                            onClick={() => startEditing(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm"
                          >
                            <Edit3 className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={busyId === item.id}
                            onClick={() => void handleCancelListing(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm"
                          >
                            <XCircle className="h-4 w-4" />
                            Cancel Listing
                          </Button>
                        </>
                      )}

                      {item.status === 'claimed' && (
                        <Button
                          variant="primary"
                          disabled={busyId === item.id}
                          onClick={() => void handleMarkPickedUp(item)}
                          className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2 text-sm"
                        >
                          <PackageCheck className="h-4 w-4" />
                          {busyId === item.id ? 'Confirming...' : 'Confirm Picked Up'}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}