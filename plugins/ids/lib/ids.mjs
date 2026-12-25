/**
 * Offline Indian identifier validation and masking.
 *
 * Pure functions only: no I/O, no network, no storage. Functions never return
 * the full input value; validation results carry only validity, a short
 * reason, a masked form, and (for GSTIN) the state.
 */

export const ID_KINDS = Object.freeze([
  'aadhaar', 'pan', 'gstin', 'ifsc', 'upi_vpa', 'pincode', 'mobile',
])

const MAX_INPUT_LENGTH = 400
const MAX_VPA_LENGTH = 320

/** GST state codes (first two digits of a GSTIN). 25 and 28 are historical and not accepted. */
export const GST_STATES = Object.freeze({
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
})

/** PAN fourth-character holder types: AOP, BOI, Company, Firm/LLP, Government, HUF, Artificial Juridical, Local Authority, Individual, Trust. */
const PAN_HOLDER_TYPES = new Set(['A', 'B', 'C', 'F', 'G', 'H', 'J', 'L', 'P', 'T'])

// Verhoeff checksum tables (standard).
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

/** Whether a string of ASCII digits passes the Verhoeff checksum. Exported for tests. */
export function verhoeffValid(digits) {
  if (typeof digits !== 'string' || !/^[0-9]+$/u.test(digits)) return false
  let checksum = 0
  for (let index = 0; index < digits.length; index++) {
    const digit = digits.charCodeAt(digits.length - 1 - index) - 48
    checksum = VERHOEFF_D[checksum][VERHOEFF_P[index % 8][digit]]
  }
  return checksum === 0
}

const BASE36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Whether a normalized 15-character GSTIN has a valid checksum. Exported for tests. */
export function gstinChecksumValid(gstin) {
  if (typeof gstin !== 'string' || !/^[0-9A-Z]{15}$/u.test(gstin)) return false
  let sum = 0
  for (let index = 0; index < 14; index++) {
    const value = BASE36.indexOf(gstin[index])
    if (value < 0) return false
    const product = value * (index % 2 === 1 ? 2 : 1)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return BASE36[(36 - (sum % 36)) % 36] === gstin[14]
}

function checkIdentifier(kind, value) {
  switch (kind) {
    case 'aadhaar': {
      const digits = value.replace(/[\s-]/gu, '')
      if (!/^[2-9][0-9]{11}$/u.test(digits)) {
        return { ok: false, reason: 'expected 12 digits starting with 2-9' }
      }
      if (!verhoeffValid(digits)) return { ok: false, reason: 'Aadhaar checksum failed' }
      return { ok: true, normalized: digits }
    }
    case 'pan': {
      const pan = value.replace(/[\s-]/gu, '').toUpperCase()
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/u.test(pan)) {
        return { ok: false, reason: 'expected PAN format: 5 letters, 4 digits, 1 letter' }
      }
      if (!PAN_HOLDER_TYPES.has(pan[3])) {
        return { ok: false, reason: 'unrecognised PAN holder type (4th character)' }
      }
      return { ok: true, normalized: pan }
    }
    case 'gstin': {
      const gstin = value.replace(/[\s-]/gu, '').toUpperCase()
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/u.test(gstin)) {
        return { ok: false, reason: 'expected 15-character GSTIN format' }
      }
      if (!Object.hasOwn(GST_STATES, gstin.slice(0, 2))) {
        return { ok: false, reason: 'unrecognised GST state code' }
      }
      if (!gstinChecksumValid(gstin)) return { ok: false, reason: 'GSTIN checksum failed' }
      return { ok: true, normalized: gstin }
    }
    case 'ifsc': {
      const ifsc = value.replace(/[\s-]/gu, '').toUpperCase()
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/u.test(ifsc)) {
        return { ok: false, reason: 'expected 11-character IFSC: 4 letters, 0, 6 alphanumerics' }
      }
      return { ok: true, normalized: ifsc }
    }
    case 'upi_vpa': {
      if (value.length > MAX_VPA_LENGTH || !/^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/u.test(value)) {
        return { ok: false, reason: 'expected UPI ID like name@handle' }
      }
      return { ok: true, normalized: value }
    }
    case 'pincode': {
      const pin = value.replace(/[\s-]/gu, '')
      if (!/^[1-9][0-9]{5}$/u.test(pin)) {
        return { ok: false, reason: 'expected 6-digit PIN code starting with 1-9' }
      }
      return { ok: true, normalized: pin }
    }
    case 'mobile': {
      let digits = value.replace(/[\s()-]/gu, '')
      if (digits.startsWith('+91')) digits = digits.slice(3)
      else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
      else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
      if (!/^[6-9][0-9]{9}$/u.test(digits)) {
        return { ok: false, reason: 'expected 10-digit Indian mobile number starting with 6-9 (optional +91 or 0 prefix)' }
      }
      return { ok: true, normalized: digits }
    }
    default:
      return { ok: false, reason: 'unknown identifier kind' }
  }
}

