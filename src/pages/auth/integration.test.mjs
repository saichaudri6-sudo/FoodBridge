import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'
import { loadSessionService, observeSession } from './session.ts'
import { deadline, validateListing } from '../../utils/listingValidation.ts'
import { developmentRestaurant, restaurantMockApi } from '../restaurant/mockRestaurantService.ts'

test('absent, incomplete and malformed web config leave auth unavailable', async () => {
  assert.equal(await loadSessionService({}), null)
  assert.equal(await loadSessionService({ VITE_FIREBASE_API_KEY: ' ' }), null)
  const env = Object.fromEntries(['API_KEY','PROJECT_ID','AUTH_DOMAIN','STORAGE_BUCKET','APP_ID','MESSAGING_SENDER_ID']
    .map(key => ['VITE_FIREBASE_' + key, 'invalid']))
  assert.equal(await loadSessionService(env), null)
})

test('stale profile reads cannot survive account switch, logout or disposal', async () => {
  let notify, release
  const states = []
  const stop = observeSession({
    subscribe(next) { notify = next; return () => states.push('disposed') },
    getUserProfile() { return new Promise(resolve => { release = resolve }) },
  }, state => states.push(state))
  const first = notify('first')
  const old = release
  const second = notify('second')
  const profile = { uid: 'second', role: 'ngo' }
  release(profile)
  await second
  old({ uid: 'first', role: 'restaurant' })
  await first
  assert.equal(states.at(-1), profile)
  const pending = notify('second')
  await notify(null)
  release(profile)
  await pending
  assert.equal(states.at(-1), null)
  const disposed = notify('second')
  stop()
  release(profile)
  await disposed
  assert.equal(states.at(-1), 'disposed')
})

test('missing, mismatched, unauthorized and failed profiles block access', async () => {
  for (const value of [null, { uid: 'other', role: 'ngo' }, { uid: 'account', role: 'invalid' }, new Error()]) {
    let notify, state
    const stop = observeSession({
      subscribe(next) { notify = next; return () => {} },
      async getUserProfile() { if (value instanceof Error) throw value; return value },
    }, next => { state = next })
    await notify('account')
    assert.equal(state, 'error')
    stop()
  }
})

test('creation and edit enforce timestamps, effective expiry and whole count units', async () => {
  const item = (await restaurantMockApi.getRestaurantListings()).find(row => row.status === 'available')
  const now = Date.parse(item.pickupStart)
  assert.equal(validateListing({ ...item, quantity: .5, quantityUnit: 'kg' }, now), null)
  for (const patch of [{ quantity: 0 }, { quantity: .5, quantityUnit: 'servings' },
    { quantity: .5, quantityUnit: 'packets' }, { pickupEnd: '' }, { bestBefore: 'invalid' },
    { preparedAt: new Date(now + 1).toISOString(), pickupStart: new Date(now + 2).toISOString() },
    { pickupEnd: item.pickupStart }, { bestBefore: item.pickupStart }]) {
    assert.ok(validateListing({ ...item, ...patch }, now))
  }
  assert.equal(deadline({ ...item, bestBefore: item.pickupStart }), now)
  assert.ok(validateListing(item, Date.parse(item.pickupEnd)))
})

test('development restaurant data is isolated and never seeded from another organization', async () => {
  const profile = { uid: 'one', name: 'one' }
  const service = developmentRestaurant(profile)
  assert.deepEqual(await service.getRestaurantListings(), [])
  const [fixture] = await restaurantMockApi.getRestaurantListings()
  const item = await service.createFoodListing(fixture)
  assert.equal(item.restaurantId, profile.uid)
  assert.equal((await developmentRestaurant(profile).getRestaurantListings()).length, 1)
  assert.deepEqual(await developmentRestaurant({ uid: 'two' }).getRestaurantListings(), [])
})

test('production graph excludes both mock modules even with opt-ins set', async () => {
  const output = await build({
    logLevel: 'silent',
    define: {
      'import.meta.env.VITE_RESTAURANT_MOCK': '"true"',
      'import.meta.env.VITE_NGO_MOCK': '"true"',
    },
    build: { write: false },
  })
  const modules = output.output.filter(entry => entry.type === 'chunk').flatMap(chunk => Object.keys(chunk.modules))
  assert.ok(modules.some(id => id.includes('RestaurantLayout.tsx')))
  assert.ok(modules.some(id => id.includes('NgoPage.tsx')))
  assert.ok(!modules.some(id => /mockRestaurantService|ngo[\\/]development\.ts/.test(id)))
})
