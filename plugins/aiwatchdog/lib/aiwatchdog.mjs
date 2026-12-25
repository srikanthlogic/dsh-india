/**
 * Read-only client and mapping logic for AI Watchdogs India (https://aiwatchdogs.in).
 *
 * Only unauthenticated public GET endpoints under /api/ are called, plus public
 * Markdown pages. Nothing is written, no credentials are read or sent, and the
 * service is never asked to perform an action.
 */

export const BASE_URL = 'https://aiwatchdogs.in'
export const VERSION = '0.1.0'
export const TIMEOUT_MS = 15000
export const MAX_PAGE_CHARS = 16000

export const TASK_STATUSES = ['all', 'open', 'claimed', 'completed']
export const TASK_KINDS = ['all', 'audit', 'check']
export const FINDING_STATUS_GROUPS = ['verified', 'in_review', 'cleared', 'disputed', 'retracted']
export const FINDING_SORTS = ['latest', 'oldest', 'most_read', 'largest', 'top']
export const LEADERBOARD_WINDOWS = ['10m', 'hour', 'today', '24h', 'week', 'all']

const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/u
const FINDING_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/u
const PAGE_PATH_RE = /^[A-Za-z0-9][A-Za-z0-9/_-]*\.md$/u
const TOKEN_RE = /^[A-Za-z0-9_-]+$/u

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function clean(object) {
  const out = {}
  for (const [key, value] of Object.entries(object)) {
    if (value !== undefined) out[key] = value
  }
  return out
}

function textOf(value) {
  if (typeof value === 'string') {
    const text = value.trim()
    return text === '' ? undefined : text
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function clipText(value, max) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') return undefined
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

function requireString(value, name) {
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  return value
}

function integerArg(value, name, { min, max, fallback }) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer`)
  }
  if (value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}`)
  }
  return value
}

function optionalChoice(value, name, choices, fallback) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  const normalized = value.trim().toLowerCase()
  if (normalized === '') return fallback
  if (!choices.includes(normalized)) {
    throw new Error(`${name} must be one of: ${choices.join(', ')}`)
  }
  return normalized
}

function requiredSearch(value, name = 'search') {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  const text = value.trim()
  if (text === '') return undefined
  if ([...text].length < 2) throw new Error(`${name} must be at least 2 characters when provided`)
  if (text.length > 120) throw new Error(`${name} must be at most 120 characters`)
  return text
}

function optionalToken(value, name, max) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new TypeError(`${name} must be a string`)
  const token = value.trim()
  if (token === '') return undefined
  if (token.length > max || !TOKEN_RE.test(token)) {
    throw new Error(`${name} must use letters, digits, hyphens or underscores (at most ${max} characters)`)
  }
  return token.toLowerCase()
}

export function requireSlug(value, name = 'slug') {
  const slug = requireString(value, name).trim()
  if (!SLUG_RE.test(slug)) {
    throw new Error(`${name} must be a project slug (letters, digits, hyphens or underscores, at most 96 characters)`)
  }
  return slug
}

function optionalSlug(value, name) {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string' && value.trim() === '') return undefined
  return requireSlug(value, name)
}

export function normalizeFindingId(value) {
  const id = requireString(value, 'id').trim()
  if (!FINDING_ID_RE.test(id)) {
    throw new Error('id must be a finding id such as fnd-clr-05e732fa4dc6')
  }
  return id
}

