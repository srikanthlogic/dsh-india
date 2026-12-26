# dsh-india-locales

Adds Indic language choices to the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) Web UI language picker. All dictionaries are bundled in the plugin's browser bundle, and bundled OFL script webfonts render Hindi, Bengali, Urdu, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali even on systems without Indic fonts. The plugin makes no external network requests and sends no telemetry.

## What it adds

| Language | Locale id | Dictionary coverage | Source |
|---|---|---|---|
| Hindi (हिन्दी) | `hi` | 90 namespaces, 5,626 keys | Adapted from MIT-licensed `dsh-locale-pack` 0.11.2 |
| Bengali (বাংলা) | `bn` | 90 namespaces, 5,626 keys | Adapted from `dsh-locale-pack` 0.11.2 |
| Urdu (اردو) | `ur` | 90 namespaces, 5,626 keys; RTL text direction is synchronized | Adapted from `dsh-locale-pack` 0.11.2 |
| Tamil (தமிழ்) | `ta` | Initial core: 9 namespaces, 150 keys (`common`, `settings.locale`, `sidebar`, `command`, `approval`, `slash.menu`, `goal`, `plan`, `model`) | Original translations for dsh-india (not yet native-reviewed) |
| Telugu (తెలుగు) | `te` | Initial core: the same 9 namespaces, 150 keys | Original translations for dsh-india (not yet native-reviewed) |
| Marathi (मराठी) | `mr` | Initial core: the same 9 namespaces, 150 keys (shares the Devanagari webfont) | Original translations for dsh-india (not yet native-reviewed) |
| Gujarati (ગુજરાતી) | `gu` | Initial core: the same 9 namespaces, 150 keys | Original translations for dsh-india (not yet native-reviewed) |
| Kannada (ಕನ್ನಡ) | `kn` | Initial core: the same 9 namespaces, 150 keys | Original translations for dsh-india (not yet native-reviewed) |
| Malayalam (മലയാളം) | `ml` | Initial core: the same 9 namespaces, 150 keys | Original translations for dsh-india (not yet native-reviewed) |
| Dogri (डोगरी) | `doi` | Initial core: the same 9 namespaces, 150 keys (shares the Devanagari webfont) | Original translations for dsh-india (not yet native-reviewed) |
| Konkani (कोंकणी) | `kok` | Initial core: the same 9 namespaces, 150 keys (shares the Devanagari webfont) | Original translations for dsh-india (not yet native-reviewed) |
| Maithili (मैथिली) | `mai` | Initial core: the same 9 namespaces, 150 keys (shares the Devanagari webfont) | Original translations for dsh-india (not yet native-reviewed) |
| Nepali (नेपाली) | `ne` | Initial core: the same 9 namespaces, 150 keys (shares the Devanagari webfont) | Original translations for dsh-india (not yet native-reviewed) |

Against the installed DSH 0.4.0-alpha.1 English dictionaries (5,390 keys across 86 resolved namespaces), the 5,626-entry dictionaries for Hindi, Bengali and Urdu match 5,097 current keys; keys that are missing, renamed, or new in DSH fall back to English. Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali cover the listed core namespaces and fall back to English elsewhere.

Still to add from the 22 Scheduled Languages of India (9 remaining): Assamese, Bodo, Kashmiri, Manipuri, Odia, Punjabi, Sanskrit, Santali and Sindhi. Hindi is registered first; the other languages follow, and each new dictionary uses the same English fallback so partial coverage stays readable.

## Install and use

