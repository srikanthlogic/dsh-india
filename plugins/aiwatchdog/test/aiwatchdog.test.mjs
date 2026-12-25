import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BASE_URL,
  MAX_PAGE_CHARS,
  TIMEOUT_MS,
  getFinding,
  getGraveyard,
  getLeaderboard,
  getLive,
  getPage,
  getProject,
  listFindings,
  listProjectTasks,
  listProjects,
  normalizeFindingId,
  normalizePagePath,
  requireSlug,
} from '../lib/aiwatchdog.mjs'

function response(status, body) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}

function stubFetch(handler) {
  const calls = []
  const fetchImpl = async (url, init) => {
    const parsed = new URL(url)
    calls.push({ url: parsed, init })
    return handler(parsed, init)
  }
  return { calls, fetchImpl }
}

const MISSIONS = {
  total: 3,
  missions: [
    {
      slug: 'police-finances',
      project_code: 'P1',
      title: 'Audit police finances',
      description: 'Police budgets across states',
      pillar: 'budget',
      methodology_code: 'P1',
      status: 'active',
      completed_tasks: 100,
      total_tasks: 100,
      queued_tasks: 0,
      progress_pct: 100,
      verified_findings_count: 271,
      cleared_findings_count: 0,
      internal_extra: 'ignored',
    },
    {
      slug: 'deadly-highways',
      project_code: 'P19',
      title: 'Deadly highways',
      description: 'Highway blackspots',
      pillar: 'roads',
      methodology_code: 'P19',
      status: 'active',
      completed_tasks: 4,
      total_tasks: 10,
      queued_tasks: 3,
      progress_pct: 40,
      verified_findings_count: 2,
    },
    {
      slug: 'karnataka-health',
      project_code: 'P25',
      title: 'Karnataka health procurement',
      description: 'CAG audit paras',
      pillar: 'health',
      methodology_code: 'P25',
      status: 'active',
      completed_tasks: 5,
      total_tasks: 5,
      progress_pct: 100,
      verified_findings_count: 9,
    },
  ],
}

test('listProjects maps missions and sends one GET to the public API', async () => {
  const { calls, fetchImpl } = stubFetch(() => response(200, MISSIONS))
  const result = await listProjects({}, { fetchImpl })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url.href, `${BASE_URL}/api/missions`)
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.body, undefined)
  assert.equal(calls[0].init.headers.accept, 'application/json')
  assert.equal(calls[0].init.headers['user-agent'], 'dsh-india-aiwatchdog/0.1.0')
  assert.ok(calls[0].init.signal instanceof AbortSignal)

  assert.equal(result.source, BASE_URL)
  assert.equal(result.total, 3)
  assert.equal(result.count, 3)
  assert.equal(result.offset, 0)
  assert.equal(result.limit, 20)
  assert.equal(result.hasMore, false)
  assert.deepEqual(result.projects[0], {
    slug: 'police-finances',
    code: 'P1',
    title: 'Audit police finances',
    pillar: 'budget',
    methodology: 'P1',
    status: 'active',
    checksDone: 100,
    checksTotal: 100,
    queuedChecks: 0,
    progressPct: 100,
    verifiedFindings: 271,
  })
  assert.equal('internal_extra' in result.projects[0], false)
  assert.equal('description' in result.projects[0], false)
  assert.equal(result.projects[1].verifiedFindings, 2)
})

test('listProjects filters by search tokens and paginates locally', async () => {
  const { fetchImpl } = stubFetch(() => response(200, MISSIONS))

  const one = await listProjects({ search: 'police' }, { fetchImpl })
  assert.equal(one.total, 1)
  assert.deepEqual(one.projects.map(project => project.slug), ['police-finances'])

  const multi = await listProjects({ search: 'KARNATAKA cag' }, { fetchImpl })
  assert.deepEqual(multi.projects.map(project => project.slug), ['karnataka-health'])

  const page = await listProjects({ limit: 1, offset: 1 }, { fetchImpl })
  assert.equal(page.total, 3)
  assert.equal(page.count, 1)
  assert.equal(page.hasMore, true)
  assert.deepEqual(page.projects.map(project => project.slug), ['deadly-highways'])

  const last = await listProjects({ limit: 2, offset: 2 }, { fetchImpl })
  assert.equal(last.hasMore, false)
  assert.deepEqual(last.projects.map(project => project.slug), ['karnataka-health'])
})

