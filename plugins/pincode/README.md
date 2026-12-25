# dsh-india-pincode

Offline Indian PIN code lookup and search for DeepSeek Harness. Three tools, no network, no storage, no state.

| Tool | Purpose |
|---|---|
| `india_pincode_lookup` | PIN code → state/UT, every state it touches, district names, whether the state is from source or inferred. |
| `india_pincode_search` | PIN codes by state and/or district (limit 1–100, default 20). |
| `india_pincode_areas` | List states/UTs, or the districts inside one state/UT. |

## Data and attribution

The dataset comes from [`@devzoy/indian-pincode`](https://www.npmjs.com/package/@devzoy/indian-pincode) 2.1.0 (code MIT; **data GODL-India / NDSAP**, snapshot `2025.10.03`).

> Department of Posts, Ministry of Communications, Government of India, 2020, All India Pincode Directory till last month, Open Government Data (OGD) Platform India, https://www.data.gov.in/resource/all-india-pincode-directory-till-last-month. Released under NDSAP and licensed under Government Open Data License – India: https://www.data.gov.in/Godl

The full adapted-work notice is in [DATA_LICENSE.md](DATA_LICENSE.md).

## Behaviour and limits

- PIN format: 6 digits starting 1–9; spaces and hyphens are ignored.
- State/UT and district names are the dataset's uppercase names. Filters match case-insensitively; a unique substring is accepted (`Kerala`, `mumbai`). Ambiguous substrings return a reason listing the matches (states) or asking for a longer name (districts).
- PIN codes are grouped by state/district from India Post records. Some PIN codes span more than one district or (rarely) more than one state; `districts` and `states` list all of them and `state` is the primary one.
- The snapshot is fixed (`2025.10.03`, package 2.1.0); newer PIN codes or revisions need a plugin update.
- Not address verification, geocoding, or delivery-status lookup; no coordinates are included.

## Privacy

No network requests, no files written, no state retained. Arguments and results are recorded in the DSH session log like any tool call.

## Install

Use the pinned command on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/), or from a checkout:

```sh
dsh plugin --profile web add "/absolute/path/to/dsh-india/plugins/pincode"
```

## License

Code [MIT](../../LICENSE) © dsh-india contributors; data under [DATA_LICENSE.md](DATA_LICENSE.md).

