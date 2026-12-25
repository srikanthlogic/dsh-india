import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { stringify as stringifyYaml, parse as parseYaml } from 'yaml'
import {
  buildSite,
  escapeHtml,
  renderPluginPage,
  validatePagesConfig,
} from '../build-site.mjs'
import { loadFonts } from '../../plugins/locales/scripts/build-client.mjs'

const REPO_ROOT = join(import.meta.dirname, '..', '..')

function validPage(overrides = {}) {
  return {
    plugin: 'test-plugin',
    slug: 'test-plugin',
    license: 'MIT',
    lede: 'A test plugin for the store pages.',
    helps: ['First benefit.', 'Second benefit.'],
    useCases: [{ title: 'Use one', text: 'Do the first thing.' }],
    examples: [{ title: 'Run it', command: 'test_tool({ value: 1 })', text: 'Returns a result.' }],
    limits: ['Only a test fixture.'],
    ...overrides,
  }
}

function validPlugin(overrides = {}) {
  return {
    name: 'test-plugin',
    title: { en: 'Test Plugin', hi: 'टेस्ट प्लगइन' },
    description: { en: 'Catalog description of the test plugin.', hi: 'विवरण' },
    icon: 'https://example.test/icons/test-plugin.svg',
    author: 'Test Author',
    homepage: 'https://example.test/home#readme',
    repository: { url: 'https://example.test/repo' },
    metadata: { category: 'india-data', labels: ['verified', 'original'], keywords: ['test'] },
    versions: [
      {
        version: '0.1.0',
        publishTimestamp: 1798193199,
        source: { type: 'git', commit: 'abc', path: 'plugins/test-plugin' },
        engines: { dsh: '^0.4.0-alpha.1' },
        install: { spec: 'git+https://example.test/repo.git#abc&path:/plugins/test-plugin' },
      },
    ],
    ...overrides,
  }
}

function validCatalog(overrides = {}) {
  return {
    name: 'dsh-india',
    dshVersion: '0.4.0-alpha.1',
    indexUrl: 'https://example.test/dsh-india/index.json',
    repoUrl: 'https://example.test/dsh-india',
    title: { en: 'Test store' },
    description: { en: 'Test store description' },
    metadata: {
      categories: { 'india-data': { title: { en: 'India data', hi: 'भारतीय डेटा' } } },
      labels: {
        verified: { title: { en: 'Verified', hi: 'सत्यापित' } },
        original: { title: { en: 'Original', hi: 'मूल' } },
      },
    },
    plugins: [validPlugin()],
    ...overrides,
  }
}

test('curated plugin pages cover every listed store plugin exactly once', () => {
  const storePlugins = parseYaml(readFileSync(new URL('../../store/plugins.yaml', import.meta.url), 'utf8')).plugins
  const pages = parseYaml(readFileSync(new URL('../../store/plugin-pages.yaml', import.meta.url), 'utf8')).pages
  assert.equal(storePlugins.length, 10)
  assert.equal(pages.length, 10)
  const result = validatePagesConfig(pages, { plugins: storePlugins.map(plugin => ({ name: plugin.name })) })
  assert.equal(result.size, 10)
  for (const plugin of storePlugins) assert.ok(result.has(plugin.name), `missing page for ${plugin.name}`)
  for (const page of pages) assert.ok(storePlugins.some(plugin => plugin.name === page.plugin), `unknown page plugin ${page.plugin}`)
  assert.equal(new Set(pages.map(page => page.slug)).size, pages.length)
  assert.ok(pages.some(page => page.plugin === 'dsh-india-aiwatchdog' && page.slug === 'aiwatchdog'))
})