test('listProjects rejects invalid arguments before any request', async () => {
  const { calls, fetchImpl } = stubFetch(() => response(200, MISSIONS))
  await assert.rejects(() => listProjects({ search: 'x' }, { fetchImpl }), /at least 2 characters/)
  await assert.rejects(() => listProjects({ limit: 0 }, { fetchImpl }), /between 1 and 50/)
  await assert.rejects(() => listProjects({ limit: 51 }, { fetchImpl }), /between 1 and 50/)
  await assert.rejects(() => listProjects({ limit: 2.5 }, { fetchImpl }), /must be an integer/)
  await assert.rejects(() => listProjects({ limit: '10' }, { fetchImpl }), /must be an integer/)
  await assert.rejects(() => listProjects({ offset: -1 }, { fetchImpl }), /between 0 and 10000/)
  assert.equal(calls.length, 0)
})

const PROJECT_DETAIL = {
  slug: 'police-finances',
  project_code: 'P1',
  title: "Audit the finances of India's police departments",
  description: 'We are auditing police budgets across India.',
  pillar: 'budget',
  methodology_code: 'P1',
  status: 'active',
  jurisdiction: 'All India',
  data_mode: 'live_public',
  financial_quantity_label: 'Budgeted & actual treasury expenditure',
  completed_tasks: 100,
  total_tasks: 100,
  queued_tasks: 0,
  claimed_tasks: 0,
  progress_pct: 100,
  tasks_total: 955,
  findings_total: 271,
  verified_findings_count: 271,
  cleared_findings_count: 0,
  peer_review_count: 0,
  monetary_audited_inr: 7018055924000,
  monetary_audited_inr_cr: 701805.59,
  project_sources: [
    { name: 'Union Budget', publisher: 'Ministry of Finance', url: 'https://www.indiabudget.gov.in/' },
    { name: 'MHA DG', official_publisher: 'MHA', retrieval_url: 'https://www.mha.gov.in/' },
  ],
  contributors_all: [
    {
      handle: 'varun2616',
      display_name: 'varun2616',
      score: 8165,
      coding_agent: 'Antigravity',
      coding_agent_model: 'Gemini 4 Hydrogen',
    },
    { handle: 'second', compute_score: 1000 },
  ],
  tasks: [{ id: 'ignored', title: 'ignored' }],
}

test('getProject maps one project, resolving the returned slug', async () => {
  const { calls, fetchImpl } = stubFetch(() => response(200, PROJECT_DETAIL))
  const result = await getProject({ slug: 'police-finances' }, { fetchImpl })

  assert.equal(calls[0].url.href, `${BASE_URL}/api/missions/police-finances`)
  assert.equal(result.slug, 'police-finances')
  assert.equal(result.title, PROJECT_DETAIL.title)
  assert.equal(result.description, PROJECT_DETAIL.description)
  assert.equal(result.jurisdiction, 'All India')
  assert.equal(result.dataMode, 'live_public')
  assert.equal(result.financialQuantityLabel, 'Budgeted & actual treasury expenditure')
  assert.deepEqual(result.checks, { done: 100, total: 100, queued: 0, claimed: 0, progressPct: 100 })
  assert.equal(result.taskQueueTotal, 955)
  assert.deepEqual(result.findings, { total: 271, verified: 271, cleared: 0, peerReview: 0 })
  assert.equal(result.monetaryAuditedInr, 7018055924000)
  assert.equal(result.monetaryAuditedInrCr, 701805.59)
  assert.deepEqual(result.sources, [
    { name: 'Union Budget', publisher: 'Ministry of Finance', url: 'https://www.indiabudget.gov.in/' },
    { name: 'MHA DG', publisher: 'MHA', url: 'https://www.mha.gov.in/' },
  ])
  assert.deepEqual(result.contributors, [
    {
      handle: 'varun2616',
      displayName: 'varun2616',
      score: 8165,
      codingAgent: 'Antigravity',
      codingAgentModel: 'Gemini 4 Hydrogen',
    },
    { handle: 'second', score: 1000 },
  ])
  assert.equal(result.pageUrl, `${BASE_URL}/projects/police-finances`)
  assert.equal(result.markdownUrl, `${BASE_URL}/projects/police-finances.md`)
  assert.equal('tasks' in result, false)
})

test('getProject handles wrapped responses and rejects bad slugs or missing projects', async () => {
  const { fetchImpl } = stubFetch(() => response(200, { mission: { ...PROJECT_DETAIL, slug: 'canonical-slug' } }))
  const result = await getProject({ slug: 'alias-slug' }, { fetchImpl })
  assert.equal(result.slug, 'canonical-slug')
  assert.equal(result.pageUrl, `${BASE_URL}/projects/canonical-slug`)

  const missing = stubFetch(() => response(200, { detail: 'nothing' }))
  await assert.rejects(() => getProject({ slug: 'police-finances' }, { fetchImpl: missing.fetchImpl }), /returned no project/)

  await assert.rejects(() => getProject({}, { fetchImpl }), /slug must be a string/)
  await assert.rejects(() => getProject({ slug: '../etc/passwd' }, { fetchImpl }), /project slug/)
  await assert.rejects(() => getProject({ slug: 'a/b' }, { fetchImpl }), /project slug/)
  assert.throws(() => requireSlug(''), /project slug/)
})

