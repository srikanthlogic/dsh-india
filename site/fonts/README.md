# Bundled script webfonts

These WOFF2 files are unmodified script-subset webfonts exported by Google Fonts from the Noto project (Copyright 2022 The Noto Project Authors), licensed under the SIL Open Font License 1.1. Full license texts are in `licenses/`.

| File | Family | Source (Google Fonts) |
|---|---|---|
| `noto-sans-devanagari-186904a26f2c.woff2` | Noto Sans Devanagari | https://fonts.google.com/noto/specimen/Noto+Sans+Devanagari |
| `noto-sans-bengali-dceb7f811c1e.woff2` | Noto Sans Bengali | https://fonts.google.com/noto/specimen/Noto+Sans+Bengali |
| `noto-sans-arabic-acc502ef4bbc.woff2` | Noto Sans Arabic (used for Urdu) | https://fonts.google.com/noto/specimen/Noto+Sans+Arabic |
| `noto-sans-tamil-1ef02ddc9dcd.woff2` | Noto Sans Tamil | https://fonts.google.com/noto/specimen/Noto+Sans+Tamil |
| `noto-sans-telugu-b430843a45e8.woff2` | Noto Sans Telugu | https://fonts.google.com/noto/specimen/Noto+Sans+Telugu |
| `noto-sans-gujarati-fa27f8649e4b.woff2` | Noto Sans Gujarati | https://fonts.google.com/noto/specimen/Noto+Sans+Gujarati |
| `noto-sans-kannada-fbb4c29bb3f7.woff2` | Noto Sans Kannada | https://fonts.google.com/noto/specimen/Noto+Sans+Kannada |
| `noto-sans-malayalam-b17c97a4936e.woff2` | Noto Sans Malayalam | https://fonts.google.com/noto/specimen/Noto+Sans+Malayalam |

Each file name carries the first 12 hexadecimal digits of its SHA-1 revision, matching the convention of the DSH package-asset route used by the `dsh-india-locales` plugin, which bundles the same files under `plugins/locales/lib/assets/fonts/`. `site/styles.css` declares them with `unicode-range`, so the browser fetches a face only when a page actually renders characters from that script.

`font-display: swap` keeps text visible while a face loads, and the font stack lists `"dsh-india-indic"` before the system stack so these glyphs render consistently on systems without Indic fonts. Latin text never uses these faces.