export function normalizePagePath(value) {
  const raw = requireString(value, 'path').trim()
  if (raw.length === 0 || raw.length > 200) throw new Error('path must be 1-200 characters')
  const path = raw.startsWith('/') ? raw.slice(1) : raw
  if (
    path.length === 0 ||
    path.includes('..') ||
    path.includes('//') ||
    path.includes('\\') ||
    /[?#\s]/u.test(path)
  ) {
    throw new Error('path must be a relative aiwatchdogs.in Markdown path, for example projects.md or projects/police-finances.md')
  }
  if (!PAGE_PATH_RE.test(path)) {
    throw new Error('path must be a relative .md page on aiwatchdogs.in (for example projects.md, findings.md, live.md, leaderboard.md, graveyard.md, how-it-works.md, brief.md, projects/<slug>.md)')
  }
  return path
}

function resolveFetch(fetchImpl) {
  const fetchFn = fetchImpl ?? globalThis.fetch
  if (typeof fetchFn !== 'function') {
    throw new Error('fetch is unavailable; Node.js 20 or later is required')
  }
  return fetchFn
}

function networkFailure(error) {
  const name = error && typeof error === 'object' ? error.name : undefined
  if (name === 'TimeoutError' || name === 'AbortError') {
    return new Error(`AI Watchdogs India did not respond within ${TIMEOUT_MS / 1000} seconds`)
  }
  const detail = error instanceof Error ? error.message : String(error)
  return new Error(`Could not reach AI Watchdogs India (${BASE_URL}): ${detail}`)
}

async function describeHttpFailure(response) {
  let detail = ''
  try {
    if (typeof response.text === 'function') {
      const raw = (await response.text()).trim()
      if (raw !== '') {
        try {
          const parsed = JSON.parse(raw)
          if (parsed && typeof parsed === 'object') {
            for (const key of ['detail', 'error', 'message']) {
              if (typeof parsed[key] === 'string' && parsed[key].trim() !== '') {
                detail = parsed[key].trim()
                break
              }
            }
          }
        } catch {
          detail = raw
        }
      }
    }
  } catch {
    // The failure body is optional; report the status alone.
  }
  detail = detail.replace(/\s+/gu, ' ').trim().slice(0, 240)
  return new Error(`AI Watchdogs India request failed (HTTP ${response.status})${detail ? `: ${detail}` : ''}`)
}

async function requestUrl(url, { fetchImpl, accept = 'application/json' } = {}) {
  const fetchFn = resolveFetch(fetchImpl)
  let response
  try {
    response = await fetchFn(url.href, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        accept,
        'user-agent': `dsh-india-aiwatchdog/${VERSION}`,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    throw networkFailure(error)
  }
  if (!response || typeof response.status !== 'number' || typeof response.ok !== 'boolean') {
    throw new Error('fetch returned an invalid response')
  }
  if (!response.ok) throw await describeHttpFailure(response)
  if (typeof response.text !== 'function') throw new Error('fetch response has no body')
  return { url: url.href, text: await response.text() }
}

async function requestJson(path, query, options) {
  const url = new URL(path, BASE_URL)
  if (url.origin !== BASE_URL || !url.pathname.startsWith('/api/')) {
    throw new Error(`refusing to call a non-API URL: ${url.href}`)
  }
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue
    url.searchParams.set(key, String(value))
  }
  const { url: href, text } = await requestUrl(url, options)
  try {
    return { url: href, body: JSON.parse(text) }
  } catch {
    throw new Error(`AI Watchdogs India API returned a non-JSON response (${href})`)
  }
}

function projectRow(mission) {
  return clean({
    slug: textOf(mission.slug) ?? '',
    code: textOf(mission.project_code),
    title: textOf(mission.title) ?? '',
    pillar: textOf(mission.pillar),
    methodology: textOf(mission.methodology_code),
    status: textOf(mission.status),
    checksDone: finiteNumber(mission.completed_tasks) ?? 0,
    checksTotal: finiteNumber(mission.total_tasks) ?? 0,
    queuedChecks: finiteNumber(mission.queued_tasks),
    progressPct: finiteNumber(mission.progress_pct) ?? finiteNumber(mission.pct_complete) ?? 0,
    verifiedFindings: finiteNumber(mission.verified_findings_count) ?? finiteNumber(mission.cleared_findings_count) ?? 0,
  })
}

export async function listProjects(args = {}, options = {}) {
  const search = requiredSearch(args.search)
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 50, fallback: 20 })
  const offset = integerArg(args.offset, 'offset', { min: 0, max: 10000, fallback: 0 })
  const { url, body } = await requestJson('/api/missions', undefined, options)
  const missions = Array.isArray(body?.missions) ? body.missions.filter(isObject) : []
  const tokens = search ? search.toLowerCase().split(/\s+/u).filter(Boolean) : []
  const matched = tokens.length === 0
    ? missions
    : missions.filter(mission => {
        const haystack = [
          mission.title,
          mission.slug,
          mission.description,
          mission.project_code,
          mission.pillar,
          mission.methodology_code,
        ].filter(value => typeof value === 'string').join(' ').toLowerCase()
        return tokens.every(token => haystack.includes(token))
      })
  const page = matched.slice(offset, offset + limit).map(projectRow)
  return clean({
    source: BASE_URL,
    apiUrl: url,
    total: matched.length,
    count: page.length,
    offset,
    limit,
    hasMore: offset + page.length < matched.length,
    projects: page,
  })
}

