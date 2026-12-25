# dsh-india-ids

Offline validation and masking of Indian identifiers for DeepSeek Harness. Two tools, no network, no storage, no state.

| Tool | Purpose |
|---|---|
| `india_id_validate` | Validate format, report a short reason, return a masked form; for GSTIN also return the state code and name. |
| `india_id_mask` | Validate and return only the masked form (for example, Aadhaar last 4 digits). |

Supported kinds: `aadhaar`, `pan`, `gstin`, `ifsc`, `upi_vpa`, `pincode`, `mobile`.

## What is checked

| Kind | Check | Masked form |
|---|---|---|
| Aadhaar | 12 digits starting 2–9, Verhoeff checksum | `XXXX XXXX 1234` |
| PAN | `AAAAA9999A` shape + valid holder-type letter (4th character) | `AB******9F` |
| GSTIN | 15-character shape, GST state code, base-36 checksum | `27*********1ZV` |
| IFSC | 4 letters + `0` + 6 alphanumerics | `SBIN*****34` |
| UPI VPA | `name@handle` shape | `n***@okhdfcbank` |
| PIN code | 6 digits starting 1–9 | `400***` |
| Indian mobile | 10 digits starting 6–9, optional `+91`/`91`/`0` prefix | `XXXXXX3210` |

Inputs may contain common separators (spaces, hyphens). The full value is never returned by the tools.

## Limitations

- Format validation only: it does **not** prove that an identifier exists, is registered, is active, belongs to anyone, or links to the person using it. This is not Aadhaar authentication and does not query any government database.
- Aadhaar: Verhoeff checksum and UIDAI's first-digit rule are checked; no Verhoeff check can detect a mistyped number that still passes its checksum.
- PAN: the 4th-character holder type is checked; PAN has no publicly verifiable check digit.
- GSTIN: current state/UT codes are accepted; historical codes `25` and `28` are rejected. The checksum is verified.
- UPI VPA and IFSC checks are format-only; no bank or NPCI lookup is performed.

## Privacy

The plugin makes no network requests, writes no files, and keeps no state. Tool results contain only validity, a reason, a masked form, and GST state. Tool **arguments** are still recorded in the DSH session log like any other tool call, so avoid passing real identifiers unless necessary; prefer masked values or synthetic test data.

## Install

Use the exact pinned command shown on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/) (installable from **Plugins → Discover** once the index source is added), or from a checkout:

```sh
dsh plugin --profile web add "/absolute/path/to/dsh-india/plugins/ids"
```

## License

[MIT](../../LICENSE) © dsh-india contributors. Verhoeff tables and the GSTIN checksum follow public standards; the GST state list reflects the public GST state-code list.

