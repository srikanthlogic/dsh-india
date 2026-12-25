import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  GST_STATES, ID_KINDS, gstinChecksumValid, maskIdentifier, validateIdentifier, verhoeffValid,
} from '../lib/ids.mjs'

/** Build a synthetic 12-digit Aadhaar-shaped value for tests (not a real number). */
function syntheticAadhaar(prefix11) {
  for (let digit = 0; digit <= 9; digit++) {
    const candidate = `${prefix11}${digit}`
    if (verhoeffValid(candidate)) return candidate
  }
  throw new Error('no Verhoeff check digit found')
}

test('Verhoeff reference vectors', () => {
  assert.equal(verhoeffValid('2363'), true)
  assert.equal(verhoeffValid('2364'), false)
  assert.equal(verhoeffValid('0'), true)
  assert.equal(verhoeffValid('abc'), false)
})

test('Aadhaar validation, masking and privacy', () => {
  const synthetic = syntheticAadhaar('20000000000')
  assert.equal(synthetic.length, 12)

  const result = validateIdentifier('aadhaar', `${synthetic.slice(0, 4)} ${synthetic.slice(4, 8)} ${synthetic.slice(8)}`)
  assert.equal(result.valid, true)
  assert.equal(result.kind, 'aadhaar')
  assert.equal(result.masked, `XXXX XXXX ${synthetic.slice(-4)}`)
  assert.equal(JSON.stringify(result).includes(synthetic), false)
  assert.equal('normalized' in result, false)

  assert.equal(validateIdentifier('aadhaar', synthetic.slice(0, 11) + ((Number(synthetic[11]) + 1) % 10)).reason, 'Aadhaar checksum failed')
  assert.equal(validateIdentifier('aadhaar', '123456789012').valid, false)
  assert.equal(validateIdentifier('aadhaar', synthetic.slice(0, 11)).valid, false)
  assert.equal(validateIdentifier('aadhaar', '').reason, 'value is empty')
  assert.equal(validateIdentifier('aadhaar', 123).reason, 'value must be a string')
})

test('PAN validation and masking', () => {
  const result = validateIdentifier('pan', 'abcpe 1234 f')
  assert.deepEqual(result, { valid: true, kind: 'pan', masked: 'AB******4F' })
  assert.equal(validateIdentifier('pan', 'ABCXE1234F').reason, 'unrecognised PAN holder type (4th character)')
  assert.equal(validateIdentifier('pan', 'ABCDE1234F').reason, 'unrecognised PAN holder type (4th character)')
  assert.equal(validateIdentifier('pan', 'ABCDE12345').valid, false)
  assert.equal(validateIdentifier('pan', 'ABCDE123F').valid, false)
  assert.equal(maskIdentifier('pan', 'ABCPE1234F').masked, 'AB******4F')
})

test('GSTIN validation, state and checksum', () => {
  const valid = '27AAPFU0939F1ZV'
  assert.equal(gstinChecksumValid(valid), true)
  const result = validateIdentifier('gstin', valid.toLowerCase())
  assert.deepEqual(result, {
    valid: true,
    kind: 'gstin',
    masked: '27*********F1ZV',
    stateCode: '27',
    state: 'Maharashtra',
  })
  assert.equal(validateIdentifier('gstin', '00AAPFU0939F1ZV').reason, 'unrecognised GST state code')
  assert.equal(validateIdentifier('gstin', '27AAPFU0939F1ZX').reason, 'GSTIN checksum failed')
  assert.equal(validateIdentifier('gstin', '27AAPFU0939F1Z').valid, false)
  assert.equal(GST_STATES['29'], 'Karnataka')
  assert.equal(Object.hasOwn(GST_STATES, '25'), false)
})

test('IFSC, UPI VPA, PIN code and mobile rules', () => {
  assert.deepEqual(validateIdentifier('ifsc', 'sbin0001234'), { valid: true, kind: 'ifsc', masked: 'SBIN*****34' })
  assert.equal(validateIdentifier('ifsc', 'SBIN1001234').valid, false)

  assert.deepEqual(validateIdentifier('upi_vpa', 'name@okhdfcbank'), { valid: true, kind: 'upi_vpa', masked: 'n***@okhdfcbank' })
  assert.equal(validateIdentifier('upi_vpa', 'name').valid, false)
  assert.equal(validateIdentifier('upi_vpa', 'na me@okhdfcbank').valid, false)

  assert.deepEqual(validateIdentifier('pincode', '400 001'), { valid: true, kind: 'pincode', masked: '400***' })
  assert.equal(validateIdentifier('pincode', '012345').valid, false)
  assert.equal(validateIdentifier('pincode', '40001').valid, false)

  for (const mobile of ['9876543210', '+91 98765 43210', '919876543210', '09876543210']) {
    assert.deepEqual(validateIdentifier('mobile', mobile), { valid: true, kind: 'mobile', masked: 'XXXXXX3210' })
  }
  assert.equal(validateIdentifier('mobile', '5876543210').valid, false)
  assert.equal(validateIdentifier('mobile', '987654321').valid, false)
  assert.equal(validateIdentifier('mobile', '98765432101').valid, false)
})

test('unknown kinds and oversized values are rejected', () => {
  assert.equal(validateIdentifier('passport', 'x').reason, 'unknown identifier kind')
  assert.equal(validateIdentifier('pan', 'A'.repeat(401)).reason, 'value is too long')
  assert.equal(ID_KINDS.length, 7)
  assert.equal(maskIdentifier('aadhaar', 'bad').valid, false)
})
