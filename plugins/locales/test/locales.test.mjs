import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createContext, runInContext } from 'node:vm'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildClientSource, LANGUAGES, loadFonts, loadTranslations } from '../scripts/build-client.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CLIENT = join(ROOT, 'lib', 'client.js')
const SCRIPT = join(ROOT, 'scripts', 'build-client.mjs')

function loadClient() {
  let definition
  const headChildren = []
  const document = {
    documentElement: { dir: '', lang: '' },
    head: {
      children: headChildren,
      appendChild(node) {
        headChildren.push(node)
        return node
      },
    },
    createElement(tag) {
      const element = {
        tagName: String(tag).toUpperCase(),
        id: '',
        textContent: '',
        remove() {
          const index = headChildren.indexOf(element)
          if (index >= 0) headChildren.splice(index, 1)
        },
      }
      return element
    },
  }
  const warnings = []
  const timers = new Map()
  let nextTimerId = 1
  const flushTimers = () => {
    let count = 0
    while (timers.size > 0) {
      const [id, timer] = timers.entries().next().value
      timers.delete(id)
      timer.callback()
      count += 1
      if (count > 1000) throw new Error('timer loop did not settle')
    }
    return count
  }
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document,
    console: { warn: (...parts) => warnings.push(parts.join(' ')) },
    setTimeout(callback) {
      const id = nextTimerId
      nextTimerId += 1
      timers.set(id, { callback })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
  }
  createContext(sandbox)
  runInContext(readFileSync(CLIENT, 'utf8'), sandbox, { timeout: 5000 })
  assert.equal(definition.id, 'dsh-india-locales')
  const required = []
  const exports = definition.factory(id => { required.push(id); throw new Error(`unexpected require ${id}`) })
  return { exports, definition, document, headChildren, warnings, required, timers, flushTimers }
}

class FakeLocale {
  constructor() {
    this.languages = new Map([
      ['en', { id: 'en', label: 'English' }],
      ['zh', { id: 'zh', label: '中文', fallback: 'en' }],
    ])
    this.dictionaries = new Map()
    this.listeners = new Set()
    this.active = 'en'
  }

  getLocale() {
    return { active: this.active, locales: [...this.languages.values()], revision: 0 }
  }

  addLanguage(input) {
    if (this.languages.has(input.id.toLowerCase())) throw new Error(`locale "${input.id}" is already registered`)
    if (!this.languages.has(input.fallback)) throw new Error(`locale fallback "${input.fallback}" is not registered`)
    const entry = Object.freeze({ ...input })
    this.languages.set(input.id.toLowerCase(), entry)
    return () => { if (this.languages.get(input.id.toLowerCase()) === entry) this.languages.delete(input.id.toLowerCase()) }
  }

  register(namespace, locale, dictionary) {
    const key = `${namespace}\0${locale.toLowerCase()}`
    if (this.dictionaries.has(key)) throw new Error(`locale namespace "${namespace}" already has locale "${locale}"`)
    this.dictionaries.set(key, dictionary)
    return () => { if (this.dictionaries.get(key) === dictionary) this.dictionaries.delete(key) }
  }

  on(event, listener) {
    assert.equal(event, 'locale/change')
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  switchTo(id) {
    this.active = id
    for (const listener of [...this.listeners]) listener({ active: id })
  }
}

function fakeContext(locale) {
  const disposers = []
  const ctx = {
    locale,
    effect(execute) {
      const disposer = execute()
      disposers.push(disposer)
      return disposer
    },
    on(event, listener) {
      return locale.on(event, listener)
    },
  }
  return {
    ctx,
    dispose() {
      while (disposers.length > 0) {
        const disposer = disposers.pop()
        if (typeof disposer === 'function') disposer()
      }
    },
  }
}

test('lib/client.js is generated from the committed translation files', () => {
  assert.equal(readFileSync(CLIENT, 'utf8'), buildClientSource().source)
  const check = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' })
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stdout, /up to date/u)
})