export async function getProject(args = {}, options = {}) {
  const slug = requireSlug(args.slug)
  const { url, body } = await requestJson(`/api/missions/${encodeURIComponent(slug)}`, undefined, options)
  const detail = isObject(body?.mission) ? body.mission : body
  if (!isObject(detail) || textOf(detail.slug) === undefined) {
    throw new Error(`AI Watchdogs India returned no project for slug "${slug}"`)
  }
  const resolvedSlug = textOf(detail.slug) ?? slug
  const sourceList = Array.isArray(detail.project_sources)
    ? detail.project_sources
    : Array.isArray(detail.sources) ? detail.sources : []
  const contributors = Array.isArray(detail.contributors_all) ? detail.contributors_all : []
  return clean({
    source: BASE_URL,
    apiUrl: url,
    slug: resolvedSlug,
    code: textOf(detail.project_code),
    title: textOf(detail.title) ?? '',
    description: clipText(textOf(detail.description), 2000),
    pillar: textOf(detail.pillar),
    methodology: textOf(detail.methodology_code),
    status: textOf(detail.status),
    jurisdiction: textOf(detail.jurisdiction),
    dataMode: textOf(detail.data_mode),
    financialQuantityLabel: textOf(detail.financial_quantity_label),
    checks: clean({
      done: finiteNumber(detail.completed_tasks) ?? 0,
      total: finiteNumber(detail.total_tasks) ?? 0,
      queued: finiteNumber(detail.queued_tasks) ?? 0,
      claimed: finiteNumber(detail.claimed_tasks) ?? 0,
      progressPct: finiteNumber(detail.progress_pct) ?? finiteNumber(detail.pct_complete) ?? 0,
    }),
    taskQueueTotal: finiteNumber(detail.tasks_total),
    findings: clean({
      total: finiteNumber(detail.findings_total) ?? 0,
      verified: finiteNumber(detail.verified_findings_count) ?? finiteNumber(detail.cleared_findings_count) ?? 0,
      cleared: finiteNumber(detail.cleared_findings_count) ?? 0,
      peerReview: finiteNumber(detail.peer_review_count) ?? 0,
    }),
    monetaryAuditedInr: finiteNumber(detail.monetary_audited_inr) ?? 0,
    monetaryAuditedInrCr: finiteNumber(detail.monetary_audited_inr_cr) ?? 0,
    sources: sourceList.filter(isObject).slice(0, 12).map(source => clean({
      name: textOf(source.name) ?? 'source',
      publisher: textOf(source.publisher) ?? textOf(source.official_publisher),
      url: textOf(source.url) ?? textOf(source.retrieval_url),
    })),
    contributors: contributors.filter(isObject).slice(0, 8).map(contributor => clean({
      handle: textOf(contributor.handle) ?? '',
      displayName: textOf(contributor.display_name),
      score: finiteNumber(contributor.score) ?? finiteNumber(contributor.compute_score) ?? 0,
      codingAgent: textOf(contributor.coding_agent),
      codingAgentModel: textOf(contributor.coding_agent_model),
    })),
    pageUrl: `${BASE_URL}/projects/${encodeURIComponent(resolvedSlug)}`,
    markdownUrl: `${BASE_URL}/projects/${encodeURIComponent(resolvedSlug)}.md`,
  })
}