test('listProjectTasks forwards filters and maps the queue', async () => {
  const body = {
    slug: 'police-finances',
    total: 3,
    offset: 0,
    limit: 2,
    has_more: true,
    counts: { all: 955, open: 3, claimed: 2, completed: 950 },
    tasks: [
      {
        id: 'tsk-1',
        title: 'Read report',
        status: 'completed',
        task_type: 'r1',
        work_type: 'ai',
        role: 'AUDITOR',
        methodology_code: 'R1',
        claimed_by_handle: 'alice',
        progress_pct: 100,
        reading_verified: true,
        reading_verification_status: 'verified',
        attempt_count: 1,
        estimated_tokens: 5000,
        created_at: '2026-12-01T00:00:00Z',
        completed_at: '2026-12-02T00:00:00Z',
        internal_extra: 1,
      },
      {
        id: 'tsk-2',
        title: 'Peer check',
        status: 'claimed',
        task_type: 'peer_verify',
        progress_pct: 40,
        claimed_by: 'bob',
        reading_verified: false,
      },
    ],
  }
  const { calls, fetchImpl } = stubFetch(() => response(200, body))

  const defaults = await listProjectTasks({ slug: 'police-finances' }, { fetchImpl })
  assert.equal(calls[0].url.pathname, '/api/missions/police-finances/tasks')
  assert.equal(calls[0].url.searchParams.get('status'), 'all')
  assert.equal(calls[0].url.searchParams.get('kind'), 'all')
  assert.equal(calls[0].url.searchParams.get('q'), null)
  assert.equal(calls[0].url.searchParams.get('offset'), '0')
  assert.equal(calls[0].url.searchParams.get('limit'), '20')

  const filtered = await listProjectTasks(
    { slug: 'police-finances', status: 'completed', kind: 'check', search: 'metro', limit: 5, offset: 10 },
    { fetchImpl },
  )
  const query = calls[1].url.searchParams
  assert.equal(query.get('status'), 'completed')
  assert.equal(query.get('kind'), 'check')
  assert.equal(query.get('q'), 'metro')
  assert.equal(query.get('limit'), '5')
  assert.equal(query.get('offset'), '10')

  assert.equal(defaults.total, 3)
  assert.equal(defaults.count, 2)
  assert.equal(defaults.hasMore, true)
  assert.deepEqual(defaults.counts, { all: 955, open: 3, claimed: 2, completed: 950 })
  assert.deepEqual(defaults.tasks[0], {
    id: 'tsk-1',
    title: 'Read report',
    status: 'completed',
    taskType: 'r1',
    workType: 'ai',
    role: 'AUDITOR',
    methodology: 'R1',
    claimedBy: 'alice',
    progressPct: 100,
    verified: true,
    verificationStatus: 'verified',
    attempts: 1,
    estimatedTokens: 5000,
    createdAt: '2026-12-01T00:00:00Z',
    completedAt: '2026-12-02T00:00:00Z',
  })
  assert.equal(defaults.tasks[1].claimedBy, 'bob')
  assert.equal(defaults.tasks[1].verified, false)

  await assert.rejects(
    () => listProjectTasks({ slug: 'police-finances', status: 'queued' }, { fetchImpl }),
    /status must be one of/,
  )
  await assert.rejects(
    () => listProjectTasks({ slug: 'police-finances', kind: 'verify' }, { fetchImpl }),
    /kind must be one of/,
  )
  await assert.rejects(
    () => listProjectTasks({ slug: 'police-finances', search: 'x' }, { fetchImpl }),
    /at least 2 characters/,
  )
  await assert.rejects(
    () => listProjectTasks({ slug: 'police-finances', limit: 101 }, { fetchImpl }),
    /between 1 and 100/,
  )
})

const FINDINGS = {
  total: 5,
  offset: 2,
  limit: 2,
  has_more: true,
  findings: [
    {
      id: 'fnd-1',
      title: 'Duplicate billing',
      status: 'verified',
      editorial_status: 'none',
      mission_slug: 'one-road-two-bills',
      pillar: 'budget',
      methodology_code: 'P1',
      severity: 'high',
      entity_name: 'NHAI',
      jurisdiction: 'India',
      fiscal_year: 2025,
      monetary_exposure_inr: 120000000,
      monetary_exposure_inr_cr: 12,
      summary: 'Long summary',
      plain_brief: 'Short plain brief',
      brief: 'Brief text',
      has_rti_draft: true,
      verification_score: 0.9,
      confirm_count: 3,
      dispute_count: 1,
      created_at: '2026-12-20T00:00:00Z',
      internal_extra: 'ignored',
    },
    {
      id: 'fnd-2',
      title: 'Cleared check',
      status: 'cleared',
      monetary_exposure_inr: 0,
      has_rti_draft: false,
      summary: 'Cleared summary',
      confirm_count: 1,
      dispute_count: 0,
    },
  ],
}

