/**
 * Offline Indian money helpers: INR formatting, amount in words (Indian
 * numbering), GST split, and April-March fiscal periods.
 *
 * Pure functions only. No I/O, no network, no storage. Monetary values are
 * rounded half-up at the stated precision; GST rates are caller-supplied.
 */

export const MAX_AMOUNT = 9e13
export const MAX_GST_AMOUNT = 1e11
export const MAX_GST_RATE = 100

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function twoDigits(n) {
  if (n < 20) return ONES[n]
  const tens = Math.floor(n / 10)
  const ones = n % 10
  return TENS[tens] + (ones === 0 ? '' : `-${ONES[ones]}`)
}

function underThousand(n) {
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const parts = []
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`)
  if (rest > 0) parts.push(twoDigits(rest))
  return parts.join(' ')
}

/** Indian numbering: thousand, lakh, then crore groups (recursing above crore). */
function integerWords(n) {
  if (n === 0) return 'Zero'
  if (n >= 1e7) {
    const crore = Math.floor(n / 1e7)
    const rest = n % 1e7
    return `${integerWords(crore)} Crore${rest === 0 ? '' : ` ${integerWords(rest)}`}`
  }
  const parts = []
  const lakh = Math.floor(n / 1e5)
  const afterLakh = n % 1e5
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`)
  const thousand = Math.floor(afterLakh / 1000)
  const under = afterLakh % 1000
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`)
  if (under > 0) parts.push(underThousand(under))
  return parts.join(' ')
}

/** Group an integer digit string in the Indian style: 12,34,567. */
function groupIndian(digits) {
  if (digits.length <= 3) return digits
  const lastThree = digits.slice(-3)
  const rest = digits.slice(0, -3)
  const groups = []
  for (let end = rest.length; end > 0; end -= 2) {
    groups.unshift(rest.slice(Math.max(0, end - 2), end))
  }
  return `${groups.join(',')},${lastThree}`
}

function requireAmount(amount, limit = MAX_AMOUNT) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new TypeError('amount must be a finite number')
  }
  if (Math.abs(amount) > limit) throw new RangeError(`amount must be between -${limit} and ${limit}`)
  return amount
}

function toPaise(amount, limit) {
  requireAmount(amount, limit)
  if (amount < 0) throw new RangeError('amount must be zero or greater')
  const paise = Math.round(amount * 100)
  if (!Number.isSafeInteger(paise)) throw new RangeError('amount is too large to represent in paise')
  return paise
}

function roundHalfUp(abs, decimals) {
  const factor = 10 ** decimals
  return Math.round((abs + Number.EPSILON) * factor)
}

/**
 * Format an amount in Indian rupees with lakh/crore grouping.
 * @param {number} amount
 * @param {{ decimals?: number, symbol?: boolean }} [options]
 * @returns {string}
 */
export function formatInr(amount, options = {}) {
  const { decimals = 2, symbol = true } = options
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4) {
    throw new RangeError('decimals must be an integer from 0 to 4')
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new TypeError('amount must be a finite number')
  }
  if (Math.abs(amount) > 1e15) throw new RangeError('amount is too large to format')
  const negative = amount < 0
  const scaled = roundHalfUp(Math.abs(amount), decimals)
  const digits = String(scaled).padStart(decimals + 1, '0')
  const integerPart = digits.slice(0, digits.length - decimals)
  const fractionPart = decimals === 0 ? '' : `.${digits.slice(-decimals)}`
  const sign = negative ? '-' : ''
  const prefix = symbol ? '₹' : ''
  return `${sign}${prefix}${groupIndian(integerPart)}${fractionPart}`
}

/**
 * Write an amount in words using the Indian numbering system (thousand, lakh, crore).
 * @param {number} amount
 * @returns {string}
 */
export function amountInWords(amount) {
  const paise = toPaise(amount, MAX_AMOUNT)
  const rupees = Math.floor(paise / 100)
  const subunit = paise % 100
  if (rupees === 0 && subunit === 0) return 'Zero Rupees Only'
  const rupeesText = `${integerWords(rupees)} ${rupees === 1 ? 'Rupee' : 'Rupees'}`
  if (subunit === 0) return `${rupeesText} Only`
  const paiseText = `${twoDigits(subunit)} ${subunit === 1 ? 'Paisa' : 'Paise'}`
  if (rupees === 0) return `${paiseText} Only`
  return `${rupeesText} and ${paiseText} Only`
}

/**
 * Split GST on an amount at a caller-supplied rate.
 * @param {{ amount: number, rate: number, inclusive?: boolean, intraState?: boolean }} input
 */
export function gstSplit(input) {
  const { amount, rate, inclusive = false, intraState = true } = input ?? {}
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > MAX_GST_RATE) {
    throw new RangeError(`rate must be a finite number from 0 to ${MAX_GST_RATE}`)
  }
  if (typeof inclusive !== 'boolean') throw new TypeError('inclusive must be a boolean')
  if (typeof intraState !== 'boolean') throw new TypeError('intraState must be a boolean')
  const amountPaise = toPaise(amount, MAX_GST_AMOUNT)

  let taxablePaise
  let taxPaise
  let totalPaise
  if (inclusive) {
    totalPaise = amountPaise
    if (rate === 0) {
      taxablePaise = amountPaise
      taxPaise = 0
    } else {
      taxablePaise = Math.round((amountPaise * 100) / (100 + rate))
      taxPaise = amountPaise - taxablePaise
    }
  } else {
    taxablePaise = amountPaise
    taxPaise = Math.round((taxablePaise * rate) / 100)
    totalPaise = taxablePaise + taxPaise
  }

  let cgstPaise = 0
  let sgstPaise = 0
  let igstPaise = 0
  if (intraState) {
    cgstPaise = Math.floor(taxPaise / 2)
    sgstPaise = taxPaise - cgstPaise
  } else {
    igstPaise = taxPaise
  }

  return {
    taxable: taxablePaise / 100,
    rate,
    tax: taxPaise / 100,
    cgst: cgstPaise / 100,
    sgst: sgstPaise / 100,
    igst: igstPaise / 100,
    total: totalPaise / 100,
    inclusive,
    intraState,
  }
}

function pad2(number) {
  return String(number).padStart(2, '0')
}

/**
 * Indian fiscal year (April 1 - March 31) and quarter information for a date.
 * @param {string} dateString YYYY-MM-DD
 */
export function fiscalPeriod(dateString) {
  if (typeof dateString !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(dateString)) {
    throw new TypeError('date must be YYYY-MM-DD')
  }
  const [year, month, day] = dateString.split('-').map(Number)
  if (year < 1900 || year > 2199) throw new RangeError('year must be between 1900 and 2199')
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new TypeError('date is not a real calendar date')
  }

  const fiscalStartYear = month >= 4 ? year : year - 1
  const fiscalEndYear = fiscalStartYear + 1
  const quarter = Math.floor(((month - 4 + 12) % 12) / 3) + 1

  const startMonthRaw = 4 + (quarter - 1) * 3
  const quarterStartYear = startMonthRaw > 12 ? fiscalEndYear : fiscalStartYear
  const quarterStartMonth = startMonthRaw > 12 ? startMonthRaw - 12 : startMonthRaw
  const endMonthRaw = quarterStartMonth + 2
  const quarterEndYear = endMonthRaw > 12 ? quarterStartYear + 1 : quarterStartYear
  const quarterEndMonth = endMonthRaw > 12 ? endMonthRaw - 12 : endMonthRaw
  const lastDay = new Date(Date.UTC(quarterEndYear, quarterEndMonth, 0)).getUTCDate()

  return {
    fiscalYear: `${fiscalStartYear}-${pad2((fiscalStartYear + 1) % 100)}`,
    assessmentYear: `${fiscalEndYear}-${pad2((fiscalStartYear + 2) % 100)}`,
    quarter: `Q${quarter}`,
    quarterStart: `${quarterStartYear}-${pad2(quarterStartMonth)}-01`,
    quarterEnd: `${quarterEndYear}-${pad2(quarterEndMonth)}-${pad2(lastDay)}`,
    fiscalYearStart: `${fiscalStartYear}-04-01`,
    fiscalYearEnd: `${fiscalEndYear}-03-31`,
  }
}
