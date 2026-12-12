import { useOutletContext } from 'react-router-dom'
import type { ListingService } from '../../services/contracts'
import type { UserProfile } from '../../types/contracts'

export type RestaurantService = Pick<ListingService,
  'watchChanges' | 'createFoodListing' | 'getRestaurantListings' | 'updateFoodListing' | 'cancelFoodListing' | 'markAsPickedUp'>

export async function connectRestaurant(profile: UserProfile): Promise<{ service: RestaurantService | null, demo: boolean }> {
  if (import.meta.env.DEV && import.meta.env.VITE_RESTAURANT_MOCK === 'true') {
    const { developmentRestaurant } = await import('./mockRestaurantService')
    return { service: developmentRestaurant(profile), demo: true }
  }
  const { forSession } = await import('../../services/listings')
  return { service: forSession(profile), demo: false }
}

export function useRestaurant() {
  return useOutletContext<{ profile: UserProfile, service: RestaurantService }>()
}
