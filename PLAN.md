# India-DSH — India-specific DSH Plugin Index Store

**Status:** Approved — implementation in progress; store live on GitHub Pages (updated 2026-12-25)
**Workspace:** `/data/home/India-DSH`
**Target runtime:** DSH 0.4.0-alpha.1 (installed); index format 1

**Locked decisions (2026-12-25):** store name **dsh-india**; **GitHub Pages** hosting via Actions; **all Indic languages** as available; credentialed providers in scope but deferred to later releases (not testable here yet); offline Aadhaar eKYC, DigiLocker and PII redaction in scope; **MIT** license. Aggregation stays India-relevant only with the `general-utilities` exception unless changed.

## 1. Objective

Run a curated, India-focused DSH plugin store:

1. **Index store** — a valid DSH plugin-market **format 1** index (`index.json` + icons) served from a fast, India-reachable HTTPS endpoint, plus a browsable static catalog site and install docs.
2. **Aggregate** — list existing, genuinely India-relevant DSH plugins from the community ecosystem (after verification), and wrap capable India npm/MCP services as DSH bundles where they are not yet DSH plugins.
3. **Build** — author original `dsh-india-*` DSH plugins covering India-specific everyday, language, identity, payments, and data workflows.
4. **Trust** — every listed entry carries provenance, a capability/risk profile, and a verification tier. Nothing is listed unverified.

**Not in scope (for now):** being an official DeepSeek/Government of India product; moving money; storing Aadhaar/identity data; scraping IRCTC/gov sites; a DSH fork.

## 2. What exists today (verified before planning)

- DSH ships **no central marketplace**. A store is any static HTTPS **format 1** JSON index; users enable the experimental **Custom plugin indexes** bundle, then **Plugins → Discover → Add index source**.
- Format 1 essentials (`@deepseek-ai/dsh-plugin-market-index`):
  - Root: `format: 1`, `title` (LocalizedText, must include `en`), optional `description`, `metadata.categories`, `metadata.labels`, `metadata.sortKeys`, `plugins[]`.
  - Plugin: `name`, `title`/`description`/`icon`/`author`/`homepage`/`repository`, `metadata.category`/`labels`/`sortKeys`, `versions[]`.
  - Version: `version`, `publishTimestamp` (unix seconds), `source` = `{type:"npm"}` or `{type:"git", url, commit (40-hex), path?}`, optional `engines.dsh` (SemVer range).
  - Hosting: JSON ≤ 128 MiB default, served 2xx without redirects; relative icons (`icons/foo.svg`) or `https:` URLs.
- **Validator** is published on npm (`@deepseek-ai/dsh-plugin-market-index`, current 0.4.0-alpha.1). The reference **generator** is not published (404 on npm) — we write our own thin generator around the validator.
- **Ecosystem:** community catalogs exist (e.g. `dsh-plugin-catalog` 2026.1224.39984: 17,144 plugins; other markets/indexes beyond that). A word-boundary scan of the 17k catalog for India terms found **essentially zero India-specific DSH plugins**; the only near-hit is `@mimateinn/dsh-i18n` (adds 20 locales including Hindi). So aggregation is thin for true India features, while wrapping India npm/MCP capabilities and building new plugins is the main work.
- **Shipped DSH UI locales:** `en, zh, fr, de, ru, ja, pt, es` — **no Hindi or other Indic language**.
- **India capability supply exists in npm/MCP**, e.g. pincode datasets, UPI link/QR payload libs, Indian ID validators, GST invoice math, transliteration, Bhashini clients, railway/MCP servers, market data libs, Aadhaar eKYC XML tooling. A DSH MCP bundle can connect existing MCP servers via configuration-only bundles.
- This workspace is empty (greenfield).

## 3. Store architecture

