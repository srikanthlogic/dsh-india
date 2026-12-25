import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildUpiLink, parseUpiLink } from '../lib/upi.mjs'

test('builds a standard UPI link with optional fields', () => {
  assert.deepEqual(buildUpiLink({ vpa: 'asha@okhdfcbank', name: 'Asha Devi', amount: '250' }), {
    valid: true,
    link: 'upi://pay?pa=asha@okhdfcbank&pn=Asha%20Devi&am=250.00&cu=INR',
  })
  assert.deepEqual(buildUpiLink({
    vpa: 'asha@okhdfcbank',
    name: 'Asha & Sons',
    amount: '1234.5',
    note: 'Order 42',
    ref: 'INV-42',
  }), {
    valid: true,
    link: 'upi://pay?pa=asha@okhdfcbank&pn=Asha%20%26%20Sons&am=1234.50&cu=INR&tn=Order%2042&tr=INV-42',
  })
  assert.deepEqual(buildUpiLink({ vpa: 'asha@okhdfcbank', name: 'Asha Devi' }), {
    valid: true,
    link: 'upi://pay?pa=asha@okhdfcbank&pn=Asha%20Devi&cu=INR',
  })
  assert.equal(buildUpiLink({ vpa: 'asha@okhdfcbank', name: 'अशा देवी', amount: '0.50' }).link,
    'upi://pay?pa=asha@okhdfcbank&pn=%E0%A4%85%E0%A4%B6%E0%A4%BE%20%E0%A4%A6%E0%A5%87%E0%A4%B5%E0%A5%80&am=0.50&cu=INR')
  assert.equal(buildUpiLink({ vpa: 'asha@okhdfcbank', name: 'Asha', amount: '10000000' }).valid, true)
})

test('build rejects invalid inputs', () => {
  assert.match(buildUpiLink({ vpa: 'asha', name: 'Asha' }).reason, /vpa must be a valid UPI ID/u)
  assert.match(buildUpiLink({ vpa: 'a b@bank', name: 'Asha' }).reason, /vpa must be a valid UPI ID/u)
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: '   ' }).reason, /name must not be empty/u)
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: 'A'.repeat(101) }).reason, /at most 100/u)
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: 'Asha\nDevi' }).reason, /control characters/u)
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: 'Asha', amount: 250 }).reason, /decimal string/u)
  for (const amount of ['0', '0.00', '-5', '1.234', 'abc', '01', '10000000.01']) {
    assert.equal(buildUpiLink({ vpa: 'asha@bank', name: 'Asha', amount }).valid, false, amount)
  }
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: 'Asha', note: 'n'.repeat(51) }).reason, /at most 50/u)
  assert.match(buildUpiLink({ vpa: 'asha@bank', name: 'Asha', ref: 'bad ref' }).reason, /ref must be/u)
})

test('parse round-trips built links and reads valid external links', () => {
  const link = buildUpiLink({
    vpa: 'asha@okhdfcbank',
    name: 'Asha Devi',
    amount: '1234.5',
    note: 'Order 42',
    ref: 'INV-42',
  }).link
  assert.deepEqual(parseUpiLink({ link }), {
    valid: true,
    vpa: 'asha@okhdfcbank',
    name: 'Asha Devi',
    amount: '1234.50',
    currency: 'INR',
    note: 'Order 42',
    ref: 'INV-42',
  })

  assert.deepEqual(parseUpiLink({ link: 'upi://pay?pa=name%40okaxis&pn=Name&am=250&cu=inr' }), {
    valid: true,
    vpa: 'name@okaxis',
    name: 'Name',
    amount: '250.00',
    currency: 'INR',
  })
  assert.deepEqual(parseUpiLink({ link: 'UPI://PAY?pa=name@okaxis' }), {
    valid: true,
    vpa: 'name@okaxis',
    currency: 'INR',
  })
  assert.deepEqual(parseUpiLink({ link: 'upi://pay?pa=name@okaxis&pn=Name&mode=00&sign=abc' }), {
    valid: true,
    vpa: 'name@okaxis',
    name: 'Name',
    currency: 'INR',
  })
  assert.equal(parseUpiLink({ link: 'upi://pay?pa=name@okaxis&tn=' }).valid, true)
})

test('parse rejects malformed or unsupported links', () => {
  assert.match(parseUpiLink({ link: '' }).reason, /must not be empty/u)
  assert.match(parseUpiLink({ link: 42 }).reason, /must be a string/u)
  assert.match(parseUpiLink({ link: 'https://pay.example/pa=a@b' }).reason, /expected a upi:\/\/pay\? link/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=a@b#frag' }).reason, /expected a upi:\/\/pay\? link/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pn=Name' }).reason, /missing pa/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=bad' }).reason, /pa is not a valid UPI ID/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&pa=bb@bank' }).reason, /duplicate parameter pa/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&cu=USD' }).reason, /cu must be INR/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&am=0' }).reason, /am: amount must be greater than zero/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&am=abc' }).reason, /am: amount must be a positive decimal/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&pn=' }).reason, /pn: name must not be empty/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&tn=' + 'n'.repeat(51) }).reason, /tn: note must be at most 50/u)
  assert.match(parseUpiLink({ link: 'upi://pay?pa=aa@bank&tr=bad+ref' }).reason, /tr: ref must be/u)
  assert.match(parseUpiLink({ link: `upi://pay?pa=aa@bank&tn=${'n'.repeat(2048)}` }).reason, /too long/u)
})
