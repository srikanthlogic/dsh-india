#!/usr/bin/env node
/**
 * Generates lib/client.js from the reviewed JSON dictionaries in translations/.
 *
 * Every language directory maps to one namespace file per dictionary. The
 * generated browser module registers only additional (non-built-in) languages,
 * skips any locale or namespace already owned by another installed locale
 * pack, and synchronizes <html dir> for right-to-left languages.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const TRANSLATION_DIR = join(ROOT, 'translations')
const CLIENT_FILE = join(ROOT, 'lib', 'client.js')
const FONT_DIR = join(ROOT, 'lib', 'assets', 'fonts')

// Bundled OFL script fonts (Noto Sans by Google). A face carries the exact
// script subset from Google Fonts; unicode-range makes the browser fetch it
// only when a rendered character belongs to that script.
export const FONT_FAMILY = 'dsh-india-indic'
const FONT_SCRIPTS = [
  {
    language: 'hi',
    base: 'noto-sans-devanagari',
    unicodeRange: 'U+0900-097F, U+1CD0-1CF4, U+1CF7-1CF9, U+200C-200D, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF',
  },
  {
    language: 'bn',
    base: 'noto-sans-bengali',
    unicodeRange: 'U+0951-0952, U+0964-0965, U+0980-09FE, U+1CD0, U+1CD2, U+1CD5-1CD6, U+1CD8, U+1CE1, U+1CEA, U+1CED, U+1CF2, U+1CF5-1CF7, U+200C-200D, U+25CC, U+A8F1',
  },
  {
    language: 'ur',
    base: 'noto-sans-arabic',
    unicodeRange: 'U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC',
  },
  {
    language: 'ta',
    base: 'noto-sans-tamil',
    unicodeRange: 'U+0964-0965, U+0B82-0BFA, U+200C-200D, U+25CC',
  },
  {
    language: 'te',
    base: 'noto-sans-telugu',
    unicodeRange: 'U+0951-0952, U+0964-0965, U+0B83, U+0C00-0C7F, U+1CD5-1CD6, U+1CD8, U+1CDA, U+1CF2, U+200C-200D, U+25CC',
  },
  {
    language: 'gu',
    base: 'noto-sans-gujarati',
    unicodeRange: 'U+0951-0952, U+0964-0965, U+0A80-0AFF, U+200C-200D, U+25CC, U+A830-A839',
  },
  {
    language: 'kn',
    base: 'noto-sans-kannada',
    unicodeRange: 'U+0951-0952, U+0964-0965, U+0B83, U+0C80-0CF3, U+1CD0, U+1CD2-1CD3, U+1CDA, U+1CF2, U+1CF4, U+200C-200D, U+25CC, U+A830-A835',
  },
  {
    language: 'ml',
    base: 'noto-sans-malayalam',
    unicodeRange: 'U+0307, U+0323, U+0951-0952, U+0964-0965, U+0B83, U+0D00-0D7F, U+1CDA, U+1CF2, U+200C-200D, U+25CC',
  },
]

// Language picker order: Hindi first, then other Indic languages as their
// dictionaries become available. Labels are written in the language itself.
export const LANGUAGES = [
  { id: 'hi', label: 'हिन्दी', rtl: false },
  { id: 'bn', label: 'বাংলা', rtl: false },
  { id: 'ur', label: 'اردو', rtl: true },
  { id: 'ta', label: 'தமிழ்', rtl: false },
  { id: 'te', label: 'తెలుగు', rtl: false },
  { id: 'mr', label: 'मराठी', rtl: false },
  { id: 'gu', label: 'ગુજરાતી', rtl: false },
  { id: 'kn', label: 'ಕನ್ನಡ', rtl: false },
  { id: 'ml', label: 'മലയാളം', rtl: false },
  { id: 'doi', label: 'डोगरी', rtl: false },
  { id: 'kok', label: 'कोंकणी', rtl: false },
  { id: 'mai', label: 'मैथिली', rtl: false },
  { id: 'ne', label: 'नेपाली', rtl: false },
]

const NAMESPACE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor'])
// Direction is synchronized for our languages plus common RTL locale ids that
// another pack might register, so switching through them does not flip to LTR.
const EXTRA_RTL_LOCALES = ['ar', 'fa', 'he', 'ks', 'sd', 'ug', 'yi']

/**
 * Load and validate every dictionary file. Returns { data, counts }, where
 * data[language][namespace] is the key-to-text map used in the client bundle.
 */