```
India-DSH/
├─ PLAN.md
├─ README.md
├─ store/
│  ├─ sources.yaml          # upstream catalogs/sources, pinned versions/dates
│  ├─ plugins.yaml          # curated source of truth (entries + provenance + tier)
│  └─ relevance.yaml        # India keyword/theme rules + reviewed decisions
├─ tooling/
│  ├─ build-index/          # plugins.yaml + npm metadata -> format 1 index.json + icons/
│  ├─ scan/                 # manifest, tarball, license, capability/risk static checks
│  ├─ verify-install/       # isolated DSH profile: install, activate, smoke, cleanup
│  └─ site/                 # static catalog site generator (search, filters, install docs)
├─ plugins/                 # original plugins (one directory per package)
├─ site/                    # deployable output: index.json, icons/, HTML catalog
└─ .github/workflows/       # CI validate/build/deploy, scheduled refresh
```

### 3.1 Curated data model (`store/plugins.yaml`, sketch)

```yaml
sources:
  - id: awesome
    url: https://cdn.jsdelivr.net/npm/dsh-plugin-catalog@2026.1224.39984/index.json
    kind: catalog
  - id: npm-search
    kind: npm
    queries: [dsh india, dsh hindi, dsh irctc, dsh upi, dsh bhashini, ...]

plugins:
  - name: "@mimateinn/dsh-i18n"
    tier: aggregated-verified       # original | aggregated-verified | aggregated-listed
    origin: npm
    category: india-languages
    labels: [verified, network, free, open-source]
    india_reason: "Adds Hindi (among 20) locales to the DSH Web UI."
    pinned_version: 0.2.6           # optional; else highest compatible
    notes: "..."
  - name: "dsh-india-ids"
    tier: original
    origin: workspace
    category: india-identity
    labels: [verified, offline, free, open-source]
```

The index is **generated**, never hand-edited. CI validates with the official validator.

### 3.2 Categories (bilingual titles en/hi) and labels

Categories: `india-identity`, `india-payments`, `india-languages`, `india-people` (address/civic/travel/calendar), `india-markets`, `india-dev`, `general-utilities`.

Labels (declared; used for Discover filtering):
`verified`, `inspected`, `offline`, `network`, `needs-api-key`, `local-only`, `hindi`, `tamil`, `telugu`, `bengali`, `marathi`, `gujarati`, `kannada`, `malayalam`, `punjabi`, `odia`, `assamese`, `free`, `open-source`, plus capability labels `cap-network`, `cap-fs`, `cap-shell`, `cap-env`, `cap-llm`.

Sort keys: standard `github_stars`, `npm_weekly_downloads` (values only when measured; missing omitted).

### 3.3 Trust tiers & verification gate

| Tier | Meaning | Gate |
|---|---|---|
| `original` | Built and maintained in this repo | Tests, clean-profile install + activation, smoke tool run, metadata/icon/detail check |
| `aggregated-verified` | Third-party plugin we installed and exercised | Static scan + license + isolated install/activation + smoke; then tested on each DSH release line we claim |
| `aggregated-listed` | Inspected, not executed | Manifest has `dsh.bundle`; npm metadata; license allowlist; engines/peer compatibility; static tarball scan; visible provenance |

Static scan flags: install/postinstall scripts, obfuscated/minified payloads, `eval`, unexpected network destinations, credential/home-dir reads, hardcoded keys, missing/forbidden license, icon/branding that implies official status, name imitating `@deepseek`, `@deepseek-ai`, `@deepseek-harness`.

Capability profile per plugin is taken from the package itself and from the community catalog's capability data where available, then shown on the site.

## 4. Aggregation pipeline

1. **Ingest pinned upstream snapshots**: `dsh-plugin-catalog` (awesome-dsh-plugin), other market catalogs, npm registry search by India terms, manual submissions. Keep provenance (`source`, snapshot/mtime).
2. **India relevance filter**: word-boundary keyword themes (identity, payments, languages/transliteration, address/PIN, civic/travel, markets, dev) + semantic triage; human-reviewed `relevance.yaml`; reject false positives (e.g. `NSE` hydrology, Railway cloud).
3. **Resolve metadata** from npm: versions, publish times, `engines`/peers, license, repository, keywords, downloads, stars (optional token).
4. **Compatibility**: derive SemVer range from `engines.dsh` or `@deepseek-ai/dsh*` peer deps; test install/activate on DSH 0.4.0-alpha.1 and any older supported line; pin exact version; flag prereleases.
5. **Dedupe, rank, categorize, label** with an India-reason note; build `versions[]` sorted highest-compatible first; timestamps unix seconds.
6. **Generate + validate** `index.json` (+ `icons/`); publish atomically; retain snapshots.
7. **Recurring refresh** on schedule and on DSH releases; remove or mark broken entries within days; keep an exclusions list with reasons.
8. **Wrap-as-plugin path**: for India services that have strong npm libraries/MCP servers but no DSH plugin, create a small DSH bundle (`mcp` config-only bundle or tools plugin) and list it as `original`.