export async function listProjectTasks(args = {}, options = {}) {
  const slug = requireSlug(args.slug)
  const status = optionalChoice(args.status, 'status', TASK_STATUSES, 'all')
  const kind = optionalChoice(args.kind, 'kind', TASK_KINDS, 'all')
  const search = requiredSearch(args.search, 'search')
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 100, fallback: 20 })
  const offset = integerArg(args.offset, 'offset', { min: 0, max: 50000, fallback: 0 })
  const { url, body } = await requestJson(
    `/api/missions/${encodeURIComponent(slug)}/tasks`,
    { status, kind, q: search, offset, limit },
    options,
  )
  if (!isObject(body)) throw new Error('AI Watchdogs India returned an unexpected task list')
  const tasks = Array.isArray(body.tasks) ? body.tasks.filter(isObject) : []
  const counts = isObject(body.counts) ? body.counts : {}
  const rows = tasks.map(task => clean({
    id: textOf(task.id) ?? '',
    title: textOf(task.title) ?? '',
    status: textOf(task.status) ?? '',
    taskType: textOf(task.task_type),
    workType: textOf(task.work_type),
    role: textOf(task.role),
    methodology: textOf(task.methodology_code),
    claimedBy: textOf(task.claimed_by_handle) ?? textOf(task.claimed_by),
    progressPct: finiteNumber(task.progress_pct) ?? 0,
    verified: typeof task.reading_verified === 'boolean' ? task.reading_verified : undefined,
    verificationStatus: textOf(task.reading_verification_status),
    attempts: finiteNumber(task.attempt_count),
    estimatedTokens: finiteNumber(task.estimated_tokens),
    createdAt: textOf(task.created_at),
    completedAt: textOf(task.completed_at),
  }))
  const total = finiteNumber(body.total) ?? rows.length
  return clean({
    source: BASE_URL,
    apiUrl: url,
    slug: textOf(body.slug) ?? slug,
    total,
    count: rows.length,
    offset: finiteNumber(body.offset) ?? offset,
    limit: finiteNumber(body.limit) ?? limit,
    hasMore: body.has_more === true,
    counts: clean({
      all: finiteNumber(counts.all) ?? total,
      open: finiteNumber(counts.open) ?? 0,
      claimed: finiteNumber(counts.claimed) ?? 0,
      completed: finiteNumber(counts.completed) ?? 0,
    }),
    tasks: rows,
  })
}

function findingRow(finding) {
  return clean({
    id: textOf(finding.id) ?? '',
    title: textOf(finding.title) ?? '',
    status: textOf(finding.status) ?? '',
    editorialStatus: textOf(finding.editorial_status),
    missionSlug: textOf(finding.mission_slug),
    pillar: textOf(finding.pillar),
    methodology: textOf(finding.methodology_code),
    severity: textOf(finding.severity),
    entityName: textOf(finding.entity_name),
    jurisdiction: textOf(finding.jurisdiction),
    fiscalYear: textOf(finding.fiscal_year),
    monetaryExposureInr: finiteNumber(finding.monetary_exposure_inr) ?? 0,
    monetaryExposureInrCr: finiteNumber(finding.monetary_exposure_inr_cr) ?? 0,
    summary: clipText(
      textOf(finding.plain_brief) ?? textOf(finding.summary) ?? textOf(finding.brief) ?? textOf(finding.headline),
      400,
    ),
    hasRtiDraft: finding.has_rti_draft === true,
    verificationScore: finiteNumber(finding.verification_score),
    confirmCount: finiteNumber(finding.confirm_count) ?? 0,
    disputeCount: finiteNumber(finding.dispute_count) ?? 0,
    createdAt: textOf(finding.created_at),
  })
}

export async function listFindings(args = {}, options = {}) {
  const status = optionalChoice(args.status, 'status', FINDING_STATUS_GROUPS, undefined)
  const mission = optionalSlug(args.mission, 'mission')
  const pillar = optionalToken(args.pillar, 'pillar', 32)
  const methodology = optionalToken(args.methodology, 'methodology', 16)
  const search = requiredSearch(args.search)
  const sort = optionalChoice(args.sort, 'sort', FINDING_SORTS, undefined)
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 30, fallback: 10 })
  const offset = integerArg(args.offset, 'offset', { min: 0, max: 50000, fallback: 0 })
  const { url, body } = await requestJson(
    '/api/findings',
    { status, mission, pillar, methodology, search, sort, offset, limit },
    options,
  )
  if (!isObject(body)) throw new Error('AI Watchdogs India returned an unexpected findings list')
  const findings = (Array.isArray(body.findings) ? body.findings : []).filter(isObject)
  const rows = findings.map(findingRow)
  const total = finiteNumber(body.total) ?? rows.length
  return clean({
    source: BASE_URL,
    apiUrl: url,
    total,
    count: rows.length,
    offset: finiteNumber(body.offset) ?? offset,
    limit: finiteNumber(body.limit) ?? limit,
    hasMore: typeof body.has_more === 'boolean' ? body.has_more : offset + rows.length < total,
    findings: rows,
  })
}

