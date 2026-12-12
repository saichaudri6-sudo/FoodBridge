import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore, doc, getDocFromServer, getDocsFromServer, collection, setDoc, updateDoc, deleteDoc,
  serverTimestamp, setLogLevel, writeBatch, Timestamp } from 'firebase/firestore'
import { collections } from '../src/pages/ngo/matching.ts'

// Node 24. Only substitute the Firebase initialization and session boundary.
// Each import has its own real SDK instance and synthetic emulator token.
const projectId = 'demo-foodbridge'
const host = '127.0.0.1:18086'
const base = 'http://' + host + '/v1/projects/' + projectId + '/databases/(default)/documents'
setLogLevel('silent')
async function client(t, role) {
  const uid = crypto.randomUUID()
  const profile = { uid, role, name: 'Synthetic', email: uid + '@example.invalid', verified: false,
    latitude: 12, longitude: 77, phone: '+10000000000', address: 'Test', capacity: 20, serviceArea: 10 }
  const fields = Object.fromEntries(Object.entries(profile).map(([k,v]) =>
    [k, { [typeof v === 'string' ? 'stringValue' : typeof v === 'boolean' ? 'booleanValue' : 'doubleValue']: v }]))
  const response = await fetch(base + '/users/' + uid, { method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  assert.equal(response.status, 200, await response.text())
  const app = initializeApp({ projectId }, uid)
  t.after(() => deleteApp(app))
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 18086, { mockUserToken: { sub: uid } })
  globalThis[uid] = { auth: { currentUser: { uid } }, db, getUserProfile: async () => profile }
  const hook = registerHooks({
    resolve(spec, context, next) {
      if (context.parentURL?.includes('/services/listings.ts?')) {
        if (['./firebase','./auth'].includes(spec)) return { shortCircuit: true,
          url: 'data:text/javascript,export const {auth,db,getUserProfile}=globalThis["' + uid + '"]' }
        if (spec.startsWith('.')) return next(spec + '.ts', context)
      }
      return next(spec, context)
    },
  })
  try {
    const { forSession } = await import('../src/services/listings.ts?' + uid)
    return { uid, service: forSession(profile), ref: (id, name = 'listings') => doc(db, name, id), db }
  } finally {
    hook.deregister()
    delete globalThis[uid]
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
