import { deadline, validQuantity } from '../../utils/listingValidation.ts'
export { deadline }
import type { DiscoveryListing, FoodListing, UserProfile } from '../../types/contracts'

type Coordinates = Pick<UserProfile, 'latitude' | 'longitude'>
export type Organisation = Pick<UserProfile, 'uid' | 'latitude' | 'longitude' | 'capacity' | 'serviceArea'>
export type Match = { item: DiscoveryListing, km: number }
export type Filters = {
  search: string
  category: string
  diet: 'all' | 'veg' | 'non-veg'
  distance: string
  sort: 'distance' | 'urgency'
}

export const defaults: Filters = { search: '', category: '', diet: 'all', distance: '', sort: 'distance' }

export function validPoint({ latitude, longitude }: Coordinates) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180
}

export function distanceKm(a: Coordinates, b: Coordinates) {
  if (!validPoint(a) || !validPoint(b)) return null
  const rad = Math.PI / 180
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin((b.longitude - a.longitude) * rad / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export function eligible<T extends FoodListing | DiscoveryListing>(items: T[], org: Organisation, now: number) {
  const matches: { item: T, km: number }[] = []
  for (const item of items) {
    if (item.status !== 'available' || item.claimedBy !== null || item.claimedAt !== null) continue
    if (!validQuantity(item.quantity, item.quantityUnit)) continue
    const start = Date.parse(item.pickupStart)
    if (!(Date.parse(item.preparedAt) <= Math.min(start, now) && Math.max(start, now) < deadline(item))) continue
    const km = distanceKm(org, 'approximateLatitude' in item ? { latitude: item.approximateLatitude, longitude: item.approximateLongitude } : item)
    if (km === null || (org.serviceArea !== null && !(km <= org.serviceArea))) continue
    if (item.quantityUnit === 'servings' && org.capacity !== null && !(item.quantity <= org.capacity)) continue
    matches.push({ item, km })
  }
  return matches
}

export function filterMatches(matches: Match[], filters: Filters) {
  const term = filters.search.trim().toLowerCase()
  return matches.filter(({ item, km }) =>
    (!term || [item.foodName, item.restaurantName].some(value => value.toLowerCase().includes(term))) &&
    (!filters.category || item.category === filters.category) &&
    (filters.diet === 'all' || item.isVegetarian === (filters.diet === 'veg')) &&
    (!filters.distance || km <= Number(filters.distance))
  ).sort((a, b) => {
    const distance = a.km - b.km
    const urgency = deadline(a.item) - deadline(b.item)
    return (filters.sort === 'distance' ? distance || urgency : urgency || distance) ||
      a.item.id.localeCompare(b.item.id)
  })
}

export function collections(items: FoodListing[], uid: string) {
  const own = items.filter(item => item.claimedBy === uid)
  const active = own.filter(item => item.status === 'claimed')
    .sort((a, b) => Date.parse(a.pickupStart) - Date.parse(b.pickupStart))
  const completed = own.filter(item => item.status === 'picked_up')
    .sort((a, b) => Date.parse(b.pickupEnd) - Date.parse(a.pickupEnd))
  const totals = { servings: 0, kg: 0, packets: 0 }
  for (const item of completed) totals[item.quantityUnit] += item.quantity
  return { active, completed, totals }
}
