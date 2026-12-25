#!/usr/bin/env node
/**
 * Aggregation lead finder for dsh-india.
 *
 * Reads the pinned community catalog and the reviewed India relevance lexicon,
 * nominates candidates (including manual watchlist entries), and checks each
 * against the tested DSH version using npm metadata. It writes a report; it
 * NEVER edits store/plugins.yaml. A human verifies and lists candidates later.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import semver from 'semver'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const STORE_DIR = join(ROOT, 'store')
const CACHE_DIR = join(STORE_DIR, '.cache', 'aggregation')
const REPORT_PATH = join(STORE_DIR, 'aggregation-report.json')

const ALLOWED_LICENSES = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'MPL-2.0', 'CC0-1.0',
])
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'prepublishOnly']

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
}

/** Normalize terms and text the same way: lowercase, runs of space/_/- become one space. */
export function normalizeText(text) {
  return String(text ?? '').toLowerCase().replace(/[\s_-]+/gu, ' ').trim()
}

/**
 * Compile the relevance lexicon once.
 * @param {Record<string, { terms?: string[] }>} themes
 * @returns {{ theme: string, term: string, pattern: RegExp }[]}
 */
export function compileLexicon(themes) {
  const compiled = []
  for (const [theme, definition] of Object.entries(themes ?? {})) {
    for (const rawTerm of definition?.terms ?? []) {
      const term = String(rawTerm)
      const normalized = normalizeText(term)
      if (normalized === '') continue
      compiled.push({
        theme,
        term,
        pattern: new RegExp(`(?:^|[^a-z0-9])${escapeRegex(normalized)}(?:$|[^a-z0-9])`, 'u'),
      })
    }
  }
  return compiled
}

/**
 * Find lexicon matches with ASCII word boundaries after normalization.
 * @param {string} text
 * @param {{ theme: string, term: string, pattern: RegExp }[]} compiled
 */
export function indiaMatches(text, compiled) {
  const normalized = normalizeText(text)
  const themes = new Set()
  const terms = new Set()
  for (const entry of compiled) {
    if (!entry.pattern.test(normalized)) continue
    themes.add(entry.theme)
    terms.add(entry.term)
  }
  return { themes: [...themes].sort(), terms: [...terms].sort() }
}

/**
 * DSH compatibility of one npm package manifest, following DSH's rule:
 * engines.dsh alone decides when present; otherwise every @deepseek-ai/dsh*
 * peer dependency range must accept the running version; no declaration means
 * version-independent.
 * @param {any} manifest package.json of one version
 * @param {string} dshVersion
 */
export function compatibilityFor(manifest, dshVersion) {
  const engines = manifest?.engines
  if (engines && Object.hasOwn(engines, 'dsh')) {
    const range = engines.dsh
    if (typeof range !== 'string') {
      return { compatible: false, kind: 'engines.dsh', range: null, reason: 'engines.dsh is not a string' }
    }
    if (range.startsWith('workspace:') || semver.validRange(range) === null) {
      return { compatible: false, kind: 'engines.dsh', range, reason: 'engines.dsh is not a valid SemVer range' }
    }
    const compatible = semver.satisfies(dshVersion, range, { includePrerelease: true })
    return {
      compatible,
      kind: 'engines.dsh',
      range,
      ...(compatible ? {} : { reason: `engines.dsh ${range} does not accept DSH ${dshVersion}` }),
    }
  }

  const peers = Object.entries(manifest?.peerDependencies ?? {})
    .filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-'))
  if (peers.length > 0) {
    const unmet = peers.filter(([, range]) => {
      if (typeof range !== 'string' || range.startsWith('workspace:') || semver.validRange(range) === null) return true
      return !semver.satisfies(dshVersion, range, { includePrerelease: true })
    })
    return {
      compatible: unmet.length === 0,
      kind: 'peerDependencies',
      range: peers.map(([name, range]) => `${name} ${range}`).join('; '),
      ...(unmet.length === 0
        ? {}
        : { reason: `DSH peer dependency range does not accept ${dshVersion}: ${unmet.map(([name]) => name).join(', ')}` }),
    }
  }
  return { compatible: true, kind: 'none', range: null }
}

