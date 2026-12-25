import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../index.js'

test('registers the validate and mask tools and routes results', async () => {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  assert.deepEqual([...registered.keys()], ['india_id_validate', 'india_id_mask'])

  const validate = registered.get('india_id_validate')
  assert.deepEqual(await validate.execute({ kind: 'pan', value: 'abcpe1234f' }), {
    valid: true,
    kind: 'pan',
    masked: 'AB******4F',
  })
  const blocks = validate.output.render({}, await validate.execute({ kind: 'gstin', value: '27AAPFU0939F1ZV' }))
  assert.match(blocks[0].text, /GST state 27: Maharashtra/u)

  const mask = registered.get('india_id_mask')
  const masked = await mask.execute({ kind: 'pincode', value: '400001' })
  assert.deepEqual(masked, { valid: true, kind: 'pincode', masked: '400***' })
  assert.equal(mask.output.render({}, await mask.execute({ kind: 'pincode', value: '000000' }))[0].text, 'pincode is invalid: expected 6-digit PIN code starting with 1-9')
})

test('rejects an unknown kind through the tool argument schema', async () => {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  const validate = registered.get('india_id_validate')
  await assert.rejects(() => validate.execute({ kind: 'passport', value: 'x' }), /kind|enum|passport/u)
})
