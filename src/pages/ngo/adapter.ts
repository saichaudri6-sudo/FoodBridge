import type { ListingService } from '../../services/contracts'
import type { UserProfile } from '../../types/contracts'

export type NgoService = Pick<ListingService, 'watchChanges' | 'getAvailableListings' | 'getClaimedListings' | 'claimFoodListing'>

export async function connect(org: UserProfile): Promise<{ service: NgoService | null, demo: boolean }> {
  if (import.meta.env.DEV && import.meta.env.VITE_NGO_MOCK === 'true') {
    const { developmentService } = await import('./development')
    return { service: developmentService(org), demo: true }
  }
  const { forSession } = await import('../../services/listings')
  return { service: forSession(org), demo: false }
}
