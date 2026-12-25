import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateJsonSchemaValue } from '@deepseek-ai/dsh-tools'
import { apply } from '../index.js'

function capture() {
  const registered = new Map()
  apply({ tools: { register(definition) { registered.set(definition.name, definition) } } })
  return registered
}

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) }
}

function textResponse(text, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}

async function withFetch(fetch, run) {
  const original = globalThis.fetch
  globalThis.fetch = fetch
  try {
    return await run()
  } finally {
    globalThis.fetch = original
  }
}

function toolFetch(handler) {
  const calls = []
  const fetch = async (url, init) => {
    const parsed = new URL(url)
    calls.push({ url: parsed, init })
    assert.equal(init.method, 'GET', 'tools may only issue GET requests')
    assert.equal(init.body, undefined, 'tools must not send a request body')
    assert.equal(init.headers['user-agent'], 'dsh-india-aiwatchdog/0.1.0')
    return handler(parsed, init)
  }
  return { calls, fetch }
}

function assertValid(tool, value) {
  const violations = validateJsonSchemaValue(tool.output.schema, value)
  assert.deepEqual(violations, [], `${tool.name}: ${violations.join('; ')}`)
}

function renderText(tool, args, value) {
  const blocks = tool.output.render(args, value)
  assert.ok(Array.isArray(blocks) && blocks.length > 0)
  assert.equal(blocks[0].type, 'text')
  assert.equal(typeof blocks[0].text, 'string')
  return blocks[0].text
}

const PROJECTS_BODY = {
  total: 1,
  missions: [
    {
      slug: 'police-finances',
      project_code: 'P1',
      title: 'Audit police finances',
      pillar: 'budget',
      methodology_code: 'P1',
      status: 'active',
      completed_tasks: 100,
      total_tasks: 100,
      queued_tasks: 0,
      progress_pct: 100,
      verified_findings_count: 271,
    },
  ],
}

const PROJECT_BODY = {
  slug: 'police-finances',
  project_code: 'P1',
  title: 'Audit police finances',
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
  ],
  contributors_all: [
    { handle: 'varun2616', display_name: 'varun2616', score: 8165, coding_agent: 'Antigravity', coding_agent_model: 'Gemini 4 Hydrogen' },
  ],
}

const TASKS_BODY = {
  slug: 'police-finances',
  total: 1,
  offset: 0,
  limit: 20,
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
    },
  ],
}

const FINDINGS_BODY = {
  total: 1,
  offset: 0,
  limit: 10,
  has_more: false,
  findings: [
    {
      id: 'fnd-1',
      title: 'Duplicate billing',
      status: 'verified',
      mission_slug: 'one-road-two-bills',
      pillar: 'budget',
      methodology_code: 'P1',
      severity: 'high',
      monetary_exposure_inr: 120000000,
      monetary_exposure_inr_cr: 12,
      plain_brief: 'Billed twice',
      has_rti_draft: true,
      confirm_count: 3,
      dispute_count: 1,
      verification_score: 0.9,
      created_at: '2026-12-20T00:00:00Z',
    },
  ],
}

const FINDING_BODY = {
  id: 'fnd-clr-05e732fa4dc6',
  title: 'Cleared audit: duplicate billing check',
  headline: 'Cleared audit',
  status: 'cleared',
  severity: 'low',
  entity_name: 'Ministry of Finance',
  jurisdiction: 'India',
  fiscal_year: '2025-26',
  mission_slug: 'one-road-two-bills',
  pillar: 'budget',
  methodology_code: 'P1',
  rule_triggered: 'cleared_within_threshold',
  monetary_exposure_inr: 0,
  monetary_exposure_inr_cr: 0,
  summary: 'A long summary',
  brief: 'A long brief',
  plain_brief: 'Plain brief',
  editorial_interpretation: 'Editor note',
  benign_explanations: ['Benign one', 'Benign two'],
  citations: [{ source: 'https://example.gov/report.pdf', page: 4, quote: 'Metro report quote' }],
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
}

const LEADERBOARD_PROJECT_BODY = {
  contributors: [
    {
      handle: 'alice',
      display_name: 'Alice',
      score: 1200,
      compute_score: 1200,
      tasks_completed: 40,
      findings_verified: 3,
      is_active: false,
      coding_agent: 'Claude Code',
      coding_agent_model: 'Claude Opus 5.6',
    },
  ],
  slug: 'police-finances',
  window: 'week',
}

const LIVE_BODY = {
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
      checks_today: 17,
      tasks_completed: 5,
    },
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
  ],
  live_whispers: [
    {
      handle: 'harshith66',
      whisper: 'Located the 2-page reply.',
      project_slug: 'sansad-lok-sabha-questions',
      created_at: '2026-12-25T06:26:18Z',
    },
  ],
}

