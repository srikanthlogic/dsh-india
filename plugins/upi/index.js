/**
 * dsh-india-upi: offline UPI deep-link builder and parser. It only formats and
 * reads upi://pay links; it never initiates payments or handles UPI PINs,
 * credentials, or account data.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { buildUpiLink, parseUpiLink } from './lib/upi.mjs'

export const name = 'dsh-india-upi'
export const inject = ['tools']

const BUILD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    valid: { type: 'boolean', required: true },
    link: { type: 'string' },
    reason: { type: 'string' },
  },
}

const PARSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    valid: { type: 'boolean', required: true },
    reason: { type: 'string' },
    vpa: { type: 'string' },
    name: { type: 'string' },
    amount: { type: 'string' },
    currency: { type: 'string' },
    note: { type: 'string' },
    ref: { type: 'string' },
  },
}

function renderBuild(_args, value) {
  if (!value.valid) return [{ type: 'text', text: `UPI link not built: ${value.reason}` }]
  return [{ type: 'text', text: value.link }]
}

function renderParse(_args, value) {
  if (!value.valid) return [{ type: 'text', text: `UPI link is invalid: ${value.reason}` }]
  const parts = [
    `vpa: ${value.vpa}`,
    value.name === undefined ? null : `name: ${value.name}`,
    value.amount === undefined ? 'amount: not specified' : `amount: ${value.amount} ${value.currency}`,
    value.currency === undefined ? null : `currency: ${value.currency}`,
    value.note === undefined ? null : `note: ${value.note}`,
    value.ref === undefined ? null : `ref: ${value.ref}`,
  ].filter(Boolean)
  return [{ type: 'text', text: `UPI link is valid (${parts.join('; ')}).` }]
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'india_upi_build_link',
    description: 'Build a UPI payment deep link (upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...&tr=...) for an Indian UPI ID, payee name, and optional amount, note, and reference. The returned link is the payload to encode in a UPI QR code. Formatting only: it never initiates or authorizes a payment, never handles a UPI PIN or credentials, and makes no network request. Amount is a decimal string in rupees (>0, at most 2 decimals, up to 10,000,000).',
    parameters: {
      vpa: {
        type: 'string',
        required: true,
        description: 'Payee UPI ID (VPA) such as name@handle.',
      },
      name: {
        type: 'string',
        required: true,
        description: 'Payee display name, 1-100 characters, no control characters.',
      },
      amount: {
        type: 'string',
        description: 'Optional amount in rupees as a decimal string, e.g. "250.00"; positive, at most 2 decimals, maximum 10000000.',
      },
      note: {
        type: 'string',
        description: 'Optional transaction note (tn), up to 50 characters.',
      },
      ref: {
        type: 'string',
        description: 'Optional transaction reference (tr), 1-35 letters, digits, dots, underscores or hyphens.',
      },
    },
    output: { schema: BUILD_SCHEMA, render: renderBuild },
    execute(args) {
      return buildUpiLink({ vpa: args.vpa, name: args.name, amount: args.amount, note: args.note, ref: args.ref })
    },
    presentCall: options => ({ card: 'generic', title: 'Build UPI link', kind: 'other', rawInput: { vpa: options.vpa } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_upi_parse_link',
    description: 'Parse and validate a UPI deep link (upi://pay?...) and return its fields: payee UPI ID (pa), name (pn), amount (am), currency (cu; INR only, default INR), note (tn), and reference (tr). Format validation only: it does not contact NPCI, a bank, or a payment app, and does not prove the payee exists. Duplicate known or unknown query parameters are rejected; other unknown parameters are ignored. A UPI link can contain payment or personal data, so handle the result accordingly. No network request is made.',
    parameters: {
      link: {
        type: 'string',
        required: true,
        description: 'UPI deep link starting with upi://pay? (at most 2048 characters).',
      },
    },
    output: { schema: PARSE_SCHEMA, render: renderParse },
    execute(args) {
      return parseUpiLink({ link: args.link })
    },
    presentCall: () => ({ card: 'generic', title: 'Parse UPI link', kind: 'other', rawInput: {} }),
  }))
}