test('validatePagesConfig rejects missing, extra, duplicate and unsafe pages', () => {
  const catalog = validCatalog()
  assert.throws(() => validatePagesConfig([], catalog), /pages must be a non-empty list/)
  assert.throws(() => validatePagesConfig(null, catalog), /pages must be a non-empty list/)
  assert.throws(() => validatePagesConfig([validPage({ plugin: 'other-plugin' })], catalog), /not listed in the catalog/)
  assert.throws(
    () => validatePagesConfig([validPage({ slug: 'a' }), validPage({ slug: 'b' })], catalog),
    /duplicate page for plugin test-plugin/,
  )
  const twoPlugins = validCatalog({
    plugins: [validPlugin(), validPlugin({ name: 'second-plugin' })],
  })
  assert.throws(
    () => validatePagesConfig([validPage()], twoPlugins),
    /missing detail page for listed plugin\(s\): second-plugin/,
  )
  assert.throws(
    () => validatePagesConfig([validPage({ slug: 'same' }), validPage({ plugin: 'second-plugin', slug: 'same' })], twoPlugins),
    /duplicate slug "same"/,
  )
  for (const slug of ['Bad', 'UPPER', 'with space', 'a/b', '-leading', 'trailing-', '']) {
    assert.throws(() => validatePagesConfig([validPage({ slug })], catalog), /slug/, JSON.stringify(slug))
  }
  assert.throws(() => validatePagesConfig([validPage({ extra: true })], catalog), /unknown field\(s\): extra/)
  assert.throws(() => validatePagesConfig([validPage({ plugin: '' })], catalog), /plugin/)
  assert.throws(() => validatePagesConfig([{ ...validPage(), useCases: 'nope' }], catalog), /useCases/)
  assert.throws(() => validatePagesConfig([{ ...validPage(), examples: 'nope' }], catalog), /examples/)
})

test('validatePagesConfig rejects empty content, bad licenses and examples without content', () => {
  const catalog = validCatalog()
  assert.equal(validatePagesConfig([validPage()], catalog).size, 1)
  const cases = [
    [{ ...validPage(), license: 'not a license!' }, /license/],
    [{ ...validPage(), license: '' }, /license/],
    [{ ...validPage(), lede: '   ' }, /lede/],
    [{ ...validPage(), helps: [] }, /helps/],
    [{ ...validPage(), helps: ['ok', 4] }, /helps\[1\]/],
    [{ ...validPage(), useCases: [] }, /useCases/],
    [{ ...validPage(), useCases: [{ title: 'Only a title' }] }, /useCases\[0\]\.text/],
    [{ ...validPage(), useCases: [{ title: 'x', text: 'y', extra: 1 }] }, /unknown field\(s\): extra/],
    [{ ...validPage(), useCases: [{ title: '', text: 'y' }] }, /useCases\[0\]\.title/],
    [{ ...validPage(), examples: [] }, /examples/],
    [{ ...validPage(), examples: [{ title: 'Nothing else' }] }, /must include text, command, or both/],
    [{ ...validPage(), examples: [{ title: 'x', extra: 1, text: 'y' }] }, /unknown field\(s\): extra/],
    [{ ...validPage(), limits: [] }, /limits/],
    [{ ...validPage(), limits: [''] }, /limits\[0\]/],
  ]
  for (const [page, pattern] of cases) {
    assert.throws(() => validatePagesConfig([page], catalog), pattern, JSON.stringify(page))
  }
})

