import type { FoodListing } from '../types/contracts'

type WindowFields = Pick<FoodListing, 'preparedAt' | 'pickupStart' | 'pickupEnd' | 'bestBefore'>

export function deadline(item: Pick<WindowFields, 'pickupEnd' | 'bestBefore'>) {
  return Math.min(Date.parse(item.pickupEnd), Date.parse(item.bestBefore))
}

export function validQuantity(quantity: number, unit: FoodListing['quantityUnit']) {
  return Number.isFinite(quantity) && quantity > 0 &&
    (unit === 'kg' || ((unit === 'packets' || unit === 'servings') && Number.isSafeInteger(quantity)))
}

export function validateListing(item: WindowFields & Pick<FoodListing, 'quantity' | 'quantityUnit'>, now = Date.now()) {
  if (!validQuantity(item.quantity, item.quantityUnit)) return 'Use a positive quantity. Servings and packets must be whole numbers.'
  const prepared = Date.parse(item.preparedAt)
  const start = Date.parse(item.pickupStart)
  const end = Date.parse(item.pickupEnd)
  const expiry = Date.parse(item.bestBefore)
  if (![prepared, start, end, expiry].every(Number.isFinite)) return 'Enter valid preparation, pickup and best-before times.'
  if (prepared > now) return 'Preparation time cannot be in the future.'
  if (prepared > start) return 'Preparation must finish by pickup start.'
  if (start >= end) return 'Pickup end must be after pickup start.'
  if (end > expiry) return 'Pickup must end by the best-before time.'
  if (deadline(item) <= now) return 'The pickup window has already closed.'
  return null
}