test('bundled script webfonts match their content revisions and package exports', () => {
  const fonts = loadFonts()
  assert.deepEqual(Object.keys(fonts), ['hi', 'bn', 'ur', 'ta', 'te'])
  for (const [language, font] of Object.entries(fonts)) {
    assert.equal(font.family, 'dsh-india-indic')
    assert.equal(font.weight, '400 700')
    assert.match(font.url, /^plugins\/dsh-india-locales\/assets\/fonts\/noto-sans-[a-z]+-[0-9a-f]{12}\.woff2$/u)
    assert.match(font.unicodeRange, /^U\+[0-9A-F,-]+(?:, U\+[0-9A-F,-]+)*$/u)
    const file = join(ROOT, 'lib', 'assets', 'fonts', font.file)
    assert.ok(existsSync(file), `${language} font asset is missing`)
    const revision = /-([0-9a-f]{12})\.woff2$/u.exec(font.file)?.[1]
    assert.ok(revision)
    assert.equal(createHash('sha1').update(readFileSync(file)).digest('hex').slice(0, 12), revision)
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.equal(pkg.exports['./assets/*'], './lib/assets/*')
  assert.ok(pkg.files.includes('lib'), 'the npm package must include lib/assets')
  assert.ok(pkg.files.includes('LICENSES'), 'the npm package must include the OFL notices')
  for (const entry of ['LICENSES', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(existsSync(join(ROOT, entry)), entry)
  }
  assert.match(readFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8'), /Noto Sans Tamil[\s\S]*Open Font License 1\.1/u)
})

test('bundled script webfonts are declared on demand and removed on disposal', () => {
  const { exports, headChildren } = loadClient()
  const locale = new FakeLocale()
  const { ctx, dispose } = fakeContext(locale)
  exports.apply(ctx)

  assert.equal(headChildren.length, 1)
  const style = headChildren[0]
  assert.equal(style.tagName, 'STYLE')
  assert.equal(style.id, 'dsh-india-locales-fonts')
  const css = style.textContent
  assert.equal((css.match(/@font-face\{/gu) ?? []).length, 5)
  for (const file of ['noto-sans-devanagari', 'noto-sans-bengali', 'noto-sans-arabic', 'noto-sans-tamil', 'noto-sans-telugu']) {
    assert.match(css, new RegExp(`url\\("plugins/dsh-india-locales/assets/fonts/${file}-[0-9a-f]{12}\\.woff2"\\) format\\("woff2"\\)`, 'u'))
  }
  assert.match(css, /font-family:"dsh-india-indic";src:url\("plugins/u)
  assert.match(css, /font-display:swap;unicode-range:U\+0900-097F/u)
  assert.match(css, /html body\{--dsw-font-family:"dsh-india-indic", var\(--dsh-font-family-text/u)
  assert.match(css, /--ds-font-family-code:"dsh-india-indic", var\(--dsh-font-family-code/u)
  // The CSS is static and applies at every locale; unicode-range decides
  // which face the browser actually fetches.
  locale.switchTo('ta')
  assert.equal(headChildren.length, 1)
  assert.equal(headChildren[0].textContent, css)

  dispose()
  assert.equal(headChildren.length, 0)
})

test('dictionary sources validate and keep expected coverage', () => {
  const { data, counts } = loadTranslations()
  assert.deepEqual(Object.keys(data), LANGUAGES.map(language => language.id))
  assert.deepEqual(counts.hi, { namespaces: 90, keys: 5626 })
  assert.deepEqual(counts.bn, { namespaces: 90, keys: 5626 })
  assert.deepEqual(counts.ur, { namespaces: 90, keys: 5626 })
  assert.deepEqual(counts.ta, { namespaces: 9, keys: 150 })
  assert.deepEqual(counts.te, { namespaces: 9, keys: 150 })
  assert.equal(data.hi.common.ok, 'OK')
  assert.equal(data.ta.common.ok, 'சரி')
  assert.equal(data.te['settings.locale']['language.title'], 'భాష')
  for (const namespace of ['common', 'settings.locale', 'sidebar', 'command', 'approval', 'slash.menu', 'goal', 'plan', 'model']) {
    assert.ok(data.ta[namespace], `ta/${namespace} is missing`)
    assert.ok(data.te[namespace], `te/${namespace} is missing`)
  }
  // Slash-command tokens are parsed literally and must stay English.
  for (const token of ['goal', 'plan', 'feedback', 'compact', 'permission', 'export']) {
    assert.equal(data.ta.command[`token.${token}`], token)
    assert.equal(data.te.command[`token.${token}`], token)
  }
})

test('client module registers the five languages and their dictionaries', () => {
  const { exports, required, flushTimers } = loadClient()
  assert.deepEqual(Array.from(exports.inject), ['locale'])
  assert.equal(exports.name, 'dsh-india-locales')
  assert.deepEqual(required, [])

  const locale = new FakeLocale()
  const { ctx, dispose } = fakeContext(locale)
  exports.apply(ctx)
  assert.deepEqual([...locale.languages.keys()], ['en', 'zh', 'hi', 'bn', 'ur', 'ta', 'te'])
  assert.equal(locale.languages.get('hi').label, 'हिन्दी')
  assert.equal(locale.languages.get('ta').label, 'தமிழ்')
  assert.equal(locale.languages.get('te').label, 'తెలుగు')
  for (const language of locale.languages.values()) {
    if (language.id !== 'en') assert.equal(language.fallback, 'en')
  }
  // Dictionaries arrive in deferred chunks rather than during activation.
  assert.equal(locale.dictionaries.size, 0)
  const chunks = flushTimers()
  assert.equal(chunks, Math.ceil((3 * 90 + 2 * 9) / 12))
  assert.equal(locale.dictionaries.size, 3 * 90 + 2 * 9)
  assert.equal(locale.dictionaries.get('common\0hi').ok, 'OK')
  assert.equal(locale.dictionaries.get('common\0ta').ok, 'சரி')
  assert.equal(locale.dictionaries.get('model\0te')['menu.model'], 'మోడల్')
  assert.equal(locale.dictionaries.get('common\0en'), undefined)
  assert.equal(locale.dictionaries.get('common\0zh'), undefined)
  dispose()
  assert.deepEqual([...locale.languages.keys()], ['en', 'zh'])
  assert.equal(locale.dictionaries.size, 0)
})

test('document direction follows the active locale, including RTL and cleanup', () => {
  const { exports, document, timers } = loadClient()
  const locale = new FakeLocale()
  const { ctx, dispose } = fakeContext(locale)
  exports.apply(ctx)
  assert.equal(locale.listeners.size, 1)
  assert.equal(document.documentElement.dir, 'ltr')
  locale.switchTo('ur')
  assert.equal(document.documentElement.dir, 'rtl')
  locale.switchTo('hi')
  assert.equal(document.documentElement.dir, 'ltr')
  locale.switchTo('ar')
  assert.equal(document.documentElement.dir, 'rtl')
  locale.switchTo('bn')
  assert.equal(document.documentElement.dir, 'ltr')
  dispose()
  assert.equal(locale.listeners.size, 0)
  assert.equal(document.documentElement.dir, '')
  assert.equal(timers.size, 0)
})

test('a language owned by another locale pack is skipped without breaking the others', () => {
  const { exports, warnings, flushTimers } = loadClient()
  const locale = new FakeLocale()
  const otherCommon = { ok: 'other' }
  locale.languages.set('hi', { id: 'hi', label: 'Other Hindi', fallback: 'en' })
  locale.dictionaries.set('common\0hi', otherCommon)
  const { ctx } = fakeContext(locale)
  assert.doesNotThrow(() => exports.apply(ctx))
  flushTimers()
  assert.equal(locale.languages.get('hi').label, 'Other Hindi')
  assert.equal(locale.dictionaries.get('common\0hi'), otherCommon)
  assert.ok(warnings.some(line => line.includes('language hi is already registered')))
  for (const id of ['bn', 'ur', 'ta', 'te']) assert.ok(locale.languages.has(id), id)
  assert.ok(locale.dictionaries.has('common\0ta'))
  // No partial hi dictionary registrations from this pack.
  for (const key of locale.dictionaries.keys()) assert.equal(key.endsWith('\0hi'), key === 'common\0hi')
})

test('dictionary registration is chunked and cleanup stops pending work', () => {
  const { exports, timers, warnings } = loadClient()
  const locale = new FakeLocale()
  const { ctx, dispose } = fakeContext(locale)
  exports.apply(ctx)
  assert.equal(timers.size, 1)
  assert.equal(locale.dictionaries.size, 0)
  const [id, timer] = timers.entries().next().value
  timers.delete(id)
  timer.callback()
  assert.equal(locale.dictionaries.size, 12)
  assert.equal(timers.size, 1)
  dispose()
  assert.equal(timers.size, 0)
  assert.equal(locale.dictionaries.size, 0)
  assert.deepEqual([...locale.languages.keys()], ['en', 'zh'])
  assert.deepEqual(warnings, [])
})

test('apply degrades cleanly when the locale service is absent', () => {
  const { exports, warnings, timers } = loadClient()
  assert.doesNotThrow(() => exports.apply({ effect() {} }))
  assert.ok(warnings.some(line => line.includes('locale service is unavailable')))
  assert.equal(timers.size, 0)
})
