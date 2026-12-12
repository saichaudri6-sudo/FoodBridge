import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Plus, AlertCircle, CheckCircle2, Edit3, PackageCheck, XCircle } from 'lucide-react'
import type { FoodListing } from '../../types/contracts'
import { Button, Input, SectionLabel, Select, StatusBadge, Textarea } from '../../components/ui'
import { useListingDeadlines } from './useListingDeadlines'
import { useRestaurant } from './adapter'
import { validateListing } from '../../utils/listingValidation'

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
  const { service, profile } = useRestaurant()
  const [snapshot, setListings] = useState<FoodListing[]>([])
  const listings = useListingDeadlines(snapshot)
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
    let sequence = 0
    function refresh() {
      const request = ++sequence
      void service.getRestaurantListings()
        .then((items) => {
          if (cancelled || request !== sequence) return
          setListings(items.filter(item => item.restaurantId === profile.uid))
          setError(null)
        })
        .catch((err: unknown) => {
          if (cancelled || request !== sequence) return
          setError(err instanceof Error ? err.message : 'Could not load donation history.')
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
    const issue = validateListing({
      ...item, quantity: parsedQty, quantityUnit: editQuantityUnit,
      pickupEnd: editPickupEnd, bestBefore: editBestBefore,
    })
    if (issue) {
      setError(issue)
      return
    }

    setBusyId(item.id)
    try {
      const updated = await service.updateFoodListing(item.id, {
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
      const updated = await service.cancelFoodListing(item.id)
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
      const updated = await service.markAsPickedUp(item.id)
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
    <div className="space-y-stack">
      <header className="rest-heading">
        <h1>My donations</h1>
        <Link className="action primary" to="/restaurant/create"><Plus size={20} aria-hidden /> Create donation</Link>
      </header>
      <div>
        <div className="rest-filters" role="group" aria-label="Filter donations by status">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              aria-pressed={filter === status}
              className="meta"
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
        <div className="rest-history">
          <p className="meta py-3" role="status">{filtered.length} {filtered.length === 1 ? 'donation' : 'donations'}</p>
          {filtered.map((item) => {
            const isEditing = editingId === item.id && item.status === 'available'

            return (
              <article key={item.id} className="rest-row" data-status={item.status}>
                {isEditing ? (
                  <form onSubmit={(e) => void handleSaveEdit(e, item)} className="space-y-4">
                    <SectionLabel>Edit donation</SectionLabel>

                    <div className="rest-pair">
                      <div className="min-w-0">
                        <label htmlFor={`edit-name-${item.id}`} className="block text-sm font-semibold text-forest">
                          Food name
                        </label>
                        <Input
                          autoFocus
                          id={`edit-name-${item.id}`}
                          value={editFoodName}
                          onChange={(e) => setEditFoodName(e.target.value)}
                          className="mt-1 w-full"
                        />
                      </div>

                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label htmlFor={`edit-qty-${item.id}`} className="block text-sm font-semibold text-forest">
                            Quantity
                          </label>
                          <Input
                            id={`edit-qty-${item.id}`}
                            type="number"
                            min={editQuantityUnit === 'kg' ? 0 : 1}
                            step={editQuantityUnit === 'kg' ? 'any' : 1}
                            value={editQuantity}
                            onChange={(e) => setEditQuantity(e.target.value)}
                            className="mt-1 w-full"
                          />
                        </div>
                        <div className="w-28">
                          <label htmlFor={`edit-unit-${item.id}`} className="block text-sm font-semibold text-forest">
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
                      <label htmlFor={`edit-desc-${item.id}`} className="block text-sm font-semibold text-forest">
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

                    <div className="rest-pair">
                      <div>
                        <label htmlFor={`edit-end-${item.id}`} className="block text-sm font-semibold text-forest">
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
                        <label htmlFor={`edit-best-${item.id}`} className="block text-sm font-semibold text-forest">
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
                        {busyId === item.id ? 'Saving...' : 'Save changes'}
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
                  <div className="rest-record">
                    <div>
                      <div className="flex items-center flex-wrap gap-3">
                        <StatusBadge status={item.status} />
                        <span className="meta">
                          {item.isVegetarian ? 'Veg' : 'Non-veg'} · {item.category}
                        </span>
                      </div>
                      <h2 className="rest-food">{item.foodName}</h2>
                      <strong>{item.quantity} {item.quantityUnit}</strong>
                      <p>{item.description}</p>
                      {item.allergens.length > 0 && <p>Allergens: {item.allergens.join(', ')}</p>}
                    </div>
                    <dl>
                      <dt className="meta">Pickup window</dt>
                      <dd>{new Date(item.pickupStart).toLocaleString('en-IN')} – {new Date(item.pickupEnd).toLocaleString('en-IN')}</dd>
                      <dt className="meta">Best before</dt>
                      <dd>{new Date(item.bestBefore).toLocaleString('en-IN')}</dd>
                      {item.claimedBy && <>
                        <dt className="meta">Claimed by</dt>
                        <dd>{item.claimedBy}</dd>
                      </>}
                    </dl>
                    <div className="rest-tools">
                      {item.status === 'available' && (
                        <>
                          <Button
                            variant="secondary"
                            disabled={busyId === item.id}
                            aria-label={`Edit ${item.foodName}`}
                            onClick={() => startEditing(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm"
                          >
                            <Edit3 className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="secondary"
                            disabled={busyId === item.id}
                            aria-label={`Cancel listing for ${item.foodName}`}
                            onClick={() => void handleCancelListing(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm"
                          >
                            <XCircle className="h-4 w-4" />
                            Cancel listing
                          </Button>
                        </>
                      )}

                      {item.status === 'claimed' && (
                        <Button
                          variant="primary"
                          disabled={busyId === item.id}
                          aria-label={`Confirm pickup of ${item.foodName}`}
                          onClick={() => void handleMarkPickedUp(item)}
                          className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2 text-sm"
                        >
                          <PackageCheck className="h-4 w-4" />
                          {busyId === item.id ? 'Confirming...' : 'Confirm pickup'}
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
