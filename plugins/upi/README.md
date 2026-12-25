# dsh-india-upi

Offline UPI payment-link builder and parser for DeepSeek Harness. Two tools, no network, no storage, no state.

| Tool | Purpose |
|---|---|
| `india_upi_build_link` | Build a `upi://pay` link from UPI ID, payee name, and optional amount, note, and reference. The link is also the payload for a UPI QR code. |
| `india_upi_parse_link` | Validate a `upi://pay` link and return its payee UPI ID, name, amount, currency, note, reference. |

## Examples

```text
india_upi_build_link({ vpa: "asha@okhdfcbank", name: "Asha Devi", amount: "250" })
-> upi://pay?pa=asha@okhdfcbank&pn=Asha%20Devi&am=250.00&cu=INR

india_upi_parse_link({ link: "upi://pay?pa=asha@okhdfcbank&pn=Asha%20Devi&am=250.00&cu=INR" })
-> vpa asha@okhdfcbank, name Asha Devi, amount 250.00, currency INR
```

## Link format and rules

- Scheme: `upi://pay?` followed by query parameters.
- Built parameter order: `pa` (UPI ID/VPA), `pn` (payee name), optional `am` (amount), `cu=INR`, optional `tn` (note), optional `tr` (reference). Values are percent-encoded; `@` in the UPI ID is kept readable.
- **Amount:** decimal string in rupees, greater than 0, at most 2 decimals, maximum 10,000,000. Normalized to 2 decimals (e.g. `250` → `250.00`).
- **Name:** 1–100 characters; trimmed. **Note:** up to 50 characters. **Reference:** 1–35 letters, digits, `.`, `_`, or `-`. No control characters.
- **UPI ID (VPA):** `local@handle`, local 2–256 characters from letters, digits, `.`, `_`, `-`; handle starts with a letter and continues with letters, digits, `.`, `-` (2–64 characters).
- **Parser:** requires `pa`; accepts optional `pn`, `am`, `cu` (must be INR if present; default INR), `tn`, `tr`; rejects duplicate parameters; ignores other unknown parameters. A link containing a literal `#` fragment is rejected.
- Link length limit: 2048 characters.

## Limitations and safety

- **This plugin does not move money.** It only constructs and reads text payloads; it does not initiate, authorize, or verify payments, open UPI apps, validate a payee with NPCI/banks, or handle UPI PINs, OTPs, or credentials.
- Format validity only: a well-formed UPI link does not mean the VPA exists, belongs to the stated name, or is safe to pay.
- The amount is caller-supplied; display/verify the payee and amount in the payment app before paying. No currency other than INR.

## Privacy

No network requests, no files written, no state retained. UPI links can contain a payee ID, name, amount, and note; tool arguments and results are recorded in the DSH session log like any tool call.

## Install

Use the pinned command on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/), or from a checkout:

```sh
dsh plugin --profile web add "/absolute/path/to/dsh-india/plugins/upi"
```

## License

[MIT](../../LICENSE) © dsh-india contributors.

