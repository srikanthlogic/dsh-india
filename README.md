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

> **Deployment status:** the repository has to be pushed to GitHub with Pages set to **GitHub Actions** before the URLs above go live. Build output is in `dist/` after `npm run build`.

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

More original plugins (Indic locale pack, etc.), verified aggregation, credentialed connectors, and sensitive tools follow the [PLAN.md](PLAN.md) roadmap.

## Trust and listing policy

- **Original** — authored in this repository; installed and exercised on the DSH version in the index, with tests. Labeled `verified`, `original`.
- **Aggregated, verified** — third-party plugin we inspected and exercised in an isolated profile before listing.
- **Aggregated, listed** — inspected (manifest, license, static tarball scan, compatibility) but not executed by us.
- Labels describe behavior: `offline`, `network`, `needs-api-key`, `local-only`, `sensitive`, etc.
- Excluded: unresolvable versions, incompatible versions, missing/forbidden licenses, install scripts or obfuscated code that fails review, telemetry by default, official-looking names or emblems.

India relevance is required; a `general-utilities` category is reserved for broadly useful plugins that clearly help Indian users. Aggregation is intentionally small: the community catalog's India-specific plugins are effectively absent and most older locale plugins are pinned to pre-0.4 DSH ranges.

## Repository layout

```text
store/store.yaml       store identity, Pages settings, categories, labels, sort keys
store/plugins.yaml     curated source of truth: one entry per listed plugin
store/sources.yaml     pinned upstream sources for aggregation (next milestone)
tooling/               index builder, validator, static site copier
plugins/<id>/          original DSH plugin packages (workspace members)
site/                  static catalog template (HTML/CSS/JS, no external assets)
dist/                  generated site + index.json + icons (gitignored build output)
.github/workflows/     GitHub Pages build and deploy
```

The index is generated, never hand-edited. `tooling/build-index.mjs` reads `store/*.yaml`, pins original plugins to the last commit that changed their directory, and validates the result with `@deepseek-ai/dsh-plugin-market-index` before writing `dist/index.json`.

## Development

Requires Node.js >= 22.19 and Git history (commit pins and timestamps come from `git log`).

```sh
npm install
npm test              # unit + tool-registration tests for every plugin
npm run build         # dist/index.json, dist/catalog.json, dist/icons/, dist/index.html
npm run validate      # validates dist/index.json with the official validator
npm run check         # test + build + validate
```

Before building the index, commit changes to `plugins/`: original versions are pinned to the last commit touching their package directory, and the build fails on uncommitted plugin changes.

## Deployment (GitHub Pages)

- Repository, branch, and Pages URL are configured in `store/store.yaml`.
- In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.
- Pushing to `main` runs `.github/workflows/pages.yml`: install, test, build, validate, upload `dist/` as the Pages artifact, deploy.
- The workflow also supports manual dispatch; a weekly schedule can refresh the aggregation/build once the pipeline exists.

## Contributing and security

Open an issue or pull request with an India-relevant plugin (yours or one you have verified) or a bug report. Security or privacy problems in a listed plugin: report privately to the maintainers (GitHub security advisory) so the entry can be removed quickly. Do not include Aadhaar numbers, PANs, or other real personal identifiers in issues, tests, or screenshots.

## License

[MIT](LICENSE). Bundled third-party data and libraries retain their own licenses and attribution (see each plugin's README).