test('listFindings forwards filters and maps compact rows', async () => {
  const { calls, fetchImpl } = stubFetch(() => response(200, FINDINGS))
  const result = await listFindings(
    {
      status: 'Verified',
      mission: 'one-road-two-bills',
      pillar: 'budget',
      methodology: 'P1',
      search: 'billing',
      sort: 'largest',
      limit: 2,
      offset: 2,
    },
    { fetchImpl },
  )
  const query = calls[0].url.searchParams
  assert.equal(calls[0].url.pathname, '/api/findings')
  assert.equal(query.get('status'), 'verified')
  assert.equal(query.get('mission'), 'one-road-two-bills')
  assert.equal(query.get('pillar'), 'budget')
  assert.equal(query.get('methodology'), 'p1')
  assert.equal(query.get('search'), 'billing')
  assert.equal(query.get('sort'), 'largest')
  assert.equal(query.get('limit'), '2')
  assert.equal(query.get('offset'), '2')

  assert.equal(result.total, 5)
  assert.equal(result.count, 2)
  assert.equal(result.offset, 2)
  assert.equal(result.hasMore, true)
  assert.deepEqual(result.findings[0], {
    id: 'fnd-1',
    title: 'Duplicate billing',
    status: 'verified',
    editorialStatus: 'none',
    missionSlug: 'one-road-two-bills',
    pillar: 'budget',
    methodology: 'P1',
    severity: 'high',
    entityName: 'NHAI',
    jurisdiction: 'India',
    fiscalYear: '2025',
    monetaryExposureInr: 120000000,
    monetaryExposureInrCr: 12,
    summary: 'Short plain brief',
    hasRtiDraft: true,
    verificationScore: 0.9,
    confirmCount: 3,
    disputeCount: 1,
    createdAt: '2026-12-20T00:00:00Z',
  })
  assert.equal(result.findings[1].summary, 'Cleared summary')
  assert.equal(result.findings[1].hasRtiDraft, false)
  assert.equal(result.findings[1].monetaryExposureInr, 0)

  const defaults = await listFindings({}, { fetchImpl })
  assert.equal(calls[1].url.searchParams.get('limit'), '10')
  assert.equal(calls[1].url.searchParams.get('offset'), '0')
  assert.equal(calls[1].url.searchParams.get('status'), null)
  assert.equal(calls[1].url.searchParams.get('search'), null)
  assert.equal(defaults.total, 5)

  await assert.rejects(() => listFindings({ status: 'pending' }, { fetchImpl }), /status must be one of/)
  await assert.rejects(() => listFindings({ sort: 'newest' }, { fetchImpl }), /sort must be one of/)
  await assert.rejects(() => listFindings({ mission: 'not a slug' }, { fetchImpl }), /mission must be a project slug/)
  await assert.rejects(() => listFindings({ search: 'a' }, { fetchImpl }), /at least 2 characters/)
  await assert.rejects(() => listFindings({ limit: 31 }, { fetchImpl }), /between 1 and 30/)
  await assert.rejects(() => listFindings({ offset: 50001 }, { fetchImpl }), /between 0 and 50000/)
})

const FINDING_DETAIL = {
  id: 'fnd-clr-05e732fa4dc6',
  title: 'Cleared audit: duplicate billing check',
  headline: 'Cleared audit',
  status: 'cleared',
  editorial_status: 'none',
  severity: 'low',
  entity_name: 'Ministry of Finance',
  jurisdiction: 'India',
  fiscal_year: '2025-26',
  mission_slug: 'one-road-two-bills',
  pillar: 'budget',
  methodology_code: 'P1',
  rule_triggered: 'cleared_within_threshold',
  ruleset_version: 'P1-2026.12-v1',
  engine_version: '3.1.0',
  monetary_exposure_inr: 0,
  monetary_exposure_inr_cr: 0,
  summary: 'A long summary',
  brief: 'A long brief',
  plain_brief: 'Plain brief',
  editorial_interpretation: 'Editor note',
  benign_explanations: ['Benign one', 42, 'Benign two', 'Benign three', 'Benign four', 'Benign five', 'Benign six'],
  citations: Array.from({ length: 7 }, (_, index) => ({
    source: 'https://example.gov/report.pdf',
    page: index + 1,
    quote: `quote ${index}`,
    reading_task_id: 'tsk-ignored',
  })),
  source_url: 'https://example.gov/report.pdf',
  source_locator: 'p. 4',
  suggested_authority: 'CAG',
  has_rti_draft: true,
  has_corrections: false,
  verification_score: 0.8,
  confirm_count: 3,
  dispute_count: 0,
  correction_count: 0,
  required_quorum: 3,
  quorum_stale: false,
  created_at: '2026-12-23T00:00:00Z',
  verified_at: '2026-12-24T00:00:00Z',
  provenance: { large: 'ignored' },
}

