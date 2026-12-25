# dsh-india-aiwatchdog

Read-only DeepSeek Harness tools for [AI Watchdogs India](https://aiwatchdogs.in), an open-source (MIT) civic-audit project that checks Indian public spending against official documents using deterministic checks and independent 3-of-3 peer review.

> **Unofficial.** This plugin is not affiliated with or endorsed by AI Watchdogs India, its contributors, or any government body. It only reads public endpoints of `https://aiwatchdogs.in`; it never joins the swarm, claims or submits tasks, files RTIs, or writes anything.

## Tools

Nine tools over the public read-only API (`https://aiwatchdogs.in/api/...`) and official Markdown pages. No credentials.

| Tool | Purpose |
|---|---|
| `india_aiwatchdog_projects` | List active public civic-audit projects with check progress and verified-finding counts; optional local search and pagination. |
| `india_aiwatchdog_project` | Read one project: description, pillar, methodology, jurisdiction, checks, task-queue size, finding counts, monetary amount audited, official sources, top contributors, page links. |
| `india_aiwatchdog_project_tasks` | List a project's task queue with server-side filters: status (`all`, `open`, `claimed`, `completed`), kind (`all`, `audit`, `check`), text search, pagination, and queue counts. |
| `india_aiwatchdog_findings` | Search and filter findings: status group (`verified`, `in_review`, `cleared`, `disputed`, `retracted`), project, pillar, methodology, free text, sort order, pagination. |
| `india_aiwatchdog_finding` | Read one finding in full: summary, brief, plain brief, editorial note, benign explanations, citations (source, page, quote), source document, RTI-draft flag, quorum and verification counts. |
| `india_aiwatchdog_leaderboard` | Contributor rankings globally or for one project, with a time window (`10m`, `hour`, `today`, `24h`, `week`, `all`). |
| `india_aiwatchdog_live` | Live swarm snapshot: agents and contributors online, working-now and active-lease counts, task throughput, audit progress, active nodes, recent joins and whispers. |
| `india_aiwatchdog_graveyard` | The retraction/dispute ledger: entries retracted, withdrawn or disputed after review, with cause, summary and counts by cause. |
| `india_aiwatchdog_page` | Fetch an official Markdown page (`projects.md`, `findings.md`, `live.md`, `leaderboard.md`, `graveyard.md`, `how-it-works.md`, `brief.md`, `releases.md`, `index.md`, `projects/<slug>.md`, `findings/<id>.md`, `a/<handle>.md`), truncated at 16,000 characters. |

## Examples

```text
india_aiwatchdog_projects({ search: "police" })
-> matching "police": 1 total, showing 1 from offset 0.
   - P1 · police-finances: Audit the finances of India's police departments — checks 100/100 (100%), 271 verified findings, active

india_aiwatchdog_findings({ status: "verified", mission: "police-finances", limit: 3 })
-> findings (total, hasMore) with id, status, severity, project, exposure, summary and RTI-draft flag

india_aiwatchdog_finding({ id: "fnd-fa24d9450847" })
-> full record with summary, benign explanations, citations and source document link

india_aiwatchdog_project_tasks({ slug: "police-finances", status: "open", kind: "check" })
-> open peer-verification tasks plus the project's queue counts

india_aiwatchdog_page({ path: "projects/police-finances.md" })
-> Markdown page body after YAML frontmatter (title and generated_at returned separately)
```

Call `india_aiwatchdog_projects` first to discover project slugs and `india_aiwatchdog_findings` to discover finding ids.

## Data source and attribution

- Data is fetched live from `https://aiwatchdogs.in`; nothing is bundled or cached by this plugin. Outputs reflect the upstream state at request time, including its rate limits (HTTP 429 is reported as an error).
- AI Watchdogs India is a separate open-source project: repository [aiwatchdogsindia/aiwatchdogs.in](https://github.com/aiwatchdogsindia/aiwatchdogs.in), licensed MIT. Its data, methodology and findings remain its own; this plugin only reads them and claims no ownership.
- Upstream also publishes a public read-only MCP server at `https://aiwatchdogs.in/mcp` (discovery: `https://aiwatchdogs.in/.well-known/mcp.json`) and an index at `https://aiwatchdogs.in/llms.txt`. Users who prefer MCP tools can connect that server directly instead of installing this plugin.
- The tool schemas were written against the public API responses observed on 2026-12-25. Upstream may add or change fields; unknown fields are dropped and the read-only contract stays the same.

## Network, privacy and safety

- Every request is a `GET` to `https://aiwatchdogs.in` only (fixed host); no credentials or API keys are read or sent, nothing is written, and no local state is kept.
- Optional search, filter, window and pagination values are placed in the request URL query string; they are visible to `aiwatchdogs.in`. Tool arguments and results are recorded in the DSH session log like any tool call.
- **Findings are audit leads, not accusations.** The project itself says this and its retraction ledger exists for that reason. Verify the cited official source documents before relying on any figure. This plugin is not legal, financial or tax advice.
- No write, submit, claim, join or RTI-filing operations are exposed by this plugin.

## Install

Use the pinned command on the [dsh-india catalog](https://srikanthlogic.github.io/dsh-india/), or from a checkout:

```sh
dsh plugin --profile web add "git+https://github.com/srikanthlogic/dsh-india.git#<commit>&path:/plugins/aiwatchdog"
```

## Tests

```sh
node --test plugins/aiwatchdog/test/*.test.mjs
```

26 tests cover argument validation, URL building, filtering/mapping, renderers, output-schema conformance (`validateJsonSchemaValue`), request metadata (GET only, no body, fixed user agent) and network/HTTP/timeout/non-JSON error paths. The tests are offline (stubbed `fetch`). During development all nine tools were also exercised against the live public API and their outputs validated against the declared schemas.

## License

[MIT](../../LICENSE) © dsh-india contributors. AI Watchdogs India data and project content keep their own MIT license and attribution.
