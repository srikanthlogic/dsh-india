/**
 * Offline UPI deep-link (upi://pay) builder and parser.
 *
 * Builds and reads the text payload used by UPI payment links and UPI QR
 * codes. Formats only: no network, no payment initiation, no UPI PIN or
 * credential handling, no storage, no state.
 */

export const MAX_UPI_AMOUNT = 10_000_000
export const MAX_LINK_LENGTH = 2048
export const MAX_NAME_LENGTH = 100
export const MAX_NOTE_LENGTH = 50

const VPA_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/u
const AMOUNT_RE = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/u
const REF_RE = /^[A-Za-z0-9._-]{1,35}$/u
const CONTROL_RE = /[\u0000-\u001f\u007f]/u

function checkName(raw) {
  if (typeof raw !== 'string') return { reason: 'name must be a string' }
  const value = raw.trim()
  if (value === '') return { reason: 'name must not be empty' }
  if (value.length > MAX_NAME_LENGTH) return { reason: `name must be at most ${MAX_NAME_LENGTH} characters` }
  if (CONTROL_RE.test(value)) return { reason: 'name must not contain control characters' }
  return { value }
}

function checkNote(raw) {
  if (typeof raw !== 'string') return { reason: 'note must be a string' }
  const value = raw.trim()
  if (value.length > MAX_NOTE_LENGTH) return { reason: `note must be at most ${MAX_NOTE_LENGTH} characters` }
  if (CONTROL_RE.test(value)) return { reason: 'note must not contain control characters' }
  return { value }
}

function checkRef(raw) {
  if (typeof raw !== 'string') return { reason: 'ref must be a string' }
  const value = raw.trim()
  if (!REF_RE.test(value)) return { reason: 'ref must be 1-35 letters, digits, dots, underscores or hyphens' }
  return { value }
}

/**
 * Validate and canonicalize an amount string in rupees to 2 decimals.
 * @param {unknown} raw decimal string such as "250.00"
 */
function normalizeAmount(raw) {
  if (typeof raw !== 'string') return { reason: 'amount must be a decimal string such as "250.00"' }
  const value = raw.trim()
  if (value === '') return { reason: 'amount must not be empty' }
  if (value.length > 12 || !AMOUNT_RE.test(value)) {
    return { reason: 'amount must be a positive decimal number in rupees with at most 2 decimal places' }
  }
  const [whole, fraction = ''] = value.split('.')
  const paise = Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2))
  if (!Number.isSafeInteger(paise) || paise <= 0) return { reason: 'amount must be greater than zero' }
  if (paise > MAX_UPI_AMOUNT * 100) return { reason: `amount must not exceed ${MAX_UPI_AMOUNT} rupees` }
  return { paise, text: `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}` }
}

/**
 * Build a standard UPI deep link (upi://pay?pa=...&pn=...&cu=INR...).
 * The result is also the string to encode in a UPI QR code.
 * @param {{ vpa?: unknown, name?: unknown, amount?: unknown, note?: unknown, ref?: unknown }} [input]
 * @returns {{ valid: true, link: string } | { valid: false, reason: string }}
 */
export function buildUpiLink(input = {}) {
  const vpa = typeof input.vpa === 'string' ? input.vpa.trim() : ''
  if (!VPA_RE.test(vpa)) return { valid: false, reason: 'vpa must be a valid UPI ID such as name@handle' }
  const name = checkName(input.name)
  if (name.reason) return { valid: false, reason: name.reason }

  let amountText
  if (input.amount !== undefined && input.amount !== null) {
    const amount = normalizeAmount(input.amount)
    if (amount.reason) return { valid: false, reason: amount.reason }
    amountText = amount.text
  }

  let note
  if (input.note !== undefined && input.note !== null) {
    const checked = checkNote(input.note)
    if (checked.reason) return { valid: false, reason: checked.reason }
    if (checked.value !== '') note = checked.value
  }

  let ref
  if (input.ref !== undefined && input.ref !== null) {
    const checked = checkRef(input.ref)
    if (checked.reason) return { valid: false, reason: checked.reason }
    if (checked.value !== '') ref = checked.value
  }

  // '@' is a legal query character, so keep the UPI ID readable (pa=name@handle).
  const params = [
    `pa=${encodeURIComponent(vpa).replaceAll('%40', '@')}`,
    `pn=${encodeURIComponent(name.value)}`,
  ]
  if (amountText !== undefined) params.push(`am=${amountText}`)
  params.push('cu=INR')
  if (note !== undefined) params.push(`tn=${encodeURIComponent(note)}`)
  if (ref !== undefined) params.push(`tr=${encodeURIComponent(ref)}`)

  const link = `upi://pay?${params.join('&')}`
  if (link.length > MAX_LINK_LENGTH) return { valid: false, reason: 'link is too long' }
  return { valid: true, link }
}

/**
 * Parse and validate a UPI deep link (upi://pay?...).
 * @param {{ link?: unknown }} [input]
 */
export function parseUpiLink(input = {}) {
  if (typeof input.link !== 'string') return { valid: false, reason: 'link must be a string' }
  const raw = input.link.trim()
  if (raw === '') return { valid: false, reason: 'link must not be empty' }
  if (raw.length > MAX_LINK_LENGTH) return { valid: false, reason: 'link is too long' }

  const match = /^upi:\/\/pay\/?\?([^#]*)$/iu.exec(raw)
  if (!match) return { valid: false, reason: 'expected a upi://pay? link' }
  const params = new URLSearchParams(match[1])
  const seen = new Set()
  for (const key of params.keys()) {
    if (seen.has(key)) return { valid: false, reason: `duplicate parameter ${key}` }
    seen.add(key)
  }

  if (!params.has('pa')) return { valid: false, reason: 'link is missing pa (UPI ID)' }
  const vpa = (params.get('pa') ?? '').trim()
  if (!VPA_RE.test(vpa)) return { valid: false, reason: 'pa is not a valid UPI ID' }
  const result = { valid: true, vpa }

  if (params.has('pn')) {
    const name = checkName(params.get('pn'))
    if (name.reason) return { valid: false, reason: `pn: ${name.reason}` }
    if (name.value !== '') result.name = name.value
  }

  if (params.has('am')) {
    const amount = normalizeAmount(params.get('am'))
    if (amount.reason) return { valid: false, reason: `am: ${amount.reason}` }
    result.amount = amount.text
  }

  result.currency = 'INR'
  if (params.has('cu')) {
    const currency = (params.get('cu') ?? '').trim()
    if (currency.toUpperCase() !== 'INR') return { valid: false, reason: 'cu must be INR' }
  }

  if (params.has('tn')) {
    const note = checkNote(params.get('tn'))
    if (note.reason) return { valid: false, reason: `tn: ${note.reason}` }
    if (note.value !== '') result.note = note.value
  }

  if (params.has('tr')) {
    const ref = checkRef(params.get('tr'))
    if (ref.reason) return { valid: false, reason: `tr: ${ref.reason}` }
    if (ref.value !== '') result.ref = ref.value
  }

  return result
}

