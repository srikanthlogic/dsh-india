# dsh-india

India-focused plugin index store for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH): a curated [format 1](https://github.com/deepseek-ai/deepseek-harness/blob/main/docs/user/guide/plugin-market.md) plugin index served from GitHub Pages, plus original India plugins built and verified in this repository.

> **Unofficial community project.** Not affiliated with DeepSeek or any Government of India body. Format validation does not prove that an identifier exists, belongs to anyone, or is registered. Nothing here is tax, legal, or financial advice.

## Use the store

1. In DSH, open **Plugins → Experimental plugins** and enable **Custom plugin indexes**.
2. Open **Plugins → Discover → Add index source** and add:

   ```text
   https://srikanthlogic.github.io/dsh-india/index.json
   ```

3. Browse, open a plugin, and confirm the exact source shown before installing.

Catalog site (search, install commands, direct links): <https://srikanthlogic.github.io/dsh-india/>

Every listed plugin also has its own page under `/plugins/<slug>/` (for example <https://srikanthlogic.github.io/dsh-india/plugins/ids/> and <https://srikanthlogic.github.io/dsh-india/plugins/aiwatchdog/>): what it does, how it helps, use cases, examples, limits, license and the pinned install command. Pages are generated at build time from curated content in `store/plugin-pages.yaml` plus catalog metadata, and catalog cards link to them.

> **Deployment status:** live at <https://srikanthlogic.github.io/dsh-india/> from `main` via GitHub Actions, with the index at <https://srikanthlogic.github.io/dsh-india/index.json>. Build output is in `dist/` after `npm run build`.

### Direct install

The catalog site shows the exact command for every listed version; specs are pinned to a 40-hex commit and a package directory, so installs are reproducible. For example:

```sh
dsh plugin --profile web add "git+https://github.com/srikanthlogic/dsh-india.git#<commit>&path:/plugins/ids"
```

## Original plugins (verified)

| Plugin | What it does | Network |
|---|---|---|
| `dsh-india-ids` | Validate and mask Aadhaar, PAN, GSTIN, IFSC, UPI VPA, PIN code, and Indian mobile numbers locally. Inputs are never stored, sent, or echoed in full. | None |
| `dsh-india-money` | INR formatting (lakh/crore grouping), Indian-numbering amount in words, GST invoice split (CGST/SGST/IGST), April–March fiscal periods. | None |
| `dsh-india-pincode` | PIN code → state/district(s), PIN codes by state/district, states/districts list, offline from a bundled India Post snapshot (GODL-India data). | None |
| `dsh-india-upi` | Build and parse `upi://pay` deep links and QR payloads; format only, no payment initiation or PIN handling. | None |
| `dsh-india-translit` | Transliterate across Indian scripts and romanization schemes (WASM engine), and normalize Indic/Urdu digits to ASCII. | None |
| `dsh-india-locales` | Adds Hindi, Bengali, Urdu, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali to the Web UI language picker: broad 5,626-entry Hindi/Bengali/Urdu dictionaries (adapted from MIT `dsh-locale-pack`; 5,097 keys match DSH 0.4.0-alpha.1), initial core translations for ten more Scheduled Languages, English fallback, RTL direction for Urdu, and eight bundled OFL script webfonts loaded on demand so these scripts render on systems without Indic fonts. | None |
| `dsh-india-aiwatchdog` | Read-only tools for [AI Watchdogs India](https://aiwatchdogs.in): public audit projects, task queues, findings, contributor leaderboards, live swarm telemetry, retraction ledger and Markdown pages over its public read-only API. Unofficial; no credentials and no writes. | `aiwatchdogs.in` public read-only API |

`dsh-india-locales` bundles Hindi, Bengali and Urdu dictionaries adapted from MIT-licensed `dsh-locale-pack` 0.11.2 (attribution in [its notices](plugins/locales/THIRD_PARTY_NOTICES.md)); its Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali core translations are original to this repository and not native-reviewed. It is a browser UI plugin: module behavior is unit-tested, and rendered language switching was verified in a real browser on 2026-12-25 and 2026-12-26 (all thirteen languages listed, with Urdu RTL and eight bundled OFL script webfonts loaded on demand; see [Deployment](#deployment-github-pages)). Native-speaker review of the translations and a fuller RTL layout review remain pending. The remaining 9 Scheduled Languages of India (Assamese, Bodo, Kashmiri, Manipuri, Odia, Punjabi, Sanskrit, Santali, Sindhi) are planned as dictionaries become available.

`dsh-india-aiwatchdog` exposes nine read-only DSH tools over the public unauthenticated API and Markdown pages of AI Watchdogs India (`aiwatchdogs.in`), an open MIT civic-audit project on Indian public spending. It is unofficial and not affiliated with that project; it never joins the swarm, submits tasks or files RTIs. Findings are audit leads, not accusations: verify the cited official sources. It was installed from its published git-pinned spec in an isolated DSH 0.4.0-alpha.1 profile and booted cleanly; its tools were exercised against the live API with schema validation, but not end-to-end inside a DSH agent session.

## Aggregated plugins (verified in an isolated profile)

Each entry is a pinned third-party npm version. Verified here means we inspected the package, installed that exact version in a disposable DSH 0.4.0-alpha.1 profile, confirmed its `--dump-config` row, and booted the Web profile with a clean log. It is not a browser UI or feature test; the limits are listed.

| Plugin | Version | What it does | Notes and limits |
|---|---|---|---|
| `@mimateinn/dsh-i18n` | 0.2.1 | Adds 20 Web UI locales including Hindi (715 strings each), with English fallback and optional auto-translation of longer English text through the configured model route. | MIT. Pinned to 0.2.1 because newer 0.2.x releases declare DSH peer ranges that reject 0.4.0-alpha.1. The Hindi dictionary is present and the host booted cleanly; Hindi rendering and auto-translation were not exercised in a browser. Labeled `network` because auto-translation calls your model. |
| `dsh-translate` | 0.4.0 | Display-layer translation of rendered DSH Web UI prose into a target language (for example an Indian language) using your own model route; keeps code, commands, paths, identifiers and numbers intact, with a local cache. | Apache-2.0, listed under the `general-utilities` exception. Declares Node >=24.9; install/`--dump-config`/boot verified on Node 24.24.0 and boot also checked on Node 22.23.3. The translation flow itself needs a live model route and browser and was not exercised. |
| `dsh-locale-pack` | 0.11.2 | Adds 23 Web UI languages including Hindi, Bengali and Urdu; 90 namespaces and 5,626 entries per language, with English fallback for missing keys. | MIT, listed under the `general-utilities` exception. Static scan found no network calls; install/`--dump-config`/boot verified in an isolated profile. Overlaps `dsh-india-locales` on Hindi/Bengali/Urdu: both packs tolerate duplicate registrations, but use one pack per language to control which dictionary wins. Upstream declares compatibility in a non-standard `dsh.engines.dsh` field; this entry records `>=0.2.0-rc.1`, verified here only on 0.4.0-alpha.1. Browser language switching and RTL layout were not exercised. |

Credentialed connectors and sensitive tools follow the [PLAN.md](PLAN.md) roadmap.

## Trust and listing policy

- **Original** — authored in this repository; installed and exercised on the DSH version in the index, with tests. Labeled `verified`, `original`.
- **Aggregated, verified** — third-party package inspected and pinned to one version, license-checked, statically scanned, installed in an isolated profile, confirmed in `--dump-config`, and booted; feature-level and browser limits are recorded on each entry.
- **Aggregated, listed** — inspected (manifest, license, static tarball scan, compatibility) but not executed by us.
- Labels describe behavior: `offline`, `network`, `needs-api-key`, `local-only`, `sensitive`, etc.
- Excluded: unresolvable versions, incompatible versions, missing/forbidden licenses, install scripts or obfuscated code that fails review, telemetry by default, official-looking names or emblems.

India relevance is required; a `general-utilities` category is reserved for broadly useful plugins that clearly help Indian users. Aggregation is intentionally small: the community catalog's India-specific plugins are effectively absent and most older locale plugins are pinned to pre-0.4 DSH ranges. Two of the three verified aggregated plugins (`dsh-translate` and the newer `dsh-locale-pack`) were found through live npm search after the pinned catalog snapshot.

## Repository layout

```text
store/store.yaml       store identity, Pages settings, categories, labels, sort keys
store/plugins.yaml     curated source of truth: one entry per listed plugin
store/plugin-pages.yaml  curated per-plugin page content: lede, how it helps, use cases, examples, limits
store/sources.yaml     pinned upstream sources for aggregation
store/relevance.yaml   reviewed India-relevance lexicon, watchlist, and rejects
store/aggregation-report.json  output of the latest aggregation scan (leads only)
tooling/               index builder, validator, static site builder
tooling/aggregate.mjs  catalog/npm aggregation scanner (never edits plugins.yaml)
tooling/build-site.mjs  copies site/, validates plugin pages, renders dist/plugins/<slug>/ + manifest
plugins/<id>/          original DSH plugin packages (workspace members)
plugins/locales/lib/assets/fonts/  bundled OFL Noto script webfonts (served by the plugin's asset route)
site/                  static catalog template (HTML/CSS/JS, no external assets)
site/fonts/            bundled OFL Noto script webfonts + licenses declared in site/styles.css
dist/                  generated site + index.json + icons (gitignored build output)
.github/workflows/     GitHub Pages build and deploy
```

The index is generated, never hand-edited. `tooling/build-index.mjs` reads `store/*.yaml`, pins original plugins to the last commit that changed their directory, and validates the result with `@deepseek-ai/dsh-plugin-market-index` before writing `dist/index.json`.

## Development

Requires Node.js >= 22.19 for the store tooling and original plugins, and Git history (commit pins and timestamps come from `git log`). Aggregated entries may declare a newer Node.js requirement; see the table above.

```sh
npm install
npm test              # unit + tool-registration tests for every plugin
npm run aggregate     # scan pinned catalog + npm, write store/aggregation-report.json (leads only)
npm run build         # dist/index.json, dist/catalog.json, dist/icons/, dist/index.html, dist/plugins/<slug>/
npm run validate      # validates dist/index.json with the official validator
npm run check         # test + build + validate
```

Before building the index, commit changes to `plugins/`: original versions are pinned to the last commit touching their package directory, and the build fails on uncommitted plugin changes.

`npm run aggregate` needs network access the first time; results are cached under `store/.cache/` (ignored). Use `npm run aggregate -- --refresh` to bypass the cache. It only prints/writes candidates and never edits `store/plugins.yaml`: review the report, verify a version in an isolated profile, then add a pinned `origin: aggregated` entry. Aggregated versions are pinned by exact version, npm publish timestamp, and (when declared) `engines.dsh`.

## Deployment (GitHub Pages)

- Repository, branch, and Pages URL are configured in `store/store.yaml`.
- GitHub Pages uses **Source: GitHub Actions** (`build_type=workflow`).
- Pushing to `main` runs `.github/workflows/pages.yml`: install, test, build, validate, upload `dist/` as the Pages artifact, deploy.
- Initial publication verified 2026-12-25: the workflow run succeeded; the live site, `index.json`, `catalog.json` and icons returned HTTP 200; the live index was accepted by the official format-1 validator; and the published commit-pinned git spec for `dsh-india-locales` installed in a fresh profile and booted with a clean log.
- Per-plugin pages verified live 2026-12-25: all 10 `/plugins/<slug>/` pages, `plugin-pages.json`, `styles.css` and `app.js` returned HTTP 200; each live page matched the local build output; and the index plugin pins were unchanged. Browser rendering was verified the same day: the live catalog rendered all 10 cards, and each card's "Use cases & details →" link opened the right `/plugins/<slug>/` page with the shared stylesheet, loaded icon and all curated sections.
- Browser and webfont verification 2026-12-25/26: in isolated DSH 0.4.0-alpha.1 Web profiles (installed from the repository plugin directory and from a published commit-pinned spec), the language picker listed all thirteen Indian languages; switching applied `<html lang>` and the dictionaries, Urdu set `dir="rtl"`, and Hindi, Bengali, Urdu, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali rendered with the bundled Noto script faces fetched from `plugins/dsh-india-locales/assets/fonts/` (Tamil/Telugu previously showed missing-glyph boxes on this fontless machine). In the working-tree 0.1.3 profile a fresh persisted Malayalam UI page requested only `noto-sans-malayalam-b17c97a4936e.woff2` (1 of 8 faces) and rendered Malayalam sidebar text. The built store site's ids page declared the eight unicode-range faces but requested no font (no Indic text), while the locales page loaded all eight and rendered them; the live site fonts, `styles.css`, `index.json` and `catalog.json` matched the build (`font/woff2`, HTTP 200). Earlier 0.1.2 checks verified the same on the final pin `0705f49`, where a persisted Tamil UI requested only the Tamil face (1 of 5).
- The workflow also supports manual dispatch; the weekly schedule rebuilds the index and site from the curated list. Aggregation is a manual review step (`npm run aggregate`) rather than an automatic publisher, because every candidate needs human verification.

## Contributing and security

Open an issue or pull request with an India-relevant plugin (yours or one you have verified) or a bug report. Security or privacy problems in a listed plugin: report privately to the maintainers (GitHub security advisory) so the entry can be removed quickly. Do not include Aadhaar numbers, PANs, or other real personal identifiers in issues, tests, or screenshots.

## License

[MIT](LICENSE). The catalog site and `dsh-india-locales` bundle Noto script webfonts under the SIL Open Font License 1.1 (see [site/fonts/README.md](site/fonts/README.md) and the plugin's `THIRD_PARTY_NOTICES.md`). Bundled third-party data and libraries retain their own licenses and attribution (see each plugin's README).
