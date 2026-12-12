import type { FoodListing } from '../../types/contracts'
import { restaurantMockApi } from '../restaurant/mockRestaurantService'
import { eligible, type Organisation } from './matching'
import type { NgoService } from './adapter'

// Read existing fixtures without modifying the restaurant store. Reservations last one page load.
const reservations = new Map<string, FoodListing>()

export function developmentService(org: Organisation): NgoService {
  async function read() {
    const listings = await restaurantMockApi.getRestaurantListings()
    return listings.map(item => item.status === 'available' ? reservations.get(item.id) ?? item : item)
  }
  return {
    async getAvailableListings() {
      // Only synthetic fixtures use this preview. Live redaction belongs on the server.
      return (await read()).filter(item => item.status === 'available').map(item => {
        const { pickupAddress, latitude, longitude, ...offer } = item
        void pickupAddress
        return { ...offer, approximateLatitude: Number(latitude.toFixed(2)), approximateLongitude: Number(longitude.toFixed(2)) }
      })
    },
    async getClaimedListings() {
      return (await read()).filter(item => item.claimedBy === org.uid)
    },
    async claimFoodListing(id) {
      const match = eligible(await read(), org, Date.now()).find(({ item }) => item.id === id)
      if (!match || reservations.has(id)) throw new Error('Donation unavailable')
      const result: FoodListing = {
        ...match.item, status: 'claimed', claimedBy: org.uid, claimedAt: new Date().toISOString(),
      }
      reservations.set(id, result)
      return result
    },
  }
}
