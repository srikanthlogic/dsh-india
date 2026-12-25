# dsh-india-money

Offline Indian money and tax utilities for DeepSeek Harness. Four tools, no network, no storage, no state.

| Tool | Purpose |
|---|---|
| `india_format_inr` | Format a rupee amount with Indian digit grouping: `₹12,34,567.89` (optionally without `₹`). |
| `india_amount_in_words` | Write an amount in words using the Indian numbering system: thousand, lakh, crore. |
| `india_gst_split` | Split GST into CGST/SGST (intra-state) or IGST (inter-state), inclusive or exclusive of GST. |
| `india_fiscal_period` | Indian fiscal year (April–March), assessment year, and quarter for a date. |

## Examples

```text
india_format_inr({ amount: 1234567.89 })            -> ₹12,34,567.89
india_amount_in_words({ amount: 123456.75 })        -> One Lakh Twenty-Three Thousand Four Hundred Fifty-Six Rupees and Seventy-Five Paise Only
india_gst_split({ amount: 1000, rate: 18 })         -> taxable 1000, CGST 90, SGST 90, total 1180
india_fiscal_period({ date: "2025-12-25" })         -> FY 2025-26 Q3 (2025-10-01 to 2025-12-31), AY 2026-27
```

## Rules and limits

- **Formatting:** Indian grouping (last 3 digits, then pairs). Rounding is half-up at the requested decimals (default 2, range 0–4). Amounts up to 10^15 are supported; negative amounts keep a leading minus.
- **Words:** Indian numbering (thousand, lakh, crore; above crore uses crore recursively, e.g. `One Hundred Crore`, `Ten Thousand Crore`). Paise are rounded half-up; 0–9×10^13 rupees. Singular `Rupee`/`Paisa` is used for one.
- **GST split:** amount is in rupees (≥ 0, ≤ 10^11); rate is caller-supplied from 0 to 100. Amount and tax are computed in paise. For intra-state, an odd paise of total tax goes to SGST so CGST + SGST equals tax. `inclusive=true` computes taxable = round(total × 100 / (100 + rate)) and tax = total − taxable.
- **Fiscal period:** April 1–March 31; assessment year is the year after the fiscal year (FY 2025-26 → AY 2026-27); Q1 Apr–Jun, Q2 Jul–Sep, Q3 Oct–Dec, Q4 Jan–Mar. Dates 1900–2199 only.

## Limitations

- Results are arithmetic only: **not tax, legal, or financial advice**. Correct GST rate, place of supply, HSN/SAC, cess, TDS/TCS, and rounding policy are the caller's responsibility; no rate slabs or HSN lookup are built in.
- The fiscal-period tool returns only year/quarter boundaries, not holidays or due dates.
- Amounts are JSON numbers; very large amounts beyond the documented limits are rejected rather than silently losing precision.

## Privacy

No network requests, no files written, no state retained. Tool arguments and results are recorded in the DSH session log like any tool call, so avoid entering real invoice or customer data unless intended.

## Install

Use the exact pinned command on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/) (installable from **Plugins → Discover** after adding the index source), or from a checkout:

```sh
dsh plugin --profile web add "/absolute/path/to/dsh-india/plugins/money"
```

## License

[MIT](../../LICENSE) © dsh-india contributors.