Given the current ecosystem, expect the first aggregated list to be small (localization, useful generic utilities, vetted MCP bridges); the store's distinct value is the original India plugin set.

## 5. Original India plugin program

Design rules for every plugin: standalone bundle per the DSH plugin spec (`dsh.bundle.patch`, `cordis.patch.yml`, `index.js`, locale JSON, `icon.svg`, `docs/DETAIL.md`, allowlisted `files`); en + hi metadata at minimum; original/licensed icon and detail doc; no install scripts; minimal or bundled dependencies; no telemetry by default; offline-first; user credentials only via DSH config; explicit network/capability labels; exact data provenance/licences.

### Phase A — offline, low-risk (first builds)

| Plugin | What it does | Capability |
|---|---|---|
| `dsh-india-ids` | Validate/normalize/mask Aadhaar (Verhoeff), PAN, GSTIN (state + checksum), IFSC, UPI VPA, PIN code, Indian mobile; GST state codes. Never stores inputs. | offline tools |
| `dsh-india-money` | INR formatting (lakh/crore, Indian grouping, ₹), amount-in-words (Indian numbering), GST invoice split (CGST/SGST/IGST, inclusive/exclusive, rounding), fiscal-year/quarter helpers (Apr–Mar). | offline tools |
| `dsh-india-pincode` | Offline India Post PIN directory: lookup by PIN, search by city/district/state, nearest; bundled dataset with version + licence. | offline tools + data |
| `dsh-india-upi` | Build/parse `upi://pay` deep links and NPCI-spec QR payloads; validate VPA/amount/currency/params. No payment initiation, no PIN handling. | offline tools |
| `dsh-india-translit` | Indic transliteration (Devanagari/IAST/ITRANS/Hinglish), Unicode normalize Indic digits, collation helpers; wraps vetted libraries. | offline tools |

Each ships tools plus tests; sizeable data (e.g. PIN DB) is bundled if reasonable, else fetched once with pinned checksum.

### Phase B — Indic language experience

| Plugin | What it does |
|---|---|
| `dsh-india-locales` | Client UI locale pack adding Hindi + top Indic languages (Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese; Urdu if appropriate) via DSH's locale API. One plugin, language picker; start with high-quality Hindi + 3–4 languages, then expand. Reviews per language; fallback to English. |

### Phase C — credentialed/API-backed connectors (user-supplied keys)

| Plugin | What it does | Guardrails |
|---|---|---|
| `dsh-india-bhashini` | Bhashini (ULCA) translation, transliteration, ASR/TTS across scheduled languages. | `needs-api-key`, `network`; requests only on user action; no logging of content; clear no-key guidance. |
| `dsh-india-markets` | AMFI mutual-fund NAV, Indian indices/quotes via permitted provider adapters; INR views. | Read-only, cached, rate-limited; ToS review per provider; no advice; no trading. |
| `dsh-india-rail` | Station search, schedules, train running status, PNR status via authorized/provider APIs. | Provider adapters; PNR treated as personal data, never logged/persisted; no booking, no captcha bypass/scraping. |
| **MCP bridge bundles** | Wrap existing India MCP servers (rail, fintech, gov-data) as DSH config-only bundles. | Per-server security review; credentials via DSH config; `needs-api-key`/`network`. |

### Phase D — sensitive, only after legal/security review