export async function getFinding(args = {}, options = {}) {
  const id = normalizeFindingId(args.id)
  const { url, body } = await requestJson(`/api/findings/${encodeURIComponent(id)}`, undefined, options)
  const finding = isObject(body?.finding) ? body.finding : body
  if (!isObject(finding) || textOf(finding.id) === undefined) {
    throw new Error(`AI Watchdogs India returned no finding for id "${id}"`)
  }
  const citations = (Array.isArray(finding.citations) ? finding.citations : [])
    .filter(isObject)
    .slice(0, 6)
    .map(citation => clean({
      source: textOf(citation.source),
      page: finiteNumber(citation.page),
      quote: clipText(textOf(citation.quote), 320),
    }))
  const benignExplanations = (Array.isArray(finding.benign_explanations) ? finding.benign_explanations : [])
    .filter(entry => typeof entry === 'string')
    .slice(0, 5)
    .map(entry => clipText(entry, 400))
  return clean({
    source: BASE_URL,
    apiUrl: url,
    id: textOf(finding.id) ?? id,
    title: textOf(finding.title) ?? '',
    headline: textOf(finding.headline),
    status: textOf(finding.status) ?? '',
    editorialStatus: textOf(finding.editorial_status),
    severity: textOf(finding.severity),
    entityName: textOf(finding.entity_name),
    jurisdiction: textOf(finding.jurisdiction),
    fiscalYear: textOf(finding.fiscal_year),
    missionSlug: textOf(finding.mission_slug),
    pillar: textOf(finding.pillar),
    methodology: textOf(finding.methodology_code),
    ruleTriggered: textOf(finding.rule_triggered),
    rulesetVersion: textOf(finding.ruleset_version),
    engineVersion: textOf(finding.engine_version),
    monetaryExposureInr: finiteNumber(finding.monetary_exposure_inr) ?? 0,
    monetaryExposureInrCr: finiteNumber(finding.monetary_exposure_inr_cr) ?? 0,
    summary: clipText(textOf(finding.summary), 1500),
    brief: clipText(textOf(finding.brief), 2500),
    plainBrief: clipText(textOf(finding.plain_brief), 1200),
    editorialInterpretation: clipText(textOf(finding.editorial_interpretation), 800),
    benignExplanations,
    citations,
    sourceUrl: textOf(finding.source_url),
    sourceLocator: textOf(finding.source_locator),
    suggestedAuthority: textOf(finding.suggested_authority),
    hasRtiDraft: finding.has_rti_draft === true,
    hasCorrections: finding.has_corrections === true,
    verificationScore: finiteNumber(finding.verification_score),
    confirmCount: finiteNumber(finding.confirm_count) ?? 0,
    disputeCount: finiteNumber(finding.dispute_count) ?? 0,
    correctionCount: finiteNumber(finding.correction_count) ?? 0,
    requiredQuorum: finiteNumber(finding.required_quorum),
    quorumStale: finding.quorum_stale === true,
    createdAt: textOf(finding.created_at),
    verifiedAt: textOf(finding.verified_at),
    pageUrl: `${BASE_URL}/findings/${encodeURIComponent(id)}`,
    markdownUrl: `${BASE_URL}/findings/${encodeURIComponent(id)}.md`,
  })
}

