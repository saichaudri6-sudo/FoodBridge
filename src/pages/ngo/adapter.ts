import type { ListingService } from '../../services/contracts'
import type { Organisation } from './matching'

export type NgoService = Pick<ListingService, 'getAvailableListings' | 'getClaimedListings' | 'claimFoodListing'>

// Member 2's session-scoped listing service goes here. Never fall back after a live error.
const live: NgoService | null = null

export async function connect(org: Organisation): Promise<{ service: NgoService | null, demo: boolean }> {
  if (import.meta.env.DEV && import.meta.env.VITE_NGO_MOCK === 'true') {
    const { developmentService } = await import('./development')
    return { service: developmentService(org), demo: true }
  }
  return { service: live, demo: false }
}