export function loadTranslations() {
  const declared = new Set(LANGUAGES.map(language => language.id))
  for (const entry of readdirSync(TRANSLATION_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      throw new Error(`translations/${entry.name}: expected one directory per language`)
    }
    if (!declared.has(entry.name)) {
      throw new Error(`translations/${entry.name}: language is not declared in scripts/build-client.mjs`)
    }
  }
  const data = {}
  const counts = {}
  for (const language of LANGUAGES) {
    const languageDir = join(TRANSLATION_DIR, language.id)
    if (!existsSync(languageDir)) throw new Error(`translations/${language.id}: directory is missing`)
    const files = readdirSync(languageDir).filter(file => file.endsWith('.json')).sort()
    const namespaces = {}
    let keys = 0
    for (const file of files) {
      const namespace = file.slice(0, -'.json'.length)
      if (!NAMESPACE.test(namespace)) {
        throw new Error(`translations/${language.id}/${file}: invalid namespace filename`)
      }
      const value = JSON.parse(readFileSync(join(languageDir, file), 'utf8'))
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`translations/${language.id}/${file}: must be a JSON object`)
      }
      const dictionary = {}
      for (const [key, text] of Object.entries(value)) {
        if (key === '' || UNSAFE_KEYS.has(key)) {
          throw new Error(`translations/${language.id}/${file}: invalid key ${JSON.stringify(key)}`)
        }
        if (typeof text !== 'string') {
          throw new Error(`translations/${language.id}/${file}: value for ${JSON.stringify(key)} must be a string`)
        }
        dictionary[key] = text
        keys++
      }
      namespaces[namespace] = dictionary
    }
    if (!namespaces.common) {
      throw new Error(`translations/${language.id}: common.json is required`)
    }
    data[language.id] = namespaces
    counts[language.id] = { namespaces: files.length, keys }
  }
  return { data, counts }
}

/**
 * Load the bundled script fonts. Each file is named
 * `<base>-<sha1 prefix of 12 hex>.woff2`; the name's revision must match the
 * bytes, and the set must cover exactly the declared scripts.
 * @returns {{ [language: string]: { family: string, file: string, url: string, weight: string, unicodeRange: string } }}
 */
export function loadFonts() {
  if (!existsSync(FONT_DIR)) throw new Error('lib/assets/fonts: font asset directory is missing')
  const present = readdirSync(FONT_DIR)
  const fonts = {}
  const used = new Set()
  for (const script of FONT_SCRIPTS) {
    const prefix = `${script.base}-`
    const matches = present.filter(name => name.startsWith(prefix) && name.endsWith('.woff2'))
    if (matches.length !== 1) {
      throw new Error(`lib/assets/fonts: expected one ${script.base}-<revision>.woff2, found ${matches.length}`)
    }
    const file = matches[0]
    const revision = file.slice(prefix.length, -'.woff2'.length)
    if (!/^[0-9a-f]{12}$/u.test(revision)) {
      throw new Error(`lib/assets/fonts/${file}: expected a 12-hex content revision before .woff2`)
    }
    const bytes = readFileSync(join(FONT_DIR, file))
    if (createHash('sha1').update(bytes).digest('hex').slice(0, 12) !== revision) {
      throw new Error(`lib/assets/fonts/${file}: revision does not match the file bytes`)
    }
    used.add(file)
    fonts[script.language] = {
      family: FONT_FAMILY,
      file,
      url: `plugins/dsh-india-locales/assets/fonts/${file}`,
      weight: '400 700',
      unicodeRange: script.unicodeRange,
    }
  }
  const extra = present.filter(name => name.endsWith('.woff2') && !used.has(name))
  if (extra.length > 0) throw new Error(`lib/assets/fonts: unexpected font asset ${extra.join(', ')}`)
  return fonts
}

/** CSS that declares the bundled fonts and adds them to the theme font stacks. */
export function fontsStylesheet(fonts = loadFonts()) {
  const faces = Object.values(fonts).map(font =>
    `@font-face{font-family:"${font.family}";src:url("${font.url}") format("woff2");font-weight:${font.weight};font-style:normal;font-display:swap;unicode-range:${font.unicodeRange};}`,
  ).join('')
  // Same tokens the DSH theme puts on body, with this family placed first.
  // Latin text skips it; Indic glyphs not supplied by the user's font use it.
  return `${faces}html body{--dsw-font-family:"${FONT_FAMILY}", var(--dsh-font-family-text, var(--dsh-font-family-text-default)), var(--dsh-font-family-text-default);--ds-font-family-code:"${FONT_FAMILY}", var(--dsh-font-family-code, var(--dsh-font-family-code-default)), var(--dsh-font-family-code-default);}`
}

