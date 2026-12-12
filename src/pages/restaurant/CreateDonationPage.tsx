import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Eye, Send } from 'lucide-react'
import type { ListingInput } from '../../services/contracts'
import { Button, Divider, GridContainer, Input, SectionLabel, Select, Textarea } from '../../components/ui'
import { LocationField, type Point } from '../auth/LocationField'
import { restaurantMockApi } from './mockRestaurantService'

const CATEGORIES = [
  'Cooked Meals',
  'Breads & Curries',
  'Packed Snacks',
  'Bakery & Desserts',
  'Fresh Produce',
  'Beverages',
]

const COMMON_ALLERGENS = ['Dairy', 'Gluten', 'Nuts', 'Soy', 'Eggs', 'Sesame']

function toLocalInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function CreateDonationPage() {
  const navigate = useNavigate()
  const now = new Date()

  const [foodName, setFoodName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [quantity, setQuantity] = useState('20')
  const [quantityUnit, setQuantityUnit] = useState<'servings' | 'kg' | 'packets'>('servings')
  const [isVegetarian, setIsVegetarian] = useState(true)
  const [allergens, setAllergens] = useState<string[]>([])
  const [customAllergen, setCustomAllergen] = useState('')

  const [preparedAt, setPreparedAt] = useState(() => toLocalInputValue(new Date(now.getTime() - 30 * 60_000)))
  const [pickupStart, setPickupStart] = useState(() => toLocalInputValue(new Date(now.getTime() + 15 * 60_000)))
  const [pickupEnd, setPickupEnd] = useState(() => toLocalInputValue(new Date(now.getTime() + 135 * 60_000)))
  const [bestBefore, setBestBefore] = useState(() => toLocalInputValue(new Date(now.getTime() + 240 * 60_000)))

  const [pickupAddress, setPickupAddress] = useState('')
  const [location, setLocation] = useState<Point | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const [errors, setErrors] = useState<string[]>([])
  const [isReviewing, setIsReviewing] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    void restaurantMockApi.getProfile().then((prof) => {
      setPickupAddress(current => current || prof.address)
      setLocation(current => current ?? { latitude: prof.latitude, longitude: prof.longitude })
    }).catch(() => setErrors(['Pickup defaults unavailable. Enter an address and select a location.']))
  }, [])

  useEffect(() => {
    if (isReviewing || errors.length) heading.current?.focus()
  }, [isReviewing, errors])

  function toggleAllergen(item: string) {
    setAllergens((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]))
  }

  function addCustomAllergen() {
    const trimmed = customAllergen.trim()
    if (!trimmed) return
    if (!allergens.includes(trimmed)) {
      setAllergens((prev) => [...prev, trimmed])
    }
    setCustomAllergen('')
  }

  function validateForm(): ListingInput | null {
    const validationErrors: string[] = []
    const parsedQty = Number(quantity)
    const parsedLat = location?.latitude ?? NaN
    const parsedLng = location?.longitude ?? NaN

    if (!foodName.trim()) validationErrors.push('Food item name is required.')
    if (!description.trim()) validationErrors.push('Description and packaging details are required.')
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      validationErrors.push('Quantity must be a positive number greater than 0.')
    }
    if (!pickupAddress.trim()) validationErrors.push('Pickup address is required.')
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90 ||
        !Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      validationErrors.push('Select a valid pickup location using the map or current location.')
    }

    const prepDate = new Date(preparedAt)
    const startDate = new Date(pickupStart)
    const endDate = new Date(pickupEnd)
    const expiryDate = new Date(bestBefore)

    if (
      Number.isNaN(prepDate.getTime()) ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      Number.isNaN(expiryDate.getTime())
    ) {
      validationErrors.push('All preparation, pickup window, and best-before times must be valid.')
    } else {
      if (prepDate.getTime() > startDate.getTime()) {
        validationErrors.push('Prepared time must be earlier than or equal to Pickup Start.')
      }
      if (startDate.getTime() >= endDate.getTime()) {
        validationErrors.push('Pickup End must be strictly after Pickup Start.')
      }
      if (endDate.getTime() > expiryDate.getTime()) {
        validationErrors.push('Best-Before time must be at or after Pickup End.')
      }
    }

    setErrors(validationErrors)
    if (validationErrors.length > 0) return null

    return {
      foodName: foodName.trim(),
      description: description.trim(),
      category,
      quantity: parsedQty,
      quantityUnit,
      isVegetarian,
      allergens,
      preparedAt: prepDate.toISOString(),
      bestBefore: expiryDate.toISOString(),
      pickupAddress: pickupAddress.trim(),
      latitude: parsedLat,
      longitude: parsedLng,
      pickupStart: startDate.toISOString(),
      pickupEnd: endDate.toISOString(),
    }
  }

  function handleReviewSubmit(e: FormEvent) {
    e.preventDefault()
    const valid = validateForm()
    if (valid) {
      setIsReviewing(true)
      window.scrollTo({ top: 0 })
    }
  }

  async function handleConfirmPublish() {
    const valid = validateForm()
    if (!valid) {
      setIsReviewing(false)
      return
    }
    setSubmitting(true)
    setErrors([])
    try {
      await restaurantMockApi.createFoodListing(valid)
      navigate('/restaurant')
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Failed to publish listing.'])
      setIsReviewing(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-stack">
      <div>
        <SectionLabel>{isReviewing ? 'STEP 2 OF 2 · REVIEW' : 'STEP 1 OF 2 · DETAILS'}</SectionLabel>
        <h1 ref={heading} tabIndex={-1}>{isReviewing ? 'Review donation' : 'Create donation'}</h1>
      </div>

      {errors.length > 0 && (
        <div role="alert" className="border border-red-700 bg-red-50 p-4 text-sm text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Please fix the following issues:</span>
          </div>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {isReviewing ? (
        <div className="rest-review">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="meta text-xs text-herb">
                {isVegetarian ? 'VEGETARIAN' : 'NON-VEGETARIAN'} · {category}
              </span>
              <h2 className="rest-food">{foodName}</h2>
            </div>
            <div className="rest-quantity">
              {quantity} {quantityUnit}
            </div>
          </div>

          <p className="text-sm text-herb">{description}</p>

          <Divider />

          <GridContainer className="gap-4 text-sm">
            <div className="md:col-span-6">
              <SectionLabel>DECLARED ALLERGENS</SectionLabel>
              <p className="mt-1 font-medium text-forest">
                {allergens.length > 0 ? allergens.join(', ') : 'None selected (does not guarantee allergen-free kitchen)'}
              </p>
            </div>
            <div className="md:col-span-6">
              <SectionLabel>PICKUP LOCATION</SectionLabel>
              <p className="mt-1 font-medium text-forest">{pickupAddress}</p>
            </div>
            <div className="md:col-span-6">
              <SectionLabel>COLLECTION WINDOW</SectionLabel>
              <p className="mt-1 font-medium text-forest">
                {new Date(pickupStart).toLocaleString('en-IN')} → {new Date(pickupEnd).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="md:col-span-6">
              <SectionLabel>PREPARED &amp; EXPIRY</SectionLabel>
              <p className="mt-1 text-forest">Prepared: {new Date(preparedAt).toLocaleString('en-IN')}</p>
              <p className="font-medium text-forest">Best Before: {new Date(bestBefore).toLocaleString('en-IN')}</p>
            </div>
          </GridContainer>

          <div className="rest-actions">
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => { setIsReviewing(false); heading.current?.focus() }}
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to edit
            </Button>

            <Button
              variant="primary"
              disabled={submitting}
              onClick={() => void handleConfirmPublish()}
              className="inline-flex min-h-11 items-center gap-2 px-5 py-2 text-sm"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Publishing...' : 'Publish donation'}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleReviewSubmit} className="rest-form" noValidate>
          <h2>01 / Food details</h2>
          <GridContainer className="rest-details gap-5">
            <div className="md:col-span-8">
              <label htmlFor="foodName" className="block text-sm font-semibold text-forest">
                Food name *
              </label>
              <Input
                id="foodName"
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder="e.g., Paneer Matar Masala & Jeera Rice"
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="category" className="block text-sm font-semibold text-forest">
                Category *
              </label>
              <Select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>

            <div className="md:col-span-12">
              <label htmlFor="description" className="block text-sm font-semibold text-forest">
                Description and packaging *
              </label>
              <Textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe contents, spice level, and container type (e.g., sealed foil trays)."
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="quantity" className="block text-sm font-semibold text-forest">
                Quantity *
              </label>
              <Input
                id="quantity"
                type="number"
                min="1"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-4">
              <label htmlFor="quantityUnit" className="block text-sm font-semibold text-forest">
                Unit *
              </label>
              <Select
                id="quantityUnit"
                value={quantityUnit}
                onChange={(e) => setQuantityUnit(e.target.value as 'servings' | 'kg' | 'packets')}
                className="mt-1.5 w-full"
              >
                <option value="servings">Servings</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="packets">Packets</option>
              </Select>
            </div>

            <div className="md:col-span-4">
              <span className="block text-sm font-semibold text-forest">Dietary classification *</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setIsVegetarian(true)}
                  aria-pressed={isVegetarian}
                  className={`min-h-11 flex-1 border px-3 text-sm font-semibold ${
                    isVegetarian ? 'border-forest bg-forest text-ivory' : 'border-line bg-surface text-forest'
                  }`}
                >
                  Vegetarian
                </button>
                <button
                  type="button"
                  onClick={() => setIsVegetarian(false)}
                  aria-pressed={!isVegetarian}
                  className={`min-h-11 flex-1 border px-3 text-sm font-semibold ${
                    !isVegetarian ? 'border-forest bg-forest text-ivory' : 'border-line bg-surface text-forest'
                  }`}
                >
                  Non-Veg
                </button>
              </div>
            </div>
          </GridContainer>

          <h2>02 / Allergens</h2>
          <div className="space-y-3">
            <div>
              <p className="text-xs text-herb">
                Select all known allergens. A blank list does not mean the food is allergen-free.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[...COMMON_ALLERGENS, ...allergens.filter(item => !COMMON_ALLERGENS.includes(item))].map((item) => {
                const selected = allergens.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergen(item)}
                    aria-pressed={selected}
                    className={`min-h-11 border px-3.5 text-sm font-medium ${
                      selected ? 'border-forest bg-forest text-ivory' : 'border-line bg-surface text-forest'
                    }`}
                  >
                    {selected ? `✓ ${item}` : item}
                  </button>
                )
              })}
            </div>

            <div className="flex max-w-md gap-2">
              <Input
                aria-label="Other allergen"
                value={customAllergen}
                onChange={(e) => setCustomAllergen(e.target.value)}
                placeholder="Add another allergen (e.g., Peanuts)"
                className="min-w-0 flex-1"
              />
              <Button variant="secondary" onClick={addCustomAllergen} className="min-h-11 px-4 text-sm">
                Add
              </Button>
            </div>
          </div>

          <h2>03 / Timing</h2>
          <GridContainer className="gap-5">
            <div className="md:col-span-6">
              <label htmlFor="preparedAt" className="block text-sm font-semibold text-forest">
                Prepared at *
              </label>
              <Input
                id="preparedAt"
                type="datetime-local"
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-6">
              <label htmlFor="pickupStart" className="block text-sm font-semibold text-forest">
                Pickup start *
              </label>
              <Input
                id="pickupStart"
                type="datetime-local"
                value={pickupStart}
                onChange={(e) => setPickupStart(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-6">
              <label htmlFor="pickupEnd" className="block text-sm font-semibold text-forest">
                Pickup end *
              </label>
              <Input
                id="pickupEnd"
                type="datetime-local"
                value={pickupEnd}
                onChange={(e) => setPickupEnd(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-6">
              <label htmlFor="bestBefore" className="block text-sm font-semibold text-forest">
                Best before *
              </label>
              <Input
                id="bestBefore"
                type="datetime-local"
                value={bestBefore}
                onChange={(e) => setBestBefore(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>
          </GridContainer>

          <h2>04 / Pickup location</h2>
          <label htmlFor="pickupAddress">Pickup address *
            <Input id="pickupAddress" value={pickupAddress} onChange={e => setPickupAddress(e.target.value)} required />
          </label>
          <LocationField value={location} onChange={setLocation} />

          <div className="rest-actions">
            <Button
              variant="secondary"
              onClick={() => navigate('/restaurant')}
              className="min-h-11 px-4 py-2 text-sm"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="inline-flex min-h-11 items-center gap-2 px-5 py-2 text-sm">
              <Eye className="h-4 w-4" />
              Review donation
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
