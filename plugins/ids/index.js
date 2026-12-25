/**
 * dsh-india-ids: offline Indian identifier validation and masking tools.
 *
 * The tools never send or store inputs and never echo the full value; tool
 * arguments are still recorded by DSH in the session log like any tool call.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { ID_KINDS, maskIdentifier, validateIdentifier } from './lib/ids.mjs'

export const name = 'dsh-india-ids'
export const inject = ['tools']

const RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    valid: { type: 'boolean', required: true },
    kind: { type: 'string', required: true },
    reason: { type: 'string' },
    masked: { type: 'string' },
    stateCode: { type: 'string' },
    state: { type: 'string' },
  },
}

const KIND_PARAMETER = {
  type: 'string',
  required: true,
  enum: [...ID_KINDS],
  description: 'Identifier kind: aadhaar, pan, gstin, ifsc, upi_vpa, pincode, or mobile.',
}

const VALUE_PARAMETER = {
  type: 'string',
  required: true,
  description: 'Identifier text to check. Common separators (spaces, hyphens, +91 or 0 mobile prefix) are accepted; the full value is never returned.',
}

/** @param {unknown} value tool result */
function renderValidation(_args, value) {
  if (!value.valid) return [{ type: 'text', text: `${value.kind} is invalid: ${value.reason}` }]
  const state = value.state ? ` (GST state ${value.stateCode}: ${value.state})` : ''
  return [{ type: 'text', text: `${value.kind} is valid${state}; masked: ${value.masked}` }]
}

/** @param {unknown} value tool result */
function renderMask(_args, value) {
  if (!value.valid) return [{ type: 'text', text: `${value.kind} is invalid: ${value.reason}` }]
  return [{ type: 'text', text: `${value.kind} masked: ${value.masked}` }]
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'india_id_validate',
    description: 'Validate the format of an Indian identifier locally and return a masked form. Checks Aadhaar (12 digits starting 2-9 plus Verhoeff checksum), PAN (format plus holder-type letter), GSTIN (state code plus base-36 checksum, with the state name), IFSC, UPI ID (VPA), PIN code, and Indian mobile number. Returns validity, a short reason, the masked value, and the GST state for GSTIN. Format validity does not prove that an identifier exists, is registered, or belongs to anyone. Nothing is sent or stored; the full value is not echoed, though tool arguments remain in the DSH session log like any tool call.',
    parameters: {
      kind: KIND_PARAMETER,
      value: VALUE_PARAMETER,
    },
    output: { schema: RESULT_SCHEMA, render: renderValidation },
    execute(args) {
      return validateIdentifier(args.kind, args.value)
    },
    presentCall: args => ({ card: 'generic', title: `Validate ${args.kind}`, kind: 'other', rawInput: { kind: args.kind } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_id_mask',
    description: 'Validate and mask an Indian identifier locally so it can be shown safely. Supports aadhaar, pan, gstin, ifsc, upi_vpa, pincode, and mobile. Returns a masked form (for example, Aadhaar shows only the last 4 digits) or invalid with a reason. Nothing is sent or stored; the full value is not echoed, though tool arguments remain in the DSH session log like any tool call.',
    parameters: {
      kind: KIND_PARAMETER,
      value: VALUE_PARAMETER,
    },
    output: { schema: RESULT_SCHEMA, render: renderMask },
    execute(args) {
      return maskIdentifier(args.kind, args.value)
    },
    presentCall: args => ({ card: 'generic', title: `Mask ${args.kind}`, kind: 'other', rawInput: { kind: args.kind } }),
  }))
}

