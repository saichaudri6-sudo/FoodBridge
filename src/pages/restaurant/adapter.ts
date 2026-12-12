import { useOutletContext } from 'react-router-dom'
import type { ListingService } from '../../services/contracts'
import type { UserProfile } from '../../types/contracts'

export type RestaurantService = Pick<ListingService,
  'createFoodListing' | 'getRestaurantListings' | 'updateFoodListing' | 'cancelFoodListing' | 'markAsPickedUp'>

const live: RestaurantService | null = null

export async function connectRestaurant(profile: UserProfile) {
  if (import.meta.env.DEV && import.meta.env.VITE_RESTAURANT_MOCK === 'true') {
    const { developmentRestaurant } = await import('./mockRestaurantService')
    return { service: developmentRestaurant(profile), demo: true }
  }
  return { service: live, demo: false }
}

export function useRestaurant() {
  return useOutletContext<{ profile: UserProfile, service: RestaurantService }>()
}
