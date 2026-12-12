// Proposed client contracts. All times are UTC ISO 8601 strings.
export interface FoodListing {
  id: string
  restaurantId: string
  restaurantName: string
  foodName: string
  description: string
  category: string
  quantity: number
  quantityUnit: 'servings' | 'kg' | 'packets'
  isVegetarian: boolean
  allergens: string[]
  preparedAt: string
  bestBefore: string
  pickupAddress: string
  latitude: number
  longitude: number
  pickupStart: string
  pickupEnd: string
  status: 'available' | 'claimed' | 'picked_up' | 'expired' | 'cancelled'
  claimedBy: string | null
  claimedAt: string | null
  createdAt: string
}

export interface UserProfile {
  uid: string
  name: string
  email: string
  role: 'restaurant' | 'ngo'
  phone: string
  address: string
  latitude: number
  longitude: number
  capacity: number | null
  serviceArea: number | null
  verified: boolean
}

export type DiscoveryListing = Omit<FoodListing, 'pickupAddress' | 'latitude' | 'longitude'> & {
  approximateLatitude: number
  approximateLongitude: number
}
