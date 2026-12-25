/**
 * dsh-india-aiwatchdog: read-only tools over the public API and Markdown pages of
 * AI Watchdogs India (https://aiwatchdogs.in), an open civic-audit project.
 *
 * Unofficial and not affiliated with AI Watchdogs India. Requests are GET only,
 * carry no credentials, and write nothing.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import {
  BASE_URL,
  FINDING_SORTS,
  FINDING_STATUS_GROUPS,
  LEADERBOARD_WINDOWS,
  TASK_KINDS,
  TASK_STATUSES,
  getFinding,
  getGraveyard,
  getLeaderboard,
  getLive,
  getPage,
  getProject,
  listFindings,
  listProjectTasks,
  listProjects,
} from './lib/aiwatchdog.mjs'

export const name = 'dsh-india-aiwatchdog'
export const inject = ['tools']

const INR_FORMAT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

function pct(value) {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10) / 10 : 0
  return `${number}%`
}

function inr(value) {
  return `₹${INR_FORMAT.format(typeof value === 'number' && Number.isFinite(value) ? value : 0)}`
}

// ---------------------------------------------------------------------------
// Output schemas (mirror the mapped values from lib/aiwatchdog.mjs)
// ---------------------------------------------------------------------------

const PROJECT_ROW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    slug: { type: 'string', required: true },
    code: { type: 'string' },
    title: { type: 'string', required: true },
    pillar: { type: 'string' },
    methodology: { type: 'string' },
    status: { type: 'string' },
    checksDone: { type: 'number', required: true },
    checksTotal: { type: 'number', required: true },
    queuedChecks: { type: 'number' },
    progressPct: { type: 'number', required: true },
    verifiedFindings: { type: 'number', required: true },
  },
}

const PROJECTS_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    total: { type: 'number', required: true },
    count: { type: 'number', required: true },
    offset: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    hasMore: { type: 'boolean', required: true },
    projects: { type: 'array', required: true, items: PROJECT_ROW_SCHEMA },
  },
}

const PROJECT_DETAIL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    slug: { type: 'string', required: true },
    code: { type: 'string' },
    title: { type: 'string', required: true },
    description: { type: 'string' },
    pillar: { type: 'string' },
    methodology: { type: 'string' },
    status: { type: 'string' },
    jurisdiction: { type: 'string' },
    dataMode: { type: 'string' },
    financialQuantityLabel: { type: 'string' },
    checks: {
      type: 'object',
      additionalProperties: false,
      required: true,
      properties: {
        done: { type: 'number', required: true },
        total: { type: 'number', required: true },
        queued: { type: 'number', required: true },
        claimed: { type: 'number', required: true },
        progressPct: { type: 'number', required: true },
      },
    },
    taskQueueTotal: { type: 'number' },
    findings: {
      type: 'object',
      additionalProperties: false,
      required: true,
      properties: {
        total: { type: 'number', required: true },
        verified: { type: 'number', required: true },
        cleared: { type: 'number', required: true },
        peerReview: { type: 'number', required: true },
      },
    },
    monetaryAuditedInr: { type: 'number', required: true },
    monetaryAuditedInrCr: { type: 'number', required: true },
    sources: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string', required: true },
          publisher: { type: 'string' },
          url: { type: 'string' },
        },
      },
    },
    contributors: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          handle: { type: 'string', required: true },
          displayName: { type: 'string' },
          score: { type: 'number', required: true },
          codingAgent: { type: 'string' },
          codingAgentModel: { type: 'string' },
        },
      },
    },
    pageUrl: { type: 'string', required: true },
    markdownUrl: { type: 'string', required: true },
  },
}

const TASK_ROW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string', required: true },
    title: { type: 'string', required: true },
    status: { type: 'string', required: true },
    taskType: { type: 'string' },
    workType: { type: 'string' },
    role: { type: 'string' },
    methodology: { type: 'string' },
    claimedBy: { type: 'string' },
    progressPct: { type: 'number', required: true },
    verified: { type: 'boolean' },
    verificationStatus: { type: 'string' },
    attempts: { type: 'number' },
    estimatedTokens: { type: 'number' },
    createdAt: { type: 'string' },
    completedAt: { type: 'string' },
  },
}

const TASKS_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    slug: { type: 'string', required: true },
    total: { type: 'number', required: true },
    count: { type: 'number', required: true },
    offset: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    hasMore: { type: 'boolean', required: true },
    counts: {
      type: 'object',
      additionalProperties: false,
      required: true,
      properties: {
        all: { type: 'number', required: true },
        open: { type: 'number', required: true },
        claimed: { type: 'number', required: true },
        completed: { type: 'number', required: true },
      },
    },
    tasks: { type: 'array', required: true, items: TASK_ROW_SCHEMA },
  },
}

const FINDING_ROW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string', required: true },
    title: { type: 'string', required: true },
    status: { type: 'string', required: true },
    editorialStatus: { type: 'string' },
    missionSlug: { type: 'string' },
    pillar: { type: 'string' },
    methodology: { type: 'string' },
    severity: { type: 'string' },
    entityName: { type: 'string' },
    jurisdiction: { type: 'string' },
    fiscalYear: { type: 'string' },
    monetaryExposureInr: { type: 'number', required: true },
    monetaryExposureInrCr: { type: 'number', required: true },
    summary: { type: 'string' },
    hasRtiDraft: { type: 'boolean', required: true },
    verificationScore: { type: 'number' },
    confirmCount: { type: 'number', required: true },
    disputeCount: { type: 'number', required: true },
    createdAt: { type: 'string' },
  },
}

const FINDINGS_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    total: { type: 'number', required: true },
    count: { type: 'number', required: true },
    offset: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    hasMore: { type: 'boolean', required: true },
    findings: { type: 'array', required: true, items: FINDING_ROW_SCHEMA },
  },
}

const CITATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string' },
    page: { type: 'number' },
    quote: { type: 'string' },
  },
}

const FINDING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    id: { type: 'string', required: true },
    title: { type: 'string', required: true },
    headline: { type: 'string' },
    status: { type: 'string', required: true },
    editorialStatus: { type: 'string' },
    severity: { type: 'string' },
    entityName: { type: 'string' },
    jurisdiction: { type: 'string' },
    fiscalYear: { type: 'string' },
    missionSlug: { type: 'string' },
    pillar: { type: 'string' },
    methodology: { type: 'string' },
    ruleTriggered: { type: 'string' },
    rulesetVersion: { type: 'string' },
    engineVersion: { type: 'string' },
    monetaryExposureInr: { type: 'number', required: true },
    monetaryExposureInrCr: { type: 'number', required: true },
    summary: { type: 'string' },
    brief: { type: 'string' },
    plainBrief: { type: 'string' },
    editorialInterpretation: { type: 'string' },
    benignExplanations: {
      type: 'array',
      required: true,
      items: { type: 'string' },
    },
    citations: {
      type: 'array',
      required: true,
      items: CITATION_SCHEMA,
    },
    sourceUrl: { type: 'string' },
    sourceLocator: { type: 'string' },
    suggestedAuthority: { type: 'string' },
    hasRtiDraft: { type: 'boolean', required: true },
    hasCorrections: { type: 'boolean', required: true },
    verificationScore: { type: 'number' },
    confirmCount: { type: 'number', required: true },
    disputeCount: { type: 'number', required: true },
    correctionCount: { type: 'number', required: true },
    requiredQuorum: { type: 'number' },
    quorumStale: { type: 'boolean', required: true },
    createdAt: { type: 'string' },
    verifiedAt: { type: 'string' },
    pageUrl: { type: 'string', required: true },
    markdownUrl: { type: 'string', required: true },
  },
}

const LEADERBOARD_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    scope: { type: 'string', required: true, enum: ['global', 'project'] },
    project: { type: 'string' },
    window: { type: 'string', required: true, enum: [...LEADERBOARD_WINDOWS] },
    total: { type: 'number' },
    count: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    contributors: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          rank: { type: 'number', required: true },
          handle: { type: 'string', required: true },
          displayName: { type: 'string' },
          score: { type: 'number', required: true },
          tasksCompleted: { type: 'number', required: true },
          findingsVerified: { type: 'number', required: true },
          verificationsDone: { type: 'number' },
          active: { type: 'boolean', required: true },
          codingAgent: { type: 'string' },
          codingAgentModel: { type: 'string' },
        },
      },
    },
  },
}

const LIVE_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    generatedAt: { type: 'string' },
    workingNow: { type: 'number', required: true },
    activeLeases: { type: 'number', required: true },
    totalAgents: { type: 'number', required: true },
    totalContributors: { type: 'number', required: true },
    contributorsOnline: { type: 'number', required: true },
    agentsWithTasks: { type: 'number' },
    tasksCompletedTotal: { type: 'number', required: true },
    tasksLastHour: { type: 'number', required: true },
    progress: {
      type: 'object',
      additionalProperties: false,
      required: true,
      properties: {
        findingsVerified: { type: 'number', required: true },
        findingsInReview: { type: 'number', required: true },
        findingsCleared: { type: 'number', required: true },
        peerVerifyOpen: { type: 'number', required: true },
        tasksQueued: { type: 'number', required: true },
        tasksInProgress: { type: 'number', required: true },
        tasksCompleted: { type: 'number', required: true },
        tasksTotal: { type: 'number', required: true },
      },
    },
    activeNodes: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          handle: { type: 'string', required: true },
          displayName: { type: 'string' },
          active: { type: 'boolean', required: true },
          codingAgent: { type: 'string' },
          codingAgentModel: { type: 'string' },
          currentProject: { type: 'string' },
          currentTaskTitle: { type: 'string' },
          currentTaskKind: { type: 'string' },
          checksToday: { type: 'number', required: true },
          tasksCompleted: { type: 'number', required: true },
          verificationsDone: { type: 'number' },
          lastHeartbeatAt: { type: 'string' },
        },
      },
    },
    recentJoins: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          handle: { type: 'string', required: true },
          displayName: { type: 'string' },
          codingAgent: { type: 'string' },
          codingAgentModel: { type: 'string' },
          joinedAt: { type: 'string' },
          isWorking: { type: 'boolean', required: true },
        },
      },
    },
    whispers: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          handle: { type: 'string' },
          whisper: { type: 'string' },
          projectSlug: { type: 'string' },
          createdAt: { type: 'string' },
        },
      },
    },
  },
}

const GRAVEYARD_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    apiUrl: { type: 'string', required: true },
    total: { type: 'number', required: true },
    count: { type: 'number', required: true },
    offset: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    hasMore: { type: 'boolean', required: true },
    countsByCause: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          cause: { type: 'string', required: true },
          count: { type: 'number', required: true },
        },
      },
    },
    entries: {
      type: 'array',
      required: true,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          title: { type: 'string', required: true },
          cause: { type: 'string', required: true },
          causeLabel: { type: 'string' },
          missionSlug: { type: 'string' },
          entityName: { type: 'string' },
          monetaryExposureInrCr: { type: 'number' },
          summary: { type: 'string' },
          status: { type: 'string' },
          endedAt: { type: 'string' },
        },
      },
    },
  },
}

const PAGE_RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    source: { type: 'string', required: true },
    path: { type: 'string', required: true },
    url: { type: 'string', required: true },
    title: { type: 'string' },
    generatedAt: { type: 'string' },
    chars: { type: 'number', required: true },
    truncated: { type: 'boolean', required: true },
    markdown: { type: 'string', required: true },
  },
}

// ---------------------------------------------------------------------------
// Renderers: concise text for the model and for display
// ---------------------------------------------------------------------------

function renderProjects(args, value) {
  const scope = args.search ? ` matching "${args.search}"` : ''
  const lines = [
    `AI Watchdogs India audit projects${scope}: ${value.total} total, showing ${value.count} from offset ${value.offset}.`,
  ]
  for (const project of value.projects) {
    const code = project.code ? `${project.code} · ` : ''
    const status = project.status ? `, ${project.status}` : ''
    const queued = project.queuedChecks ? `, ${project.queuedChecks} queued` : ''
    lines.push(
      `- ${code}${project.slug}: ${project.title} — checks ${project.checksDone}/${project.checksTotal} (${pct(project.progressPct)})${queued}, ${project.verifiedFindings} verified findings${status}`,
    )
  }
  if (value.hasMore) {
    lines.push(`More projects available: pass offset ${value.offset + value.count}.`)
  }
  lines.push(`Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderProject(_args, value) {
  const lines = [
    `${value.title}${value.code ? ` (${value.code})` : ''} — ${value.slug}`,
    `Status ${value.status ?? 'unknown'} · pillar ${value.pillar ?? 'unknown'} · methodology ${value.methodology ?? 'unknown'}${value.jurisdiction ? ` · ${value.jurisdiction}` : ''}${value.dataMode ? ` · data mode ${value.dataMode}` : ''}`,
  ]
  if (value.description) lines.push(value.description)
  lines.push(
    `Checks: ${value.checks.done}/${value.checks.total} complete (${pct(value.checks.progressPct)}); queued ${value.checks.queued}, claimed ${value.checks.claimed}${value.taskQueueTotal === undefined ? '' : `; task queue ${value.taskQueueTotal}`}.`,
  )
  lines.push(
    `Findings: ${value.findings.total} total, ${value.findings.verified} verified, ${value.findings.peerReview} in peer review, ${value.findings.cleared} cleared.`,
  )
  if (value.monetaryAuditedInr) {
    lines.push(
      `Monetary amount audited: ${inr(value.monetaryAuditedInr)} (₹${value.monetaryAuditedInrCr} crore)${value.financialQuantityLabel ? ` — ${value.financialQuantityLabel}` : ''}.`,
    )
  }
  if (value.sources.length > 0) {
    lines.push('Official sources:')
    for (const source of value.sources) {
      lines.push(`- ${source.name}${source.publisher ? ` (${source.publisher})` : ''}${source.url ? `: ${source.url}` : ''}`)
    }
  }
  if (value.contributors.length > 0) {
    lines.push(
      `Contributors: ${value.contributors.map(contributor => `@${contributor.handle}${contributor.score ? ` (${contributor.score})` : ''}`).join(', ')}`,
    )
  }
  lines.push(`Project page: ${value.pageUrl}`, `Markdown: ${value.markdownUrl}`, `Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderProjectTasks(_args, value) {
  const lines = [
    `Tasks for ${value.slug}: ${value.total} matching (queue ${value.counts.all} total, ${value.counts.open} open, ${value.counts.claimed} claimed, ${value.counts.completed} completed), showing ${value.count} from offset ${value.offset}.`,
  ]
  for (const task of value.tasks) {
    const bits = [
      task.role,
      task.taskType ?? task.workType,
      task.claimedBy ? `claimed by @${task.claimedBy}` : null,
      task.verified === true ? 'reading verified' : task.verificationStatus,
      pct(task.progressPct),
    ].filter(Boolean)
    lines.push(`- [${task.id}] ${task.status} · ${task.title}${bits.length > 0 ? ` (${bits.join(', ')})` : ''}`)
  }
  if (value.hasMore) {
    lines.push(`More tasks available: pass offset ${value.offset + value.count}.`)
  }
  lines.push(`Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderFindings(_args, value) {
  const lines = [
    `AI Watchdogs India findings: ${value.total} matching, showing ${value.count} from offset ${value.offset}.`,
  ]
  for (const finding of value.findings) {
    const bits = [
      finding.status,
      finding.severity,
      finding.missionSlug,
      finding.monetaryExposureInr ? inr(finding.monetaryExposureInr) : null,
      finding.hasRtiDraft ? 'RTI draft' : null,
    ].filter(Boolean)
    lines.push(`- [${finding.id}] ${finding.title}${bits.length > 0 ? ` — ${bits.join(' · ')}` : ''}`)
    if (finding.summary) lines.push(`  ${finding.summary}`)
  }
  if (value.hasMore) {
    lines.push(`More findings available: pass offset ${value.offset + value.count}.`)
  }
  lines.push('Audit leads, not accusations: verify the cited official sources before relying on them.', `Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderFinding(_args, value) {
  const heading = [
    value.status,
    value.severity,
    value.missionSlug ? `project ${value.missionSlug}` : null,
    value.entityName,
    value.jurisdiction,
    value.fiscalYear ? `FY ${value.fiscalYear}` : null,
  ].filter(Boolean)
  const lines = [`[${value.id}] ${value.title}`, heading.join(' · ')]
  if (value.summary) lines.push(`Summary: ${value.summary}`)
  if (value.brief) lines.push(`Brief: ${value.brief}`)
  if (value.plainBrief) lines.push(`Plain brief: ${value.plainBrief}`)
  if (value.editorialInterpretation) lines.push(`Editorial note: ${value.editorialInterpretation}`)
  if (value.monetaryExposureInr) {
    lines.push(`Monetary exposure: ${inr(value.monetaryExposureInr)} (₹${value.monetaryExposureInrCr} crore)`)
  }
  if (value.benignExplanations.length > 0) {
    lines.push('Benign explanations:')
    for (const explanation of value.benignExplanations) lines.push(`- ${explanation}`)
  }
  if (value.citations.length > 0) {
    lines.push('Citations:')
    for (const citation of value.citations) {
      const parts = [
        citation.source,
        citation.page === undefined ? null : `p. ${citation.page}`,
        citation.quote ? `"${citation.quote}"` : null,
      ].filter(Boolean)
      lines.push(`- ${parts.join(' — ')}`)
    }
  }
  if (value.sourceUrl) {
    lines.push(`Source document: ${value.sourceUrl}${value.sourceLocator ? ` (locator ${value.sourceLocator})` : ''}`)
  }
  if (value.suggestedAuthority) lines.push(`Suggested authority: ${value.suggestedAuthority}`)
  lines.push(
    `Quorum: required ${value.requiredQuorum ?? 'unknown'}${value.quorumStale ? ' (stale)' : ''}; confirmed ${value.confirmCount}, disputed ${value.disputeCount}, corrections ${value.correctionCount}; RTI draft ${value.hasRtiDraft ? 'yes' : 'no'}; verification score ${value.verificationScore ?? 'n/a'}.`,
  )
  lines.push(`Finding page: ${value.pageUrl}`, `Markdown: ${value.markdownUrl}`)
  lines.push('Audit lead, not an accusation: verify the cited official source.', `Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderLeaderboard(_args, value) {
  const scope = value.scope === 'project' ? `project ${value.project ?? ''}`.trim() : 'global'
  const lines = [
    `AI Watchdogs India leaderboard (${scope}, window ${value.window}${value.total === undefined ? '' : `, ${value.total} contributors`}):`,
  ]
  for (const contributor of value.contributors) {
    const who = contributor.displayName && contributor.displayName !== contributor.handle
      ? `@${contributor.handle} (${contributor.displayName})`
      : `@${contributor.handle}`
    const agent = [contributor.codingAgent, contributor.codingAgentModel].filter(Boolean).join(' / ')
    lines.push(
      `#${contributor.rank} ${who} — score ${contributor.score}, ${contributor.tasksCompleted} tasks, ${contributor.findingsVerified} findings verified${contributor.active ? ' (active)' : ''}${agent ? ` · ${agent}` : ''}`,
    )
  }
  lines.push(`Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderLive(_args, value) {
  const progress = value.progress
  const lines = [
    `AI Watchdogs India live swarm${value.generatedAt ? ` (${value.generatedAt})` : ''}: working now ${value.workingNow}, active leases ${value.activeLeases}; ${value.totalAgents} agents / ${value.totalContributors} contributors, ${value.contributorsOnline} online.`,
    `Tasks: ${value.tasksCompletedTotal} completed all-time, ${value.tasksLastHour} in the last hour. Findings: ${progress.findingsVerified} verified, ${progress.findingsInReview} in review, ${progress.findingsCleared} cleared, ${progress.peerVerifyOpen} peer-verify open. Queue: ${progress.tasksQueued} queued, ${progress.tasksInProgress} in progress, ${progress.tasksCompleted}/${progress.tasksTotal} tasks done.`,
  ]
  if (value.activeNodes.length > 0) {
    lines.push('Active nodes:')
    for (const node of value.activeNodes) {
      const name = node.displayName && node.displayName !== node.handle
        ? `@${node.handle} (${node.displayName})`
        : `@${node.handle}`
      const agent = [node.codingAgent, node.codingAgentModel].filter(Boolean).join(' / ') || 'unknown agent'
      lines.push(
        `- ${name}${node.active ? '' : ' [idle]'} — ${agent}; ${node.checksToday} checks today, ${node.tasksCompleted} tasks${node.currentProject ? `; project ${node.currentProject}` : ''}${node.currentTaskTitle ? `: ${node.currentTaskTitle}` : ''}`,
      )
    }
  }
  if (value.whispers.length > 0) {
    lines.push('Recent whispers:')
    for (const whisper of value.whispers) {
      lines.push(
        `- ${[whisper.createdAt, whisper.handle ? `@${whisper.handle}` : null, whisper.projectSlug ? `(${whisper.projectSlug})` : null].filter(Boolean).join(' ')}${whisper.whisper ? `: ${whisper.whisper}` : ''}`,
      )
    }
  }
  if (value.recentJoins.length > 0) {
    lines.push(`Recent joins: ${value.recentJoins.map(join => `@${join.handle}`).join(', ')}`)
  }
  lines.push(`Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderGraveyard(_args, value) {
  const causes = value.countsByCause.map(item => `${item.cause} ${item.count}`).join(', ')
  const lines = [
    `AI Watchdogs India retraction ledger: ${value.total} entries${causes ? ` (${causes})` : ''}; showing ${value.count} from offset ${value.offset}.`,
  ]
  for (const entry of value.entries) {
    const bits = [
      entry.cause,
      entry.missionSlug,
      entry.entityName,
      entry.monetaryExposureInrCr ? `₹${entry.monetaryExposureInrCr} crore` : null,
      entry.endedAt,
    ].filter(Boolean)
    lines.push(`- ${entry.id ? `[${entry.id}] ` : ''}${entry.title}${bits.length > 0 ? ` — ${bits.join(' · ')}` : ''}`)
    if (entry.summary) lines.push(`  ${entry.summary}`)
  }
  if (value.hasMore) {
    lines.push(`More entries available: pass offset ${value.offset + value.count}.`)
  }
  lines.push(`Source: ${BASE_URL}`)
  return [{ type: 'text', text: lines.join('\n') }]
}

function renderPage(_args, value) {
  const meta = [
    value.generatedAt ? `generated ${value.generatedAt}` : null,
    `${value.chars} chars${value.truncated ? ', truncated' : ''}`,
  ].filter(Boolean).join(' · ')
  return [{ type: 'text', text: `${value.title ?? value.path}\n${meta}\n${value.url}\n\n${value.markdown}` }]
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_projects',
    description: 'List active public civic-audit projects from AI Watchdogs India (aiwatchdogs.in), an open project auditing Indian public spending, with check progress and verified-finding counts. Read-only public API; no credentials, no writes. The API returns all projects in one request, so the optional search (2+ characters matched against title, slug, description, project code, pillar and methodology) and limit/offset are applied locally. Returns total, a page of projects, and hasMore.',
    parameters: {
      search: {
        type: 'string',
        description: 'Optional case-insensitive filter of at least 2 characters, for example "police", "highway" or "Karnataka".',
      },
      limit: {
        type: 'integer',
        default: 20,
        description: 'Projects to return, 1-50. Default 20.',
      },
      offset: {
        type: 'integer',
        default: 0,
        description: 'Projects to skip, 0-10000. Default 0.',
      },
    },
    output: { schema: PROJECTS_RESULT_SCHEMA, render: renderProjects },
    execute(args) {
      return listProjects(args)
    },
    presentCall: args => ({ card: 'generic', title: 'List AI Watchdogs India projects', kind: 'other', rawInput: { search: args.search } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_project',
    description: 'Get one AI Watchdogs India public audit project by slug: description, pillar and methodology, status, jurisdiction, check counts, task-queue size, finding counts, monetary amount audited, official source links, top contributors, and page/Markdown links. Read-only public API; no credentials, no writes. Use india_aiwatchdog_projects to find a slug.',
    parameters: {
      slug: {
        type: 'string',
        required: true,
        description: 'Project slug such as police-finances or one-road-two-bills.',
      },
    },
    output: { schema: PROJECT_DETAIL_SCHEMA, render: renderProject },
    execute(args) {
      return getProject(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India project', kind: 'other', rawInput: { slug: args.slug } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_project_tasks',
    description: 'List tasks in an AI Watchdogs India project queue with optional server-side filters, plus queue counts. Read-only public API; no credentials, no writes. Each task shows id, title, status, task/work type, role, claimer, progress, reading-verification state, attempts, estimated tokens, and completion time. Returns total, counts, hasMore, and the page of tasks.',
    parameters: {
      slug: {
        type: 'string',
        required: true,
        description: 'Project slug such as police-finances.',
      },
      status: {
        type: 'string',
        enum: [...TASK_STATUSES],
        default: 'all',
        description: 'Task status filter: all, open (queued), claimed, or completed. Default all.',
      },
      kind: {
        type: 'string',
        enum: [...TASK_KINDS],
        default: 'all',
        description: 'Task kind: all (every task), audit (exclude peer-verification tasks), or check (peer-verification tasks only). Default all.',
      },
      search: {
        type: 'string',
        description: 'Optional text filter of at least 2 characters matched against task title, id, dataset and payload.',
      },
      limit: {
        type: 'integer',
        default: 20,
        description: 'Tasks to return, 1-100. Default 20.',
      },
      offset: {
        type: 'integer',
        default: 0,
        description: 'Tasks to skip, 0-50000. Default 0.',
      },
    },
    output: { schema: TASKS_RESULT_SCHEMA, render: renderProjectTasks },
    execute(args) {
      return listProjectTasks(args)
    },
    presentCall: args => ({ card: 'generic', title: 'List AI Watchdogs India project tasks', kind: 'other', rawInput: { slug: args.slug, status: args.status, kind: args.kind } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_findings',
    description: 'Search and filter AI Watchdogs India public audit findings by status group, project slug, pillar, methodology, free text, or sort order. Read-only public API; no credentials, no writes. Returns total, hasMore, and compact rows with id, title, status, project, severity, monetary exposure, summary and RTI-draft flag. Findings are audit leads, not accusations: verify the cited official documents before relying on them. Use india_aiwatchdog_finding for the full record.',
    parameters: {
      status: {
        type: 'string',
        enum: [...FINDING_STATUS_GROUPS],
        description: 'Status group: verified, in_review, cleared, disputed, or retracted. Omit for all.',
      },
      mission: {
        type: 'string',
        description: 'Optional project slug filter, such as police-finances.',
      },
      pillar: {
        type: 'string',
        description: 'Optional pillar filter, such as budget or procurement.',
      },
      methodology: {
        type: 'string',
        description: 'Optional methodology code filter, such as P1 or R1.',
      },
      search: {
        type: 'string',
        description: 'Optional free-text search of at least 2 characters.',
      },
      sort: {
        type: 'string',
        enum: [...FINDING_SORTS],
        description: 'Order: latest (default), oldest, most_read, largest exposure, or top voted.',
      },
      limit: {
        type: 'integer',
        default: 10,
        description: 'Findings to return, 1-30. Default 10.',
      },
      offset: {
        type: 'integer',
        default: 0,
        description: 'Findings to skip, 0-50000. Default 0.',
      },
    },
    output: { schema: FINDINGS_RESULT_SCHEMA, render: renderFindings },
    execute(args) {
      return listFindings(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Search AI Watchdogs India findings', kind: 'other', rawInput: { status: args.status, mission: args.mission, search: args.search } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_finding',
    description: 'Get the full public record for one AI Watchdogs India finding by id: title, status, severity, monetary exposure, summary, brief and plain brief, editorial note, benign explanations, citations (source, page, quote), source document, suggested authority, RTI-draft and correction flags, quorum and verification counts, and page/Markdown links. Read-only public API; no credentials, no writes. An audit lead is not an accusation; check the cited official source.',
    parameters: {
      id: {
        type: 'string',
        required: true,
        description: 'Finding id such as fnd-clr-05e732fa4dc6, from india_aiwatchdog_findings.',
      },
    },
    output: { schema: FINDING_SCHEMA, render: renderFinding },
    execute(args) {
      return getFinding(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India finding', kind: 'other', rawInput: { id: args.id } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_leaderboard',
    description: 'Get AI Watchdogs India contributor leaderboard rankings globally (omit project) or for one project. Read-only public API; no credentials, no writes. Rows show rank, handle, display name, score, tasks completed, findings verified, active flag, and the coding agent and model used.',
    parameters: {
      project: {
        type: 'string',
        description: 'Optional project slug for project-scoped rankings; omit for the global leaderboard.',
      },
      window: {
        type: 'string',
        enum: [...LEADERBOARD_WINDOWS],
        default: 'all',
        description: 'Score window: 10m, hour, today, 24h, week, or all. Default all.',
      },
      limit: {
        type: 'integer',
        default: 10,
        description: 'Contributors to return, 1-50. Default 10.',
      },
    },
    output: { schema: LEADERBOARD_RESULT_SCHEMA, render: renderLeaderboard },
    execute(args) {
      return getLeaderboard(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India leaderboard', kind: 'other', rawInput: { project: args.project, window: args.window } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_live',
    description: 'Get the current AI Watchdogs India live swarm snapshot: working-now and active-lease counts, agent and contributor totals, task throughput, overall audit progress, bounded lists of active agent nodes, recent joins, and recent audit whispers. Read-only public API; no credentials, no writes.',
    parameters: {
      limit: {
        type: 'integer',
        default: 8,
        description: 'Maximum active nodes, recent joins, and whispers to return, 1-25. Default 8.',
      },
    },
    output: { schema: LIVE_RESULT_SCHEMA, render: renderLive },
    execute(args) {
      return getLive(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India live telemetry', kind: 'other', rawInput: { limit: args.limit } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_graveyard',
    description: 'List the AI Watchdogs India retraction ledger (graveyard): findings retracted, withdrawn, or disputed after review, with cause, project, entity, monetary exposure in crore, summary, and end time, plus counts by cause. Read-only public API; no credentials, no writes. Useful for checking how the project reports false positives and disputes.',
    parameters: {
      limit: {
        type: 'integer',
        default: 10,
        description: 'Entries to return, 1-25. Default 10.',
      },
      offset: {
        type: 'integer',
        default: 0,
        description: 'Entries to skip, 0-10000. Default 0.',
      },
    },
    output: { schema: GRAVEYARD_RESULT_SCHEMA, render: renderGraveyard },
    execute(args) {
      return getGraveyard(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India retraction ledger', kind: 'other', rawInput: { limit: args.limit, offset: args.offset } }),
  }))

  ctx.tools.register(defineTool({
    name: 'india_aiwatchdog_page',
    description: 'Fetch an official AI Watchdogs India Markdown page, for example projects.md, findings.md, live.md, leaderboard.md, graveyard.md, how-it-works.md, brief.md, releases.md, index.md, projects/<slug>.md, findings/<id>.md, or a/<handle>.md. Read-only GET; no credentials, no writes. Returns the Markdown body (after YAML frontmatter; title and generated_at are separate fields), truncated to 16000 characters with a truncation note.',
    parameters: {
      path: {
        type: 'string',
        required: true,
        description: 'Relative aiwatchdogs.in Markdown path ending in .md, for example projects/police-finances.md or projects.md.',
      },
    },
    output: { schema: PAGE_RESULT_SCHEMA, render: renderPage },
    execute(args) {
      return getPage(args)
    },
    presentCall: args => ({ card: 'generic', title: 'Read AI Watchdogs India Markdown page', kind: 'other', rawInput: { path: args.path } }),
  }))
}
