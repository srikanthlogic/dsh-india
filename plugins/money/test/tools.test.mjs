import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../index.js'

test('registers four tools and routes results', async () => {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  assert.deepEqual([...registered.keys()], [
    'india_format_inr', 'india_amount_in_words', 'india_gst_split', 'india_fiscal_period',
  ])

  const format = registered.get('india_format_inr')
  assert.deepEqual(await format.execute({ amount: 1234567.89 }), { text: '₹12,34,567.89' })
  assert.equal(format.output.render({}, await format.execute({ amount: 100000, symbol: false, decimals: 0 }))[0].text, '1,00,000')

  const words = registered.get('india_amount_in_words')
  assert.deepEqual(await words.execute({ amount: 100000 }), { text: 'One Lakh Rupees Only' })

  const gst = registered.get('india_gst_split')
  const gstResult = await gst.execute({ amount: 1000, rate: 18 })
  assert.equal(gstResult.total, 1180)
  assert.equal(gstResult.sgst, 90)
  assert.match(gst.output.render({}, gstResult)[0].text, /CGST ₹90\.00 \+ SGST ₹90\.00/u)

  const gstInter = await gst.execute({ amount: 100, rate: 18, intraState: false })
  assert.match(gst.output.render({}, gstInter)[0].text, /IGST ₹18\.00/u)

  const fiscal = registered.get('india_fiscal_period')
  const fiscalResult = await fiscal.execute({ date: '2025-12-25' })
  assert.equal(fiscalResult.fiscalYear, '2025-26')
  assert.match(fiscal.output.render({}, fiscalResult)[0].text, /FY 2025-26 Q3/u)
})

test('tool argument validation rejects wrong shapes', async () => {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  const format = registered.get('india_format_inr')
  await assert.rejects(() => format.execute({ amount: '1000' }), /amount|number/u)
  const fiscal = registered.get('india_fiscal_period')
  await assert.rejects(() => fiscal.execute({}), /date|required/u)
})
