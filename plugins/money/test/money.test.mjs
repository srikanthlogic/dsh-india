import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountInWords, fiscalPeriod, formatInr, gstSplit } from '../lib/money.mjs'

test('formatInr uses Indian grouping and half-up rounding', () => {
  assert.equal(formatInr(1234567.89), '₹12,34,567.89')
  assert.equal(formatInr(1234567.89, { symbol: false }), '12,34,567.89')
  assert.equal(formatInr(-123456.5), '-₹1,23,456.50')
  assert.equal(formatInr(0), '₹0.00')
  assert.equal(formatInr(999), '₹999.00')
  assert.equal(formatInr(1000), '₹1,000.00')
  assert.equal(formatInr(100000), '₹1,00,000.00')
  assert.equal(formatInr(1234567.5, { decimals: 0 }), '₹12,34,568')
  assert.equal(formatInr(1234.565), '₹1,234.57')
  assert.equal(formatInr(1234.5, { decimals: 3 }), '₹1,234.500')
  assert.throws(() => formatInr(Number.NaN), /finite/u)
  assert.throws(() => formatInr(10, { decimals: 5 }), /decimals/u)
  assert.throws(() => formatInr(1e16), /too large/u)
})

test('amountInWords follows the Indian numbering system', () => {
  assert.equal(amountInWords(0), 'Zero Rupees Only')
  assert.equal(amountInWords(1), 'One Rupee Only')
  assert.equal(amountInWords(100), 'One Hundred Rupees Only')
  assert.equal(amountInWords(100000), 'One Lakh Rupees Only')
  assert.equal(amountInWords(123456.75), 'One Lakh Twenty-Three Thousand Four Hundred Fifty-Six Rupees and Seventy-Five Paise Only')
  assert.equal(amountInWords(10000000), 'One Crore Rupees Only')
  assert.equal(amountInWords(1000000000), 'One Hundred Crore Rupees Only')
  assert.equal(amountInWords(100000000000), 'Ten Thousand Crore Rupees Only')
  assert.equal(amountInWords(12345.5), 'Twelve Thousand Three Hundred Forty-Five Rupees and Fifty Paise Only')
  assert.equal(amountInWords(0.5), 'Fifty Paise Only')
  assert.equal(amountInWords(1.01), 'One Rupee and One Paisa Only')
  assert.equal(amountInWords(2.02), 'Two Rupees and Two Paise Only')
  assert.throws(() => amountInWords(-1), /zero or greater/u)
  assert.throws(() => amountInWords(1e14), /between/u)
})

test('gstSplit handles exclusive, inclusive, inter-state, and rounding', () => {
  assert.deepEqual(gstSplit({ amount: 1000, rate: 18 }), {
    taxable: 1000, rate: 18, tax: 180, cgst: 90, sgst: 90, igst: 0, total: 1180,
    inclusive: false, intraState: true,
  })
  assert.deepEqual(gstSplit({ amount: 1180, rate: 18, inclusive: true }), {
    taxable: 1000, rate: 18, tax: 180, cgst: 90, sgst: 90, igst: 0, total: 1180,
    inclusive: true, intraState: true,
  })
  assert.deepEqual(gstSplit({ amount: 1000, rate: 18, intraState: false }), {
    taxable: 1000, rate: 18, tax: 180, cgst: 0, sgst: 0, igst: 180, total: 1180,
    inclusive: false, intraState: false,
  })
  // 5% of ₹1.00 = 5 paise; odd paise goes to SGST.
  assert.deepEqual(gstSplit({ amount: 1, rate: 5 }), {
    taxable: 1, rate: 5, tax: 0.05, cgst: 0.02, sgst: 0.03, igst: 0, total: 1.05,
    inclusive: false, intraState: true,
  })
  // Inclusive ₹100 at 18%: taxable 84.75, tax 15.25; odd paise to SGST.
  assert.deepEqual(gstSplit({ amount: 100, rate: 18, inclusive: true }), {
    taxable: 84.75, rate: 18, tax: 15.25, cgst: 7.62, sgst: 7.63, igst: 0, total: 100,
    inclusive: true, intraState: true,
  })
  assert.deepEqual(gstSplit({ amount: 100, rate: 0 }), {
    taxable: 100, rate: 0, tax: 0, cgst: 0, sgst: 0, igst: 0, total: 100,
    inclusive: false, intraState: true,
  })
  assert.throws(() => gstSplit({ amount: -1, rate: 18 }), /zero or greater/u)
  assert.throws(() => gstSplit({ amount: 100, rate: 101 }), /rate/u)
  assert.throws(() => gstSplit({ amount: 1e12, rate: 18 }), /between/u)
  assert.throws(() => gstSplit({ amount: 100, rate: 18, inclusive: 'yes' }), /inclusive/u)
})

test('fiscalPeriod computes April-March years and quarters', () => {
  assert.deepEqual(fiscalPeriod('2025-12-25'), {
    fiscalYear: '2025-26',
    assessmentYear: '2026-27',
    quarter: 'Q3',
    quarterStart: '2025-10-01',
    quarterEnd: '2025-12-31',
    fiscalYearStart: '2025-04-01',
    fiscalYearEnd: '2026-03-31',
  })
  assert.deepEqual(fiscalPeriod('2025-01-15'), {
    fiscalYear: '2024-25',
    assessmentYear: '2025-26',
    quarter: 'Q4',
    quarterStart: '2025-01-01',
    quarterEnd: '2025-03-31',
    fiscalYearStart: '2024-04-01',
    fiscalYearEnd: '2025-03-31',
  })
  assert.equal(fiscalPeriod('2025-04-01').quarter, 'Q1')
  assert.equal(fiscalPeriod('2025-06-30').quarterEnd, '2025-06-30')
  assert.equal(fiscalPeriod('2025-07-01').quarter, 'Q2')
  assert.equal(fiscalPeriod('2025-09-30').quarterEnd, '2025-09-30')
  assert.equal(fiscalPeriod('2025-10-01').quarter, 'Q3')
  assert.equal(fiscalPeriod('2025-03-31').quarter, 'Q4')
  assert.equal(fiscalPeriod('2024-02-29').quarterEnd, '2024-03-31')
  assert.throws(() => fiscalPeriod('2025-02-30'), /real calendar date/u)
  assert.throws(() => fiscalPeriod('25-12-25'), /YYYY-MM-DD/u)
  assert.throws(() => fiscalPeriod('1800-01-01'), /between 1900 and 2199/u)
  assert.throws(() => fiscalPeriod(20251225), /YYYY-MM-DD/u)
})