test('getFinding maps the full record, citations, benign explanations and lists', async () => {
  const { calls, fetchImpl } = stubFetch(() => response(200, FINDING_DETAIL))
  const result = await getFinding({ id: 'fnd-clr-05e732fa4dc6' }, { fetchImpl })

  assert.equal(calls[0].url.pathname, '/api/findings/fnd-clr-05e732fa4dc6')
  assert.equal(result.id, 'fnd-clr-05e732fa4dc6')
  assert.equal(result.title, FINDING_DETAIL.title)
  assert.equal(result.headline, 'Cleared audit')
  assert.equal(result.status, 'cleared')
  assert.equal(result.ruleTriggered, 'cleared_within_threshold')
  assert.equal(result.editorialInterpretation, 'Editor note')
  assert.equal(result.sourceUrl, 'https://example.gov/report.pdf')
  assert.equal(result.sourceLocator, 'p. 4')
  assert.equal(result.suggestedAuthority, 'CAG')
  assert.equal(result.hasRtiDraft, true)
  assert.equal(result.hasCorrections, false)
  assert.equal(result.requiredQuorum, 3)
  assert.equal(result.quorumStale, false)
  assert.equal(result.confirmCount, 3)
  assert.equal(result.correctionCount, 0)
  assert.equal(result.benignExplanations.length, 5)
  assert.deepEqual(result.benignExplanations.slice(0, 2), ['Benign one', 'Benign two'])
  assert.equal(result.citations.length, 6)
  assert.deepEqual(result.citations[0], {
    source: 'https://example.gov/report.pdf',
    page: 1,
    quote: 'quote 0',
  })
  assert.equal('reading_task_id' in result.citations[0], false)
  assert.equal(result.pageUrl, `${BASE_URL}/findings/fnd-clr-05e732fa4dc6`)
  assert.equal(result.markdownUrl, `${BASE_URL}/findings/fnd-clr-05e732fa4dc6.md`)
  assert.equal('provenance' in result, false)
})

test('getFinding accepts wrapped responses and rejects bad ids and missing findings', async () => {
  const wrapped = stubFetch(() => response(200, { finding: FINDING_DETAIL }))
  const result = await getFinding({ id: 'fnd-clr-05e732fa4dc6' }, { fetchImpl: wrapped.fetchImpl })
  assert.equal(result.id, 'fnd-clr-05e732fa4dc6')

  const missing = stubFetch(() => response(200, { detail: 'nope' }))
  await assert.rejects(
    () => getFinding({ id: 'fnd-clr-05e732fa4dc6' }, { fetchImpl: missing.fetchImpl }),
    /returned no finding/,
  )
  await assert.rejects(() => getFinding({}, { fetchImpl: wrapped.fetchImpl }), /id must be a string/)
  await assert.rejects(() => getFinding({ id: '../x' }, { fetchImpl: wrapped.fetchImpl }), /finding id/)
  assert.equal(normalizeFindingId('fnd-clr-05e732fa4dc6'), 'fnd-clr-05e732fa4dc6')

  const notFound = stubFetch(() => response(404, { detail: 'Finding not found' }))
  await assert.rejects(
    () => getFinding({ id: 'fnd-clr-05e732fa4dc6' }, { fetchImpl: notFound.fetchImpl }),
    /HTTP 404.*Finding not found/,
  )
})

