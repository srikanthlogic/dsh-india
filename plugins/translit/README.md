# dsh-india-translit

Offline Indic transliteration and text normalization for DeepSeek Harness. Three tools, no network, no storage, no state.

| Tool | Purpose |
|---|---|
| `indic_list_schemes` | Every script and romanization scheme id the engine supports. |
| `indic_transliterate` | Transliterate text between any two schemes (script change, not translation). |
| `indic_normalize_text` | Unicode NFC plus Indic/Urdu decimal digits → ASCII. |

## Examples

```text
indic_transliterate({ text: "भारत", from: "devanagari", to: "iast" })      -> bhārata
indic_transliterate({ text: "namaste", from: "itrans", to: "devanagari" })  -> नमस्ते
indic_transliterate({ text: "ajay", from: "itrans", to: "devanagari", syncope: true }) -> अजय
indic_normalize_text({ text: "मूल्य १२३/४५" })                              -> मूल्य 123/45
```

## Engine and coverage

Transliteration uses [`@indic-transliteration/sanscript`](https://www.npmjs.com/package/@indic-transliteration/sanscript) 2.0.0 (MIT): a Rust WebAssembly core with the standard Sanscript maps. Script coverage includes Assamese, Bengali, Devanagari, Dogra, Gujarati, Gurmukhi, Kannada, Malayalam, Manipuri, Ol Chiki, Odia, Tamil, Telugu, Tirhuta Maithili and Urdu (plus many other Brahmic and historical scripts), and roman schemes such as IAST, ITRANS, Harvard-Kyoto, ISO, SLP1, Velthuis and WX. Call `indic_list_schemes` for the exact list of the installed engine.

## Rules and limits

- **Transliteration** is a script/romanization change only: it does **not** translate meaning. Some target scripts are lossy (for example Bengali writes both ba and va as ব), so round-trips are not always identical.
- `syncope: true` applies Hindi-style schwa deletion (`ajay` → अजय; अजय → `ajay`). Default is false.
- Text length: up to 20,000 characters for transliteration, 100,000 for normalization. Transliteration of the same scheme returns the input unchanged.
- **Normalization** applies Unicode NFC and converts digits 0–9 from: Arabic-Indic, Extended Arabic-Indic (Urdu), Devanagari, Bengali/Assamese, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Sinhala, Ol Chiki, Meetei Mayek, Chakma and Takri. It does not fix spelling, remove joiners, or convert script.

## Privacy

The WebAssembly engine runs in-process; no network requests, no files written, no state retained. Tool arguments and results are recorded in the DSH session log like any tool call.

## Install

Use the pinned command on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/), or from a checkout:

```sh
dsh plugin --profile web add "/absolute/path/to/dsh-india/plugins/translit"
```

## License

[MIT](../../LICENSE) © dsh-india contributors. Includes the MIT-licensed Sanscript engine as a dependency (see its LICENSE in the installed package).