/** Build the complete browser bundle source string. */
export function buildClientSource() {
  const { data, counts } = loadTranslations()
  const fonts = loadFonts()
  const languages = LANGUAGES.map(({ id, label }) => ({ id, label }))
  const rtl = [...new Set([...EXTRA_RTL_LOCALES, ...LANGUAGES.filter(language => language.rtl).map(language => language.id)])].sort()
  const source = `/* Generated by scripts/build-client.mjs from translations/. Do not edit by hand. */
window.__ModuleLoader__.load({
  id: "dsh-india-locales",
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const name = "dsh-india-locales";
    const inject = ["locale"];
    const LANGUAGES = ${JSON.stringify(languages)};
    const RTL_LANGUAGES = new Set(${JSON.stringify(rtl)});
    const DICTIONARIES = ${JSON.stringify(data)};
    const FONTS_CSS = ${JSON.stringify(fontsStylesheet(fonts))};

    function errorText(error) {
      return error instanceof Error ? error.message : String(error);
    }

    function apply(ctx) {
      const locale = ctx.locale;
      if (!locale || typeof locale.getLocale !== "function") {
        console.warn("[dsh-india-locales] locale service is unavailable; skipping registration");
        return;
      }
      const current = locale.getLocale();
      const existing = new Set((Array.isArray(current.locales) ? current.locales : [])
        .map(item => String(item.id).toLowerCase()));
      const skipped = new Set();

      for (const language of LANGUAGES) {
        const id = String(language.id).toLowerCase();
        if (existing.has(id)) {
          skipped.add(language.id);
          console.warn("[dsh-india-locales] language " + language.id + " is already registered by another plugin; skipping it");
          continue;
        }
        ctx.effect(() => {
          try {
            return locale.addLanguage({ id: language.id, label: language.label, fallback: "en" });
          } catch (error) {
            skipped.add(language.id);
            console.warn("[dsh-india-locales] cannot add language " + language.id + ": " + errorText(error));
            return () => {};
          }
        }, "dsh-india-locales: language " + language.id);
      }

      // Register dictionaries in deferred chunks: the Web client has a finite
      // activation budget, and hundreds of synchronous locale.register() calls
      // starve the boot (other built-in language packs then abort). Deferred
      // registration still completes within a few event-loop turns.
      const queue = [];
      for (const [languageId, namespaces] of Object.entries(DICTIONARIES)) {
        if (skipped.has(languageId)) continue;
        for (const [namespace, dictionary] of Object.entries(namespaces)) {
          queue.push([languageId, namespace, dictionary]);
        }
      }
      const registered = [];
      let stopped = false;
      let timer;
      const drain = () => {
        timer = undefined;
        if (stopped) return;
        for (let count = 0; count < 12 && queue.length > 0; count += 1) {
          const [languageId, namespace, dictionary] = queue.shift();
          if (skipped.has(languageId)) continue;
          try {
            registered.push(locale.register(namespace, languageId, dictionary));
          } catch (error) {
            console.warn("[dsh-india-locales] cannot register " + languageId + "/" + namespace + ": " + errorText(error));
          }
        }
        if (!stopped && queue.length > 0) timer = setTimeout(drain, 0);
      };
      ctx.effect(() => {
        timer = setTimeout(drain, 0);
        return () => {
          stopped = true;
          if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
          }
          while (registered.length > 0) {
            const dispose = registered.pop();
            if (typeof dispose !== "function") continue;
            try {
              dispose();
            } catch (error) {
              console.warn("[dsh-india-locales] cannot dispose dictionary: " + errorText(error));
            }
          }
        };
      }, "dsh-india-locales: dictionary registration");

      ctx.effect(() => {
        if (typeof document === "undefined" || document.documentElement === null) return () => {};
        const root = document.documentElement;
        const previous = root.dir;
        const syncDirection = () => {
          const active = String(locale.getLocale().active || "").toLowerCase();
          const direction = RTL_LANGUAGES.has(active) ? "rtl" : "ltr";
          if (root.dir !== direction) root.dir = direction;
        };
        syncDirection();
        const off = typeof ctx.on === "function" ? ctx.on("locale/change", syncDirection) : undefined;
        return () => {
          if (typeof off === "function") off();
          if (root.dir !== previous) root.dir = previous;
        };
      }, "dsh-india-locales: text direction");

      // Declare the bundled script faces once. unicode-range means a face is
      // fetched only when a rendered character needs that script, so Latin-only
      // screens download no font and the user's theme font stays in use for Latin.
      ctx.effect(() => {
        if (typeof document === "undefined" || !document.head || typeof document.createElement !== "function") return () => {};
        const style = document.createElement("style");
        style.id = "dsh-india-locales-fonts";
        style.textContent = FONTS_CSS;
        document.head.appendChild(style);
        return () => {
          if (typeof style.remove === "function") style.remove();
        };
      }, "dsh-india-locales: webfonts");
    }

    module.exports = { name, inject, apply };
    return module.exports;
  },
});
`
  return { source, counts, languages, fonts }
}

function summary(counts, languages) {
  const parts = languages.map(language => {
    const count = counts[language.id]
    return `${language.id}:${count.namespaces}ns/${count.keys}keys`
  })
  return `languages=${languages.length} (${parts.join(', ')})`
}

function main() {
  const check = process.argv.includes('--check')
  const { source, counts, languages, fonts } = buildClientSource()
  const fontSummary = `fonts=${Object.keys(fonts).length}`
  if (check) {
    if (!existsSync(CLIENT_FILE)) {
      console.error('lib/client.js is missing; run "node scripts/build-client.mjs"')
      process.exitCode = 1
      return
    }
    if (readFileSync(CLIENT_FILE, 'utf8') !== source) {
      console.error('lib/client.js is out of date; run "node scripts/build-client.mjs"')
      process.exitCode = 1
      return
    }
    console.log(`lib/client.js is up to date (${summary(counts, languages)}; ${fontSummary})`)
    return
  }
  writeFileSync(CLIENT_FILE, source)
  console.log(`Wrote lib/client.js (${summary(counts, languages)}; ${fontSummary})`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
