import type { FoodListing, UserProfile } from '../../types/contracts'
import type { ListingInput } from '../../services/contracts'

// Mock authenticated restaurant profile (replace with Member 2's AuthService when ready)
let mockRestaurantProfile: UserProfile = {
  uid: 'rest_vileparle_01',
  name: 'Saffron Spice Kitchen',
  email: 'kitchen@saffronspice.in',
  role: 'restaurant',
  phone: '+91 98204 55120',
  address: 'Shop 4, Gulmohar Road, Vile Parle West, Mumbai 400056',
  latitude: 19.1075,
  longitude: 72.8362,
  capacity: null,
  serviceArea: null,
  verified: true,
}

const now = Date.now()
const minsFromNow = (mins: number) => new Date(now + mins * 60_000).toISOString()

let mockListings: FoodListing[] = [
  {
    id: 'lst_101',
    restaurantId: mockRestaurantProfile.uid,
    restaurantName: mockRestaurantProfile.name,
    foodName: 'Vegetable Dum Biryani & Raita',
    description: 'Freshly prepared lunch batch packed in sealed aluminium foil containers.',
    category: 'Cooked Meals',
    quantity: 35,
    quantityUnit: 'servings',
    isVegetarian: true,
    allergens: ['Dairy'],
    preparedAt: minsFromNow(-45),
    bestBefore: minsFromNow(240),
    pickupAddress: mockRestaurantProfile.address,
    latitude: mockRestaurantProfile.latitude,
    longitude: mockRestaurantProfile.longitude,
    pickupStart: minsFromNow(15),
    pickupEnd: minsFromNow(150),
    status: 'claimed',
    claimedBy: 'ngo_feeding_mumbai_09',
    claimedAt: minsFromNow(-10),
    createdAt: minsFromNow(-30),
  },
  {
    id: 'lst_102',
    restaurantId: mockRestaurantProfile.uid,
    restaurantName: mockRestaurantProfile.name,
    foodName: 'Whole Wheat Tandoori Rotis & Dal Tadka',
    description: 'Surplus afternoon thali prep, kept warm in insulated carriers.',
    category: 'Breads & Curries',
    quantity: 12,
    quantityUnit: 'kg',
    isVegetarian: true,
    allergens: ['Gluten'],
    preparedAt: minsFromNow(-30),
    bestBefore: minsFromNow(210),
    pickupAddress: mockRestaurantProfile.address,
    latitude: mockRestaurantProfile.latitude,
    longitude: mockRestaurantProfile.longitude,
    pickupStart: minsFromNow(10),
    pickupEnd: minsFromNow(120),
    status: 'available',
    claimedBy: null,
    claimedAt: null,
    createdAt: minsFromNow(-20),
  },
  {
    id: 'lst_103',
    restaurantId: mockRestaurantProfile.uid,
    restaurantName: mockRestaurantProfile.name,
    foodName: 'Assorted Veg Sandwich Boxes',
    description: 'Individually wrapped breakfast boxes with chutney sachets.',
    category: 'Packed Snacks',
    quantity: 40,
    quantityUnit: 'packets',
    isVegetarian: true,
    allergens: ['Gluten', 'Dairy'],
    preparedAt: minsFromNow(-360),
    bestBefore: minsFromNow(-120),
    pickupAddress: mockRestaurantProfile.address,
    latitude: mockRestaurantProfile.latitude,
    longitude: mockRestaurantProfile.longitude,
    pickupStart: minsFromNow(-300),
    pickupEnd: minsFromNow(-180),
    status: 'picked_up',
    claimedBy: 'ngo_roti_bank_02',
    claimedAt: minsFromNow(-280),
    createdAt: minsFromNow(-340),
  },
]

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))

// Automatically mark overdue 'available' items as 'expired' on read
function syncExpirations() {
  const currentIso = new Date().toISOString()
  mockListings = mockListings.map((item) =>
    item.status === 'available' && item.bestBefore <= currentIso
      ? { ...item, status: 'expired' }
      : item
  )
}

export const restaurantMockApi = {
  async getProfile(): Promise<UserProfile> {
    await delay(150)
    return { ...mockRestaurantProfile }
  },

  async updateProfile(patch: Partial<Omit<UserProfile, 'uid' | 'role' | 'verified'>>): Promise<UserProfile> {
    await delay(250)
    mockRestaurantProfile = { ...mockRestaurantProfile, ...patch }
    return { ...mockRestaurantProfile }
  },

  async getRestaurantListings(): Promise<FoodListing[]> {
    await delay(200)
    syncExpirations()
    return mockListings.map((item) => ({ ...item, allergens: [...item.allergens] }))
  },

  async createFoodListing(input: ListingInput): Promise<FoodListing> {
    await delay(300)
    const created: FoodListing = {
      ...input,
      id: `lst_${Date.now()}`,
      restaurantId: mockRestaurantProfile.uid,
      restaurantName: mockRestaurantProfile.name,
      status: 'available',
      claimedBy: null,
      claimedAt: null,
      createdAt: new Date().toISOString(),
    }
    mockListings = [created, ...mockListings]
    return { ...created }
  },

  async updateFoodListing(id: string, patch: Partial<ListingInput>): Promise<FoodListing> {
    await delay(250)
    const target = mockListings.find((item) => item.id === id)
    if (!target) throw new Error('Listing not found.')
    if (target.status !== 'available') {
      throw new Error('Only available listings can be edited.')
    }
    const updated: FoodListing = { ...target, ...patch }
    mockListings = mockListings.map((item) => (item.id === id ? updated : item))
    return { ...updated }
  },

  async cancelFoodListing(id: string): Promise<FoodListing> {
    await delay(250)
    const target = mockListings.find((item) => item.id === id)
    if (!target) throw new Error('Listing not found.')
    if (target.status !== 'available') {
      throw new Error('Only available listings can be cancelled.')
    }
    const updated: FoodListing = { ...target, status: 'cancelled' }
    mockListings = mockListings.map((item) => (item.id === id ? updated : item))
    return { ...updated }
  },

  async markAsPickedUp(id: string): Promise<FoodListing> {
    await delay(250)
    const target = mockListings.find((item) => item.id === id)
    if (!target) throw new Error('Listing not found.')
    if (target.status !== 'claimed') {
      throw new Error('Only claimed listings can be confirmed as picked up.')
    }
    const updated: FoodListing = { ...target, status: 'picked_up' }
    mockListings = mockListings.map((item) => (item.id === id ? updated : item))
    return { ...updated }
  },
}