Install the exact commit-pinned package shown by the [dsh-india store](https://srikanthlogic.github.io/dsh-india/) or directly from this repository:

```sh
dsh plugin --profile web add "git+https://github.com/srikanthlogic/dsh-india.git#<commit>&path:/plugins/locales"
```

Restart the DSH host, then open **Settings → General → Language** and pick हिन्दी, বাংলা, اردو, தமிழ், తెలుగు, मराठी, ગુજરાતી, ಕನ್ನಡ or മലയാളം. DSH persists the choice in its own locale preference through the Host settings service. Removing or disabling the plugin removes its languages and dictionaries, returning an active removed locale to the browser/default language.

### RTL

When the active locale is Urdu (or a common RTL locale id such as `ar`, `fa`, `he`, `ks`, `sd`, `ug` or `yi` registered by another pack), the plugin sets `<html dir="rtl">`; it restores `ltr` for LTR languages and restores the previous `dir` on unload. DSH's locale runtime itself sets `<html lang>` and does not set direction, and layout-specific RTL adjustments are not provided here.

### Script webfonts

The plugin bundles eight variable-weight (400–700) Noto script faces under `lib/assets/fonts/` and injects one `<style>` element declaring them as `@font-face` rules. Each face carries the script's `unicode-range` (Devanagari for Hindi, Marathi, Dogri, Konkani, Maithili and Nepali; Bengali, Arabic for Urdu, Tamil, Telugu, Gujarati, Kannada and Malayalam) and is listed under the `dsh-india-indic` family, which the plugin places first in the DSH body text and code font token chains ahead of the user's configured and system fonts. Latin text never matches those ranges, so the theme or user font choice stays in use for Latin; Indic glyphs come from the bundled faces.

The browser fetches a face only when a rendered character needs that script. A screen with no Indic text downloads no font; the language picker's native labels, or content in any supported script, fetch only the matching faces. Files are named with a 12-hex content revision and served same-origin by the Host package-asset route (`plugins/dsh-india-locales/assets/fonts/...`). No remote font service is contacted.

### Other locale packs

The DSH locale runtime allows one owner for each language id and namespace. If another installed pack already registers a language id (for example `dsh-locale-pack` supplies `hi`, `bn` and `ur`, and `@mimateinn/dsh-i18n` supplies `hi`), this plugin warns and skips that language entirely instead of failing activation. Duplicate namespace registrations for a language are also caught and logged. Use one locale pack per language to avoid depending on which pack loaded first.

## Trust, privacy and limits

- Offline: dictionaries are embedded in `lib/client.js` and fonts ship in the package; the only font requests are same-origin fetches from the Host's package-asset route when a matching glyph renders. No external fetch, WebSocket, telemetry, or model call is made.
- Browser access is limited to the public DSH `locale` service (`getLocale`, `addLanguage`, `register`, `locale/change`), `document.documentElement.dir` for RTL, and injecting one `<style>` element (plus removing it on disposal). The plugin does not read or write page content, cookies or localStorage; DSH's own locale settings persist the preference.
- Dictionary registration is deferred into chunks of 12 namespaces on short timers, so the Web client's finite activation budget is not exhausted by hundreds of synchronous registrations; cleanup cancels pending chunks and disposes the dictionaries already registered.
- This package contains translations, not application logic: a missing or empty translation key displays English (the locale runtime's fallback chain ends at `en`).
- Coverage is uneven by design. Hindi, Bengali and Urdu are broad; Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali start with core UI namespaces. Translations, including the Hindi/Bengali/Urdu data taken from the upstream pack, have not been reviewed by native speakers for this store. Rendering and direction were checked in a browser, but translation quality and full RTL layout still need native review.
- Verified in this environment: generated bundle freshness, font revision/asset-export checks, dictionary key/placeholder parity for the ten core languages, module registration/cleanup/conflict and chunked-registration behavior, plus the injected webfont stylesheet/disposal through unit tests (10 locale tests). Browser checks are recorded in the store entry when performed.
- Requires DSH `^0.4.0-alpha.1` (`engines.dsh`). Node 20+ is only used by the optional dictionary build script.

## Files and build

```text
translations/<locale>/<namespace>.json   source dictionaries (one per namespace; see coverage notes above)
scripts/build-client.mjs                 validates dictionaries and generates lib/client.js
lib/client.js                            committed browser bundle loaded by DSH
lib/assets/fonts/noto-sans-*-<rev>.woff2 bundled OFL Noto script webfonts (8 files)
locale/en.json, locale/hi.json           plugin-market metadata (English + Hindi)
LICENSES/                                third-party MIT + OFL license texts
```

Edit or add JSON files under `translations/<locale>/`, then run:

```sh
node scripts/build-client.mjs          # rewrite lib/client.js
node scripts/build-client.mjs --check  # fail when lib/client.js is stale
```

The build fails on malformed namespace filenames, non-string values, unsafe keys, or undeclared language directories. Font loading also validates that each declared script has exactly one content-revisioned `.woff2` whose revision matches its bytes, and no stray font files. To add a language, add its code and native label to `LANGUAGES` in `scripts/build-client.mjs` (with `rtl: true` for an RTL script), add its font entry and subset to `FONT_SCRIPTS`, add `translations/<locale>/common.json` and any other translated namespace files, rebuild, and verify the registration in tests. A language whose script already has a face (for example Marathi with Devanagari) needs no new `FONT_SCRIPTS` entry.

## Attribution and license

MIT for this package's code, build tooling, documentation, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali translations, and RTL handling. The Hindi, Bengali and Urdu dictionaries are copied unchanged from `dsh-locale-pack@0.11.2` (MIT, Copyright (c) 2026 dsh-locale-pack contributors). Translation keys and English source strings follow the DeepSeek Harness Web UI (MIT, Copyright (c) 2026 DeepSeek). The bundled Noto Sans webfonts (Devanagari, Bengali, Arabic, Tamil, Telugu, Gujarati, Kannada, Malayalam) are Copyright 2022 The Noto Project Authors and licensed under the SIL Open Font License 1.1. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `LICENSES/` for the notices and full license texts.
