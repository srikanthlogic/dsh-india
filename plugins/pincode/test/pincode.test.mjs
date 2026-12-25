import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  lookupPincode, pincodeAreas, PINCODE_DATA_VERSION, searchPincodes,
} from '../lib/pincode.mjs'

test('lookupPincode resolves a known PIN code offline', () => {
  assert.match(PINCODE_DATA_VERSION, /^\d{4}\.\d{2}\.\d{2}$/u)
  const result = lookupPincode('400 001')
  assert.equal(result.found, true)
  assert.equal(result.pincode, '400001')
  assert.equal(result.state, 'MAHARASHTRA')
  assert.ok(result.districts.includes('MUMBAI'))
  assert.ok(result.states.includes('MAHARASHTRA'))
  assert.match(result.stateSource, /^(source|inferred_pincode|inferred_circle)$/u)

  assert.deepEqual(lookupPincode('000000').found, false)
  assert.equal(lookupPincode('000000').reason, 'expected 6-digit PIN code starting with 1-9')
  assert.equal(lookupPincode(400001).reason, 'pincode must be a string')
  const unknown = lookupPincode('999999')
  assert.equal(unknown.found, false)
  assert.equal(unknown.reason, 'no known PIN code in the dataset')
})

test('searchPincodes filters by state and district', () => {
  const goa = searchPincodes({ state: 'goa', limit: 5 })
  assert.equal(goa.state, 'GOA')
  assert.equal(goa.count, 5)
  assert.equal(goa.total, 89)
  assert.equal(goa.truncated, true)
  assert.deepEqual(goa.pincodes, [...goa.pincodes].sort())

  const mumbai = searchPincodes({ state: 'Maharashtra', district: 'mumbai', limit: 100 })
  assert.equal(mumbai.state, 'MAHARASHTRA')
  assert.equal(mumbai.district, 'MUMBAI')
  assert.ok(mumbai.pincodes.includes('400001'))
  assert.equal(mumbai.truncated, false)

  const noFilters = searchPincodes({})
  assert.equal(noFilters.reason, 'provide state or district')
  assert.equal(noFilters.total, 0)
  assert.equal(searchPincodes({ state: 'Atlantis' }).reason.startsWith('unknown state'), true)
  assert.equal(searchPincodes({ state: 'Goa', district: 'Mumbai' }).reason.startsWith('unknown district'), true)
  assert.throws(() => searchPincodes({ state: 'Goa', limit: 101 }), /limit/u)
  assert.throws(() => searchPincodes({ state: 'Goa', limit: 0 }), /limit/u)
})

test('pincodeAreas lists states and districts', () => {
  const states = pincodeAreas({})
  assert.ok(Array.isArray(states.states))
  assert.ok(states.states.includes('KERALA'))
  assert.equal(states.states.length, 36)

  const kerala = pincodeAreas({ state: 'kerala' })
  assert.equal(kerala.state, 'KERALA')
  assert.ok(kerala.districts.includes('ALAPPUZHA'))
  assert.equal(pincodeAreas({ state: 'Nowhere' }).reason.startsWith('unknown state'), true)
})