function maskedValue(kind, normalized) {
  switch (kind) {
    case 'aadhaar': return `XXXX XXXX ${normalized.slice(-4)}`
    case 'pan': return `${normalized.slice(0, 2)}${'*'.repeat(6)}${normalized.slice(-2)}`
    case 'gstin': return `${normalized.slice(0, 2)}${'*'.repeat(9)}${normalized.slice(-4)}`
    case 'ifsc': return `${normalized.slice(0, 4)}${'*'.repeat(5)}${normalized.slice(-2)}`
    case 'upi_vpa': {
      const at = normalized.indexOf('@')
      return `${normalized.slice(0, 1)}***${normalized.slice(at)}`
    }
    case 'pincode': return `${normalized.slice(0, 3)}***`
    case 'mobile': return `XXXXXX${normalized.slice(-4)}`
    default: return ''
  }
}

/**
 * Validate one identifier and return a masked form when valid.
 * @param {string} kind one of {@link ID_KINDS}
 * @param {unknown} raw identifier text
 * @returns {{ valid: boolean, kind: string, reason?: string, masked?: string, stateCode?: string, state?: string }}
 */
export function validateIdentifier(kind, raw) {
  const normalizedKind = typeof kind === 'string' ? kind : String(kind)
  if (!ID_KINDS.includes(normalizedKind)) {
    return { valid: false, kind: normalizedKind, reason: 'unknown identifier kind' }
  }
  if (typeof raw !== 'string') return { valid: false, kind: normalizedKind, reason: 'value must be a string' }
  const value = raw.trim()
  if (value === '') return { valid: false, kind: normalizedKind, reason: 'value is empty' }
  if (raw.length > MAX_INPUT_LENGTH) return { valid: false, kind: normalizedKind, reason: 'value is too long' }
  const checked = checkIdentifier(normalizedKind, value)
  if (!checked.ok) return { valid: false, kind: normalizedKind, reason: checked.reason }
  const result = {
    valid: true,
    kind: normalizedKind,
    masked: maskedValue(normalizedKind, checked.normalized),
  }
  if (normalizedKind === 'gstin') {
    const stateCode = checked.normalized.slice(0, 2)
    result.stateCode = stateCode
    result.state = GST_STATES[stateCode]
  }
  return result
}

/**
 * Validate and mask an identifier without returning the full normalized form.
 * @param {string} kind one of {@link ID_KINDS}
 * @param {unknown} raw identifier text
 * @returns {{ valid: boolean, kind: string, reason?: string, masked?: string }}
 */
export function maskIdentifier(kind, raw) {
  const result = validateIdentifier(kind, raw)
  if (!result.valid) return { valid: false, kind: result.kind, reason: result.reason }
  return { valid: true, kind: result.kind, masked: result.masked }
}

