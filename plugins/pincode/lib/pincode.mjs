/**
 * Offline Indian PIN code lookup and search over the bundled India Post
 * snapshot from @devzoy/indian-pincode (MIT code, GODL-India data).
 * Pure local computation: no network, no storage, no state.
 */
import indianPincode from '@devzoy/indian-pincode'

export const PINCODE_DATA_VERSION = indianPincode.DATA_VERSION

const PIN_RE = /^[1-9][0-9]{5}$/u

let allDistrictsCache

function allDistricts() {
  if (!allDistrictsCache) {
    const set = new Set()
    for (const state of indianPincode.listStates()) {
      for (const district of indianPincode.listDistricts(state)) set.add(district)
    }
    allDistrictsCache = [...set].sort()
  }
  return allDistrictsCache
}

function emptySearch(reason, extra = {}) {
  return { pincodes: [], total: 0, count: 0, truncated: false, ...(reason ? { reason } : {}), ...extra }
}

/**
 * Look up one Indian PIN code in the bundled snapshot.
 * @param {unknown} raw 6-digit PIN code (spaces/hyphens tolerated)
 */
export function lookupPincode(raw) {
  if (typeof raw !== 'string') return { found: false, reason: 'pincode must be a string' }
  const pin = raw.trim().replace(/[\s-]/gu, '')
  if (!PIN_RE.test(pin)) return { found: false, reason: 'expected 6-digit PIN code starting with 1-9' }
  const details = indianPincode.getDetails(pin)
  if (!details) return { found: false, pincode: pin, reason: 'no known PIN code in the dataset' }
  const result = {
    found: true,
    pincode: details.pincode,
    states: [...details.states],
    districts: [...details.districts],
    stateSource: details.stateSource,
  }
  if (typeof details.state === 'string' && details.state !== '') result.state = details.state
  return result
}

function resolveState(raw) {
  const query = raw.trim().toUpperCase()
  const states = indianPincode.listStates()
  const exact = states.find(state => state === query)
  if (exact) return { state: exact }
  const matches = states.filter(state => state.includes(query))
  if (matches.length === 1) return { state: matches[0] }
  if (matches.length > 1) return { reason: `state matches more than one entry: ${matches.join(', ')}` }
  return { reason: 'unknown state or union territory; call india_pincode_areas to list dataset names' }
}

function resolveDistrict(raw, state) {
  const query = raw.trim().toUpperCase()
  const candidates = state ? indianPincode.listDistricts(state) : allDistricts()
  const exact = candidates.find(district => district === query)
  if (exact) return { district: exact }
  const matches = candidates.filter(district => district.includes(query))
  if (matches.length === 1) return { district: matches[0] }
  if (matches.length > 1) {
    return { reason: `district matches more than one entry${state ? ` in ${state}` : ''}; use a longer name` }
  }
  return {
    reason: state
      ? `unknown district for ${state}; call india_pincode_areas with that state`
      : 'unknown district; include state or check district names with india_pincode_areas',
  }
}

/**
 * Find PIN codes by state and/or district.
 * @param {{ state?: string, district?: string, limit?: number }} [input]
 */
export function searchPincodes(input = {}) {
  const limit = input.limit ?? 20
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new RangeError('limit must be an integer from 1 to 100')
  }
  const rawState = typeof input.state === 'string' ? input.state.trim() : ''
  const rawDistrict = typeof input.district === 'string' ? input.district.trim() : ''
  if (rawState === '' && rawDistrict === '') return emptySearch('provide state or district')

  let state
  if (rawState !== '') {
    const resolved = resolveState(rawState)
    if (resolved.reason) return emptySearch(resolved.reason)
    state = resolved.state
  }
  let district
  if (rawDistrict !== '') {
    const resolved = resolveDistrict(rawDistrict, state)
    if (resolved.reason) return emptySearch(resolved.reason, state ? { state } : {})
    district = resolved.district
  }

  const filter = {}
  if (state !== undefined) filter.state = state
  if (district !== undefined) filter.district = district
  const matches = [...indianPincode.getPincodes(filter)].sort()
  const extra = { ...(state === undefined ? {} : { state }), ...(district === undefined ? {} : { district }) }
  if (matches.length === 0) return emptySearch('no PIN codes matched', extra)
  const pincodes = matches.slice(0, limit)
  return {
    pincodes,
    total: matches.length,
    count: pincodes.length,
    truncated: matches.length > pincodes.length,
    ...extra,
  }
}

/**
 * List states/UTs in the dataset, or districts within one state.
 * @param {{ state?: string }} [input]
 */
export function pincodeAreas(input = {}) {
  const rawState = typeof input.state === 'string' ? input.state.trim() : ''
  if (rawState === '') return { states: [...indianPincode.listStates()] }
  const resolved = resolveState(rawState)
  if (resolved.reason) return { reason: resolved.reason }
  return { state: resolved.state, districts: [...indianPincode.listDistricts(resolved.state)] }
}

