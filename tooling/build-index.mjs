#!/usr/bin/env node
/**
 * Builds the dsh-india format-1 plugin index and the static catalog data.
 *
 * Source of truth: store/store.yaml (store identity + declarations) and
 * store/plugins.yaml (curated entries).
 *
 * Original plugins are pinned to the last Git commit that touched their
 * package directory, so every install is reproducible. The generated index is
 * validated with the official format-1 validator before it is written to
 * dist/index.json.
 */
import { execFileSync } from 'node:child_process'
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync,
  statSync, writeFileSync,
} from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import semver from 'semver'
import { parseMarketIndex, marketInstallTarget } from '@deepseek-ai/dsh-plugin-market-index'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const STORE_DIR = join(ROOT, 'store')
const DIST_DIR = join(ROOT, 'dist')
const ICONS_DIR = join(DIST_DIR, 'icons')

const LANGUAGE_ID = /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/
const ICON_EXTENSIONS = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp'])
const MAX_ICON_BYTES = 256 * 1024
const ALLOWED_LICENSES = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'MPL-2.0', 'CC0-1.0',
])

function readYaml(name) {
  return parseYaml(readFileSync(join(STORE_DIR, name), 'utf8'))
}

function localizedText(value, label) {
  if (typeof value === 'string') value = { en: value }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be localized text`)
  }
  const out = {}
  for (const [language, text] of Object.entries(value)) {
    if (!LANGUAGE_ID.test(language)) throw new Error(`${label}.${language} is not a lowercase language id`)
    if (typeof text !== 'string' || text.trim() === '') throw new Error(`${label}.${language} must be non-empty text`)
    out[language] = text.trim()
  }
  if (out.en === undefined) throw new Error(`${label} must contain en`)
  return out
}

function declarationsOf(map, label) {
  const out = {}
  for (const [id, value] of Object.entries(map ?? {})) {
    out[id] = { title: localizedText(value, `${label}.${id}`) }
  }
  return out
}

function sortKeyDeclarationsOf(map) {
  const out = {}
  for (const [id, value] of Object.entries(map ?? {})) {
    if (value?.order !== 'asc' && value?.order !== 'desc') {
      throw new Error(`sortKeys.${id}.order must be asc or desc`)
    }
    out[id] = { title: localizedText(value.title, `sortKeys.${id}.title`), order: value.order }
  }
  return out
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/** Last commit that touched a repo-relative path, plus its commit time in Unix seconds. */
function pinCommit(relPath) {
  let status
  try {
    status = git(['status', '--porcelain', '--', relPath])
  } catch (error) {
    throw new Error(`cannot inspect git state for ${relPath}: ${error.message}`)
  }
  const sha = (() => {
    try {
      return git(['log', '-1', '--format=%H', '--', relPath])
    } catch {
      return ''
    }
  })()
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error(`no commit touches ${relPath} yet; commit the plugin before building the index`)
  }
  if (status !== '') {
    throw new Error(`${relPath} has uncommitted changes; commit before building the index`)
  }
  const timestamp = Number(git(['log', '-1', '--format=%ct', '--', relPath]))
  if (!Number.isInteger(timestamp) || timestamp < 0) {
    throw new Error(`could not read a commit timestamp for ${relPath}`)
  }
  return { sha, timestamp }
}

function packageAuthor(pkg) {
  if (typeof pkg.author === 'string' && pkg.author.trim() !== '') return pkg.author.trim()
  if (pkg.author && typeof pkg.author.name === 'string' && pkg.author.name.trim() !== '') {
    return pkg.author.name.trim()
  }
  return 'dsh-india contributors'
}

function readPluginLocales(dir) {
  const localeDir = join(dir, 'locale')
  const titles = {}
  const descriptions = {}
  if (!existsSync(localeDir)) return { titles, descriptions }
  for (const file of readdirSync(localeDir).filter(name => name.endsWith('.json')).sort()) {
    const language = file.slice(0, -'.json'.length)
    if (!LANGUAGE_ID.test(language)) throw new Error(`${relative(ROOT, join(localeDir, file))}: invalid language id`)
    const json = JSON.parse(readFileSync(join(localeDir, file), 'utf8'))
    const meta = json?.meta
    if (typeof meta?.title === 'string' && meta.title.trim() !== '') titles[language] = meta.title.trim()
    if (typeof meta?.description === 'string' && meta.description.trim() !== '') descriptions[language] = meta.description.trim()
  }
  return { titles, descriptions }
}

function copyPluginIcon(dir, pkg, pluginName) {
  const iconPath = typeof pkg.icon === 'string' && pkg.icon.trim() !== '' ? pkg.icon : 'icon.svg'
  const source = resolve(dir, iconPath)
  const inside = relative(dir, source)
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
    throw new Error(`${relative(ROOT, dir)}: icon must be a file inside the package directory`)
  }
  if (!existsSync(source) || !statSync(source).isFile()) {
    throw new Error(`${relative(ROOT, dir)}: icon file ${iconPath} is missing`)
  }
  const extension = extname(source).toLowerCase()
  if (!ICON_EXTENSIONS.has(extension)) {
    throw new Error(`${relative(ROOT, dir)}: icon must be SVG, PNG, JPEG, or WebP`)
  }
  if (statSync(source).size > MAX_ICON_BYTES) {
    throw new Error(`${relative(ROOT, dir)}: icon exceeds 256 KiB`)
  }
  const output = `${pluginName.replace(/[^A-Za-z0-9._-]/gu, '_')}${extension}`
  copyFileSync(source, join(ICONS_DIR, output))
  return `icons/${output}`
}

/** Shared metadata validation for original and aggregated entries. */
function pluginMetadata(entry, declarations, fallbackKeywords = []) {
  if (typeof entry.category !== 'string' || entry.category.trim() === '') {
    throw new Error(`${entry.name}: category is required`)
  }
  if (!Object.hasOwn(declarations.categories, entry.category)) {
    throw new Error(`${entry.name}: category ${JSON.stringify(entry.category)} is not declared in store/store.yaml`)
  }
  const labels = Array.isArray(entry.labels) ? entry.labels : []
  if (new Set(labels).size !== labels.length) throw new Error(`${entry.name}: labels must not repeat`)
  for (const label of labels) {
    if (!Object.hasOwn(declarations.labels, label)) {
      throw new Error(`${entry.name}: label ${JSON.stringify(label)} is not declared in store/store.yaml`)
    }
  }
  const keywordSource = Array.isArray(entry.keywords) ? entry.keywords : fallbackKeywords
  const keywords = keywordSource
    .filter(keyword => typeof keyword === 'string' && keyword.trim() !== '')
    .map(keyword => keyword.trim())
  const sortKeys = {}
  for (const [id, value] of Object.entries(entry.sortKeys ?? {})) {
    if (!Object.hasOwn(declarations.sortKeys, id)) {
      throw new Error(`${entry.name}: sort key ${JSON.stringify(id)} is not declared in store/store.yaml`)
    }
    if (value === null) continue
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${entry.name}: sort key ${id} must be a finite number or null`)
    }
    sortKeys[id] = value
  }
  const metadata = { category: entry.category, keywords, labels }
  if (Object.keys(sortKeys).length > 0) metadata.sortKeys = sortKeys
  return metadata
}

