import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { connectAuthEmulator, getAuth, createUserWithEmailAndPassword } from 'firebase/auth'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore, doc, getDocFromServer, getDocsFromServer, collection, setDoc, updateDoc, deleteDoc,
  serverTimestamp, setLogLevel, writeBatch, Timestamp } from 'firebase/firestore'
import { collections } from '../src/pages/ngo/matching.ts'

// Node 24. Run the application services with isolated, loopback-only SDK clients.
const projectId = 'demo-foodbridge'
setLogLevel('silent')
function emulator(t) {
  const key = crypto.randomUUID()
  const app = initializeApp({ projectId, apiKey: 'demo' }, key)
  t.after(() => deleteApp(app))
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:19097', { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 18086)
  return { key, auth, db }
}

async function client(t, role) {
  const { key, auth, db } = emulator(t)
  // Substitute only Vite initialization. Both services use the same Auth session.
  globalThis[key] = { auth, db }
  const hook = registerHooks({
    resolve(spec, context, next) {
      if (context.parentURL?.endsWith('.ts?' + key)) {
        if (spec === './firebase') return { shortCircuit: true,
          url: 'data:text/javascript,export const {auth,db}=globalThis["' + key + '"]' }
        if (spec === './auth') return next('./auth.ts?' + key, context)
        if (spec.startsWith('.')) return next(spec + '.ts', context)
      }
      return next(spec, context)
    },
  })
  try {
    const { registerUser, getUserProfile } = await import('../src/services/auth.ts?' + key)
    const { forSession } = await import('../src/services/listings.ts?' + key)
    const profile = await registerUser({
      role, name: 'Synthetic', email: key + '@example.test', latitude: 12, longitude: 77,
      phone: '+10000000000', address: 'Test', capacity: role === 'ngo' ? 20 : null,
      serviceArea: role === 'ngo' ? 10 : null,
    }, crypto.randomUUID())
    assert.deepEqual(await getUserProfile(), profile)
    return { uid: profile.uid, service: forSession(profile), ref: (id, name = 'listings') => doc(db, name, id), db }
  } finally {
    hook.deregister()
    delete globalThis[key]
  }
}

const iso = delta => new Date(Date.now() + delta).toISOString()
const denied = promise => assert.rejects(promise, { code: 'permission-denied' })
const claim = uid => ({ status: 'claimed', claimedBy: uid, claimedAt: serverTimestamp() })