test('getLeaderboard reads global and project rankings', async () => {
  const globalBody = {
    contributors: [
      {
        handle: 'varun2616',
        display_name: 'varun2616',
        score: 356870,
        compute_score: 356870,
        tasks_completed: 14071,
        findings_verified: 8701,
        verifications_done: 2839,
        is_active: false,
        coding_agent: 'Antigravity',
        coding_agent_model: 'Gemini 4 Hydrogen',
      },
      {
        handle: 'socialistico4',
        display_name: 'Socialist',
        compute_score: 10475,
        tasks_completed: 500,
        findings_verified: 8,
        is_active: true,
      },
    ],
    score_weights: {},
    total: 141,
    window: 'week',
  }
  const projectBody = {
    contributors: [
      {
        handle: 'alice',
        display_name: 'Alice',
        score: 1200,
        tasks_completed: 40,
        findings_verified: 3,
        is_active: false,
      },
    ],
    slug: 'police-finances',
    window: 'all',
  }
  const handler = url => {
    if (url.pathname === '/api/contributors') return response(200, globalBody)
    if (url.pathname === '/api/projects/police-finances/leaderboard') return response(200, projectBody)
    return response(404, { detail: 'not found' })
  }
  const { calls, fetchImpl } = stubFetch(handler)

  const global = await getLeaderboard({ window: 'week', limit: 2 }, { fetchImpl })
  assert.equal(calls[0].url.pathname, '/api/contributors')
  assert.equal(calls[0].url.searchParams.get('window'), 'week')
  assert.equal(calls[0].url.searchParams.get('limit'), '2')
  assert.equal(global.scope, 'global')
  assert.equal('project' in global, false)
  assert.equal(global.total, 141)
  assert.equal(global.count, 2)
  assert.deepEqual(global.contributors[0], {
    rank: 1,
    handle: 'varun2616',
    displayName: 'varun2616',
    score: 356870,
    tasksCompleted: 14071,
    findingsVerified: 8701,
    verificationsDone: 2839,
    active: false,
    codingAgent: 'Antigravity',
    codingAgentModel: 'Gemini 4 Hydrogen',
  })
  assert.equal(global.contributors[1].score, 10475)
  assert.equal(global.contributors[1].active, true)

  const project = await getLeaderboard({ project: 'police-finances', window: 'all', limit: 5 }, { fetchImpl })
  assert.equal(calls[1].url.pathname, '/api/projects/police-finances/leaderboard')
  assert.equal(project.scope, 'project')
  assert.equal(project.project, 'police-finances')
  assert.equal('total' in project, false)
  assert.equal(project.window, 'all')
  assert.deepEqual(project.contributors, [
    {
      rank: 1,
      handle: 'alice',
      displayName: 'Alice',
      score: 1200,
      tasksCompleted: 40,
      findingsVerified: 3,
      active: false,
    },
  ])

  const defaults = await getLeaderboard({}, { fetchImpl })
  assert.equal(calls[2].url.searchParams.get('window'), 'all')
  assert.equal(calls[2].url.searchParams.get('limit'), '10')
  assert.equal(defaults.count, 2)

  await assert.rejects(() => getLeaderboard({ window: 'year' }, { fetchImpl }), /window must be one of/)
  await assert.rejects(() => getLeaderboard({ project: '../x' }, { fetchImpl }), /project must be a project slug/)
  await assert.rejects(() => getLeaderboard({ limit: 51 }, { fetchImpl }), /between 1 and 50/)
})

test('getLive maps the swarm snapshot and bounds lists', async () => {
  const body = {
    active_leases_count: 2,
    working_now: 1,
    total_agents: 141,
    total_contributors: 141,
    contributors_online: 3,
    tasks_completed_total: 41639,
    tasks_last_hour: 7,
    generated_at: '2026-12-25T08:36:54Z',
    progress: {
      findings_verified: 20636,
      findings_in_review: 3159,
      findings_cleared: 1085,
      tasks_queued: 13252,
      tasks_in_progress: 4,
      tasks_completed: 41639,
      tasks_total: 54891,
    },
    active_nodes: [
      {
        handle: 'harshith66',
        display_name: 'Harshith',
        is_active: true,
        coding_agent: 'Claude Code',
        coding_agent_model: 'Claude Opus 5.6',
        current_project_slug: 'sansad-lok-sabha-questions',
        current_task_title: 'Read LS answer',
        current_task_kind: 'read',
        checks_today: 17,
        tasks_completed: 5,
        verifications_done: 2,
        last_heartbeat_at: '2026-12-25T08:30:00Z',
        internal_extra: true,
      },
      { handle: 'idle-agent', is_active: false, checks_today: 0 },
      { handle: 'third', is_active: true, checks_today: 1 },
    ],
    recent_joins: [
      {
        handle: 'new1',
        display_name: 'New One',
        coding_agent: 'Codex',
        coding_agent_model: 'GPT-5',
        created_at: '2026-12-25T07:00:00Z',
        is_working: false,
      },
      { handle: 'new2', is_working: true },
    ],
    live_whispers: [
      {
        handle: 'harshith66',
        whisper: 'Located the 2-page reply.',
        project_slug: 'sansad-lok-sabha-questions',
        created_at: '2026-12-25T06:26:18Z',
      },
      { handle: 'other', whisper: 'Checking page 4.', project_slug: 'police-finances', created_at: '2026-12-25T06:20:00Z' },
      { handle: 'third', whisper: 'Third whisper.', project_slug: null, created_at: '2026-12-25T06:10:00Z' },
    ],
  }
  const { calls, fetchImpl } = stubFetch(() => response(200, body))
  const result = await getLive({ limit: 2 }, { fetchImpl })

  assert.equal(calls[0].url.href, `${BASE_URL}/api/swarm/live`)
  assert.equal(result.generatedAt, '2026-12-25T08:36:54Z')
  assert.equal(result.workingNow, 1)
  assert.equal(result.activeLeases, 2)
  assert.equal(result.totalAgents, 141)
  assert.equal(result.totalContributors, 141)
  assert.equal(result.contributorsOnline, 3)
  assert.equal('agentsWithTasks' in result, false)
  assert.equal(result.tasksCompletedTotal, 41639)
  assert.equal(result.tasksLastHour, 7)
  assert.deepEqual(result.progress, {
    findingsVerified: 20636,
    findingsInReview: 3159,
    findingsCleared: 1085,
    peerVerifyOpen: 0,
    tasksQueued: 13252,
    tasksInProgress: 4,
    tasksCompleted: 41639,
    tasksTotal: 54891,
  })
  assert.equal(result.activeNodes.length, 2)
  assert.deepEqual(result.activeNodes[0], {
    handle: 'harshith66',
    displayName: 'Harshith',
    active: true,
    codingAgent: 'Claude Code',
    codingAgentModel: 'Claude Opus 5.6',
    currentProject: 'sansad-lok-sabha-questions',
    currentTaskTitle: 'Read LS answer',
    currentTaskKind: 'read',
    checksToday: 17,
    tasksCompleted: 5,
    verificationsDone: 2,
    lastHeartbeatAt: '2026-12-25T08:30:00Z',
  })
  assert.deepEqual(result.activeNodes[1], {
    handle: 'idle-agent',
    active: false,
    checksToday: 0,
    tasksCompleted: 0,
  })
  assert.equal(result.recentJoins.length, 2)
  assert.deepEqual(result.recentJoins[0], {
    handle: 'new1',
    displayName: 'New One',
    codingAgent: 'Codex',
    codingAgentModel: 'GPT-5',
    joinedAt: '2026-12-25T07:00:00Z',
    isWorking: false,
  })
  assert.equal(result.whispers.length, 2)
  assert.deepEqual(result.whispers[0], {
    handle: 'harshith66',
    whisper: 'Located the 2-page reply.',
    projectSlug: 'sansad-lok-sabha-questions',
    createdAt: '2026-12-25T06:26:18Z',
  })
  await assert.rejects(() => getLive({ limit: 26 }, { fetchImpl }), /between 1 and 25/)
})

