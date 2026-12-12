import { FirebaseError } from 'firebase/app'
import {
  Timestamp,
  writeBatch,
  onSnapshot,
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type DocumentReference,
  type QueryDocumentSnapshot,
  type Transaction,
} from 'firebase/firestore'
import type { DiscoveryListing, FoodListing, UserProfile } from '../types/contracts'
import { getUserProfile } from './auth'
import type { ListingInput, ListingService } from './contracts'
import { deadline, validateListing } from '../utils/listingValidation'
import { eligible } from '../pages/ngo/matching'
import { auth, db } from './firebase'

const LISTINGS_COLLECTION = 'listings'
const VALID_UNITS: ReadonlyArray<FoodListing['quantityUnit']> = ['servings', 'kg', 'packets']
const VALID_STATUSES: ReadonlyArray<FoodListing['status']> = [
  'available',
  'claimed',
  'picked_up',
  'expired',
  'cancelled',
]
const PROTECTED_FIELDS: ReadonlyArray<string> = [
  'id',
  'restaurantId',
  'restaurantName',
  'status',
  'claimedBy',
  'claimedAt',
  'createdAt',
]

const EDITABLE_FIELDS: ReadonlyArray<keyof ListingInput> = [
  'foodName',
  'description',
  'category',
  'quantity',
  'quantityUnit',
  'isVegetarian',
  'allergens',
  'preparedAt',
  'bestBefore',
  'pickupAddress',
  'latitude',
  'longitude',
  'pickupStart',
  'pickupEnd',
]

const UTC_ISO_8601_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:\d{2})$/

function toListingError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'permission-denied':
        return new Error('Permission denied while accessing food listings.')
      case 'not-found':
        return new Error('The requested food listing could not be found.')
      case 'aborted':
        return new Error('Listing changed concurrently. Please retry the operation.')
      case 'unavailable':
        return new Error('Database service is temporarily unavailable. Please try again.')
      case 'failed-precondition':
        return new Error('A required Firestore index or precondition is missing for this query.')
      default:
        return new Error(`${fallbackMessage} (${error.code})`)
    }
  }

  if (error instanceof Error) {
    return error
  }

  return new Error(fallbackMessage)
}

async function requireAuthenticatedProfile(expectedRole: UserProfile['role'], session?: UserProfile): Promise<UserProfile> {
  const profile = session ?? await getUserProfile()
  if (!profile || profile.uid !== auth.currentUser?.uid) {
    throw new Error('You must be signed in with a valid profile to perform this action.')
  }
  if (expectedRole && profile.role !== expectedRole) {
    throw new Error(`This action requires a ${expectedRole} account.`)
  }
  return profile
}

function assertValidListingId(id: string): string {
  if (typeof id !== 'string' || id.length === 0 || id.trim().length === 0) {
    throw new Error('Listing ID is required.')
  }
  if (id !== id.trim()) {
    throw new Error('Listing ID must not contain leading or trailing whitespace.')
  }
  if (id.includes('/')) {
    throw new Error('Listing ID must not contain "/".')
  }
  return id
}

function parseIsoDate(value: unknown, fieldName: string): Date {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a timezone-aware ISO 8601 date string.`)
  }

  const match = UTC_ISO_8601_REGEX.exec(value)
  if (!match) {
    throw new Error(
      `${fieldName} must be a timezone-aware ISO 8601 string (ending in "Z" or an explicit ±HH:MM offset).`,
    )
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = match[6] ? Number(match[6]) : 0
  const offset = match[8]

  const calendarCheck = new Date(Date.UTC(year, month - 1, day))
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new Error(`${fieldName} contains an invalid calendar date or time.`)
  }

  if (offset !== 'Z') {
    const offsetHour = Number(offset.slice(1, 3))
    const offsetMinute = Number(offset.slice(4, 6))
    if (offsetHour > 23 || offsetMinute > 59) {
      throw new Error(`${fieldName} contains an invalid UTC offset.`)
    }
  }

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${fieldName} is not a valid date.`)
  }
  return parsed
}

