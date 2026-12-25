import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply } from '../index.js'

function capture() {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  return registered
}

test('registers scheme, transliterate, and normalize tools', async () => {
  const registered = capture()
  assert.deepEqual([...registered.keys()], [
    'indic_list_schemes', 'indic_transliterate', 'indic_normalize_text',
  ])

  const list = registered.get('indic_list_schemes')
  const schemes = await list.execute({})
  assert.ok(schemes.schemes.includes('devanagari'))
  assert.match(list.output.render({}, schemes)[0].text, /Supported schemes \(\d+\):/u)

  const translit = registered.get('indic_transliterate')
  const converted = await translit.execute({ text: 'भारत', from: 'devanagari', to: 'iast' })
  assert.deepEqual(converted, { text: 'bhārata' })
  assert.equal(translit.output.render({}, converted)[0].text, 'bhārata')

  const normalized = registered.get('indic_normalize_text')
  const norm = await normalized.execute({ text: 'मूल्य १२३' })
  assert.deepEqual(norm, { text: 'मूल्य 123' })
})

test('tool rejects unknown schemes and wrong parameter types', async () => {
  const translit = capture().get('indic_transliterate')
  await assert.rejects(() => translit.execute({ text: 'x', from: 'klingon', to: 'iast' }), /unsupported source scheme/u)
  await assert.rejects(() => translit.execute({ text: 'x', from: 'devanagari', to: 'iast', syncope: 'yes' }), /boolean/u)
  await assert.rejects(() => translit.execute({ text: 'x', from: 'devanagari' }), /scheme|required/u)
})