- `dsh-india-ekyc-local` — parse/verify user-supplied **offline Aadhaar eKYC XML/ZIP** locally (UIDAI certs, masked output), no storage of Aadhaar numbers, explicit consent UX.
- `dsh-india-redact` — PII detection/redaction for Indian identifiers in text/logs (Aadhaar, PAN, GSTIN, phone, UPI VPA, IFSC).
- Submission portal / community plugin intake, store UI helpers, opt-in analytics in the catalog site only.

**Explicitly excluded:** DigiLocker/Aadhaar network auth without a licensed provider and legal review; payment initiation; storing Aadhaar/eKYC/UPI credentials; scraping IRCTC/NTES/NSE/BSE; investment advice.

## 6. Hosting, delivery, operations

- **Canonical index URL:** `https://<domain>/index.json` (HTTPS, 2xx, no redirects) with `/icons/`; static catalog site at `https://<domain>/`.
- **Primary hosting in/close to India** (Indian object storage/CDN or global CDN with India PoPs) to keep TTFB low where jsDelivr/GitHub can be slow; **secondary mirrors** (GitHub Pages, jsDelivr) documented. Cache headers and ETags; index validation in CI.
- **Install paths:** Discover tab (add index source) is primary; docs also list direct `dsh plugin add <name>@<version>` and pinned `git+...#<commit>` forms.
- **Operations:** synthetic checks from India + one global region; alert on index failures/staleness; weekly automated rebuild; snapshots retained for rollback; incident process removes bad entries fast.
- **Distribution:** original plugins published to npm under the project scope with provenance, 2FA, exact versions pinned in the index.

## 7. CI/CD and quality gates

- PR: schema validation of `plugins.yaml`, index build, official validator, icon/URL checks, plugin tests, lint/typecheck, license/secret scans.
- Scheduled: refresh upstream data, rebuild, verify, open PR/deploy on change.
- Verification harness: isolated DSH profile/container with restricted network, install pinned bundle, confirm activation, smoke tool, uninstall; never run untrusted packages outside isolation.
- Release rollback: atomic deploy + previous snapshot redeploy.
- Every original plugin declares `engines.dsh` and is checked against current DSH and the next prerelease.

## 8. Governance, legal, privacy

- **Licensing:** original code MIT or Apache-2.0; data and third-party icons only where redistribution is permitted; provenance/attribution for aggregated metadata; site credits upstream catalogs. Confirm licence for PIN data, AMFI data, etc. before bundling.
- **Branding:** clearly unofficial/community; no Government of India, UIDAI, IRCTC, NPCI, RBI, SEBI emblems/logos; no names implying official endorsement; domain/name check.
- **DPDP Act 2023 & rules:** minimization, local processing, consent for any third-party transmission, no PII retention, no default telemetry, published privacy policy; API-backed plugins disclose what is sent where.
- **Aadhaar:** no Aadhaar storage/authentication service; local-only validation; offline eKYC only after legal review.
- **UPI/payments:** deep links/QR payloads only; no PIN/credential handling, no payment initiation.
- **Data ToS:** authorized/public APIs only; no scraping or captcha bypass; market data disclaimers (not investment advice); PNR treated as personal data.
- **Security:** disclosure policy, risk labels, maintainer review, fast takedown, maintainer access policy for npm/domain/hosting.

## 9. Milestones

| Milestone | Deliverables | Exit criteria |
|---|---|---|
| **M0 — Decisions & scaffold** (2–3 days) | Confirm brand/domain, npm scope, hosting, first language set; scaffold repo; vendor validator; schema; preview index + site | Index validates; adds and appears in DSH 0.4.0-alpha.1 Discover from preview URL |
| **M1 — Aggregation MVP** (week 1) | Ingestion, relevance filter, scan/trust tiers, first curated list (target 10–15 vetted entries), site + docs, CI deploy | Published index validates; every listed entry verified to its claimed tier; install path tested |
| **M2 — Offline originals** (weeks 2–3) | `ids`, `money`, `pincode`, `upi`, `translit` on npm, tested, indexed | Each installs and runs smoke tests on current DSH; metadata/icons/details verified; listed `verified` |
| **M3 — Indic locales** (weeks 3–4) | `dsh-india-locales` with Hindi, Bengali and Urdu broad dictionaries plus Tamil/Telugu core, then expand to all 22 Scheduled Languages | Language switch works in Web UI; translation review; fallbacks clean |
| **M4 — Credentialed connectors** (weeks 4–6) | `bhashini`, `markets`, `rail` provider adapters + vetted MCP bridge bundles | User-key config works; no secret/PII logging; labels and docs accurate |
| **M5 — Sensitive & ecosystem** (weeks 7–8+) | Offline eKYC verifier (post legal review), redaction, submission flow, localized site, lighter mirrors | Legal sign-off; tests; documented consent/limitations |