function buildOriginal(entry, config, declarations) {
  if (typeof entry.path !== 'string' || entry.path.trim() === '') {
    throw new Error(`${entry.name}: path is required for an original plugin`)
  }
  const relPath = entry.path.replaceAll('\\', '/').replace(/^\.\//u, '')
  if (isAbsolute(relPath) || relPath.split('/').includes('..') || !relPath.startsWith('plugins/')) {
    throw new Error(`${entry.name}: path must be inside plugins/`)
  }
  const dir = resolve(ROOT, relPath)
  if (relative(ROOT, dir) !== relPath.split('/').join(sep)) {
    throw new Error(`${entry.name}: path must be a normalized repository-relative path`)
  }
  const manifestPath = join(dir, 'package.json')
  if (!existsSync(manifestPath)) throw new Error(`${entry.name}: ${relPath}/package.json is missing`)
  const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (pkg.name !== entry.name) {
    throw new Error(`${entry.name}: package.json name is ${JSON.stringify(pkg.name)}`)
  }
  if (typeof pkg.version !== 'string' || semver.valid(pkg.version) !== pkg.version) {
    throw new Error(`${entry.name}: package.json version must be an exact SemVer version`)
  }
  if (typeof pkg.license !== 'string' || !ALLOWED_LICENSES.has(pkg.license)) {
    throw new Error(`${entry.name}: license must be one of ${[...ALLOWED_LICENSES].join(', ')}`)
  }
  const range = pkg.engines?.dsh
  if (typeof range !== 'string' || semver.validRange(range) === null) {
    throw new Error(`${entry.name}: package.json engines.dsh must be a SemVer range`)
  }
  if (!semver.satisfies(config.dshVersion, range, { includePrerelease: true })) {
    throw new Error(`${entry.name}: engines.dsh ${JSON.stringify(range)} does not accept tested DSH ${config.dshVersion}`)
  }

  const { titles, descriptions } = readPluginLocales(dir)
  const title = localizedText(entry.title ?? titles, `${entry.name}: locale meta.title`)
  const description = localizedText(entry.description ?? descriptions, `${entry.name}: locale meta.description`)

  const repoUrl = `https://github.com/${config.github.owner}/${config.github.repo}`
  const homepage = entry.homepage
    ?? (typeof pkg.homepage === 'string' ? pkg.homepage : `${repoUrl}/tree/${config.github.branch}/${relPath}#readme`)
  const { sha, timestamp } = pinCommit(relPath)
  const icon = copyPluginIcon(dir, pkg, entry.name)

  const metadata = pluginMetadata(entry, declarations, Array.isArray(pkg.keywords) ? pkg.keywords : [])

  return {
    name: entry.name,
    title,
    description,
    icon,
    author: entry.author ?? packageAuthor(pkg),
    homepage,
    repository: { url: repoUrl, directory: relPath },
    metadata,
    versions: [
      {
        version: pkg.version,
        publishTimestamp: timestamp,
        source: { type: 'git', url: repoUrl, commit: sha, path: relPath },
        engines: { dsh: range },
      },
    ],
  }
}

/**
 * A verified third-party version, pinned by exact version and publish time.
 * Install provenance is the npm registry; nothing is fetched at build time.
 */
function buildAggregated(entry, config, declarations) {
  if (typeof entry.version !== 'string' || semver.valid(entry.version) !== entry.version) {
    throw new Error(`${entry.name}: version must be an exact SemVer version`)
  }
  if (!Number.isInteger(entry.publishTimestamp) || entry.publishTimestamp < 0 || entry.publishTimestamp >= 1e11) {
    throw new Error(`${entry.name}: publishTimestamp must be an integer number of Unix seconds`)
  }
  const title = localizedText(entry.title, `${entry.name}: title`)
  const description = localizedText(entry.description, `${entry.name}: description`)
  const metadata = pluginMetadata(entry, declarations)

  let enginesDsh
  if (entry.enginesDsh !== undefined) {
    if (typeof entry.enginesDsh !== 'string' || semver.validRange(entry.enginesDsh) === null) {
      throw new Error(`${entry.name}: enginesDsh must be a SemVer range`)
    }
    if (!semver.satisfies(config.dshVersion, entry.enginesDsh, { includePrerelease: true })) {
      throw new Error(`${entry.name}: enginesDsh ${JSON.stringify(entry.enginesDsh)} does not accept tested DSH ${config.dshVersion}`)
    }
    enginesDsh = entry.enginesDsh
  }
  let registry
  if (entry.registry !== undefined) {
    if (typeof entry.registry !== 'string' || !URL.canParse(entry.registry) || new URL(entry.registry).protocol !== 'https:') {
      throw new Error(`${entry.name}: registry must be an absolute https URL`)
    }
    registry = entry.registry
  }
  let icon
  if (entry.icon !== undefined) {
    if (typeof entry.icon !== 'string' || !URL.canParse(entry.icon) || new URL(entry.icon).protocol !== 'https:') {
      throw new Error(`${entry.name}: icon must be an absolute https URL (or omit it)`)
    }
    icon = entry.icon
  }
  let author
  if (entry.author !== undefined) {
    if (typeof entry.author !== 'string' || entry.author.trim() === '') {
      throw new Error(`${entry.name}: author must be non-empty text`)
    }
    author = entry.author.trim()
  }
  let homepage
  if (entry.homepage !== undefined) {
    if (typeof entry.homepage !== 'string' || !URL.canParse(entry.homepage)) {
      throw new Error(`${entry.name}: homepage must be an absolute URL`)
    }
    homepage = entry.homepage
  }
  let repository
  if (entry.repository !== undefined) {
    const candidate = typeof entry.repository === 'string' ? { url: entry.repository } : entry.repository
    if (!candidate || typeof candidate.url !== 'string' || !URL.canParse(candidate.url)) {
      throw new Error(`${entry.name}: repository must be a URL or { url, directory? }`)
    }
    if (candidate.directory !== undefined && (typeof candidate.directory !== 'string' || candidate.directory.trim() === '')) {
      throw new Error(`${entry.name}: repository.directory must be non-empty text`)
    }
    repository = { url: candidate.url, ...(candidate.directory ? { directory: candidate.directory } : {}) }
  }

  const source = { type: 'npm', ...(registry ? { registry } : {}) }
  return {
    name: entry.name,
    title,
    description,
    ...(icon ? { icon } : {}),
    ...(author ? { author } : {}),
    ...(homepage ? { homepage } : {}),
    ...(repository ? { repository } : {}),
    metadata,
    versions: [
      {
        version: entry.version,
        publishTimestamp: entry.publishTimestamp,
        source,
        ...(enginesDsh ? { engines: { dsh: enginesDsh } } : {}),
      },
    ],
  }
}

function buildIndex() {
  const config = readYaml('store.yaml')
  if (!config || typeof config !== 'object') throw new Error('store/store.yaml must be a mapping')
  if (typeof config.name !== 'string' || config.name.trim() === '') throw new Error('store.yaml: name is required')
  if (typeof config.dshVersion !== 'string' || semver.valid(config.dshVersion) === null) {
    throw new Error('store.yaml: dshVersion must be an exact SemVer version')
  }
  if (typeof config.site?.url !== 'string' || !config.site.url.startsWith('https://') || !config.site.url.endsWith('/')) {
    throw new Error('store.yaml: site.url must be an https URL ending with /')
  }
  for (const key of ['owner', 'repo', 'branch']) {
    if (typeof config.github?.[key] !== 'string' || config.github[key].trim() === '') {
      throw new Error(`store.yaml: github.${key} is required`)
    }
  }

  const declarations = {
    categories: declarationsOf(config.categories, 'categories'),
    labels: declarationsOf(config.labels, 'labels'),
    sortKeys: sortKeyDeclarationsOf(config.sortKeys),
  }
  const title = localizedText(config.title, 'title')
  const description = localizedText(config.description, 'description')
  const indexUrl = new URL('index.json', config.site.url).href

  const curated = readYaml('plugins.yaml')
  if (!curated || !Array.isArray(curated.plugins)) throw new Error('store/plugins.yaml must contain a plugins array')
  if (curated.plugins.length === 0) throw new Error('store/plugins.yaml has no plugins to list')

  const plugins = []
  const seen = new Set()
  for (const entry of curated.plugins) {
    if (!entry || typeof entry.name !== 'string' || entry.name.trim() === '') {
      throw new Error('store/plugins.yaml: every plugin needs a name')
    }
    if (seen.has(entry.name)) throw new Error(`store/plugins.yaml: duplicate plugin ${entry.name}`)
    seen.add(entry.name)
    if (entry.origin === 'original') {
      plugins.push(buildOriginal(entry, config, declarations))
    } else if (entry.origin === 'aggregated') {
      plugins.push(buildAggregated(entry, config, declarations))
    } else {
      throw new Error(`${entry.name}: origin must be "original" or "aggregated"`)
    }
  }

  const index = {
    format: 1,
    title,
    description,
    metadata: declarations,
    plugins,
  }
  let parsed
  try {
    parsed = parseMarketIndex(index, indexUrl)
  } catch (error) {
    throw new Error(`generated index failed validation: ${error.message}`)
  }

  const catalog = {
    name: config.name,
    dshVersion: config.dshVersion,
    indexUrl,
    repoUrl: `https://github.com/${config.github.owner}/${config.github.repo}`,
    title: parsed.title,
    description: parsed.description,
    metadata: parsed.metadata,
    plugins: parsed.plugins.map(plugin => ({
      ...plugin,
      versions: plugin.versions.map(version => ({
        ...version,
        install: marketInstallTarget(plugin.name, version),
      })),
    })),
  }

  writeFileSync(join(DIST_DIR, 'index.json'), `${JSON.stringify(parsed, null, 2)}\n`)
  writeFileSync(join(DIST_DIR, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`)
  console.log(`Built dist/index.json with ${parsed.plugins.length} plugin(s):`)
  for (const plugin of parsed.plugins) {
    const latest = plugin.versions[0]
    console.log(`  - ${plugin.name}@${latest.version} (${latest.source.type}) [${plugin.metadata.category ?? 'uncategorized'}]`)
  }
  console.log(`Index URL: ${indexUrl}`)
}

try {
  rmSync(DIST_DIR, { recursive: true, force: true })
  mkdirSync(ICONS_DIR, { recursive: true })
  buildIndex()
} catch (error) {
  console.error(`build-index: ${error.message}`)
  process.exitCode = 1
}