test('renderPluginPage renders the curated sections, install command and listing metadata', () => {
  const page = validPage()
  const plugin = validPlugin()
  const html = renderPluginPage({ page, plugin, catalog: validCatalog() })

  assert.match(html, /^<!doctype html>\n<html lang="en">/)
  assert.match(html, /<title>Test Plugin — dsh-india<\/title>/)
  assert.match(html, /<meta name="description" content="A test plugin for the store pages\.">/)
  assert.match(html, /<link rel="icon" href="https:\/\/example\.test\/icons\/test-plugin\.svg" type="image\/svg\+xml">/)
  assert.match(html, /<link rel="stylesheet" href="\.\.\/\.\.\/styles\.css">/)
  assert.equal((html.match(/<h1>/gu) ?? []).length, 1)
  assert.match(html, /<h1>Test Plugin<\/h1>/)
  assert.match(html, /<code class="pkg">test-plugin<\/code>/)
  assert.match(html, /<p class="plugin-lede">A test plugin for the store pages\.<\/p>/)
  assert.match(html, /<p class="plugin-desc">Catalog description of the test plugin\.<\/p>/)
  assert.match(html, /<span class="label cat">India data<\/span>/)
  assert.match(html, /<span class="label">Verified<\/span><span class="label">Original<\/span>/)
  assert.match(html, /dsh plugin --profile web add &quot;git\+https:\/\/example\.test\/repo\.git#abc&amp;path:\/plugins\/test-plugin&quot;/)
  assert.match(html, /<span class="meta">DSH \^0\.4\.0-alpha\.1<\/span>/)
  assert.match(html, /<strong>v0\.1\.0<\/strong>/)
  assert.match(html, /<h2 id="helps-title">How it helps<\/h2>/)
  assert.match(html, /<li>First benefit\.<\/li>\s*<li>Second benefit\.<\/li>/)
  assert.match(html, /<h2 id="usecases-title">Use cases<\/h2>/)
  assert.match(html, /<article class="usecase">\s*<h3>Use one<\/h3>\s*<p>Do the first thing\.<\/p>\s*<\/article>/)
  assert.match(html, /<h2 id="examples-title">Examples<\/h2>/)
  assert.match(html, /<h3>Run it<\/h3>\s*<pre class="example-cmd"><code>test_tool\(\{ value: 1 \}\)<\/code><\/pre>\s*<p>Returns a result\.<\/p>/)
  assert.match(html, /<h2 id="limits-title">Limits and things to know<\/h2>/)
  assert.match(html, /<li>Only a test fixture\.<\/li>/)
  assert.match(html, /<dt>License<\/dt><dd>MIT<\/dd>/)
  assert.match(html, /<dt>Category<\/dt><dd>India data<\/dd>/)
  assert.match(html, /<dt>Labels<\/dt><dd>Verified, Original<\/dd>/)
  assert.match(html, /<dt>Author<\/dt><dd>Test Author<\/dd>/)
  assert.match(html, /<dt>Source<\/dt><dd>Git repository \(dsh-india\)<\/dd>/)
  assert.match(html, /<a href="\.\.\/\.\.\/">All plugins<\/a>/)
  assert.match(html, /class="skip-link" href="#main"/)
  assert.match(html, /<a href="https:\/\/example\.test\/repo" rel="noopener noreferrer">Source code<\/a>/)
  assert.match(html, /<a href="https:\/\/example\.test\/home#readme" rel="noopener noreferrer">Homepage<\/a>/)
  assert.match(html, /<a href="https:\/\/example\.test\/dsh-india\/index\.json">Index source<\/a>/)

  const inlinePage = validPage({
    helps: ['Use `code` here', 'Tag `<b>` stays text'],
    limits: ['Run `a & b` once'],
  })
  const inlineHtml = renderPluginPage({ page: inlinePage, plugin, catalog: validCatalog() })
  assert.match(inlineHtml, /<li>Use <code>code<\/code> here<\/li>/)
  assert.match(inlineHtml, /<li>Tag <code>&lt;b&gt;<\/code> stays text<\/li>/)
  assert.match(inlineHtml, /<li>Run <code>a &amp; b<\/code> once<\/li>/)
})

test('renderPluginPage escapes text and drops unsafe catalog URLs', () => {
  const page = validPage({
    plugin: 'xss-plugin',
    slug: 'xss',
    lede: '<script>alert("lede")</script>',
    helps: ['<img src=x onerror=alert(1)>'],
    useCases: [{ title: '<b>case</b>', text: '"quoted" & <i>italic</i>' }],
    examples: [{ title: 'cmd', command: 'alert(1) & <tag>' }],
    limits: ['</ul><script>bad()</script>'],
  })
  const plugin = validPlugin({
    name: 'xss-plugin',
    title: { en: 'XSS <i>Plugin</i>' },
    description: { en: 'Desc <b>bold</b>' },
    icon: 'javascript:alert(1)',
    homepage: 'javascript:alert(2)',
    repository: { url: 'data:text/plain,hello' },
    author: '<img src=x>',
    versions: [
      {
        version: '1.0.0',
        publishTimestamp: 1798193199,
        source: { type: 'npm' },
        engines: { dsh: '>=0.2.0-rc.1' },
        install: { spec: 'pkg@1.0.0' },
      },
    ],
    metadata: { category: 'india-data', labels: ['verified'] },
  })
  const catalog = validCatalog({ plugins: [plugin] })
  const html = renderPluginPage({ page, plugin, catalog })

  assert.equal(html.includes('<script>'), false)
  assert.equal(html.includes('<img src=x onerror'), false)
  assert.equal(html.includes('href="javascript:'), false)
  assert.equal(html.includes('href="data:'), false)
  assert.equal(html.includes('<b>case</b>'), false)
  assert.equal(html.includes('Source code'), false)
  assert.equal(html.includes('>Homepage<'), false)
  assert.match(html, /&lt;script&gt;alert\(&quot;lede&quot;\)&lt;\/script&gt;/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.match(html, /&lt;b&gt;case&lt;\/b&gt;/)
  assert.match(html, /&quot;quoted&quot; &amp; &lt;i&gt;italic&lt;\/i&gt;/)
  assert.match(html, /alert\(1\) &amp; &lt;tag&gt;/)
  assert.match(html, /<h1>XSS &lt;i&gt;Plugin&lt;\/i&gt;<\/h1>/)
  assert.match(html, /<p class="plugin-desc">Desc &lt;b&gt;bold&lt;\/b&gt;<\/p>/)
  assert.match(html, /<div class="plugin-icon" aria-hidden="true">\s*<span>X<\/span>/)
  assert.match(html, /<link rel="icon" href="https:\/\/example\.test\/dsh-india\/icons\/dsh-india-ids\.svg"/)
  assert.match(html, /<dt>Source<\/dt><dd>npm registry<\/dd>/)
  assert.match(html, /<dt>Author<\/dt><dd>&lt;img src=x&gt;<\/dd>/)
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
})

test('renderPluginPage handles missing optional metadata and multiple versions', () => {
  const page = validPage({
    examples: [{ title: 'Prose only', text: 'No command block for this one.' }],
  })
  const plugin = validPlugin({
    name: 'minimal-plugin',
    title: 'Minimal Plugin',
    description: 'Plain description',
    icon: undefined,
    homepage: 'https://example.test/repo',
    repository: { url: 'https://example.test/repo' },
    metadata: {},
    author: undefined,
    versions: [
      { version: '0.2.0', publishTimestamp: 1798193199, source: { type: 'git' }, install: { spec: 'git+https://example.test/repo.git#abc&path:/plugins/x' } },
      { version: '0.1.0', source: { type: 'git' }, install: { spec: 'git+https://example.test/repo.git#old&path:/plugins/x' } },
    ],
  })
  const catalog = validCatalog({ plugins: [plugin] })
  const html = renderPluginPage({ page, plugin, catalog })

  assert.match(html, /<h1>Minimal Plugin<\/h1>/)
  assert.match(html, /<p class="plugin-lede">A test plugin for the store pages\.<\/p>/)
  assert.match(html, /<p class="plugin-desc">Plain description<\/p>/)
  assert.equal(html.includes('<span class="label cat">'), false)
  assert.match(html, /<dt>Category<\/dt><dd>Uncategorised<\/dd>/)
  assert.match(html, /<dt>Labels<\/dt><dd>—<\/dd>/)
  assert.equal(html.includes('<dt>Author</dt>'), false)
  assert.equal((html.match(/Source code<\/a>/gu) ?? []).length, 1)
  assert.equal(html.includes('>Homepage<'), false)
  assert.match(html, /v0\.2\.0/)
  assert.match(html, /v0\.1\.0/)
  assert.equal((html.match(/<div class="copy-row">/gu) ?? []).length, 2)
  assert.match(html, /<h3>Prose only<\/h3>\s*<p>No command block for this one\.<\/p>\s*<\/div>/)
  assert.equal(/<pre class="example-cmd">/u.test(html), false)
})

test('buildSite copies the site, renders pages, writes the manifest and removes stale pages', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-india-site-'))
  try {
    mkdirSync(join(root, 'site'), { recursive: true })
    writeFileSync(join(root, 'site', 'index.html'), '<!doctype html><title>catalog shell</title>')
    writeFileSync(join(root, 'site', 'styles.css'), 'body{}')
    writeFileSync(join(root, 'site', 'app.js'), 'console.log(1)')
    mkdirSync(join(root, 'store'), { recursive: true })
    writeFileSync(join(root, 'store', 'plugin-pages.yaml'), stringifyYaml({ pages: [validPage()] }))
    mkdirSync(join(root, 'dist', 'plugins', 'stale'), { recursive: true })
    writeFileSync(join(root, 'dist', 'index.json'), JSON.stringify({ format: 1 }))
    writeFileSync(join(root, 'dist', 'catalog.json'), JSON.stringify(validCatalog()))
    writeFileSync(join(root, 'dist', 'plugins', 'stale', 'index.html'), 'old')
    writeFileSync(join(root, 'dist', '.nojekyll'), 'old')

    const result = buildSite({ root })
    assert.deepEqual(result.pages, {
      'test-plugin': { slug: 'test-plugin', path: 'plugins/test-plugin/' },
    })
    const pageHtml = readFileSync(join(root, 'dist', 'plugins', 'test-plugin', 'index.html'), 'utf8')
    assert.match(pageHtml, /<h1>Test Plugin<\/h1>/)
    assert.equal(readFileSync(join(root, 'dist', 'index.html'), 'utf8'), '<!doctype html><title>catalog shell</title>')
    assert.equal(readFileSync(join(root, 'dist', 'styles.css'), 'utf8'), 'body{}')
    assert.equal(readFileSync(join(root, 'dist', 'app.js'), 'utf8'), 'console.log(1)')
    assert.equal(existsSync(join(root, 'dist', 'plugins', 'stale')), false)
    assert.equal(existsSync(join(root, 'dist', 'index.json')), true)
    assert.equal(existsSync(join(root, 'dist', 'catalog.json')), true)
    assert.equal(existsSync(join(root, 'dist', '.nojekyll')), true)
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'dist', 'plugin-pages.json'), 'utf8')), {
      'test-plugin': { slug: 'test-plugin', path: 'plugins/test-plugin/' },
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('buildSite requires built catalog data and complete page coverage before writing', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-india-site-'))
  try {
    mkdirSync(join(root, 'site'), { recursive: true })
    writeFileSync(join(root, 'site', 'index.html'), 'x')
    mkdirSync(join(root, 'dist'), { recursive: true })
    assert.throws(() => buildSite({ root }), /dist\/index\.json or dist\/catalog\.json is missing; run "npm run build:index" first/)

    writeFileSync(join(root, 'dist', 'index.json'), '{}')
    writeFileSync(join(root, 'dist', 'catalog.json'), JSON.stringify(validCatalog()))
    assert.throws(() => buildSite({ root }), /store\/plugin-pages\.yaml is missing/)

    mkdirSync(join(root, 'store'), { recursive: true })
    writeFileSync(join(root, 'store', 'plugin-pages.yaml'), stringifyYaml({ pages: [validPage({ plugin: 'unknown-plugin' })] }))
    assert.throws(() => buildSite({ root }), /not listed in the catalog/)

    writeFileSync(join(root, 'store', 'plugin-pages.yaml'), stringifyYaml({ pages: [] }))
    assert.throws(() => buildSite({ root }), /non-empty list/)

    writeFileSync(join(root, 'store', 'plugin-pages.yaml'), stringifyYaml({ notpages: [] }))
    assert.throws(() => buildSite({ root }), /must contain a pages list/)

    assert.equal(existsSync(join(root, 'dist', 'index.html')), false)
    assert.equal(existsSync(join(root, 'dist', 'plugin-pages.json')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('site styles declare the bundled OFL script webfonts on demand', () => {
  const css = readFileSync(join(REPO_ROOT, 'site', 'styles.css'), 'utf8')
  const faces = [...css.matchAll(/@font-face\s*\{([\s\S]*?)\}/gu)].map(match => match[1])
  assert.equal(faces.length, 8)
  const pluginFonts = new Map(Object.values(loadFonts()).map(font => [font.file, font]))
  const seen = new Set()
  for (const face of faces) {
    assert.match(face, /font-family:\s*"dsh-india-indic"/u)
    assert.match(face, /font-style:\s*normal/u)
    assert.match(face, /font-weight:\s*400 700/u)
    assert.match(face, /font-display:\s*swap/u)
    const file = /url\("fonts\/([^"]+)"\)/u.exec(face)?.[1]
    assert.ok(file, 'face must point at site/fonts/')
    assert.equal(seen.has(file), false, `duplicate face for ${file}`)
    seen.add(file)
    const bundled = readFileSync(join(REPO_ROOT, 'site', 'fonts', file))
    const revision = /-([0-9a-f]{12})\.woff2$/u.exec(file)?.[1]
    assert.ok(revision)
    assert.equal(createHash('sha1').update(bundled).digest('hex').slice(0, 12), revision)
    const pluginFont = pluginFonts.get(file)
    assert.ok(pluginFont, `${file} must match a font bundled by the locales plugin`)
    assert.ok(bundled.equals(readFileSync(join(REPO_ROOT, 'plugins', 'locales', 'lib', 'assets', 'fonts', file))))
    const range = /unicode-range:\s*([^;]+);/u.exec(face)?.[1]
    assert.equal(range, pluginFont.unicodeRange, `unicode-range for ${file} must match the plugin`)
    const base = file.replace(/-[0-9a-f]{12}\.woff2$/u, '')
    assert.ok(existsSync(join(REPO_ROOT, 'site', 'fonts', 'licenses', `${base}-OFL.txt`)), `OFL license for ${file}`)
  }
  assert.equal(seen.size, 8)
  assert.ok(existsSync(join(REPO_ROOT, 'site', 'fonts', 'README.md')))
  assert.match(css, /:root \{[\s\S]*?font-family: "dsh-india-indic", system-ui/u)
  assert.match(css, /\.copy-row code \{[^}]*font-family: "dsh-india-indic", ui-monospace/u)
  assert.match(css, /\.example-cmd \{[^}]*font-family: "dsh-india-indic", ui-monospace/u)
})