function analyzePackument(packument, dshVersion) {
  const versions = packument?.versions ?? {}
  const latest = packument?.['dist-tags']?.latest
  const latestManifest = typeof latest === 'string' ? versions[latest] : undefined
  const latestCompatibility = latestManifest ? compatibilityFor(latestManifest, dshVersion) : null

  const ordered = Object.keys(versions)
    .filter(version => semver.valid(version) === version)
    .sort(semver.rcompare)
  let chosen
  for (const version of ordered) {
    const manifest = versions[version]
    if (!manifest || manifest.deprecated) continue
    if (manifest?.dsh?.bundle?.patch === undefined) continue
    const compatibility = compatibilityFor(manifest, dshVersion)
    if (compatibility.compatible) {
      chosen = { version, manifest, compatibility }
      break
    }
  }
  const inspected = chosen?.manifest ?? latestManifest
  const scripts = inspected?.scripts ?? {}
  return {
    latestVersion: latest ?? null,
    latestCompatible: latestCompatibility?.compatible ?? false,
    latestRequirement: latestCompatibility === null ? null : latestCompatibility.range,
    latestCompatibilityKind: latestCompatibility?.kind ?? null,
    compatibleVersion: chosen?.version ?? null,
    compatibleRequirement: chosen?.compatibility.range ?? null,
    compatibleCompatibilityKind: chosen?.compatibility.kind ?? null,
    dshBundle: inspected?.dsh?.bundle?.patch !== undefined,
    license: inspected?.license ?? null,
    installScripts: INSTALL_SCRIPTS.filter(name => typeof scripts[name] === 'string'),
    deprecated: latestManifest?.deprecated !== undefined,
  }
}

function readYaml(name) {
  return parseYaml(readFileSync(join(STORE_DIR, name), 'utf8'))
}