Ongoing: scheduled refresh, DSH release compatibility, security review, community submissions.

## 10. Success metrics

- Index validates on every deploy; availability ≥ 99.9%; India TTFB target < 300 ms.
- Verified install success on current DSH: 100% for originals, ≥ 95% for aggregated-verified.
- New user reaches a working India plugin in < 5 minutes from the documented path.
- Catalog growth: 10+ vetted entries by M1; 5 original plugins by M2; languages pack by M3.
- Zero high-severity security incidents; broken/stale entries removed within 7 days.

## 11. Locked decisions (2026-12-25)

1. **Name:** `dsh-india` — store, repository, and original package prefix `dsh-india-*`. Repository assumed `srikanthlogic/dsh-india` (from the local GitHub account); change `store/store.yaml` if it differs when pushed.
2. **Hosting:** GitHub Pages deployed by GitHub Actions. Index URL `https://srikanthlogic.github.io/dsh-india/index.json` until the owner/repo changes.
3. **Languages:** all Indic languages as available — Hindi first plus all 22 scheduled languages where quality translation sources can be credited; missing strings fall back to English.
4. **Credentialed providers:** Bhashini, railway/PNR provider APIs and market-data providers are in scope for later releases; they cannot be tested in this environment yet, so they stay out of the index until a release is verified.
5. **Sensitive tools:** in scope — offline Aadhaar eKYC XML verifier, DigiLocker through an approved provider, and Indian PII redaction, each after legal/security review.
6. **Aggregation scope:** India-relevant entries only, with a `general-utilities` exception for plugins that clearly help Indian users (proposed default, not contradicted).
7. **License:** MIT for the store and original plugins; third-party data/libraries keep their licenses.

## 12. Implementation status (2026-12-25)

