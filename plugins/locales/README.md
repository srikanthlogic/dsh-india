# dsh-india-locales

Adds Indic language choices to the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) Web UI language picker. All dictionaries are bundled in the plugin's browser bundle; the plugin makes no network requests and sends no telemetry.

## What it adds

| Language | Locale id | Dictionary coverage | Source |
|---|---|---|---|
| Hindi (हिन्दी) | `hi` | 90 namespaces, 5,626 keys | Adapted from MIT-licensed `dsh-locale-pack` 0.11.2 |
| Bengali (বাংলা) | `bn` | 90 namespaces, 5,626 keys | Adapted from `dsh-locale-pack` 0.11.2 |
| Urdu (اردو) | `ur` | 90 namespaces, 5,626 keys; RTL text direction is synchronized | Adapted from `dsh-locale-pack` 0.11.2 |
| Tamil (தமிழ்) | `ta` | Initial core: 9 namespaces, 150 keys (`common`, `settings.locale`, `sidebar`, `command`, `approval`, `slash.menu`, `goal`, `plan`, `model`) | Original translations for dsh-india (not yet native-reviewed) |
| Telugu (తెలుగు) | `te` | Initial core: the same 9 namespaces, 150 keys | Original translations for dsh-india (not yet native-reviewed) |

Against the installed DSH 0.4.0-alpha.1 English dictionaries (5,390 keys across 86 resolved namespaces), the 5,626-entry dictionaries for Hindi, Bengali and Urdu match 5,097 current keys; keys that are missing, renamed, or new in DSH fall back to English. Tamil and Telugu cover the listed core namespaces and fall back to English elsewhere.

Still to add from the 22 Scheduled Languages of India: Assamese, Bodo, Dogri, Gujarati, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali and Sindhi. Hindi is registered first; the other languages follow, and each new dictionary uses the same English fallback so partial coverage stays readable.

## Install and use

Install the exact commit-pinned package shown by the [dsh-india store](https://srikanthlogic.github.io/dsh-india/) or directly from this repository:

```sh
dsh plugin --profile web add "git+https://github.com/srikanthlogic/dsh-india.git#<commit>&path:/plugins/locales"
```

Restart the DSH host, then open **Settings → General → Language** and pick हिन्दी, বাংলা, اردو, தமிழ் or తెలుగు. DSH persists the choice in its own locale preference through the Host settings service. Removing or disabling the plugin removes its languages and dictionaries, returning an active removed locale to the browser/default language.

### RTL

When the active locale is Urdu (or a common RTL locale id such as `ar`, `fa`, `he`, `ks`, `sd`, `ug` or `yi` registered by another pack), the plugin sets `<html dir="rtl">`; it restores `ltr` for LTR languages and restores the previous `dir` on unload. DSH's locale runtime itself sets `<html lang>` and does not set direction, and layout-specific RTL adjustments are not provided here.

### Other locale packs

The DSH locale runtime allows one owner for each language id and namespace. If another installed pack already registers a language id (for example `dsh-locale-pack` supplies `hi`, `bn` and `ur`, and `@mimateinn/dsh-i18n` supplies `hi`), this plugin warns and skips that language entirely instead of failing activation. Duplicate namespace registrations for a language are also caught and logged. Use one locale pack per language to avoid depending on which pack loaded first.

## Trust, privacy and limits

- Offline: dictionaries are embedded in `lib/client.js`; no fetch, WebSocket, telemetry, or model call is made.
- Browser access is limited to the public DSH `locale` service (`getLocale`, `addLanguage`, `register`, `locale/change`) and `document.documentElement.dir` for RTL. The plugin does not read or write page content, cookies or localStorage; DSH's own locale settings persist the preference.
- Dictionary registration is deferred into chunks of 12 namespaces on short timers, so the Web client's finite activation budget is not exhausted by hundreds of synchronous registrations; cleanup cancels pending chunks and disposes the dictionaries already registered.
- This package contains translations, not application logic: a missing or empty translation key displays English (the locale runtime's fallback chain ends at `en`).
- Coverage is uneven by design. Hindi, Bengali and Urdu are broad; Tamil and Telugu start with core UI namespaces. Translations, including the Hindi/Bengali/Urdu data taken from the upstream pack, have not been reviewed by native speakers for this store, and RTL layout has not been checked in a browser here.
- Verified in this environment: generated bundle syntax, dictionary key/placeholder parity for the Tamil/Telugu files, module registration/cleanup/conflict and chunked-registration behavior through unit tests, and an isolated DSH profile install/config/boot. A rendered browser language switch is still unverified.
- Requires DSH `^0.4.0-alpha.1` (`engines.dsh`). Node 20+ is only used by the optional dictionary build script.

## Files and build

```text
translations/<locale>/<namespace>.json   reviewed source dictionaries (one per namespace)
scripts/build-client.mjs                 validates dictionaries and generates lib/client.js
lib/client.js                            committed browser bundle loaded by DSH
locale/en.json, locale/hi.json           plugin-market metadata (English + Hindi)
LICENSES/                                third-party MIT license texts
```

Edit or add JSON files under `translations/<locale>/`, then run:

```sh
node scripts/build-client.mjs          # rewrite lib/client.js
node scripts/build-client.mjs --check  # fail when lib/client.js is stale
```

The build fails on malformed namespace filenames, non-string values, unsafe keys, or undeclared language directories. To add a language, add its code and native label to `LANGUAGES` in `scripts/build-client.mjs` (with `rtl: true` for an RTL script), add `translations/<locale>/common.json` and any other translated namespace files, rebuild, and verify the registration in tests.

## Attribution and license

MIT for this package's code, build tooling, documentation, Tamil and Telugu translations, and RTL handling. The Hindi, Bengali and Urdu dictionaries are copied unchanged from `dsh-locale-pack@0.11.2` (MIT, Copyright (c) 2026 dsh-locale-pack contributors). Translation keys and English source strings follow the DeepSeek Harness Web UI (MIT, Copyright (c) 2026 DeepSeek). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `LICENSES/` for the notices and full license texts.