function validateListingInput(input: ListingInput): {
  preparedAt: Date
  pickupStart: Date
  pickupEnd: Date
  bestBefore: Date
} {
  if (!input.foodName?.trim()) {
    throw new Error('Food name is required.')
  }
  if (!input.description?.trim()) {
    throw new Error('Description is required.')
  }
  if (!input.category?.trim()) {
    throw new Error('Category is required.')
  }
  if (typeof input.quantity !== 'number' || !Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('Quantity must be a positive number greater than 0.')
  }
  if (!VALID_UNITS.includes(input.quantityUnit)) {
    throw new Error('Quantity unit must be servings, kg, or packets.')
  }
  if (typeof input.isVegetarian !== 'boolean') {
    throw new Error('isVegetarian must be a boolean.')
  }
  if (!Array.isArray(input.allergens) || input.allergens.some((item) => typeof item !== 'string')) {
    throw new Error('Allergens must be an array of strings.')
  }
  if (input.allergens.length > 16) throw new Error('List up to 16 allergens.')
  if (input.quantity > Number.MAX_SAFE_INTEGER) throw new Error('Quantity exceeds the supported range.')
  if (!input.pickupAddress?.trim()) {
    throw new Error('Pickup address is required.')
  }
  if (
    typeof input.latitude !== 'number' ||
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90 ||
    typeof input.longitude !== 'number' ||
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    throw new Error('Valid latitude and longitude coordinates are required.')
  }

  const preparedAt = parseIsoDate(input.preparedAt, 'preparedAt')
  const pickupStart = parseIsoDate(input.pickupStart, 'pickupStart')
  const pickupEnd = parseIsoDate(input.pickupEnd, 'pickupEnd')
  const bestBefore = parseIsoDate(input.bestBefore, 'bestBefore')

  const issue = validateListing(input)
  if (issue) throw new Error(issue)
  return { preparedAt, pickupStart, pickupEnd, bestBefore }
}

function timestampToIsoString(value: unknown, fieldName: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString()
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const date = (value as { toDate: () => Date }).toDate()
    if (date instanceof Date && !Number.isNaN(date.getTime())) {
      return date.toISOString()
    }
  }
  throw new Error(`Stored listing field "${fieldName}" is not a valid Firestore Timestamp.`)
}

function validateClaimMetadata(
  status: FoodListing['status'],
  rawClaimedBy: unknown,
  rawClaimedAt: unknown,
): { claimedBy: string | null; claimedAt: string | null } {
  if (rawClaimedBy !== null && (typeof rawClaimedBy !== 'string' || rawClaimedBy.trim() === '')) {
    throw new Error('Stored field "claimedBy" must be null or a non-empty user ID.')
  }

  const claimedBy = rawClaimedBy
  const claimedAt = rawClaimedAt === null ? null : timestampToIsoString(rawClaimedAt, 'claimedAt')

  if ((claimedBy === null) !== (claimedAt === null)) {
    throw new Error('Stored claim metadata is inconsistent: claimedBy and claimedAt must both be null or both be set.')
  }

  if (status === 'available' || status === 'cancelled') {
    if (claimedBy !== null || claimedAt !== null) {
      throw new Error(`Listing with status "${status}" must not have claim metadata.`)
    }
  } else if (status === 'claimed' || status === 'picked_up') {
    if (claimedBy === null || claimedAt === null) {
      throw new Error(`Listing with status "${status}" must have both claimedBy and claimedAt set.`)
    }
  }

  return { claimedBy, claimedAt }
}