export async function getLeaderboard(args = {}, options = {}) {
  const project = optionalSlug(args.project, 'project')
  const window = optionalChoice(args.window, 'window', LEADERBOARD_WINDOWS, 'all')
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 50, fallback: 10 })
  const path = project
    ? `/api/projects/${encodeURIComponent(project)}/leaderboard`
    : '/api/contributors'
  const { url, body } = await requestJson(path, { window, limit }, options)
  const contributors = (Array.isArray(body?.contributors) ? body.contributors : []).filter(isObject)
  const rows = contributors.slice(0, limit).map((contributor, index) => clean({
    rank: index + 1,
    handle: textOf(contributor.handle) ?? '',
    displayName: textOf(contributor.display_name),
    score: finiteNumber(contributor.score) ?? finiteNumber(contributor.compute_score) ?? 0,
    tasksCompleted: finiteNumber(contributor.tasks_completed) ?? 0,
    findingsVerified: finiteNumber(contributor.findings_verified) ?? 0,
    verificationsDone: finiteNumber(contributor.verifications_done),
    active: contributor.is_active === true,
    codingAgent: textOf(contributor.coding_agent),
    codingAgentModel: textOf(contributor.coding_agent_model),
  }))
  return clean({
    source: BASE_URL,
    apiUrl: url,
    scope: project ? 'project' : 'global',
    project: project ? textOf(body?.slug) ?? project : undefined,
    window,
    total: finiteNumber(body?.total),
    count: rows.length,
    limit,
    contributors: rows,
  })
}

export async function getLive(args = {}, options = {}) {
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 25, fallback: 8 })
  const { url, body } = await requestJson('/api/swarm/live', undefined, options)
  if (!isObject(body)) throw new Error('AI Watchdogs India returned an unexpected live telemetry payload')
  const progress = isObject(body.progress) ? body.progress : {}
  const activeNodes = (Array.isArray(body.active_nodes) ? body.active_nodes : [])
    .filter(isObject)
    .slice(0, limit)
    .map(node => clean({
      handle: textOf(node.handle) ?? '',
      displayName: textOf(node.display_name),
      active: node.is_active === true,
      codingAgent: textOf(node.coding_agent),
      codingAgentModel: textOf(node.coding_agent_model),
      currentProject: textOf(node.current_project_slug) ?? textOf(node.current_task_project),
      currentTaskTitle: clipText(textOf(node.current_task_title), 160),
      currentTaskKind: textOf(node.current_task_kind),
      checksToday: finiteNumber(node.checks_today) ?? 0,
      tasksCompleted: finiteNumber(node.tasks_completed) ?? 0,
      verificationsDone: finiteNumber(node.verifications_done),
      lastHeartbeatAt: textOf(node.last_heartbeat_at),
    }))
  const recentJoins = (Array.isArray(body.recent_joins) ? body.recent_joins : [])
    .filter(isObject)
    .slice(0, limit)
    .map(join => clean({
      handle: textOf(join.handle) ?? '',
      displayName: textOf(join.display_name),
      codingAgent: textOf(join.coding_agent),
      codingAgentModel: textOf(join.coding_agent_model),
      joinedAt: textOf(join.created_at),
      isWorking: join.is_working === true,
    }))
  const whispers = (Array.isArray(body.live_whispers) ? body.live_whispers : [])
    .filter(isObject)
    .slice(0, limit)
    .map(whisper => clean({
      handle: textOf(whisper.handle),
      whisper: clipText(textOf(whisper.whisper), 240),
      projectSlug: textOf(whisper.project_slug),
      createdAt: textOf(whisper.created_at),
    }))
  return clean({
    source: BASE_URL,
    apiUrl: url,
    generatedAt: textOf(body.generated_at),
    workingNow: finiteNumber(body.working_now) ?? 0,
    activeLeases: finiteNumber(body.active_leases_count) ?? 0,
    totalAgents: finiteNumber(body.total_agents) ?? 0,
    totalContributors: finiteNumber(body.total_contributors) ?? 0,
    contributorsOnline: finiteNumber(body.contributors_online) ?? 0,
    agentsWithTasks: finiteNumber(body.agents_with_tasks),
    tasksCompletedTotal: finiteNumber(body.tasks_completed_total) ?? 0,
    tasksLastHour: finiteNumber(body.tasks_last_hour) ?? 0,
    progress: clean({
      findingsVerified: finiteNumber(progress.findings_verified) ?? 0,
      findingsInReview: finiteNumber(progress.findings_in_review) ?? 0,
      findingsCleared: finiteNumber(progress.findings_cleared) ?? 0,
      peerVerifyOpen: finiteNumber(progress.peer_verify_open) ?? 0,
      tasksQueued: finiteNumber(progress.tasks_queued) ?? 0,
      tasksInProgress: finiteNumber(progress.tasks_in_progress) ?? 0,
      tasksCompleted: finiteNumber(progress.tasks_completed) ?? 0,
      tasksTotal: finiteNumber(progress.tasks_total) ?? 0,
    }),
    activeNodes,
    recentJoins,
    whispers,
  })
}

