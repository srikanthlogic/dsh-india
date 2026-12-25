/**
 * dsh-india-translit: offline Indic transliteration, scheme discovery, and
 * Indic/Urdu digit normalization. No network, no storage, no state.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { listSchemes, MAX_NORMALIZE_LENGTH, MAX_TRANSLITERATE_LENGTH, normalizeIndicText, transliterate } from './lib/translit.mjs'

export const name = 'dsh-india-translit'
export const inject = ['tools']

const TEXT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    text: { type: 'string', required: true },
  },
}

const SCHEMES_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    schemes: { type: 'array', required: true, items: { type: 'string' } },
  },
}

function renderText(_args, value) {
  return [{ type: 'text', text: value.text === '' ? '(empty)' : value.text }]
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'indic_list_schemes',
    description: 'List every script and romanization scheme id supported by indic_transliterate (Indian scripts such as devanagari, assamese, bengali, dogra, gujarati, gurmukhi, kannada, malayalam, manipuri, ol_chiki, oriya, tamil, telugu, tirhuta_maithili and urdu, and roman schemes such as iast, itrans, hk, iso, slp1, velthuis and wx). Use it before transliterating with an unfamiliar id. Works offline.',
    parameters: {},
    output: {
      schema: SCHEMES_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: `Supported schemes (${value.schemes.length}): ${value.schemes.join(', ')}` }],
    },
    execute() {
      return { schemes: listSchemes() }
    },
    presentCall: () => ({ card: 'generic', title: 'List transliteration schemes', kind: 'other', rawInput: {} }),
  }))

  ctx.tools.register(defineTool({
    name: 'indic_transliterate',
    description: 'Transliterate text between Indian scripts and romanization schemes using a bundled offline WebAssembly engine: for example devanagari to iast, itrans to devanagari, or devanagari to tamil/bengali/urdu. It changes script, not meaning—this is not translation. Add syncope=true for Hindi-style schwa deletion (for example itrans "ajay" becomes अजय; romanization of अजय gives "ajay"). Some target scripts are lossy. Accepts up to 20,000 characters. Call indic_list_schemes for valid scheme ids. Nothing is sent over the network.',
    parameters: {
      text: {
        type: 'string',
        required: true,
        description: 'Text to transliterate (at most 20,000 characters).',
      },
      from: {
        type: 'string',
        required: true,
        description: 'Source scheme id, e.g. devanagari, tamil, urdu or itrans. Call indic_list_schemes for the full list.',
      },
      to: {
        type: 'string',
        required: true,
        description: 'Target scheme id, e.g. iast, itrans, devanagari or bengali. Call indic_list_schemes for the full list.',
      },
      syncope: {
        type: 'boolean',
        description: 'true applies Hindi-style schwa deletion. Defaults to false.',
      },
    },
    output: { schema: TEXT_SCHEMA, render: renderText },
    execute(args) {
      return { text: transliterate(args.text, args.from, args.to, { syncope: args.syncope ?? false }) }
    },
    presentCall: args => ({ card: 'generic', title: 'Transliterate Indic text', kind: 'other', rawInput: { from: args.from, to: args.to } }),
  }))

  ctx.tools.register(defineTool({
    name: 'indic_normalize_text',
    description: `Normalize Indian-language text offline: Unicode NFC plus Indian-script decimal digits (Devanagari, Bengali/Assamese, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Ol Chiki, Meetei Mayek, Sinhala, Chakma, Takri) and Arabic-Indic/Urdu digits converted to ASCII 0-9. Roman digits and letters are left as they are. Accepts up to ${MAX_NORMALIZE_LENGTH.toLocaleString('en-US')} characters. Nothing is sent over the network.`,
    parameters: {
      text: {
        type: 'string',
        required: true,
        description: 'Text to normalize (at most 100,000 characters).',
      },
    },
    output: { schema: TEXT_SCHEMA, render: renderText },
    execute(args) {
      return { text: normalizeIndicText(args.text) }
    },
    presentCall: args => ({ card: 'generic', title: 'Normalize Indic text', kind: 'other', rawInput: { length: args.text.length } }),
  }))
}

