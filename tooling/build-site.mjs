#!/usr/bin/env node
/**
 * Builds the static catalog site in dist/:
 *   - copies site/ (index.html, styles.css, app.js);
 *   - validates store/plugin-pages.yaml against dist/catalog.json;
 *   - renders one static detail page per listed plugin at
 *     dist/plugins/<slug>/index.html; and
 *   - writes dist/plugin-pages.json (plugin name -> { slug, path }) so the
 *     catalog cards can link to the pages.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/u
const LICENSE_RE = /^[A-Za-z0-9.+-]{1,40}$/u
const PAGE_KEYS = new Set(['plugin', 'slug', 'license', 'lede', 'helps', 'useCases', 'examples', 'limits'])
const USE_CASE_KEYS = new Set(['title', 'text'])
const EXAMPLE_KEYS = new Set(['title', 'command', 'text'])

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/gu, character => HTML_ESCAPES[character])
}

/** Escapes text, then renders paired `backtick` spans as inline code. */
function inlineText(value) {
  return escapeHtml(value).replace(/`([^`\n]+)`/gu, '<code>$1</code>')
}

function safeHttpUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function localize(value, language = 'en') {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object') return ''
  return value[language] ?? value.en ?? Object.values(value)[0] ?? ''
}

function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

function requireText(value, label, max) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} must be a non-empty string`)
  }
  const text = value.trim()
  if (text.length > max) throw new Error(`${label} must be at most ${max} characters`)
  return text
}

function requireStringList(value, label, { min, max, maxLength }) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Error(`${label} must be a list of ${min}-${max} entries`)
  }
  return value.map((item, index) => requireText(item, `${label}[${index}]`, maxLength))
}

function assertKnownKeys(object, label, allowed) {
  const unknown = Object.keys(object).filter(key => !allowed.has(key))
  if (unknown.length > 0) throw new Error(`${label}: unknown field(s): ${unknown.join(', ')}`)
}

/**
 * Validates the curated page content against the catalog plugins.
 * Returns a Map of plugin name -> { page, plugin }.
 */
export function validatePagesConfig(pages, catalog) {
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('pages must be a non-empty list')
  if (!catalog || !Array.isArray(catalog.plugins)) throw new Error('catalog must contain a plugins list')
  const pluginByName = new Map(catalog.plugins.map(plugin => [plugin?.name, plugin]))
  const byPlugin = new Map()
  const bySlug = new Map()

  for (const [index, raw] of pages.entries()) {
    const label = `pages[${index}]`
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${label} must be a mapping`)
    assertKnownKeys(raw, label, PAGE_KEYS)
    const pluginName = requireText(raw.plugin, `${label}.plugin`, 120)
    if (!pluginByName.has(pluginName)) {
      throw new Error(`${label}: plugin ${JSON.stringify(pluginName)} is not listed in the catalog`)
    }
    if (byPlugin.has(pluginName)) throw new Error(`${label}: duplicate page for plugin ${pluginName}`)
    const slug = requireText(raw.slug, `${label}.slug`, 80)
    if (!SLUG_RE.test(slug)) {
      throw new Error(`${label}: slug must be lowercase letters, digits and hyphens (1-80 characters)`)
    }
    if (bySlug.has(slug)) throw new Error(`${label}: duplicate slug ${JSON.stringify(slug)}`)
    const license = requireText(raw.license, `${label}.license`, 40)
    if (!LICENSE_RE.test(license)) {
      throw new Error(`${label}: license must be an SPDX identifier such as MIT or Apache-2.0`)
    }
    const lede = requireText(raw.lede, `${label}.lede`, 600)
    const helps = requireStringList(raw.helps, `${label}.helps`, { min: 1, max: 6, maxLength: 300 })

    if (!Array.isArray(raw.useCases) || raw.useCases.length < 1 || raw.useCases.length > 6) {
      throw new Error(`${label}.useCases must be a list of 1-6 entries`)
    }
    const useCases = raw.useCases.map((item, itemIndex) => {
      const itemLabel = `${label}.useCases[${itemIndex}]`
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${itemLabel} must be a mapping`)
      assertKnownKeys(item, itemLabel, USE_CASE_KEYS)
      return {
        title: requireText(item.title, `${itemLabel}.title`, 120),
        text: requireText(item.text, `${itemLabel}.text`, 600),
      }
    })

    if (!Array.isArray(raw.examples) || raw.examples.length < 1 || raw.examples.length > 6) {
      throw new Error(`${label}.examples must be a list of 1-6 entries`)
    }
    const examples = raw.examples.map((item, itemIndex) => {
      const itemLabel = `${label}.examples[${itemIndex}]`
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`${itemLabel} must be a mapping`)
      assertKnownKeys(item, itemLabel, EXAMPLE_KEYS)
      const example = { title: requireText(item.title, `${itemLabel}.title`, 120) }
      if (item.command !== undefined) example.command = requireText(item.command, `${itemLabel}.command`, 400)
      if (item.text !== undefined) example.text = requireText(item.text, `${itemLabel}.text`, 600)
      if (example.command === undefined && example.text === undefined) {
        throw new Error(`${itemLabel} must include text, command, or both`)
      }
      return example
    })

    const limits = requireStringList(raw.limits, `${label}.limits`, { min: 1, max: 8, maxLength: 500 })
    byPlugin.set(pluginName, { plugin: pluginName, slug, license, lede, helps, useCases, examples, limits })
    bySlug.set(slug, pluginName)
  }

  const missing = [...pluginByName.keys()].filter(name => !byPlugin.has(name))
  if (missing.length > 0) {
    throw new Error(`missing detail page for listed plugin(s): ${missing.join(', ')}`)
  }

  const out = new Map()
  for (const [name, page] of byPlugin) out.set(name, { page, plugin: pluginByName.get(name) })
  return out
}