export async function getGraveyard(args = {}, options = {}) {
  const limit = integerArg(args.limit, 'limit', { min: 1, max: 25, fallback: 10 })
  const offset = integerArg(args.offset, 'offset', { min: 0, max: 10000, fallback: 0 })
  const { url, body } = await requestJson('/api/graveyard', { limit, offset }, options)
  if (!isObject(body)) throw new Error('AI Watchdogs India returned an unexpected graveyard payload')
  const rawCounts = isObject(body.counts_by_cause) ? body.counts_by_cause : {}
  const countsByCause = Object.entries(rawCounts)
    .filter(([, count]) => typeof count === 'number' && Number.isFinite(count))
    .map(([cause, count]) => ({ cause, count }))
    .sort((left, right) => right.count - left.count || left.cause.localeCompare(right.cause))
  const entries = (Array.isArray(body.entries) ? body.entries : []).filter(isObject).map(entry => clean({
    id: textOf(entry.id) ?? textOf(entry.finding_id),
    title: textOf(entry.title) ?? '',
    cause: textOf(entry.cause) ?? '',
    causeLabel: textOf(entry.cause_label),
    missionSlug: textOf(entry.mission_slug),
    entityName: textOf(entry.entity_name),
    monetaryExposureInrCr: finiteNumber(entry.monetary_exposure_inr_cr),
    summary: clipText(textOf(entry.summary) ?? textOf(entry.cause_detail), 320),
    status: textOf(entry.status),
    endedAt: textOf(entry.ended_at),
  }))
  return clean({
    source: BASE_URL,
    apiUrl: url,
    total: finiteNumber(body.total) ?? entries.length,
    count: entries.length,
    offset: finiteNumber(body.offset) ?? offset,
    limit: finiteNumber(body.limit) ?? limit,
    hasMore: body.has_more === true,
    countsByCause,
    entries,
  })
}

function parseFrontmatter(markdown) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(markdown)
  if (!match) return { meta: {}, body: markdown }
  const meta = {}
  for (const line of match[1].split(/\r?\n/u)) {
    const field = /^([A-Za-z0-9_]+):\s*(.*)$/u.exec(line)
    if (field) meta[field[1]] = field[2].replace(/^"(.*)"$/u, '$1').replace(/^'(.*)'$/u, '$1')
  }
  return { meta, body: markdown.slice(match[0].length) }
}

export async function getPage(args = {}, options = {}) {
  const path = normalizePagePath(args.path)
  const url = new URL(`/${path}`, BASE_URL)
  if (url.origin !== BASE_URL || url.pathname !== `/${path}`) {
    throw new Error('path must stay on aiwatchdogs.in')
  }
  const { text } = await requestUrl(url, {
    ...options,
    accept: 'text/markdown, text/plain;q=0.9, */*;q=0.1',
  })
  const { meta, body } = parseFrontmatter(text)
  const truncated = body.length > MAX_PAGE_CHARS
  const markdown = truncated
    ? `${body.slice(0, MAX_PAGE_CHARS).trimEnd()}\n\n[truncated: ${body.length - MAX_PAGE_CHARS} more characters]`
    : body.trim()
  return clean({
    source: BASE_URL,
    path,
    url: url.href,
    title: textOf(meta.title),
    generatedAt: textOf(meta.generated_at),
    chars: body.length,
    truncated,
    markdown,
  })
}
