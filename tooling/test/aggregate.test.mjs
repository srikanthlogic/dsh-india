import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileLexicon, compatibilityFor, indiaMatches, normalizeText } from '../aggregate.mjs'

const THEMES = {
  languages: { terms: ['hindi', 'indic', 'tamil', 'pin-code'] },
  markets: { terms: ['nse', 'sensex'] },
}
const LEXICON = compileLexicon(THEMES)

test('lexicon matching uses normalized word boundaries', () => {
  const match = indiaMatches('Adds Hindi and Tamil UI locales', LEXICON)
  assert.deepEqual(match.themes, ['languages'])
  assert.deepEqual(match.terms, ['hindi', 'tamil'])
  assert.deepEqual(indiaMatches('A model picker indicator', LEXICON), { themes: [], terms: [] })
  assert.equal(normalizeText('Pin-Code_India'), 'pin code india')
  assert.deepEqual(indiaMatches('PIN CODE lookup', LEXICON).terms, ['pin-code'])
  assert.deepEqual(indiaMatches('NSE/KGE diagnostics', LEXICON).themes, ['markets'])
})

test('DSH compatibility: engines.dsh decides when present', () => {
  const ok = compatibilityFor({ engines: { dsh: '>=0.3.0-rc.4 <0.5.0-0' } }, '0.4.0-alpha.1')
  assert.equal(ok.compatible, true)
  const old = compatibilityFor({ engines: { dsh: '>=0.2.0 <0.3.0' } }, '0.4.0-alpha.1')
  assert.equal(old.compatible, false)
  assert.match(old.reason, /does not accept DSH 0\.4\.0-alpha\.1/u)
  assert.equal(compatibilityFor({ engines: { dsh: 'workspace:*' } }, '0.4.0-alpha.1').compatible, false)
  assert.equal(compatibilityFor({ engines: { dsh: 1 } }, '0.4.0-alpha.1').compatible, false)
  // engines.dsh alone decides: an old peer dependency is ignored when engines.dsh accepts.
  const both = compatibilityFor({
    engines: { dsh: '^0.4.0-alpha.1' },
    peerDependencies: { '@deepseek-ai/dsh-llm': '<0.2.0' },
  }, '0.4.0-alpha.1')
  assert.equal(both.compatible, true)
})

test('DSH compatibility: peer dependencies apply without engines.dsh', () => {
  const oldLocale = compatibilityFor({
    peerDependencies: {
      '@deepseek-ai/dsh-client-locale': '>=0.1.0-rc.6 <0.1.1 || >=0.1.1-rc.1 <0.2.0-0',
      '@deepseek-ai/cordis': '^4.0.1',
    },
  }, '0.4.0-alpha.1')
  assert.equal(oldLocale.compatible, false)
  assert.equal(oldLocale.kind, 'peerDependencies')
  assert.match(oldLocale.reason, /dsh-client-locale/u)
  const modern = compatibilityFor({
    peerDependencies: { '@deepseek-ai/dsh-tools': '^0.4.0-alpha.1' },
  }, '0.4.0-alpha.1')
  assert.equal(modern.compatible, true)
  assert.equal(compatibilityFor({ peerDependencies: { react: '^18' } }, '0.4.0-alpha.1').compatible, true)
  assert.equal(compatibilityFor({}, '0.4.0-alpha.1').kind, 'none')
})

