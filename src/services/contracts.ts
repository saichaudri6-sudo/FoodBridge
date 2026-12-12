import type { DiscoveryListing, FoodListing, UserProfile } from '../types/contracts'

export type Registration = Omit<UserProfile, 'uid' | 'verified'>
export type ListingInput = Omit<FoodListing,
  'id' | 'restaurantId' | 'restaurantName' | 'status' | 'claimedBy' | 'claimedAt' | 'createdAt'
>

// User-scoped operations derive identity from the authenticated session.
export interface AuthService {
  registerUser(profile: Registration, password: string): Promise<UserProfile>
  loginUser(email: string, password: string): Promise<UserProfile>
  logoutUser(): Promise<void>
  getUserProfile(): Promise<UserProfile | null>
}

export interface ListingService {
  watchChanges?(refresh: () => void, onError: () => void): () => void
  createFoodListing(input: ListingInput): Promise<FoodListing>
  getAvailableListings(): Promise<DiscoveryListing[]>
  getRestaurantListings(): Promise<FoodListing[]>
  getClaimedListings(): Promise<FoodListing[]>
  updateFoodListing(id: string, patch: Partial<ListingInput>): Promise<FoodListing>
  claimFoodListing(id: string): Promise<FoodListing>
  markAsPickedUp(id: string): Promise<FoodListing>
  cancelFoodListing(id: string): Promise<FoodListing>
}
