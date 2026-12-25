/**
 * Offline Indic transliteration and text normalization for dsh-india.
 *
 * Transliteration runs on the bundled WebAssembly engine of
 * @indic-transliteration/sanscript (MIT). Pure local compute: no network, no
 * storage, no state.
 */
import Sanscript from '@indic-transliteration/sanscript'

export const MAX_TRANSLITERATE_LENGTH = 20000
export const MAX_NORMALIZE_LENGTH = 100000

// Unicode decimal-digit blocks for Indian scripts plus Urdu / Arabic-Indic.
const DIGIT_BLOCKS = [
  0x0660, // Arabic-Indic
  0x06F0, // Extended Arabic-Indic (Urdu)
  0x0966, // Devanagari
  0x09E6, // Bengali / Assamese
  0x0A66, // Gurmukhi
  0x0AE6, // Gujarati
  0x0B66, // Odia
  0x0BE6, // Tamil
  0x0C66, // Telugu
  0x0CE6, // Kannada
  0x0D66, // Malayalam
  0x0DE6, // Sinhala
  0x1C50, // Ol Chiki (Santali)
  0xABF0, // Meetei Mayek (Manipuri)
  0x11136, // Chakma
  0x116C0, // Takri
]

const DIGIT_MAP = new Map()
for (const start of DIGIT_BLOCKS) {
  for (let digit = 0; digit <= 9; digit++) DIGIT_MAP.set(start + digit, String(digit))
}

/** Supported scheme ids available in the bundled Sanscript engine. */
export function listSchemes() {
  return Object.keys(Sanscript.schemes).sort()
}

/**
 * Transliterate text between two scheme ids.
 * @param {string} text
 * @param {string} from source scheme id
 * @param {string} to target scheme id
 * @param {{ syncope?: boolean }} [options] syncope applies Hindi-style schwa deletion
 * @returns {string}
 */
export function transliterate(text, from, to, options = {}) {
  if (typeof text !== 'string') throw new TypeError('text must be a string')
  if (text.length > MAX_TRANSLITERATE_LENGTH) {
    throw new RangeError(`text must be at most ${MAX_TRANSLITERATE_LENGTH} characters`)
  }
  const source = typeof from === 'string' ? from.trim() : ''
  const target = typeof to === 'string' ? to.trim() : ''
  if (source === '' || !Object.hasOwn(Sanscript.schemes, source)) {
    throw new RangeError('unsupported source scheme; call indic_list_schemes for valid ids')
  }
  if (target === '' || !Object.hasOwn(Sanscript.schemes, target)) {
    throw new RangeError('unsupported target scheme; call indic_list_schemes for valid ids')
  }
  const syncope = options.syncope ?? false
  if (typeof syncope !== 'boolean') throw new TypeError('syncope must be a boolean')
  if (source === target) return text
  const result = Sanscript.t(text, source, target, { syncope })
  if (typeof result !== 'string') throw new Error('transliteration engine returned no text')
  return result
}

/**
 * Normalize Indian-language text: Unicode NFC and Indic/Urdu decimal digits to ASCII.
 * @param {string} text
 * @returns {string}
 */
export function normalizeIndicText(text) {
  if (typeof text !== 'string') throw new TypeError('text must be a string')
  if (text.length > MAX_NORMALIZE_LENGTH) {
    throw new RangeError(`text must be at most ${MAX_NORMALIZE_LENGTH} characters`)
  }
  const normalized = text.normalize('NFC')
  let out = ''
  for (const char of normalized) {
    const mapped = DIGIT_MAP.get(char.codePointAt(0))
    out += mapped ?? char
  }
  return out
}