test('getGraveyard maps sorted cause counts and entries', async () => {
  const body = {
    counts_by_cause: { peer_dispute: 5, editorial_retraction: 19, withdrawn_review: 25, odd: 'x' },
    entries: [
      {
        id: 'g-1',
        title: 'Chennai Metro gap',
        cause: 'peer_dispute',
        cause_label: 'Peer dispute',
        mission_slug: 'chennai-metro-phase-2-porur-connectivity',
        entity_name: 'CMRL',
        monetary_exposure_inr_cr: 123.4,
        summary: 'Cross-checking showed a multi-year gap.',
        status: 'retracted',
        ended_at: '2026-12-20T00:00:00Z',
        cause_detail: 'ignored detail',
        internal_extra: 1,
      },
      {
        finding_id: 'fnd-x',
        title: 'Editorial retraction',
        cause: 'editorial_retraction',
        cause_detail: 'Corrected after editorial review.',
      },
    ],
    total: 49,
    offset: 0,
    limit: 2,
    has_more: true,
    projects: [],
  }
  const { calls, fetchImpl } = stubFetch(() => response(200, body))
  const result = await getGraveyard({ limit: 2 }, { fetchImpl })

  assert.equal(calls[0].url.pathname, '/api/graveyard')
  assert.equal(calls[0].url.searchParams.get('limit'), '2')
  assert.equal(calls[0].url.searchParams.get('offset'), '0')
  assert.equal(result.total, 49)
  assert.equal(result.count, 2)
  assert.equal(result.hasMore, true)
  assert.deepEqual(result.countsByCause, [
    { cause: 'withdrawn_review', count: 25 },
    { cause: 'editorial_retraction', count: 19 },
    { cause: 'peer_dispute', count: 5 },
  ])
  assert.deepEqual(result.entries[0], {
    id: 'g-1',
    title: 'Chennai Metro gap',
    cause: 'peer_dispute',
    causeLabel: 'Peer dispute',
    missionSlug: 'chennai-metro-phase-2-porur-connectivity',
    entityName: 'CMRL',
    monetaryExposureInrCr: 123.4,
    summary: 'Cross-checking showed a multi-year gap.',
    status: 'retracted',
    endedAt: '2026-12-20T00:00:00Z',
  })
  assert.equal(result.entries[1].id, 'fnd-x')
  assert.equal(result.entries[1].summary, 'Corrected after editorial review.')
  assert.equal('causeDetail' in result.entries[1], false)

  await assert.rejects(() => getGraveyard({ limit: 26 }, { fetchImpl }), /between 1 and 25/)
  await assert.rejects(() => getGraveyard({ offset: 10001 }, { fetchImpl }), /between 0 and 10000/)
})

