import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  listSchemes, MAX_NORMALIZE_LENGTH, MAX_TRANSLITERATE_LENGTH, normalizeIndicText, transliterate,
} from '../lib/translit.mjs'

test('listSchemes covers the available Indian scripts and romanizations', () => {
  const schemes = listSchemes()
  for (const id of [
    'assamese', 'bengali', 'devanagari', 'dogra', 'gujarati', 'gurmukhi',
    'kannada', 'malayalam', 'manipuri', 'ol_chiki', 'oriya', 'tamil', 'telugu',
    'tirhuta_maithili', 'urdu', 'iast', 'itrans', 'hk', 'iso', 'slp1', 'velthuis', 'wx',
  ]) {
    assert.ok(schemes.includes(id), `missing scheme ${id}`)
  }
  assert.equal(new Set(schemes).size, schemes.length)
  assert.deepEqual(schemes, [...schemes].sort())
})

test('transliterate converts across Indian scripts and romanizations', () => {
  assert.equal(transliterate('भारत', 'devanagari', 'iast'), 'bhārata')
  assert.equal(transliterate('namaste', 'itrans', 'devanagari'), 'नमस्ते')
  assert.equal(transliterate('भारत', 'devanagari', 'tamil'), 'பாரத')
  assert.equal(transliterate('भारत', 'devanagari', 'bengali'), 'ভারত')
  assert.equal(transliterate('ajay', 'itrans', 'devanagari', { syncope: true }), 'अजय')
  assert.equal(transliterate('ajay', 'itrans', 'devanagari'), 'अजय्')
  assert.equal(transliterate('Hello', 'devanagari', 'devanagari'), 'Hello')
  assert.equal(transliterate('', 'devanagari', 'iast'), '')

  assert.throws(() => transliterate('x', 'klingon', 'iast'), /unsupported source scheme/u)
  assert.throws(() => transliterate('x', 'devanagari', 'klingon'), /unsupported target scheme/u)
  assert.throws(() => transliterate('x', 'devanagari', 'iast', { syncope: 'yes' }), /syncope must be a boolean/u)
  assert.throws(() => transliterate(123, 'devanagari', 'iast'), /text must be a string/u)
  assert.throws(() => transliterate('क'.repeat(MAX_TRANSLITERATE_LENGTH + 1), 'devanagari', 'iast'), /at most 20000/u)
})

test('normalizeIndicText applies NFC and converts Indic and Urdu digits', () => {
  const digits = (...codePoints) => String.fromCodePoint(...codePoints)
  assert.equal(normalizeIndicText(digits(0x0967, 0x0968, 0x0969)), '123')
  assert.equal(normalizeIndicText(digits(0x09E7, 0x09E8, 0x09E9)), '123')
  assert.equal(normalizeIndicText(digits(0x0A67, 0x0A68, 0x0A69)), '123')
  assert.equal(normalizeIndicText(digits(0x0AE7, 0x0AE8, 0x0AE9)), '123')
  assert.equal(normalizeIndicText(digits(0x0B67, 0x0B68, 0x0B69)), '123')
  assert.equal(normalizeIndicText(digits(0x0BE7, 0x0BE8, 0x0BE9)), '123')
  assert.equal(normalizeIndicText(digits(0x0C67, 0x0C68, 0x0C69)), '123')
  assert.equal(normalizeIndicText(digits(0x0CE7, 0x0CE8, 0x0CE9)), '123')
  assert.equal(normalizeIndicText(digits(0x0D67, 0x0D68, 0x0D69)), '123')
  assert.equal(normalizeIndicText(digits(0x06F1, 0x06F2, 0x06F3)), '123')
  assert.equal(normalizeIndicText(digits(0x0661, 0x0662, 0x0663)), '123')
  assert.equal(normalizeIndicText(digits(0x1C51, 0x1C52, 0x1C53)), '123')
  assert.equal(normalizeIndicText(digits(0xABF1, 0xABF2, 0xABF3)), '123')
  assert.equal(normalizeIndicText('मूल्य १२३/४५'), 'मूल्य 123/45')
  assert.equal(normalizeIndicText('e\u0301'), 'é')
  assert.equal(normalizeIndicText(''), '')
  assert.equal(normalizeIndicText('abc123'), 'abc123')

  assert.throws(() => normalizeIndicText('a'.repeat(MAX_NORMALIZE_LENGTH + 1)), /at most 100000/u)
  assert.throws(() => normalizeIndicText(123), /text must be a string/u)
})