- **M0 done — live:** Git repository initialized; `store/store.yaml`, `store/plugins.yaml`, `store/sources.yaml`; official validator pinned; generated index validated; static catalog site and GitHub Pages workflow added. Public repository `srikanthlogic/dsh-india` created, `main` pushed, Pages enabled with `build_type=workflow`; live at https://srikanthlogic.github.io/dsh-india/ and https://srikanthlogic.github.io/dsh-india/index.json.
- **M1 in progress — pipeline implemented, curated list still small:**
  - `tooling/aggregate.mjs` + `store/relevance.yaml` scan the pinned 17,144-entry `awesome-dsh-plugin` catalog (snapshot 2026.1224.39984), apply India lexicon and a reviewed reject list, analyze candidate npm packuments/versions for DSH compatibility, license allowlist, install scripts, and license/peer/`engines.dsh` rules. Output is `store/aggregation-report.json`; the tool never edits `plugins.yaml`. Cache under `store/.cache/aggregation`; `--refresh` supported. Unit tests cover lexicon and compatibility rules.
  - Catalog scan found two leads: `@mimateinn/dsh-i18n` (compatible at 0.2.1; latest 0.2.6 declares pre-0.2 DSH peers) and `dsh-translate` 0.4.0 (Apache-2.0; declared Node >=24.9). A live npm search after the snapshot found `dsh-locale-pack` 0.11.2 (MIT; 23 languages including full Hindi, Bengali and Urdu; added to the reviewed watchlist). All three were installed in isolated DSH 0.4.0-alpha.1 profiles, confirmed in `--dump-config`, and booted cleanly (`dsh-translate` on Node 22.23.3 and 24.24.0). They are listed as `origin: aggregated`, pinned by version/timestamp, with browser/feature limits documented in README and `verification` fields (including the pack's non-standard `dsh.engines.dsh` field).
  - The M1 target of 10–15 verified entries is **met at the lower bound** (10 listed: 7 originals + 3 aggregated); the community catalog has essentially no India-specific DSH plugins. Aggregation remains open for ongoing discovery/submissions; existing locale plugins mostly target pre-0.4 DSH peers.
- **M2 offline originals complete in code:** five original offline plugins built, tested and built into the index:
  - `dsh-india-ids` — `india_id_validate`, `india_id_mask` (Aadhaar/PAN/GSTIN/IFSC/UPI VPA/PIN/mobile).
  - `dsh-india-money` — `india_format_inr`, `india_amount_in_words`, `india_gst_split`, `india_fiscal_period`.
  - `dsh-india-pincode` — `india_pincode_lookup`, `india_pincode_search`, `india_pincode_areas` (bundled India Post snapshot, GODL-India data attribution included).
  - `dsh-india-upi` — `india_upi_build_link`, `india_upi_parse_link` (format only).
  - `dsh-india-translit` — `indic_list_schemes`, `indic_transliterate`, `indic_normalize_text` (WASM engine via MIT `@indic-transliteration/sanscript`).
- **M3 in progress — Indic locale pack (`dsh-india-locales`) v0.1.4 built:** a browser-only client module with bundled offline dictionaries, registered through the DSH locale API (`locale.addLanguage` + `locale.register`) with English fallback and duplicate-pack tolerance. Dictionary registration is deferred in chunks of 12 namespaces on short timers because the DSH Web client has a finite activation budget; cleanup cancels pending chunks and disposes registered dictionaries. Hindi, Bengali and Urdu have 90 namespaces / 5,626 keys each adapted from MIT `dsh-locale-pack` 0.11.2 (5,097 keys match the installed 0.4.0-alpha.1 English dictionaries); original core translations for Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali cover 9 namespaces / 150 keys each (not native-reviewed). Urdu and common RTL locale ids synchronize `<html dir>`. v0.1.4 bundles eight OFL Noto script webfonts (Devanagari for Hindi/Marathi/Dogri/Konkani/Maithili/Nepali, Bengali, Arabic for Urdu, Tamil, Telugu, Gujarati, Kannada, Malayalam; 841 KB) under `lib/assets/fonts/`, exported through `./assets/*` and served by the DSH package-asset route; `@font-face` rules carry `unicode-range` and the `dsh-india-indic` family leads the body text and code font token chains, so Latin text keeps the theme/user font and a face downloads only when glyphs in its range render. Generated bundle ~1.7 MB; 10 locale tests cover bundle freshness, font revisions/export, dictionary validation, key/placeholder parity across the ten core languages, deferred chunk registration and cleanup, RTL switching/cleanup, duplicate-pack skipping, missing-service degradation and injected webfont stylesheet/disposal. Browser-verified on 2026-12-25/26 in isolated DSH 0.4.0-alpha.1 Web profiles (installed from the repository plugin directory and from a published commit-pinned spec): the picker listed all thirteen languages; switches applied dictionaries and `<html lang>`; Urdu set RTL; Hindi, Bengali, Urdu, Tamil, Telugu, Marathi, Gujarati, Kannada and Malayalam rendered with bundled faces where this fontless machine previously showed tofu; Dogri, Konkani, Maithili and Nepali switches rendered labels/UI (`भाषा` with `डोगरी`, `कोंकणी`, `मैथिली`, `नेपाली`; sidebar forms `नवां सत्र`/`नवो सत्र`/`नव सत्र`/`नयाँ सत्र`) and Devanagari text with the bundled face. Native label/order is Hindi first. The remaining 9 Scheduled Languages (Assamese, Bodo, Kashmiri, Manipuri, Odia, Punjabi, Sanskrit, Santali, Sindhi) and deeper coverage are next.
- **Network original (`dsh-india-aiwatchdog`) v0.1.0 built:** nine read-only tools over the public read-only API and Markdown pages of AI Watchdogs India (`aiwatchdogs.in`) — projects, project detail, project tasks, findings search, finding detail, leaderboards (global/project), live swarm telemetry, retraction ledger, and Markdown pages. It is unofficial and not affiliated; every call is a credential-free `GET` to `aiwatchdogs.in`, with no writes or local state. Tool outputs are schema-validated and mapped to compact, bounded records; 26 plugin tests pass and all nine tools were exercised against the live API with output-schema validation. Findings are audit leads, not accusations.
- **Per-plugin detail pages built (site):** `store/plugin-pages.yaml` carries curated English guides for all 10 listed plugins (lede, "How it helps" bullets, use cases, examples, limits, license). `tooling/build-site.mjs` validates that every catalog plugin has exactly one page (fields, slug, SPDX license, example content), renders static `dist/plugins/<slug>/index.html` with the pinned install command(s), curated sections and listing facts, and writes `dist/plugin-pages.json`; `site/app.js` links every catalog card to its page. Backtick spans render as inline code, all dynamic text is HTML-escaped and only http(s) links are emitted. 9 site tests cover coverage, validation, escaping/unsafe URLs, rendering, manifest, stale-page cleanup, failure paths and the bundled webfont CSS matching the plugin font assets/unicode-ranges. Published and verified over HTTP 2026-12-25: all 10 `/plugins/<slug>/` pages and `plugin-pages.json` returned HTTP 200 and matched the local build; browser rendering was verified the same day (live cards, card links, stylesheet, icon and all curated sections).
- **Verification so far:** 78 unit/tool-registration/aggregation/locale/site tests pass; generated index with 7 originals + 3 aggregated (10 listed; `dsh-india-locales` 0.1.4) builds and passes the official format-1 validator; the site build generates 10 per-plugin pages and a page manifest (all live pages matched the build on 2026-12-25); all originals were installed in disposable DSH profiles, composed in `--dump-config`, and booted with clean logs (the newest in its own profile; `dsh-india-aiwatchdog` was installed from its published git-pinned spec and booted cleanly), and all three aggregated packages installed and booted in isolated profiles. All nine `dsh-india-aiwatchdog` tools were exercised against the live public API with output-schema validation. Publication is live on GitHub Pages: live site, index, catalog, icons and the eight site fonts (`font/woff2`, matching bytes) responded HTTP 200; the live index equals the build and parsed with the official validator; the published `git+https://...#<commit>&path:/plugins/locales` spec installed in a fresh profile, composed, and booted cleanly. Browser checks 2026-12-25/26: the live catalog rendered all 10 cards and each detail link opened the correct page with the shared stylesheet, icon and sections; in isolated DSH Web profiles (from the repository directory and the published spec at 42fa4e7), the language picker lists all thirteen Indian languages, switching applied dictionaries and `<html lang>`, Urdu set `dir="rtl"`, and all ten core languages rendered with bundled faces fetched from `plugins/dsh-india-locales/assets/fonts/` (no missing-glyph boxes); a built detail page with no Indic text made no font request while the locales page loaded all eight; in the working-tree 0.1.3 profile a persisted Malayalam UI requested only the Malayalam face and rendered with it. Native-speaker review of the translations, fuller RTL layout review, and end-to-end browser checks of the aggregated plugins remain pending.
- **Pending / not yet verified:** native-speaker review of the six original core dictionaries and imported Hindi/Bengali/Urdu translations; full RTL layout across all screens; an end-to-end `dsh-india-aiwatchdog` tool call inside a running DSH agent session; browser/feature behavior of the aggregated locale and translation plugins; the remaining 9 Scheduled Languages and deeper namespace coverage; npm publication of originals (git-pinned installs work); and later-phase credentialed and sensitive plugins.
- **Next up:** expand `dsh-india-locales` (and look for licensed dictionaries) to the remaining 9 Scheduled Languages and deeper coverage; arrange native-speaker review; then M4 credentialed providers and M5 sensitive tools after legal/security review.