const GRAVEYARD_BODY = {
  counts_by_cause: { peer_dispute: 5, withdrawn_review: 25 },
  entries: [
    {
      id: 'g-1',
      title: 'Chennai Metro gap',
      cause: 'peer_dispute',
      cause_label: 'Peer dispute',
      mission_slug: 'chennai-metro-phase-2-porur-connectivity',
      entity_name: 'CMRL',
      monetary_exposure_inr_cr: 123.4,
      summary: 'Cross-checking showed a gap.',
      status: 'retracted',
      ended_at: '2026-12-20T00:00:00Z',
    },
  ],
  total: 30,
  offset: 0,
  limit: 10,
  has_more: true,
}

const PAGE_TEXT = [
  '---',
  'title: "Projects — AI Watchdogs India"',
  'generated_at: "2026-12-25T08:31:04Z"',
  '---',
  '# Active Civic-Audit Projects (54)',
  '',
  '| Code | Project |',
].join('\n')

test('registers nine read-only AI Watchdogs India tools', () => {
  const registered = capture()
  assert.deepEqual([...registered.keys()], [
    'india_aiwatchdog_projects',
    'india_aiwatchdog_project',
    'india_aiwatchdog_project_tasks',
    'india_aiwatchdog_findings',
    'india_aiwatchdog_finding',
    'india_aiwatchdog_leaderboard',
    'india_aiwatchdog_live',
    'india_aiwatchdog_graveyard',
    'india_aiwatchdog_page',
  ])
  const minimalArgs = {
    india_aiwatchdog_project: { slug: 'police-finances' },
    india_aiwatchdog_project_tasks: { slug: 'police-finances' },
    india_aiwatchdog_finding: { id: 'fnd-clr-05e732fa4dc6' },
    india_aiwatchdog_page: { path: 'projects.md' },
  }
  for (const tool of registered.values()) {
    assert.match(tool.description, /Read-only/, `${tool.name} must state it is read-only`)
    assert.match(tool.description, /no credentials/, `${tool.name} must state it needs no credentials`)
    assert.equal(tool.parameters.type, 'object')
    assert.notEqual(tool.parameters.additionalProperties, false)
    const view = tool.presentCall(minimalArgs[tool.name] ?? {})
    assert.equal(view.card, 'generic')
    assert.equal(view.kind, 'other')
  }
  assert.equal(registered.get('india_aiwatchdog_project').presentCall({}), undefined)
  assert.deepEqual(registered.get('india_aiwatchdog_projects').parameters.required, undefined)
  assert.deepEqual(registered.get('india_aiwatchdog_project').parameters.required, ['slug'])
  assert.deepEqual(registered.get('india_aiwatchdog_finding').parameters.required, ['id'])
  assert.deepEqual(registered.get('india_aiwatchdog_page').parameters.required, ['path'])
  assert.equal(registered.get('india_aiwatchdog_page').parameters.properties.path.type, 'string')
  assert.deepEqual(registered.get('india_aiwatchdog_findings').parameters.properties.status.enum, [
    'verified', 'in_review', 'cleared', 'disputed', 'retracted',
  ])
})

test('india_aiwatchdog_projects returns rendered projects and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_projects')
  const { fetch } = toolFetch(() => jsonResponse(PROJECTS_BODY))
  const value = await withFetch(fetch, () => tool.execute({ search: 'police', limit: 5 }))
  assertValid(tool, value)
  assert.equal(value.count, 1)
  assert.equal(value.projects[0].slug, 'police-finances')
  const text = renderText(tool, { search: 'police' }, value)
  assert.match(text, /matching "police": 1 total, showing 1 from offset 0/)
  assert.match(text, /P1 · police-finances: Audit police finances — checks 100\/100 \(100%\), 271 verified findings/)
  assert.match(text, /Source: https:\/\/aiwatchdogs\.in/)

  await assert.rejects(() => tool.execute({ limit: 'many' }), /limit/)
  await assert.rejects(() => tool.execute({ search: 'x' }), /at least 2 characters/)
  await assert.rejects(() => tool.execute({ limit: 0 }), /between 1 and 50/)
})

