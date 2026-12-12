// Run with Node 24: node --test src/pages/ngo/matching.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { restaurantMockApi } from '../restaurant/mockRestaurantService.ts'
import { collections, defaults, distanceKm, eligible, filterMatches } from './matching.ts'

const data = await restaurantMockApi.getRestaurantListings()
const offer = data.find(item => item.status === 'available')
const claimed = data.find(item => item.status === 'claimed')
const completed = data.find(item => item.status === 'picked_up')
const org = { uid: claimed.claimedBy, latitude: offer.latitude, longitude: offer.longitude, capacity: 1, serviceArea: 5 }
const now = Date.parse(offer.pickupStart)

test('Haversine uses km, handles the date line, rejects missing or invalid coordinates', () => {
  assert.equal(distanceKm(offer, org), 0)
  // Mathematical test vectors, never used as user locations.
  assert.ok(Math.abs(distanceKm({ latitude: 0, longitude: 179 }, { latitude: 0, longitude: -179 }) - 222.39) < .01)
  for (const latitude of [undefined, NaN, null, 91]) assert.equal(distanceKm({ ...org, latitude }, offer), null)
  assert.equal(distanceKm(org, { ...offer, longitude: -181 }), null)
})

test('only valid unclaimed listings before both deadlines are eligible', () => {
  assert.deepEqual(eligible(data, org, now).map(match => match.item.id), [offer.id])
  for (const change of [{ status: 'expired' }, { status: 'cancelled' }, { claimedBy: org.uid },
    { bestBefore: offer.pickupStart }, { pickupEnd: offer.pickupStart }, { bestBefore: '' },
    { latitude: null }, { preparedAt: offer.pickupEnd }, { quantity: 0 }]) {
    assert.equal(eligible([{ ...offer, ...change }], org, now).length, 0)
  }
  assert.equal(eligible(data, org, Date.parse(offer.pickupEnd)).length, 0)
  assert.equal(eligible(data, org, Date.parse(offer.bestBefore)).length, 0)
})

test('radius and capacity boundaries, without converting kilograms or packets', () => {
  assert.equal(eligible(data, { ...org, serviceArea: 0 }, now).length, 1)
  assert.equal(eligible(data, { ...org, latitude: org.latitude + 1 }, now).length, 0)
  const servings = { ...offer, quantityUnit: 'servings' }
  assert.equal(eligible([servings], org, now).length, 0)
  assert.equal(eligible([servings], { ...org, capacity: offer.quantity }, now).length, 1)
  assert.equal(eligible([{ ...offer, quantityUnit: 'packets' }], org, now).length, 1)
})

test('search, diet, category, distance, urgency and stable ordering', () => {
  const rows = [{ item: offer, km: 2 }, { item: { ...claimed, isVegetarian: false }, km: 1 }]
  const ids = filters => filterMatches(rows, { ...defaults, ...filters }).map(match => match.item.id)
  assert.deepEqual(ids({}), [claimed.id, offer.id])
  assert.deepEqual(ids({ sort: 'urgency' }), [offer.id, claimed.id])
  assert.deepEqual(ids({ search: offer.restaurantName.toUpperCase() }), [claimed.id, offer.id])
  assert.deepEqual(ids({ search: '  rotis ' }), [offer.id])
  assert.deepEqual(ids({ category: claimed.category }), [claimed.id])
  assert.deepEqual(ids({ diet: 'veg', distance: '1' }), [])
  assert.deepEqual(ids({ diet: 'non-veg' }), [claimed.id])
  assert.deepEqual(ids({ distance: '2' }), [claimed.id, offer.id])
})

test('own claims only, restaurant confirmation moves a donation to unit-specific impact', () => {
  assert.deepEqual(collections(data, org.uid).active, [claimed])
  assert.deepEqual(collections(data, org.uid).totals, { servings: 0, kg: 0, packets: 0 })
  assert.deepEqual(collections(data, completed.claimedBy).completed, [completed])
  const confirmed = data.map(item => ({ ...item, status: 'picked_up', claimedBy: org.uid }))
  const result = collections(confirmed, org.uid)
  assert.equal(result.active.length, 0)
  assert.deepEqual(result.totals, { servings: claimed.quantity, kg: offer.quantity, packets: completed.quantity })
})