function externalLink(url, label, attributes = '') {
  const safe = safeHttpUrl(url)
  return safe ? `<a href="${escapeHtml(safe)}"${attributes}>${escapeHtml(label)}</a>` : ''
}

function renderVersions(plugin) {
  return (plugin.versions ?? []).map(version => {
    const spec = version.install?.spec
    const command = typeof spec === 'string' && spec !== '' ? `dsh plugin --profile web add "${spec}"` : null
    const engine = version.engines?.dsh ? `<span class="meta">DSH ${escapeHtml(version.engines.dsh)}</span>` : ''
    const published = Number.isFinite(version.publishTimestamp)
      ? new Date(version.publishTimestamp * 1000).toISOString().slice(0, 10)
      : ''
    return `
      <div class="version">
        <div class="version-head"><strong>v${escapeHtml(version.version)}</strong>${engine}${published ? `<span class="meta">${escapeHtml(published)}</span>` : ''}</div>
        ${command ? `<div class="copy-row"><code class="cmd">${escapeHtml(command)}</code></div>` : ''}
      </div>`
  }).join('')
}

export function renderPluginPage({ page, plugin, catalog }) {
  const siteName = typeof catalog?.name === 'string' && catalog.name !== '' ? catalog.name : 'dsh-india'
  const title = localize(plugin.title) || plugin.name
  const description = localize(plugin.description)
  const categoryId = plugin.metadata?.category
  const categoryTitle = categoryId
    ? (localize(catalog?.metadata?.categories?.[categoryId]?.title) || categoryId)
    : ''
  const labelDeclarations = catalog?.metadata?.labels ?? {}
  const tagLabels = (plugin.metadata?.labels ?? []).map(labelId => ({
    id: labelId,
    title: localize(labelDeclarations[labelId]?.title) || labelId,
  }))
  const latest = plugin.versions?.[0] ?? {}
  const iconUrl = safeHttpUrl(plugin.icon)
  let defaultIcon = null
  try {
    defaultIcon = safeHttpUrl(new URL('icons/dsh-india-ids.svg', catalog.indexUrl).href)
  } catch {
    defaultIcon = null
  }
  const repositoryUrl = safeHttpUrl(plugin.repository?.url)
  const homepageUrl = safeHttpUrl(plugin.homepage)
  const sourceType = latest.source?.type === 'npm'
    ? 'npm registry'
    : latest.source?.type === 'git'
      ? 'Git repository (dsh-india)'
      : 'unknown'

  const tagsMarkup = [
    categoryTitle ? `<span class="label cat">${escapeHtml(categoryTitle)}</span>` : '',
    ...tagLabels.map(label => (
      `<span class="label${label.id === 'sensitive' ? ' sensitive' : ''}">${escapeHtml(label.title)}</span>`
    )),
  ].filter(Boolean).join('')

  const linksMarkup = [
    externalLink(repositoryUrl, 'Source code', ' rel="noopener noreferrer"'),
    homepageUrl && homepageUrl !== repositoryUrl
      ? externalLink(homepageUrl, 'Homepage', ' rel="noopener noreferrer"')
      : '',
  ].filter(Boolean).join('')

  const helps = page.helps.map(item => `<li>${inlineText(item)}</li>`).join('\n        ')
  const useCases = page.useCases.map(item => `
          <article class="usecase">
            <h3>${escapeHtml(item.title)}</h3>
            <p>${inlineText(item.text)}</p>
          </article>`).join('')
  const examples = page.examples.map(item => `
          <div class="example">
            <h3>${escapeHtml(item.title)}</h3>
            ${item.command ? `<pre class="example-cmd"><code>${escapeHtml(item.command)}</code></pre>` : ''}
            ${item.text ? `<p>${inlineText(item.text)}</p>` : ''}
          </div>`).join('')
  const limits = page.limits.map(item => `<li>${inlineText(item)}</li>`).join('\n        ')

  const publishedLatest = Number.isFinite(latest.publishTimestamp)
    ? new Date(latest.publishTimestamp * 1000).toISOString().slice(0, 10)
    : ''

  const descriptionMeta = escapeHtml(truncate(page.lede.replace(/`/gu, ''), 158))
  const pageTitle = `${escapeHtml(title)} — ${escapeHtml(siteName)}`
  const favicon = iconUrl ?? defaultIcon
  const catalogSummary = description && description !== page.lede
    ? `<p class="plugin-desc">${inlineText(description)}</p>`
    : ''

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${pageTitle}</title>
  <meta name="description" content="${descriptionMeta}">
  <meta name="color-scheme" content="light dark">
  ${favicon ? `<link rel="icon" href="${escapeHtml(favicon)}" type="image/svg+xml">` : ''}
  <link rel="stylesheet" href="../../styles.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="top">
    <div class="wrap top-row">
      <a class="brand" href="../../"><span class="brand-mark" aria-hidden="true"></span><span>${escapeHtml(siteName)}</span></a>
      <nav class="top-nav" aria-label="Site">
        <a href="../../">All plugins</a>
        ${externalLink(catalog.indexUrl, 'Index source')}
        ${externalLink(catalog.repoUrl, 'GitHub', ' rel="noopener noreferrer"')}
      </nav>
    </div>
  </header>

  <main id="main" class="wrap plugin-page">
    <nav class="crumbs" aria-label="Breadcrumb">
      <a href="../../">All plugins</a>
      ${categoryTitle ? `<span aria-hidden="true">/</span><span>${escapeHtml(categoryTitle)}</span>` : ''}
      <span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(title)}</span>
    </nav>

    <header class="plugin-hero">
      <div class="plugin-icon" aria-hidden="true">
        ${iconUrl ? `<img src="${escapeHtml(iconUrl)}" alt="" width="64" height="64">` : `<span>${escapeHtml(title.slice(0, 1).toUpperCase())}</span>`}
      </div>
      <div class="plugin-headings">
        <h1>${escapeHtml(title)}</h1>
        <code class="pkg">${escapeHtml(plugin.name)}</code>
        <p class="plugin-lede">${inlineText(page.lede)}</p>
        ${catalogSummary}
        ${tagsMarkup ? `<div class="tags">${tagsMarkup}</div>` : ''}
        ${linksMarkup ? `<div class="card-links">${linksMarkup}</div>` : ''}
      </div>
    </header>

    <section class="panel" aria-labelledby="install-title">
      <h2 id="install-title">Install in DeepSeek Harness</h2>
      <p class="fine">Add the store index first using the <a href="../../#setup">setup steps</a>, or install this plugin directly with the pinned command${(plugin.versions ?? []).length > 1 ? 's' : ''} below.</p>
      <div class="versions">${renderVersions(plugin)}</div>
    </section>

    <section class="detail-section" aria-labelledby="helps-title">
      <h2 id="helps-title">How it helps</h2>
      <ul class="helps">
        ${helps}
      </ul>
    </section>

    <section class="detail-section" aria-labelledby="usecases-title">
      <h2 id="usecases-title">Use cases</h2>
      <div class="usecase-grid">${useCases}
      </div>
    </section>

    <section class="detail-section" aria-labelledby="examples-title">
      <h2 id="examples-title">Examples</h2>
      <div class="examples">${examples}
      </div>
    </section>

    <section class="detail-section" aria-labelledby="limits-title">
      <h2 id="limits-title">Limits and things to know</h2>
      <ul class="limits">
        ${limits}
      </ul>
    </section>

    <section class="panel" aria-labelledby="listing-title">
      <h2 id="listing-title">Listing details</h2>
      <dl class="facts">
        <div><dt>License</dt><dd>${escapeHtml(page.license)}</dd></div>
        <div><dt>Category</dt><dd>${escapeHtml(categoryTitle || 'Uncategorised')}</dd></div>
        <div><dt>Labels</dt><dd>${tagLabels.length > 0 ? tagLabels.map(label => escapeHtml(label.title)).join(', ') : '—'}</dd></div>
        <div><dt>Version</dt><dd>v${escapeHtml(latest.version ?? 'unknown')}${latest.engines?.dsh ? ` (DSH ${escapeHtml(latest.engines.dsh)})` : ''}${publishedLatest ? ` · ${escapeHtml(publishedLatest)}` : ''}</dd></div>
        ${typeof plugin.author === 'string' && plugin.author !== '' ? `<div><dt>Author</dt><dd>${escapeHtml(plugin.author)}</dd></div>` : ''}
        <div><dt>Source</dt><dd>${escapeHtml(sourceType)}</dd></div>
      </dl>
      <p class="fine">This page is a curated guide generated from the store's <code>plugin-pages.yaml</code> and the catalog metadata. Listing means original or aggregated-and-verified as described in the <a href="../../#trust">store trust policy</a>; verification limits are kept on each entry and in the <a href="${escapeHtml(safeHttpUrl(catalog.repoUrl) ?? 'https://github.com/srikanthlogic/dsh-india')}" rel="noopener noreferrer">repository README</a>.</p>
    </section>
  </main>

  <footer class="wrap footer">
    <p>Unofficial community project; not affiliated with DeepSeek or any Government of India body. ${externalLink(catalog.repoUrl, 'Store source and policy', ' rel="noopener noreferrer"')} · MIT.</p>
  </footer>
</body>
</html>
`
}

export function buildSite({ root = ROOT, distDir = join(root, 'dist') } = {}) {
  if (!existsSync(join(distDir, 'index.json')) || !existsSync(join(distDir, 'catalog.json'))) {
    throw new Error('dist/index.json or dist/catalog.json is missing; run "npm run build:index" first')
  }
  const catalog = JSON.parse(readFileSync(join(distDir, 'catalog.json'), 'utf8'))
  const pagesPath = join(root, 'store', 'plugin-pages.yaml')
  if (!existsSync(pagesPath)) throw new Error('store/plugin-pages.yaml is missing')
  const raw = parseYaml(readFileSync(pagesPath, 'utf8'))
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pages)) {
    throw new Error('store/plugin-pages.yaml must contain a pages list')
  }
  const pages = validatePagesConfig(raw.pages, catalog)

  cpSync(join(root, 'site'), distDir, { recursive: true })
  const outDir = join(distDir, 'plugins')
  rmSync(outDir, { recursive: true, force: true })
  const manifest = {}
  for (const { page, plugin } of pages.values()) {
    const target = join(outDir, page.slug)
    mkdirSync(target, { recursive: true })
    writeFileSync(join(target, 'index.html'), renderPluginPage({ page, plugin, catalog }))
    manifest[plugin.name] = { slug: page.slug, path: `plugins/${page.slug}/` }
  }
  writeFileSync(join(distDir, 'plugin-pages.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(join(distDir, '.nojekyll'), '')
  return { pages: manifest }
}

const invokedDirectly = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (invokedDirectly) {
  try {
    const { pages } = buildSite()
    console.log(`Built dist/ site files (index.html, styles.css, app.js) and ${Object.keys(pages).length} plugin page(s) under dist/plugins/`)
  } catch (error) {
    console.error(`build-site: ${error.message}`)
    process.exitCode = 1
  }
}
