import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../index.js'

function capture() {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  return registered
}

test('registers UPI tools and routes results', async () => {
  const registered = capture()
  assert.deepEqual([...registered.keys()], ['india_upi_build_link', 'india_upi_parse_link'])

  const build = registered.get('india_upi_build_link')
  const built = await build.execute({ vpa: 'asha@okhdfcbank', name: 'Asha Devi', amount: '250' })
  assert.equal(built.valid, true)
  assert.equal(built.link, 'upi://pay?pa=asha@okhdfcbank&pn=Asha%20Devi&am=250.00&cu=INR')
  assert.equal(build.output.render({}, built)[0].text, built.link)

  const parse = registered.get('india_upi_parse_link')
  const parsed = await parse.execute({ link: built.link })
  assert.equal(parsed.valid, true)
  assert.equal(parsed.vpa, 'asha@okhdfcbank')
  assert.equal(parsed.amount, '250.00')
  assert.match(parse.output.render({}, parsed)[0].text, /vpa: asha@okhdfcbank; name: Asha Devi; amount: 250\.00 INR/u)

  assert.equal(parse.output.render({}, await parse.execute({ link: 'https://x' }))[0].text,
    'UPI link is invalid: expected a upi://pay? link')
})

test('rejects wrong argument types through the tool schema', async () => {
  const build = capture().get('india_upi_build_link')
  await assert.rejects(() => build.execute({ vpa: 'a@bank', name: 'A', amount: 250 }), /amount|string/u)
  await assert.rejects(() => build.execute({ vpa: 'a@bank' }), /name|required/u)
  const parse = capture().get('india_upi_parse_link')
  await assert.rejects(() => parse.execute({}), /link|required/u)
})

