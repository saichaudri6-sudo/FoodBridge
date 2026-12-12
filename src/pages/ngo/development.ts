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
      return (await read()).filter(item => item.status === 'available')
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