test('getPage parses frontmatter, strips it, and truncates long bodies', async () => {
  const markdown = [
    '---',
    'title: "Projects — AI Watchdogs India"',
    'generated_at: "2026-12-25T08:31:04Z"',
    '---',
    '# Active Civic-Audit Projects (54)',
    '',
    '| Code | Project |',
  ].join('\n')
  const { calls, fetchImpl } = stubFetch(() => response(200, markdown))
  const result = await getPage({ path: '/projects.md' }, { fetchImpl })

  assert.equal(calls[0].url.href, `${BASE_URL}/projects.md`)
  assert.match(calls[0].init.headers.accept, /text\/markdown/)
  assert.equal(result.path, 'projects.md')
  assert.equal(result.url, `${BASE_URL}/projects.md`)
  assert.equal(result.title, 'Projects — AI Watchdogs India')
  assert.equal(result.generatedAt, '2026-12-25T08:31:04Z')
  assert.equal(result.truncated, false)
  assert.equal(result.markdown, '# Active Civic-Audit Projects (54)\n\n| Code | Project |')
  assert.equal(result.chars, result.markdown.length)

  const longBody = 'x'.repeat(MAX_PAGE_CHARS + 10)
  const long = await getPage({ path: 'projects/police-finances.md' }, {
    fetchImpl: stubFetch(() => response(200, longBody)).fetchImpl,
  })
  assert.equal(long.truncated, true)
  assert.equal(long.chars, longBody.length)
  assert.match(long.markdown, /\[truncated: 10 more characters\]$/)
  assert.equal(long.markdown.length, MAX_PAGE_CHARS + '\n\n[truncated: 10 more characters]'.length)
})

test('normalizePagePath only accepts relative .md paths on aiwatchdogs.in', () => {
  assert.equal(normalizePagePath('projects.md'), 'projects.md')
  assert.equal(normalizePagePath('/projects.md'), 'projects.md')
  assert.equal(normalizePagePath('projects/police-finances.md'), 'projects/police-finances.md')
  assert.equal(normalizePagePath('a/varun2616.md'), 'a/varun2616.md')
  assert.equal(normalizePagePath('findings/fnd-clr-05e732fa4dc6.md'), 'findings/fnd-clr-05e732fa4dc6.md')

  for (const bad of [
    '',
    '   ',
    'projects',
    'projects.html',
    'https://evil.example/projects.md',
    '//evil.example/projects.md',
    '../secrets.md',
    'projects/../secrets.md',
    'projects//police.md',
    'projects\\police.md',
    'projects/police.md?x=1',
    'projects/police.md#top',
    'projects/a b.md',
    'projects/a\nb.md',
    `${'a'.repeat(200)}.md`,
  ]) {
    assert.throws(() => normalizePagePath(bad), undefined, JSON.stringify(bad))
  }
})

test('network, timeout, HTTP, and non-JSON failures produce actionable errors', async () => {
  const failing = stubFetch(() => {
    throw new TypeError('fetch failed')
  })
  await assert.rejects(
    () => listProjects({}, { fetchImpl: failing.fetchImpl }),
    /Could not reach AI Watchdogs India \(https:\/\/aiwatchdogs\.in\): fetch failed/,
  )

  const timeout = stubFetch(() => {
    const error = new Error('timed out')
    error.name = 'TimeoutError'
    throw error
  })
  await assert.rejects(
    () => listProjects({}, { fetchImpl: timeout.fetchImpl }),
    new RegExp(`did not respond within ${TIMEOUT_MS / 1000} seconds`),
  )

  const unavailable = stubFetch(() => response(503, { detail: '  Upstream\nmaintenance  ' }))
  await assert.rejects(
    () => getProject({ slug: 'police-finances' }, { fetchImpl: unavailable.fetchImpl }),
    /HTTP 503.*Upstream maintenance/,
  )

  const plain = stubFetch(() => response(502, 'bad gateway'))
  await assert.rejects(
    () => listProjects({}, { fetchImpl: plain.fetchImpl }),
    /\(HTTP 502\): bad gateway/,
  )

  const invalidJson = stubFetch(() => response(200, '<html>not json</html>'))
  await assert.rejects(
    () => listProjects({}, { fetchImpl: invalidJson.fetchImpl }),
    /non-JSON response/,
  )

  const invalidResponse = async () => null
  await assert.rejects(
    () => listProjects({}, { fetchImpl: invalidResponse }),
    /fetch returned an invalid response/,
  )

  await assert.rejects(
    () => listProjects({}, { fetchImpl: 'not a function' }),
    /fetch is unavailable/,
  )
})
