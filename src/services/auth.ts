import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type Unsubscribe,
} from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import type { UserProfile } from '../types/contracts'
import type { AuthService, Registration } from './contracts'
import { auth, db } from './firebase'

const USERS_COLLECTION = 'users'
const MIN_PASSWORD_LENGTH = 8

// Ensures getUserProfile/observers wait if registerUser has created the Auth
// user and is still writing the corresponding users/{uid} Firestore document.
const pendingProfileWrites = new Set<Promise<void>>()

async function waitForPendingProfileWrites(): Promise<void> {
  while (pendingProfileWrites.size > 0) {
    await Promise.all([...pendingProfileWrites])
  }
}

function toUserError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/email-already-in-use':
        return new Error('An account with this email already exists.')
      case 'auth/invalid-email':
        return new Error('Please enter a valid email address.')
      case 'auth/weak-password':
        return new Error('Password is too weak. Choose a stronger password.')
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new Error('Invalid email or password.')
      case 'auth/user-disabled':
        return new Error('This account has been disabled.')
      case 'auth/too-many-requests':
        return new Error('Too many attempts. Please wait a moment and try again.')
      case 'auth/network-request-failed':
        return new Error('Network error while contacting authentication service.')
      case 'permission-denied':
        return new Error('Permission denied while accessing your user profile.')
      case 'unavailable':
        return new Error('Database service is temporarily unavailable. Please try again.')
      default:
        return new Error(`${fallbackMessage} (${error.code})`)
    }
  }

  if (error instanceof Error) {
    return error
  }

  return new Error(fallbackMessage)
}