async function fetchJsonCached(url, cacheFile, refresh) {
  if (!refresh && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'))
  const response = await fetch(url, {
    headers: { 'user-agent': 'dsh-india-store-aggregator' },
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) throw new Error(`GET ${url} -> HTTP ${response.status}`)
  const json = await response.json()
  mkdirSync(dirname(cacheFile), { recursive: true })
  writeFileSync(cacheFile, JSON.stringify(json))
  return json
}

function safeName(name) {
  return name.replace(/[^A-Za-z0-9._-]/gu, '_')
}

function catalogPluginText(entry) {
  return [entry.name, entry.npm, JSON.stringify(entry.description ?? {})]
    .filter(value => typeof value === 'string' && value !== '').join(' ')
}

export async function buildReport({ refresh = false } = {}) {
  const config = readYaml('store.yaml')
  const relevance = readYaml('relevance.yaml')
  const sources = readYaml('sources.yaml')
  const catalogSource = (sources?.sources ?? []).find(source => source.id === 'awesome-dsh-plugin')
  if (!catalogSource?.url) throw new Error('store/sources.yaml is missing the awesome-dsh-plugin source')
  const compiled = compileLexicon(relevance?.themes)
  const rejections = new Map(Object.entries(relevance?.reject ?? {}).map(([name, reason]) => [name.toLowerCase(), String(reason)]))
  const watchlist = Array.isArray(relevance?.watchlist) ? relevance.watchlist : []

  const catalog = await fetchJsonCached(
    catalogSource.url,
    join(CACHE_DIR, `catalog-${safeName(String(catalogSource.snapshot ?? 'snapshot'))}.json`),
    refresh,
  )
  const catalogPlugins = Array.isArray(catalog?.plugins) ? catalog.plugins : []
  if (catalogPlugins.length === 0) throw new Error('the community catalog has no plugins')

  const candidates = new Map()
  const rejected = []
  const counts = { catalogEntries: catalogPlugins.length, matched: 0, rejected: 0, candidates: 0, compatible: 0 }

  const addCandidate = ({ name, npm, title, source, themes, terms, description, repo, category, reason, watchlisted }) => {
    const key = npm ?? name
    if (!key) return
    const existing = candidates.get(key)
    if (existing) {
      if (watchlisted) {
        existing.source = existing.source === 'catalog' ? 'catalog+watchlist' : existing.source
        existing.reason = reason ?? existing.reason
      }
      return
    }
    candidates.set(key, {
      name: key,
      repoName: name,
      title: title ?? name,
      source,
      themes: [...(themes ?? [])],
      terms: [...(terms ?? [])],
      description: description ?? null,
      repo: repo ?? null,
      catalogCategory: category ?? null,
      ...(reason ? { reason } : {}),
    })
  }

  for (const entry of catalogPlugins) {
    const text = catalogPluginText(entry)
    const matched = indiaMatches(text, compiled)
    if (matched.themes.length === 0) continue
    counts.matched += 1
    const packageName = typeof entry.npm === 'string' && entry.npm !== '' ? entry.npm : entry.name
    const rejection = rejections.get(String(packageName).toLowerCase())
      ?? rejections.get(String(entry.name).toLowerCase())
    if (rejection) {
      counts.rejected += 1
      rejected.push({
        name: packageName,
        repoName: entry.name,
        themes: matched.themes,
        terms: matched.terms,
        reason: rejection,
      })
      continue
    }
    const description = entry.description?.en ?? null
    addCandidate({
      name: entry.name,
      npm: packageName,
      title: entry.name,
      source: 'catalog',
      themes: matched.themes,
      terms: matched.terms,
      description,
      repo: entry.url ?? null,
      category: entry.category ?? null,
    })
  }

  for (const item of watchlist) {
    if (typeof item?.name !== 'string' || item.name.trim() === '') continue
    const name = item.name.trim()
    addCandidate({
      name,
      npm: name,
      title: item.title ?? name,
      source: 'watchlist',
      themes: item.themes ?? [],
      terms: [],
      description: item.description ?? null,
      repo: null,
      category: item.category ?? null,
      reason: item.reason ?? null,
      watchlisted: true,
    })
  }

  const dshVersion = config.dshVersion
  const reportCandidates = []
  for (const candidate of candidates.values()) {
    let analysis
    let error
    try {
      const url = `https://registry.npmjs.org/${candidate.name.replace('/', '%2f')}`
      const packument = await fetchJsonCached(url, join(CACHE_DIR, 'npm', `${safeName(candidate.name)}.json`), refresh)
      analysis = analyzePackument(packument, dshVersion)
    } catch (failure) {
      error = failure.message
      analysis = {
        latestVersion: null, latestCompatible: false, latestRequirement: null,
        latestCompatibilityKind: null, compatibleVersion: null, compatibleRequirement: null,
        compatibleCompatibilityKind: null, dshBundle: false, license: null,
        installScripts: [], deprecated: false,
      }
    }
    const licenseAllowed = analysis.license !== null && ALLOWED_LICENSES.has(analysis.license)
    const installable = analysis.compatibleVersion !== null && analysis.dshBundle && licenseAllowed
    if (installable) counts.compatible += 1
    reportCandidates.push({
      ...candidate,
      analysis: {
        ...analysis,
        licenseAllowed,
        installableOnTestedDsh: installable,
        ...(error ? { npmError: error } : {}),
      },
    })
  }
  counts.candidates = reportCandidates.length
  reportCandidates.sort((left, right) => {
    if (left.analysis.installableOnTestedDsh !== right.analysis.installableOnTestedDsh) {
      return left.analysis.installableOnTestedDsh ? -1 : 1
    }
    return left.name.localeCompare(right.name)
  })

  return {
    schema: 1,
    generatedAt: new Date().toISOString(),
    testedDsh: dshVersion,
    catalog: {
      source: catalogSource.id,
      snapshot: catalogSource.snapshot ?? null,
      entries: catalogPlugins.length,
    },
    counts,
    candidates: reportCandidates,
    rejected,
    note: 'Leads only. A human reviews licenses, source code, install scripts, data handling, and an isolated install before a plugin may be added to store/plugins.yaml.',
  }
}

async function main() {
  const refresh = process.argv.includes('--refresh')
  const report = await buildReport({ refresh })
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`Aggregation report: ${report.counts.candidates} candidate(s) from ${report.counts.catalogEntries} catalog entries (${report.counts.matched} matched lexicon, ${report.counts.rejected} rejected by review).`)
  console.log(`Tested DSH ${report.testedDsh}; ${report.counts.compatible} candidate(s) currently installable on it.`)
  for (const candidate of report.candidates) {
    const analysis = candidate.analysis
    const state = analysis.installableOnTestedDsh
      ? `compatible v${analysis.compatibleVersion}`
      : analysis.compatibleVersion === null
        ? `no compatible version (${analysis.latestRequirement ?? analysis.latestCompatibilityKind ?? 'n/a'})`
        : `${analysis.compatibleVersion} but ${analysis.licenseAllowed ? 'not a bundle' : 'license not allowed'}`
    console.log(`  - ${candidate.name} [${candidate.source}] ${state}`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(`aggregate: ${error.message}`)
    process.exitCode = 1
  })
}