test('india_aiwatchdog_project renders detail and rejects bad slugs', async () => {
  const tool = capture().get('india_aiwatchdog_project')
  const { calls, fetch } = toolFetch(() => jsonResponse(PROJECT_BODY))
  const value = await withFetch(fetch, () => tool.execute({ slug: 'police-finances' }))
  assertValid(tool, value)
  assert.equal(calls[0].url.pathname, '/api/missions/police-finances')
  const text = renderText(tool, { slug: 'police-finances' }, value)
  assert.match(text, /Audit police finances \(P1\) — police-finances/)
  assert.match(text, /Checks: 100\/100 complete \(100%\); queued 0, claimed 0; task queue 955/)
  assert.match(text, /Findings: 271 total, 271 verified, 0 in peer review, 0 cleared/)
  assert.match(text, /Official sources:\n- Union Budget \(Ministry of Finance\): https:\/\/www\.indiabudget\.gov\.in\//)
  assert.match(text, /Contributors: @varun2616 \(8165\)/)
  assert.match(text, /Markdown: https:\/\/aiwatchdogs\.in\/projects\/police-finances\.md/)

  await assert.rejects(() => tool.execute({}), /slug/)
  await assert.rejects(() => tool.execute({ slug: '../x' }), /project slug/)
  await assert.rejects(() => tool.execute({ slug: 42 }), /slug|string/)
})

test('india_aiwatchdog_project_tasks forwards filters and renders task rows', async () => {
  const tool = capture().get('india_aiwatchdog_project_tasks')
  const { calls, fetch } = toolFetch(() => jsonResponse(TASKS_BODY))
  const args = { slug: 'police-finances', status: 'completed', kind: 'check', search: 'metro', limit: 5, offset: 10 }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  const query = calls[0].url.searchParams
  assert.equal(query.get('status'), 'completed')
  assert.equal(query.get('kind'), 'check')
  assert.equal(query.get('q'), 'metro')
  assert.equal(query.get('limit'), '5')
  assert.equal(query.get('offset'), '10')
  const text = renderText(tool, args, value)
  assert.match(text, /Tasks for police-finances: 1 matching \(queue 955 total, 3 open, 2 claimed, 950 completed\), showing 1 from offset 0\./)
  assert.match(text, /- \[tsk-1\] completed · Read report \(AUDITOR, r1, claimed by @alice, reading verified, 100%\)/)
  assert.match(text, /More tasks available: pass offset 1\./)

  await assert.rejects(() => tool.execute({ slug: 'police-finances', status: 'queued' }), /status/)
  await assert.rejects(() => tool.execute({ slug: 'police-finances', kind: 'verify' }), /kind/)
  await assert.rejects(() => tool.execute({ slug: 'police-finances', limit: 101 }), /between 1 and 100/)
})

test('india_aiwatchdog_findings renders compact findings and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_findings')
  const { fetch } = toolFetch(() => jsonResponse(FINDINGS_BODY))
  const args = { status: 'verified', mission: 'one-road-two-bills', search: 'billing' }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  const text = renderText(tool, args, value)
  assert.match(text, /AI Watchdogs India findings: 1 matching, showing 1 from offset 0\./)
  assert.match(text, /- \[fnd-1\] Duplicate billing — verified · high · one-road-two-bills · ₹12,00,00,000 · RTI draft/)
  assert.match(text, /Billed twice/)
  assert.match(text, /Audit leads, not accusations/)

  await assert.rejects(() => tool.execute({ status: 'pending' }), /status/)
  await assert.rejects(() => tool.execute({ limit: 31 }), /between 1 and 30/)
  await assert.rejects(() => tool.execute({ mission: 'bad slug' }), /mission|project slug/)
  await assert.rejects(() => tool.execute({ search: 'a' }), /at least 2 characters/)
})

test('india_aiwatchdog_finding renders full detail and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_finding')
  const { fetch } = toolFetch(() => jsonResponse(FINDING_BODY))
  const args = { id: 'fnd-clr-05e732fa4dc6' }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  const text = renderText(tool, args, value)
  assert.match(text, /\[fnd-clr-05e732fa4dc6\] Cleared audit: duplicate billing check/)
  assert.match(text, /Summary: A long summary/)
  assert.match(text, /Editorial note: Editor note/)
  assert.match(text, /Benign explanations:\n- Benign one\n- Benign two/)
  assert.match(text, /Citations:\n- https:\/\/example\.gov\/report\.pdf — p\. 4 — "Metro report quote"/)
  assert.match(text, /Source document: https:\/\/example\.gov\/report\.pdf \(locator p\. 4\)/)
  assert.match(text, /RTI draft yes/)
  assert.match(text, /Audit lead, not an accusation/)

  await assert.rejects(() => tool.execute({}), /id/)
  await assert.rejects(() => tool.execute({ id: '../x' }), /finding id/)
})