test('emulator donation lifecycle', async t => {
  const owner = await client(t, 'restaurant')
  const other = await client(t, 'restaurant')
  const a = await client(t, 'ngo')
  const b = await client(t, 'ngo')
  const input = { foodName: 'Rice', category: 'Meals', description: 'Box', quantity: 2.5, quantityUnit: 'kg',
    isVegetarian: true, allergens: ['Milk'], preparedAt: iso(-60000), pickupStart: iso(-30000),
    pickupEnd: iso(120000), bestBefore: iso(180000), pickupAddress: 'Synthetic street', latitude: 12.0034, longitude: 77.004 }
  await t.test('registration persists both roles with private, immutable profiles', async () => {
    for (const [user, role] of [[owner, 'restaurant'], [a, 'ngo']]) {
      const ref = user.ref(user.uid, 'users')
      const data = (await getDocFromServer(ref)).data()
      assert.equal(data.uid, user.uid)
      assert.equal(data.role, role)
      assert.equal(data.verified, false)
      assert.equal('password' in data, false)
      await denied(updateDoc(ref, { verified: true }))
      await denied(updateDoc(ref, { role: role === 'ngo' ? 'restaurant' : 'ngo' }))
      await denied(deleteDoc(ref))
      await denied(getDocsFromServer(collection(user.db, 'users')))
    }
  })
  await t.test('anonymous and cross-account access denied for profiles and listings', async () => {
    const { db } = emulator(t)
    await denied(getDocFromServer(doc(db, 'users', owner.uid)))
    await denied(getDocFromServer(owner.ref(a.uid, 'users')))
    await denied(getDocFromServer(b.ref(a.uid, 'users')))
    await denied(updateDoc(other.ref(owner.uid, 'users'), { name: 'Changed' }))
    const row = await owner.service.createFoodListing(input)
    await denied(updateDoc(other.ref(row.id), { status: 'cancelled' }))
    await denied(updateDoc(a.ref(row.id), { status: 'cancelled' }))
    await denied(getDocFromServer(a.ref(row.id, 'privatePickups')))
    await owner.service.cancelFoodListing(row.id)
  })
  await t.test('profile creation rejects impersonation, extra fields and self-verification', async t => {
    const { key, db, auth } = emulator(t)
    const email = key + '@example.test'
    const { user } = await createUserWithEmailAndPassword(auth, email, crypto.randomUUID())
    const data = { ...(await getDocFromServer(a.ref(a.uid, 'users'))).data(), uid: user.uid, email }
    await denied(setDoc(doc(db, 'users', key), { ...data, uid: key }))
    const ref = doc(db, 'users', user.uid)
    for (const patch of [{ uid: a.uid }, { email: 'wrong@example.test' }, { verified: true },
      { verified: 0 }, { capacity: 0 },
      { role: 'admin' }, { extra: true }, { capacity: 1.5 }, { serviceArea: 0 }]) {
      await denied(setDoc(ref, { ...data, ...patch }))
    }
    for (const field of ['name', 'address']) {
      await t.test('profile creation rejects whitespace-only ' + field, async () => {
        for (const value of ['   ', '\t', ' \t ']) {
          await denied(setDoc(ref, { ...data, [field]: value }))
        }
      })
    }
    await setDoc(ref, { ...data, capacity: 1, serviceArea: 0.01 })
  })
  await t.test('registered users cannot read, list or write unrelated collections', async () => {
    for (const { db, uid } of [owner, a]) {
      const unrelated = collection(db, 'unrelated')
      const ref = doc(unrelated, uid)
      await denied(getDocFromServer(ref))
      await denied(getDocsFromServer(unrelated))
      await denied(setDoc(ref, { uid }))
    }
  })
  const service = owner.service
  await t.test('validation', async () => {
    for (const patch of [{ quantity: Infinity }, { quantity: 0 }, { quantityUnit: 'packets' },
      { quantityUnit: 'servings' }, { preparedAt: iso(5000), pickupStart: iso(10000) },
      { pickupEnd: iso(-1) }, { preparedAt: '2026-02-30T12:00:00Z' }, { preparedAt: '2025-01-01T12:00' }]) {
      await assert.rejects(service.createFoodListing({ ...input, ...patch }))
    }
  })
  const { id } = await service.createFoodListing(input)
  const privateRef = c => c.ref(id,'privatePickups')
  await t.test('signed-out access, orphan writes and forged timestamps are denied', async () => {
    const anonymous = initializeApp({ projectId }, crypto.randomUUID())
    t.after(() => deleteApp(anonymous))
    const db = getFirestore(anonymous)
    connectFirestoreEmulator(db, '127.0.0.1', 18086)
    await denied(getDocFromServer(doc(db, 'listings', id)))
    await denied(getDocFromServer(doc(db, 'privatePickups', id)))
    await denied(updateDoc(doc(db, 'listings', id), claim(a.uid)))
    await denied(getDocsFromServer(collection(owner.db, 'privatePickups')))
    await denied(getDocFromServer(privateRef(other)))
    await denied(deleteDoc(privateRef(owner)))
    const raw = (await getDocFromServer(owner.ref(id))).data()
    const pickup = (await getDocFromServer(privateRef(owner))).data()
    const orphanId = crypto.randomUUID()
    await denied(setDoc(owner.ref(orphanId), {
      ...raw, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }))
    await denied(setDoc(owner.ref(orphanId, 'privatePickups'), { ...pickup, updatedAt: serverTimestamp() }))
    await denied(updateDoc(owner.ref(id), { quantity: 9, updatedAt: serverTimestamp() }))
    await denied(updateDoc(a.ref(id), { ...claim(a.uid), claimedAt: Timestamp.fromMillis(0) }))
    const stale = writeBatch(owner.db)
    stale.update(owner.ref(id), { updatedAt: serverTimestamp() })
    stale.update(privateRef(owner), { pickupAddress: 'Changed', updatedAt: serverTimestamp() })
    await denied(stale.commit())
  })
  await t.test('privacy, roles, pairing, immutable fields and validation in rules', async () => {
    const raw = (await getDocFromServer(a.ref(id))).data()
    for (const k of ['latitude','longitude','pickupAddress']) assert.equal(k in raw, false)
    assert.equal(raw.approximateLatitude, 12)
    await denied(getDocFromServer(privateRef(a)))
    await denied(getDocFromServer(other.ref(id)))
    await denied(getDocFromServer(a.ref(owner.uid,'users')))
    await denied(updateDoc(a.ref(a.uid,'users'), { verified: true, role: 'restaurant' }))
    await denied(updateDoc(owner.ref(id), claim(owner.uid)))
    await denied(updateDoc(a.ref(id), claim(b.uid)))
    await denied(updateDoc(privateRef(owner), { pickupAddress: 'New' }))
    await denied(deleteDoc(owner.ref(id)))
    await assert.rejects(service.updateFoodListing(id, { pickupAddress: 'New' }))
    for (const patch of [{ quantity: 0 }, { quantityUnit: 'servings' }, { pickupAddress: 'Leak' },
      { approximateLatitude: 12.0034 }, { restaurantId: other.uid }, { pickupEnd: Timestamp.now() },
      { allergens: [42] }, { preparedAt: Timestamp.fromMillis(Date.now()+60000) }]) {
      const batch = writeBatch(owner.db)
      batch.update(owner.ref(id), { ...patch, updatedAt: serverTimestamp() })
      batch.update(privateRef(owner), { updatedAt: serverTimestamp() })
      await denied(batch.commit())
    }
    const moved = await service.updateFoodListing(id, { pickupAddress: 'New', latitude: 12.014, longitude: 77.012 })
    assert.equal(moved.pickupAddress, 'New')
    await service.updateFoodListing(id, { quantity: 3.5, pickupAddress: input.pickupAddress,
      latitude: input.latitude, longitude: input.longitude })
    assert.ok((await a.service.getAvailableListings()).some(row => row.id === id))
  })
  await t.test('two concurrent NGO transactions, one winner', async () => {
    const results = await Promise.allSettled([a.service.claimFoodListing(id), b.service.claimFoodListing(id)])
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1, JSON.stringify(results))
    const [winner, loser] = results[0].status === 'fulfilled' ? [a,b] : [b,a]
    assert.equal((await getDocFromServer(privateRef(winner))).data().pickupAddress, input.pickupAddress)
    await denied(getDocFromServer(privateRef(loser)))
    await denied(updateDoc(winner.ref(id), {status:'picked_up'}))
    await denied(updateDoc(other.ref(id), {status:'picked_up'}))
    await assert.rejects(service.cancelFoodListing(id))
    const impact = async () => collections(await winner.service.getClaimedListings(), winner.uid).totals
    assert.equal((await impact()).kg, 0)
    await service.markAsPickedUp(id)
    await assert.rejects(service.markAsPickedUp(id))
    await denied(updateDoc(owner.ref(id), {status:'picked_up'}))
    assert.deepEqual(await impact(), { kg: 3.5, packets: 0, servings: 0 })
    assert.equal((await service.getRestaurantListings()).find(x => x.id === id).claimedBy, winner.uid)
  })
  await t.test('restaurant listener observes remote claims and stops on cleanup', async () => {
    const row = await service.createFoodListing(input)
    let calls = 0
    let next
    const event = () => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('No listener event')), 4000)
      next = () => { clearTimeout(timeout); resolve() }
    })
    const initial = event()
    const stop = service.watchChanges(() => { calls++; next() }, assert.fail)
    t.after(stop)
    await initial
    const change = event()
    await b.service.claimFoodListing(row.id)
    await change
    stop()
    const count = calls
    await service.markAsPickedUp(row.id)
    await new Promise(resolve => setTimeout(resolve, 250))
    assert.equal(calls, count)
  })
  await t.test('capacity and radius enforced even on direct writes', async () => {
    for (const patch of [{ quantity: 21, quantityUnit: 'servings' }, { latitude: -12.005 }]) {
      const row = await service.createFoodListing({ ...input, ...patch })
      await denied(updateDoc(a.ref(row.id), claim(a.uid)))
      await service.cancelFoodListing(row.id)
    }
  })
  await t.test('early pickup, cancellation and server expiry', async () => {
    const future = await service.createFoodListing({ ...input, pickupStart: iso(60000) })
    await a.service.claimFoodListing(future.id)
    await denied(updateDoc(owner.ref(future.id), {status:'picked_up'}))
    const cancelled = await service.createFoodListing(input)
    await service.cancelFoodListing(cancelled.id)
    await denied(updateDoc(b.ref(cancelled.id), claim(b.uid)))
    const missed = await service.createFoodListing({ ...input, pickupEnd: iso(2000) })
    await a.service.claimFoodListing(missed.id)
    const soon = await service.createFoodListing({ ...input, pickupEnd: iso(2000) })
    await new Promise(resolve => setTimeout(resolve, 2100))
    await denied(updateDoc(owner.ref(missed.id), {status:'picked_up'}))
    await denied(updateDoc(b.ref(soon.id), claim(b.uid)))
    await assert.rejects(service.updateFoodListing(soon.id, { pickupEnd: iso(30000) }))
  })
})
