import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Eye, Send } from 'lucide-react'
import type { ListingInput } from '../../services/contracts'
import { Button, Divider, GridContainer, Input, SectionLabel, Select, Textarea } from '../../components/ui'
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
  const [latitude, setLatitude] = useState('19.1075')
  const [longitude, setLongitude] = useState('72.8362')

  const [errors, setErrors] = useState<string[]>([])
  const [isReviewing, setIsReviewing] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    void restaurantMockApi.getProfile().then((prof) => {
      setPickupAddress(prof.address)
      setLatitude(String(prof.latitude))
      setLongitude(String(prof.longitude))
    })
  }, [])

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
    const parsedLat = Number(latitude)
    const parsedLng = Number(longitude)

    if (!foodName.trim()) validationErrors.push('Food item name is required.')
    if (!description.trim()) validationErrors.push('Description and packaging details are required.')
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      validationErrors.push('Quantity must be a positive number greater than 0.')
    }
    if (!pickupAddress.trim()) validationErrors.push('Pickup address is required.')
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      validationErrors.push('Latitude must be a valid decimal degree between -90 and 90.')
    }
    if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      validationErrors.push('Longitude must be a valid decimal degree between -180 and 180.')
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
      window.scrollTo({ top: 0, behavior: 'smooth' })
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
    <div className="space-y-6">
      <div>
        <SectionLabel>{isReviewing ? 'STEP 2 OF 2 · REVIEW' : 'STEP 1 OF 2 · DETAILS'}</SectionLabel>
        <h2 className="mt-1 text-xl font-semibold text-forest">
          {isReviewing ? 'Review Donation Before Publishing' : 'Create Food Donation Listing'}
        </h2>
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
        <div className="space-y-6 border border-forest bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="meta text-xs text-herb">
                {isVegetarian ? 'VEGETARIAN' : 'NON-VEGETARIAN'} · {category}
              </span>
              <h3 className="mt-1 text-2xl font-bold text-forest">{foodName}</h3>
            </div>
            <div className="border border-forest px-3 py-1.5 text-sm font-semibold text-forest">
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
              <p className="font-mono text-xs text-herb">
                Coords: {latitude}, {longitude}
              </p>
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

          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={() => setIsReviewing(false)}
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Edit
            </Button>

            <Button
              variant="primary"
              disabled={submitting}
              onClick={() => void handleConfirmPublish()}
              className="inline-flex min-h-11 items-center gap-2 px-5 py-2 text-sm"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Publishing...' : 'Publish Donation Now'}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleReviewSubmit} className="space-y-6 border border-line bg-surface p-6" noValidate>
          <GridContainer className="gap-5">
            <div className="md:col-span-8">
              <label htmlFor="foodName" className="block text-sm font-semibold text-forest">
                Food Item Name *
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
                Description &amp; Packaging Notes *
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
              <span className="block text-sm font-semibold text-forest">Dietary Classification *</span>
              <div className="mt-1.5 flex gap-2">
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

          <Divider />

          {/* Allergens */}
          <div className="space-y-3">
            <div>
              <span className="block text-sm font-semibold text-forest">Allergens Present</span>
              <p className="text-xs text-herb">
                Select all known allergens. Note: leaving allergens unselected does not guarantee an allergen-free environment.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((item) => {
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
                className="flex-1"
              />
              <Button variant="secondary" onClick={addCustomAllergen} className="min-h-11 px-4 text-sm">
                Add
              </Button>
            </div>
          </div>

          <Divider />

          {/* Timestamps */}
          <GridContainer className="gap-5">
            <div className="md:col-span-3">
              <label htmlFor="preparedAt" className="block text-sm font-semibold text-forest">
                Prepared At *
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

            <div className="md:col-span-3">
              <label htmlFor="pickupStart" className="block text-sm font-semibold text-forest">
                Pickup Start *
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

            <div className="md:col-span-3">
              <label htmlFor="pickupEnd" className="block text-sm font-semibold text-forest">
                Pickup End *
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

            <div className="md:col-span-3">
              <label htmlFor="bestBefore" className="block text-sm font-semibold text-forest">
                Best Before *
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

          <Divider />

          {/* Pickup Address & Coordinates */}
          <GridContainer className="gap-5">
            <div className="md:col-span-6">
              <label htmlFor="pickupAddress" className="block text-sm font-semibold text-forest">
                Pickup Address *
              </label>
              <Input
                id="pickupAddress"
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="latitude" className="block text-sm font-semibold text-forest">
                Latitude *
              </label>
              <Input
                id="latitude"
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="longitude" className="block text-sm font-semibold text-forest">
                Longitude *
              </label>
              <Input
                id="longitude"
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="mt-1.5 w-full"
                required
              />
            </div>
          </GridContainer>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => navigate('/restaurant')}
              className="min-h-11 px-4 py-2 text-sm"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="inline-flex min-h-11 items-center gap-2 px-5 py-2 text-sm">
              <Eye className="h-4 w-4" />
              Review Listing
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}