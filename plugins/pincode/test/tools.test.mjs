import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../index.js'

function capture() {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  return registered
}

test('registers three PIN code tools and routes results', async () => {
  const registered = capture()
  assert.deepEqual([...registered.keys()], [
    'india_pincode_lookup', 'india_pincode_search', 'india_pincode_areas',
  ])

  const lookup = registered.get('india_pincode_lookup')
  const found = await lookup.execute({ pincode: '400001' })
  assert.equal(found.found, true)
  assert.equal(found.state, 'MAHARASHTRA')
  assert.match(lookup.output.render({}, found)[0].text, /^PIN code 400001:/u)

  const search = registered.get('india_pincode_search')
  const goa = await search.execute({ state: 'goa', limit: 3 })
  assert.equal(goa.total, 89)
  assert.equal(goa.count, 3)
  assert.match(search.output.render({}, goa)[0].text, /Found 89 PIN code\(s\) in GOA; showing 3 \(truncated/u)

  const areas = registered.get('india_pincode_areas')
  const districts = await areas.execute({ state: 'Kerala' })
  assert.equal(districts.state, 'KERALA')
  assert.ok(districts.districts.includes('ALAPPUZHA'))
})

test('rejects an out-of-range limit through the tool body', async () => {
  const search = capture().get('india_pincode_search')
  await assert.rejects(() => search.execute({ state: 'Goa', limit: 500 }), /limit/u)
  await assert.rejects(() => search.execute({ state: 'Goa', limit: 1.5 }), /number|integer/u)
})