test('india_aiwatchdog_leaderboard renders project rankings and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_leaderboard')
  const { calls, fetch } = toolFetch(() => jsonResponse(LEADERBOARD_PROJECT_BODY))
  const args = { project: 'police-finances', window: 'week', limit: 2 }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  assert.equal(calls[0].url.pathname, '/api/projects/police-finances/leaderboard')
  const text = renderText(tool, args, value)
  assert.match(text, /AI Watchdogs India leaderboard \(project police-finances, window week\):/)
  assert.match(text, /#1 @alice \(Alice\) — score 1200, 40 tasks, 3 findings verified · Claude Code \/ Claude Opus 5\.6/)

  await assert.rejects(() => tool.execute({ window: 'year' }), /window/)
  await assert.rejects(() => tool.execute({ limit: 51 }), /between 1 and 50/)
  await assert.rejects(() => tool.execute({ project: 'a/b' }), /project slug/)
})

test('india_aiwatchdog_leaderboard uses the global endpoint without a project', async () => {
  const tool = capture().get('india_aiwatchdog_leaderboard')
  const { calls, fetch } = toolFetch(() => jsonResponse({
    contributors: [{ handle: 'varun2616', display_name: 'varun2616', score: 356870, tasks_completed: 14071, findings_verified: 8701, is_active: true }],
    total: 141,
    window: 'all',
  }))
  const value = await withFetch(fetch, () => tool.execute({ window: 'all', limit: 3 }))
  assertValid(tool, value)
  assert.equal(calls[0].url.pathname, '/api/contributors')
  const text = renderText(tool, { window: 'all' }, value)
  assert.match(text, /leaderboard \(global, window all, 141 contributors\)/)
  assert.match(text, /#1 @varun2616 — score 356870, 14071 tasks, 8701 findings verified \(active\)/)
})

test('india_aiwatchdog_live renders telemetry lists and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_live')
  const { fetch } = toolFetch(() => jsonResponse(LIVE_BODY))
  const args = { limit: 2 }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  const text = renderText(tool, args, value)
  assert.match(text, /AI Watchdogs India live swarm \(2026-12-25T08:36:54Z\): working now 1, active leases 2; 141 agents \/ 141 contributors, 3 online\./)
  assert.match(text, /Tasks: 41639 completed all-time, 7 in the last hour\./)
  assert.match(text, /Active nodes:\n- @harshith66 \(Harshith\) — Claude Code \/ Claude Opus 5\.6; 17 checks today, 5 tasks; project sansad-lok-sabha-questions: Read LS answer/)
  assert.match(text, /Recent whispers:\n- 2026-12-25T06:26:18Z @harshith66 \(sansad-lok-sabha-questions\): Located the 2-page reply\./)
  assert.match(text, /Recent joins: @new1/)

  await assert.rejects(() => tool.execute({ limit: 26 }), /between 1 and 25/)
  await assert.rejects(() => tool.execute({ limit: 0 }), /between 1 and 25/)
})

test('india_aiwatchdog_graveyard renders the retraction ledger and validates output', async () => {
  const tool = capture().get('india_aiwatchdog_graveyard')
  const { fetch } = toolFetch(() => jsonResponse(GRAVEYARD_BODY))
  const args = { limit: 2 }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  const text = renderText(tool, args, value)
  assert.match(text, /retraction ledger: 30 entries \(withdrawn_review 25, peer_dispute 5\); showing 1 from offset 0\./)
  assert.match(text, /- \[g-1\] Chennai Metro gap — peer_dispute · chennai-metro-phase-2-porur-connectivity · CMRL · ₹123\.4 crore · 2026-12-20T00:00:00Z/)
  assert.match(text, /Cross-checking showed a gap\./)
  assert.match(text, /More entries available: pass offset 1\./)

  await assert.rejects(() => tool.execute({ limit: 26 }), /between 1 and 25/)
})

test('india_aiwatchdog_page fetches and renders Markdown and rejects unsafe paths', async () => {
  const tool = capture().get('india_aiwatchdog_page')
  const { calls, fetch } = toolFetch(() => textResponse(PAGE_TEXT))
  const args = { path: 'projects.md' }
  const value = await withFetch(fetch, () => tool.execute(args))
  assertValid(tool, value)
  assert.equal(calls[0].url.href, 'https://aiwatchdogs.in/projects.md')
  const text = renderText(tool, args, value)
  assert.match(text, /^Projects — AI Watchdogs India\n/)
  assert.match(text, /generated 2026-12-25T08:31:04Z · \d+ chars\nhttps:\/\/aiwatchdogs\.in\/projects\.md\n\n# Active Civic-Audit Projects \(54\)/)

  await assert.rejects(() => tool.execute({}), /path/)
  await assert.rejects(() => tool.execute({ path: '../secrets.md' }), /relative\.md path|relative .*Markdown path|path must be/)
  await assert.rejects(() => tool.execute({ path: 'https://evil.example/x.md' }), /path must be/)
  await assert.rejects(() => tool.execute({ path: 'projects.html' }), /path must be/)
})