function validateRegistrationInput(profile: Registration, password: string): void {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`)
  }
  if (!profile.email?.trim()) {
    throw new Error('Email is required.')
  }
  if (!profile.name?.trim()) {
    throw new Error('Organization name is required.')
  }
  if (profile.role !== 'restaurant' && profile.role !== 'ngo') {
    throw new Error('Role must be either restaurant or ngo.')
  }
  if (!profile.phone?.trim()) {
    throw new Error('Phone number is required.')
  }
  if (!profile.address?.trim()) {
    throw new Error('Address is required.')
  }
  if (
    !Number.isFinite(profile.latitude) ||
    profile.latitude < -90 ||
    profile.latitude > 90 ||
    !Number.isFinite(profile.longitude) ||
    profile.longitude < -180 ||
    profile.longitude > 180
  ) {
    throw new Error('Valid location coordinates are required.')
  }
  if (profile.role === 'ngo') {
    if (profile.capacity !== null && (!Number.isFinite(profile.capacity) || profile.capacity <= 0)) {
      throw new Error('NGO capacity must be a positive number or null.')
    }
    if (profile.serviceArea !== null && (!Number.isFinite(profile.serviceArea) || profile.serviceArea <= 0)) {
      throw new Error('NGO service area must be a positive number or null.')
    }
  }
}

function buildNewUserProfile(uid: string, profile: Registration): UserProfile {
  const isNgo = profile.role === 'ngo'
  return {
    uid,
    name: profile.name.trim(),
    email: profile.email.trim(),
    role: profile.role,
    phone: profile.phone.trim(),
    address: profile.address.trim(),
    latitude: profile.latitude,
    longitude: profile.longitude,
    capacity: isNgo ? profile.capacity : null,
    serviceArea: isNgo ? profile.serviceArea : null,
    verified: false,
  }
}

function parseUserProfile(expectedUid: string, raw: unknown): UserProfile | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }

  const data = raw as Record<string, unknown>
  if (
    (data.uid !== undefined && data.uid !== expectedUid) ||
    typeof data.name !== 'string' ||
    typeof data.email !== 'string' ||
    (data.role !== 'restaurant' && data.role !== 'ngo') ||
    typeof data.phone !== 'string' ||
    typeof data.address !== 'string' ||
    typeof data.latitude !== 'number' ||
    typeof data.longitude !== 'number' ||
    typeof data.verified !== 'boolean'
  ) {
    return null
  }

  const capacity = data.capacity === null || typeof data.capacity === 'number' ? data.capacity : null
  const serviceArea = data.serviceArea === null || typeof data.serviceArea === 'number' ? data.serviceArea : null

  return {
    uid: expectedUid,
    name: data.name,
    email: data.email,
    role: data.role,
    phone: data.phone,
    address: data.address,
    latitude: data.latitude,
    longitude: data.longitude,
    capacity,
    serviceArea,
    verified: data.verified,
  }
}

async function fetchProfileDocument(uid: string): Promise<UserProfile | null> {
  const snapshot = await getDoc(doc(db, USERS_COLLECTION, uid))
  if (!snapshot.exists()) {
    return null
  }
  const profile = parseUserProfile(uid, snapshot.data())
  if (!profile) {
    throw new Error('Stored user profile is invalid or corrupted.')
  }
  return profile
}

/**
 * Registers a new Firebase Auth user and creates their Firestore profile at `users/{uid}`.
 * Always enforces `verified: false` and never persists passwords.
 */
export async function registerUser(profile: Registration, password: string): Promise<UserProfile> {
  validateRegistrationInput(profile, password)

  let resolveBarrier!: () => void
  const barrier = new Promise<void>((resolve) => {
    resolveBarrier = resolve
  })
  pendingProfileWrites.add(barrier)

  try {
    const email = profile.email.trim()
    const credential = await createUserWithEmailAndPassword(auth, email, password)
    const uid = credential.user.uid
    const newProfile = buildNewUserProfile(uid, {
      ...profile,
      email: credential.user.email ?? email,
    })

    try {
      await setDoc(doc(db, USERS_COLLECTION, uid), newProfile)
    } catch (writeError) {
      // Avoid leaving a signed-in Auth user with no Firestore profile document.
      await deleteUser(credential.user).catch(() => signOut(auth).catch(() => undefined))
      throw toUserError(writeError, 'Failed to save your user profile.')
    }

    return newProfile
  } catch (error) {
    throw toUserError(error, 'Registration failed.')
  } finally {
    pendingProfileWrites.delete(barrier)
    resolveBarrier()
  }
}

/**
 * Signs in an existing user and fetches their Firestore `users/{uid}` profile.
 * Explicitly rejects if the Firestore profile is missing.
 */
export async function loginUser(email: string, password: string): Promise<UserProfile> {
  const normalizedEmail = email.trim()
  if (!normalizedEmail || !password) {
    throw new Error('Email and password are required.')
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password)
    const profile = await fetchProfileDocument(credential.user.uid)

    if (!profile) {
      await signOut(auth).catch(() => undefined)
      throw new Error('Account profile was not found. Please contact support or register again.')
    }

    return profile
  } catch (error) {
    throw toUserError(error, 'Sign-in failed.')
  }
}

/**
 * Signs out the currently authenticated user.
 */
export async function logoutUser(): Promise<void> {
  try {
    await signOut(auth)
  } catch (error) {
    throw toUserError(error, 'Sign-out failed.')
  }
}

/**
 * Reads the currently authenticated user's profile from Firestore.
 * Returns `null` when signed out or when no profile document exists.
 */
export async function getUserProfile(): Promise<UserProfile | null> {
  try {
    await auth.authStateReady()
    await waitForPendingProfileWrites()

    const currentUser = auth.currentUser
    if (!currentUser) {
      return null
    }

    return await fetchProfileDocument(currentUser.uid)
  } catch (error) {
    throw toUserError(error, 'Failed to load user profile.')
  }
}

/**
 * Subscribes to authentication state changes (`uid | null`) after session restoration.
 * Compatible with Member 1's `SessionService.subscribe` adapter signature.
 */
export function subscribeToAuthState(
  next: (uid: string | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onAuthStateChanged(
    auth,
    (user) => {
      next(user ? user.uid : null)
    },
    (error) => {
      onError?.(toUserError(error, 'Authentication state subscription failed.'))
    },
  )
}

/**
 * Subscribes to Firebase auth changes and resolves the full `UserProfile` from Firestore.
 * Emits `null` when signed out and forwards missing-profile or async errors to `onError`.
 */
export function subscribeToAuthProfile(
  onProfile: (profile: UserProfile | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  let active = true
  let latestRequestId = 0

  const unsubscribe = onAuthStateChanged(
    auth,
    async (user) => {
      const requestId = ++latestRequestId

      if (!user) {
        if (active) {
          onProfile(null)
        }
        return
      }

      try {
        await waitForPendingProfileWrites()
        const profile = await fetchProfileDocument(user.uid)

        if (!active || requestId !== latestRequestId) {
          return
        }

        if (!profile) {
          onError?.(new Error('No profile document found for the signed-in user.'))
          return
        }

        onProfile(profile)
      } catch (error) {
        if (!active || requestId !== latestRequestId) {
          return
        }
        onError?.(toUserError(error, 'Failed to load authenticated user profile.'))
      }
    },
    (error) => {
      if (!active) {
        return
      }
      onError?.(toUserError(error, 'Authentication listener failed.'))
    },
  )

  return () => {
    active = false
    unsubscribe()
  }
}

export const authService: AuthService & {
  subscribe: typeof subscribeToAuthState
  subscribeToProfile: typeof subscribeToAuthProfile
} = {
  registerUser,
  loginUser,
  logoutUser,
  getUserProfile,
  subscribe: subscribeToAuthState,
  subscribeToProfile: subscribeToAuthProfile,
}
