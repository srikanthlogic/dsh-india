# Third-party notices

This package includes the following third-party material. The dsh-india project's own code, documentation, build scripts, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Dogri, Konkani, Maithili and Nepali translations, and RTL handling are licensed under the repository's MIT license (`LICENSE`).

## dsh-locale-pack 0.11.2

- Files redistributed unchanged: `translations/hi/*.json`, `translations/bn/*.json`, `translations/ur/*.json` (90 namespace JSON files per language, 5,626 key/value pairs each)
- Package: `dsh-locale-pack@0.11.2`
- Source: https://github.com/sayho-pm/dsh-locale-pack
- Copyright: Copyright (c) 2026 dsh-locale-pack contributors
- License: MIT (full text in `LICENSES/dsh-locale-pack-MIT.txt`)
- Changes: files copied as-is; no modifications were made to the imported JSON dictionaries. The package's own browser bundle was not copied; this plugin has its own build script and client code.

## DeepSeek Harness UI strings

- Used for: translation key names and English source strings that the Tamil, Telugu, Marathi, Gujarati, Kannada and Malayalam dictionaries translate, and the names/keys used to validate dictionary coverage
- Source: DeepSeek Harness (`@deepseek-ai/dsh` 0.4.0-alpha.1) installed packages, Copyright (c) 2026 DeepSeek
- License: MIT (full text in `LICENSES/deepseek-harness-MIT.txt`)
- The English source strings are not redistributed as a dictionary in this package; only the derived translations and their message keys are shipped.

## Noto script webfonts (OFL 1.1)

The plugin bundles eight script-subset WOFF2 faces exported by Google Fonts from the Noto project, loaded on demand by `unicode-range` (files under `lib/assets/fonts/`):

- **Noto Sans Devanagari** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/devanagari); `LICENSES/noto-sans-devanagari-OFL.txt`
- **Noto Sans Bengali** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/bengali); `LICENSES/noto-sans-bengali-OFL.txt`
- **Noto Sans Arabic** (for Urdu) — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/arabic); `LICENSES/noto-sans-arabic-OFL.txt`
- **Noto Sans Tamil** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/tamil); `LICENSES/noto-sans-tamil-OFL.txt`
- **Noto Sans Telugu** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/telugu); `LICENSES/noto-sans-telugu-OFL.txt`
- **Noto Sans Gujarati** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/gujarati); `LICENSES/noto-sans-gujarati-OFL.txt`
- **Noto Sans Kannada** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/kannada); `LICENSES/noto-sans-kannada-OFL.txt`
- **Noto Sans Malayalam** — Copyright 2022 The Noto Project Authors (https://github.com/notofonts/malayalam); `LICENSES/noto-sans-malayalam-OFL.txt`

The files are unmodified Google Fonts script subsets (weights 400–700, woff2), fetched from fonts.gstatic.com and renamed with a content revision for the DSH package-asset route. They are licensed under the SIL Open Font License 1.1; each license text is in `LICENSES/`. The font family names are unchanged. Source index: https://fonts.google.com/noto

## No other third-party content

The plugin icon, package manifest, host no-op module, client generator, browser registration module, tests, and documentation are original to the dsh-india repository.

