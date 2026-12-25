/**
 * dsh-india-pincode: offline Indian PIN code lookup and search tools over a
 * bundled India Post snapshot. No network, no storage, no state.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { lookupPincode, pincodeAreas, PINCODE_DATA_VERSION, searchPincodes } from './lib/pincode.mjs'

export const name = 'dsh-india-pincode'
export const inject = ['tools']

const LOOKUP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    found: { type: 'boolean', required: true },
    pincode: { type: 'string' },
    state: { type: 'string' },
    states: { type: 'array', items: { type: 'string' } },
    districts: { type: 'array', items: { type: 'string' } },
    stateSource: { type: 'string' },
    reason: { type: 'string' },
  },
}

const SEARCH_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    pincodes: { type: 'array', required: true, items: { type: 'string' } },
    total: { type: 'integer', required: true },
    count: { type: 'integer', required: true },
    truncated: { type: 'boolean', required: true },
    state: { type: 'string' },
    district: { type: 'string' },
    reason: { type: 'string' },
  },
}

const AREAS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    states: { type: 'array', items: { type: 'string' } },
    state: { type: 'string' },
    districts: { type: 'array', items: { type: 'string' } },
    reason: { type: 'string' },
  },
}

function renderLookup(_args, value) {
  if (!value.found) return [{ type: 'text', text: `PIN code lookup failed: ${value.reason}` }]
  const districts = value.districts.length > 0 ? value.districts.join(', ') : 'no district listed'
  const state = value.state ?? (value.states.length > 0 ? value.states.join(', ') : 'unknown state')
  const extra = value.states.length > 1 ? ` (touches ${value.states.join(', ')})` : ''
  return [{ type: 'text', text: `PIN code ${value.pincode}: ${districts}, ${state}${extra}. Data snapshot ${PINCODE_DATA_VERSION}.` }]
}

function renderSearch(_args, value) {
  if (value.reason) return [{ type: 'text', text: `PIN code search failed: ${value.reason}` }]
  const where = `${value.state === undefined ? '' : ` in ${value.state}`}${value.district === undefined ? '' : ` / ${value.district}`}`
  const more = value.truncated ? ' (truncated; raise limit or narrow the filter)' : ''
  return [{
    type: 'text',
    text: `Found ${value.total} PIN code(s)${where}; showing ${value.count}${more}: ${value.pincodes.join(', ')}. Data snapshot ${PINCODE_DATA_VERSION}.`,
  }]
}

function renderAreas(_args, value) {
  if (value.reason) return [{ type: 'text', text: `PIN code areas failed: ${value.reason}` }]
  if (value.states) return [{ type: 'text', text: `States/UTs in dataset (${value.states.length}): ${value.states.join(', ')}.` }]
  return [{ type: 'text', text: `Districts in ${value.state} (${value.districts.length}): ${value.districts.join(', ')}.` }]
}

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'india_pincode_lookup',
    description: `Look up an Indian PIN code (postal index number) offline and return its state/UT, every state it touches, its district names, and whether the state came from source or inference. Uses the bundled India Post snapshot ${PINCODE_DATA_VERSION}; no network request is made. A well-formed PIN code missing from the dataset returns found=false. This is not address verification or geocoding.`,
    parameters: {
      pincode: {
        type: 'string',
        required: true,
        description: '6-digit Indian PIN code, e.g. 400001; spaces and hyphens are ignored.',
      },
    },
    output: { schema: LOOKUP_SCHEMA, render: renderLookup },
    execute(args) {
      return lookupPincode(args.pincode)
    },
    presentCall: args => ({ card: 'generic', title: 'PIN code lookup', kind: 'other', rawInput: { pincode: args.pincode } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_pincode_search',
    description: `Find Indian PIN codes by state/UT and/or district from the bundled India Post snapshot ${PINCODE_DATA_VERSION}. Provide at least one of state or district; names match dataset names case-insensitively, and a unique substring is accepted. Returns up to limit PIN codes (default 20, max 100), the total match count, and whether the list was truncated. No network request is made.`,
    parameters: {
      state: {
        type: 'string',
        description: 'State or union territory name, e.g. Goa. Use india_pincode_areas to list exact dataset names.',
      },
      district: {
        type: 'string',
        description: 'District name, e.g. Mumbai or North Goa. With state given, matches districts in that state; otherwise all districts.',
      },
      limit: {
        type: 'integer',
        description: 'Maximum PIN codes to return, from 1 to 100. Defaults to 20.',
      },
    },
    output: { schema: SEARCH_SCHEMA, render: renderSearch },
    execute(args) {
      return searchPincodes({ state: args.state, district: args.district, limit: args.limit })
    },
    presentCall: args => ({ card: 'generic', title: 'PIN code search', kind: 'other', rawInput: { state: args.state, district: args.district } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_pincode_areas',
    description: 'List the states and union territories in the bundled Indian PIN code dataset, or list the district names inside one state/UT. Use it to get exact names for india_pincode_search. No network request is made.',
    parameters: {
      state: {
        type: 'string',
        description: 'Optional state/UT name to list its districts; omit to list all states/UTs.',
      },
    },
    output: { schema: AREAS_SCHEMA, render: renderAreas },
    execute(args) {
      return pincodeAreas({ state: args.state })
    },
    presentCall: args => ({ card: 'generic', title: 'PIN code areas', kind: 'other', rawInput: { state: args.state } }),
  }))
}