function parseFoodListing(id: string, raw: unknown): DiscoveryListing {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Listing ${id} has invalid document data.`)
  }

  const data = raw as Record<string, unknown>

  if (
    typeof data.restaurantId !== 'string' ||
    !data.restaurantId.trim() ||
    typeof data.restaurantName !== 'string' ||
    typeof data.foodName !== 'string' ||
    typeof data.description !== 'string' ||
    typeof data.category !== 'string' ||
    typeof data.quantity !== 'number' ||
    !Number.isFinite(data.quantity) ||
    data.quantity <= 0 ||
    !VALID_UNITS.includes(data.quantityUnit as FoodListing['quantityUnit']) ||
    typeof data.isVegetarian !== 'boolean' ||
    !Array.isArray(data.allergens) ||
    data.allergens.some((item) => typeof item !== 'string') ||
    data.schema !== 2 ||
    typeof data.approximateLatitude !== 'number' ||
    !Number.isFinite(data.approximateLatitude) ||
    typeof data.approximateLongitude !== 'number' ||
    !Number.isFinite(data.approximateLongitude) ||
    !VALID_STATUSES.includes(data.status as FoodListing['status'])
  ) {
    throw new Error(`Listing ${id} is missing required fields or has invalid field types.`)
  }

  const status = data.status as FoodListing['status']
  const { claimedBy, claimedAt } = validateClaimMetadata(status, data.claimedBy, data.claimedAt)

  return {
    id,
    restaurantId: data.restaurantId,
    restaurantName: data.restaurantName,
    foodName: data.foodName,
    description: data.description,
    category: data.category,
    quantity: data.quantity,
    quantityUnit: data.quantityUnit as FoodListing['quantityUnit'],
    isVegetarian: data.isVegetarian,
    allergens: data.allergens as string[],
    preparedAt: timestampToIsoString(data.preparedAt, 'preparedAt'),
    bestBefore: timestampToIsoString(data.bestBefore, 'bestBefore'),
    approximateLatitude: data.approximateLatitude,
    approximateLongitude: data.approximateLongitude,
    pickupStart: timestampToIsoString(data.pickupStart, 'pickupStart'),
    pickupEnd: timestampToIsoString(data.pickupEnd, 'pickupEnd'),
    status,
    claimedBy,
    claimedAt,
    createdAt: timestampToIsoString(data.createdAt, 'createdAt'),
  }
}

function parseListingDocuments(docs: QueryDocumentSnapshot[]): DiscoveryListing[] {
  const validListings: DiscoveryListing[] = []
  const malformedDiagnostics: string[] = []

  for (const docSnap of docs) {
    try {
      validListings.push(parseFoodListing(docSnap.id, docSnap.data({ serverTimestamps: 'estimate' })))
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown document validation error.'
      malformedDiagnostics.push(`${docSnap.id}: ${reason}`)
    }
  }

  if (malformedDiagnostics.length > 0) {
    console.warn(
      `[FoodBridge listings] Skipped ${malformedDiagnostics.length} malformed listing document(s): ${malformedDiagnostics.join(' | ')}`,
    )
  }

  return validListings
}

function buildSanitizedInput(input: ListingInput): ListingInput {
  return {
    foodName: input.foodName.trim(),
    description: input.description.trim(),
    category: input.category.trim(),
    quantity: input.quantity,
    quantityUnit: input.quantityUnit,
    isVegetarian: input.isVegetarian,
    allergens: input.allergens.map((item) => item.trim()).filter(Boolean),
    preparedAt: input.preparedAt,
    bestBefore: input.bestBefore,
    pickupAddress: input.pickupAddress.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    pickupStart: input.pickupStart,
    pickupEnd: input.pickupEnd,
  }
}

function validateAndExtractPatch(patch: Partial<ListingInput>): Partial<ListingInput> {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Update patch must be a plain object.')
  }

  const rawPatch = patch as Record<string, unknown>
  const allowedPatch: Partial<ListingInput> = {}

  for (const key of Object.keys(rawPatch)) {
    if (PROTECTED_FIELDS.includes(key)) {
      throw new Error(`Field "${key}" cannot be modified.`)
    }
    if (!EDITABLE_FIELDS.includes(key as keyof ListingInput)) {
      throw new Error(`Unknown field "${key}" cannot be updated.`)
    }
    const value = rawPatch[key]
    if (value !== undefined) {
      ;(allowedPatch as Record<string, unknown>)[key] = value
    }
  }

  if (Object.keys(allowedPatch).length === 0) {
    throw new Error('No valid editable fields were provided.')
  }

  return allowedPatch
}

function split(input: ListingInput, restaurantId: string) {
  const dates = validateListingInput(input)
  const { pickupAddress, latitude, longitude, ...fields } = buildSanitizedInput(input)
  const updatedAt = serverTimestamp()
  return {
    pickup: { restaurantId, pickupAddress, latitude, longitude, updatedAt },
    offer: {
      ...fields, updatedAt,
      approximateLatitude: Math.round(latitude * 100) / 100,
      approximateLongitude: Math.round(longitude * 100) / 100,
      preparedAt: Timestamp.fromDate(dates.preparedAt),
      bestBefore: Timestamp.fromDate(dates.bestBefore),
      pickupStart: Timestamp.fromDate(dates.pickupStart),
      pickupEnd: Timestamp.fromDate(dates.pickupEnd),
    },
  }
}

function pickupRef(id: string) {
  return doc(db, 'privatePickups', id)
}

async function hydrate(item: DiscoveryListing, tx?: Transaction): Promise<FoodListing> {
  const ref = pickupRef(item.id)
  const data = (await (tx ? tx.get(ref) : getDocFromServer(ref))).data()
  if (!data || data.restaurantId !== item.restaurantId || typeof data.pickupAddress !== 'string' ||
      !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude) ||
      Math.abs(data.latitude) > 90 || Math.abs(data.longitude) > 180) {
    throw new Error('Pickup details unavailable. Refresh your listings.')
  }
  const { approximateLatitude, approximateLongitude, ...fields } = item
  if (Math.round(data.latitude * 100) / 100 !== approximateLatitude ||
      Math.round(data.longitude * 100) / 100 !== approximateLongitude) throw new Error('Location changed. Refresh listings.')
  return { ...fields, pickupAddress: data.pickupAddress, latitude: data.latitude, longitude: data.longitude }
}

async function loadFull(ref: DocumentReference) {
  const snapshot = await getDocFromServer(ref)
  return hydrate(parseFoodListing(ref.id, snapshot.data()))
}

function listingQuery(field: string, value: string) {
  return query(collection(db, LISTINGS_COLLECTION), where('schema', '==', 2), where(field, '==', value))
}

/**
 * Creates a new surplus food listing owned by the authenticated restaurant.
 */
export async function createFoodListing(input: ListingInput, session?: UserProfile): Promise<FoodListing> {
  try {
    const profile = await requireAuthenticatedProfile('restaurant', session)
    const { offer, pickup } = split(input, profile.uid)
    const payload = {
      ...offer, schema: 2,
      restaurantId: profile.uid,
      restaurantName: profile.name,
      status: 'available' as const,
      claimedBy: null,
      claimedAt: null,
      createdAt: serverTimestamp(),
    }

    const docRef = doc(collection(db, LISTINGS_COLLECTION))
    const batch = writeBatch(db)
    batch.set(docRef, payload)
    batch.set(pickupRef(docRef.id), pickup)
    await batch.commit()
    try {
      return await loadFull(docRef)
    } catch (cause) {
      throw new Error('Donation published, but its details could not be loaded. Check My donations before retrying.', { cause })
    }
  } catch (error) {
    throw toListingError(error, 'Failed to create food listing.')
  }
}

/**
 * Retrieves currently available, non-expired food listings for the authenticated NGO,
 * ordered by earliest expiry.
 */
export async function getAvailableListings(session?: UserProfile): Promise<DiscoveryListing[]> {
  try {
    const profile = await requireAuthenticatedProfile('ngo', session)

    const listingsQuery = listingQuery('status', 'available')
    const snapshot = await getDocsFromServer(listingsQuery)
    const nowMs = Date.now()

    return eligible(parseListingDocuments(snapshot.docs), profile, nowMs)
      .map(match => match.item).sort((a, b) => deadline(a) - deadline(b))
  } catch (error) {
    throw toListingError(error, 'Failed to load available food listings.')
  }
}

/**
 * Retrieves all listings created by the authenticated restaurant, newest first.
 */
export async function getRestaurantListings(session?: UserProfile): Promise<FoodListing[]> {
  try {
    const profile = await requireAuthenticatedProfile('restaurant', session)

    const listingsQuery = listingQuery('restaurantId', profile.uid)
    const snapshot = await getDocsFromServer(listingsQuery)

    return await Promise.all(parseListingDocuments(snapshot.docs).map(item => hydrate(item))).then(items => items.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    ))
  } catch (error) {
    throw toListingError(error, 'Failed to load your restaurant listings.')
  }
}

/**
 * Retrieves all listings claimed by the authenticated NGO, newest claim first.
 */
export async function getClaimedListings(session?: UserProfile): Promise<FoodListing[]> {
  try {
    const profile = await requireAuthenticatedProfile('ngo', session)

    const listingsQuery = listingQuery('claimedBy', profile.uid)
    const snapshot = await getDocsFromServer(listingsQuery)

    return await Promise.all(parseListingDocuments(snapshot.docs).map(item => hydrate(item))).then(items => items.sort((a, b) => {
      const aTime = Date.parse(a.claimedAt ?? a.createdAt)
      const bTime = Date.parse(b.claimedAt ?? b.createdAt)
      return bTime - aTime
    }))
  } catch (error) {
    throw toListingError(error, 'Failed to load your claimed listings.')
  }
}

async function getOwnedAvailableListingInTx(
  transaction: Transaction,
  docRef: DocumentReference,
  ownerUid: string,
  actionVerb: 'update' | 'cancel',
): Promise<FoodListing> {
  const snapshot = await transaction.get(docRef)
  if (!snapshot.exists()) {
    throw new Error('Food listing not found.')
  }

  const existing = parseFoodListing(snapshot.id, snapshot.data({ serverTimestamps: 'estimate' }))
  if (existing.restaurantId !== ownerUid) {
    throw new Error(`You can only ${actionVerb} your own food listings.`)
  }
  if (existing.status !== 'available') {
    throw new Error(`Only available food listings can be ${actionVerb === 'update' ? 'edited' : 'cancelled'}.`)
  }

  if (deadline(existing) <= Date.now()) throw new Error('Pickup window closed.')
  return hydrate(existing, transaction)
}

/**
 * Atomically updates editable fields on an available listing owned by the authenticated restaurant.
 */
export async function updateFoodListing(id: string, patch: Partial<ListingInput>, session?: UserProfile): Promise<FoodListing> {
  try {
    const listingId = assertValidListingId(id)
    const allowedPatch = validateAndExtractPatch(patch)
    const profile = await requireAuthenticatedProfile('restaurant', session)
    const docRef = doc(db, LISTINGS_COLLECTION, listingId)

    return await runTransaction(db, async (transaction) => {
      const existing = await getOwnedAvailableListingInTx(transaction, docRef, profile.uid, 'update')

      const mergedInput = { ...existing, ...allowedPatch }

      const { offer, pickup } = split(mergedInput, profile.uid)
      const sanitized = buildSanitizedInput(mergedInput)

      if (sanitized.pickupAddress !== existing.pickupAddress &&
          (allowedPatch.latitude === undefined || allowedPatch.longitude === undefined ||
           (existing.latitude === sanitized.latitude && existing.longitude === sanitized.longitude))) {
        throw new Error('Provide updated coordinates for the new address.')
      }
      transaction.update(docRef, offer)
      transaction.set(pickupRef(id), pickup)

      return {
        ...existing,
        ...sanitized,
        preparedAt: offer.preparedAt.toDate().toISOString(),
        bestBefore: offer.bestBefore.toDate().toISOString(),
        pickupStart: offer.pickupStart.toDate().toISOString(),
        pickupEnd: offer.pickupEnd.toDate().toISOString(),
      }
    })
  } catch (error) {
    throw toListingError(error, 'Failed to update food listing.')
  }
}

/**
 * Atomically cancels an available food listing owned by the authenticated restaurant.
 */
export async function cancelFoodListing(id: string, session?: UserProfile): Promise<FoodListing> {
  try {
    const listingId = assertValidListingId(id)
    const profile = await requireAuthenticatedProfile('restaurant', session)
    const docRef = doc(db, LISTINGS_COLLECTION, listingId)

    return await runTransaction(db, async (transaction) => {
      const existing = await getOwnedAvailableListingInTx(transaction, docRef, profile.uid, 'cancel')
      transaction.update(docRef, { status: 'cancelled' })

      return {
        ...existing,
        status: 'cancelled',
      }
    })
  } catch (error) {
    throw toListingError(error, 'Failed to cancel food listing.')
  }
}

export async function claimFoodListing(id: string, session?: UserProfile): Promise<FoodListing> {
  const profile = await requireAuthenticatedProfile('ngo', session)
  const ref = doc(db, LISTINGS_COLLECTION, assertValidListingId(id))
  try {
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(ref)
      if (!snapshot.exists() || !eligible([parseFoodListing(id, snapshot.data())], profile, Date.now()).length) {
        throw new Error('Donation already claimed, expired or outside your limits.')
      }
      tx.update(ref, { status: 'claimed', claimedBy: profile.uid, claimedAt: serverTimestamp() })
    })
  } catch (error) {
    if (error instanceof FirebaseError && error.code === 'permission-denied') {
      throw new Error('Donation unavailable or claim denied. Refresh discovery.', { cause: error })
    }
    throw toListingError(error, 'Could not claim donation.')
  }
  return loadFull(ref)
}

export async function markAsPickedUp(id: string, session?: UserProfile): Promise<FoodListing> {
  const profile = await requireAuthenticatedProfile('restaurant', session)
  const ref = doc(db, LISTINGS_COLLECTION, assertValidListingId(id))
  try {
    return await runTransaction(db, async tx => {
      const snapshot = await tx.get(ref)
      const item = parseFoodListing(id, snapshot.data())
      if (item.restaurantId !== profile.uid || item.status !== 'claimed') {
        throw new Error('Only the owner can confirm a claimed donation.')
      }
      const now = Date.now()
      if (now < Date.parse(item.pickupStart) || now >= deadline(item)) throw new Error('Pickup window is not open.')
      const full = await hydrate(item, tx)
      tx.update(ref, { status: 'picked_up' })
      return { ...full, status: 'picked_up' as const }
    })
  } catch (error) {
    throw toListingError(error, 'Could not confirm pickup.')
  }
}

export function forSession(profile: UserProfile): ListingService {
  return {
    createFoodListing: input => createFoodListing(input, profile),
    getAvailableListings: () => getAvailableListings(profile),
    getRestaurantListings: () => getRestaurantListings(profile),
    getClaimedListings: () => getClaimedListings(profile),
    updateFoodListing: (id, patch) => updateFoodListing(id, patch, profile),
    claimFoodListing: id => claimFoodListing(id, profile),
    markAsPickedUp: id => markAsPickedUp(id, profile),
    cancelFoodListing: id => cancelFoodListing(id, profile),
    watchChanges(refresh, onError) {
      const queries = profile.role === 'restaurant' ? [listingQuery('restaurantId', profile.uid)]
        : [listingQuery('status', 'available'), listingQuery('claimedBy', profile.uid)]
      // The views already fetch on mount. Reconcile once the first server
      // snapshot arrives and coalesce simultaneous discovery/claim changes.
      let timer: ReturnType<typeof setTimeout> | undefined
      const stops = queries.map(q => onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites &&
            auth.currentUser?.uid === profile.uid) {
          clearTimeout(timer)
          timer = setTimeout(refresh, 50)
        }
      }, onError))
      return () => {
        clearTimeout(timer)
        stops.forEach(stop => stop())
      }
    },
  }
}

export const listingService: ListingService = {
  createFoodListing,
  getAvailableListings,
  getRestaurantListings,
  getClaimedListings,
  updateFoodListing,
  claimFoodListing,
  markAsPickedUp,
  cancelFoodListing,
}
