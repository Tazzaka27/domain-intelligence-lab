# DomainScope Web3 & Internet Intelligence Expansion

**Status:** Planning baseline  
**Prepared:** 2026-12-26  
**Production baseline:** `main` at `7b229da50bb624e30efe4bb41885685a93ed7255`  
**Budget:** Assume Rp0 additional spend unless the owner explicitly approves otherwise.

## 1. Product direction

DomainScope will evolve into a **Web3 & Internet Intelligence Platform** for developers and researchers. It will combine domain and naming-system research, blockchain infrastructure observations, security diagnostics, verified ecosystem updates, and developer-facing APIs/MCP.

DomainScope remains the brand. Preserve the existing visual identity: navy `#07111b`, panel `#0d1c29`, turquoise `#5bd6c5`, and blue `#79b8ff`. Do not introduce yellow or replace the official logo.

## 2. Non-negotiable principles

1. Evidence before interpretation: every observation identifies its source, checked/published time, and limitations.
2. Honest freshness: distinguish live, cached, indexed, and daily-refreshed data.
3. Developer-first: expose useful data through the website, REST API, and MCP where practical.
4. Read-only by default: no signing, transactions, wallet keys, or write operations.
5. Zero-cost first: prefer existing infrastructure and free public sources; no paid service or API plan without explicit approval.
6. Production safety: develop in isolated branches; never merge or deploy unverified changes.
7. Preserve existing product value, especially Doma Explorer and Doma Wallet Rank.
8. Never fabricate traffic, agent visits, statistics, ownership, rankings, or missing data.

## 3. Product areas

### A. Domain Intelligence
- Domain Explorer and cross-ecosystem search.
- TLD registry exploration.
- DNS and email-authentication observations.
- RDAP registration metadata.
- HTTPS reachability and TLS certificate observations.
- Domain Report and downloadable Domain Passport.

### B. Doma Intelligence
- Doma Explorer and indexed domain activity.
- Doma wallet profile and activity.
- Doma Wallet Rank and leaderboard context.

**Doma Wallet Rank preservation contract**
- Keep the existing Doma Wallet Rank experience accessible.
- Preserve DomainScope display tiers: Rookie, Scout, Navigator, Pioneer, and Legend.
- Preserve the existing mapping to upstream Doma levels and threshold-based progress calculation unless a separately reviewed change is justified.
- Continue to use upstream wallet-level thresholds and leaderboard points; never invent or hardcode replacement thresholds.
- Keep season context, source labels, timestamps, and data limitations visible where available.
- Do not confuse DomainScope display tiers with official Doma level names.

### C. Web3 Network Pulse
Initial candidates: Ethereum and Base. Polygon and Arbitrum are later candidates, not launch commitments.
- Latest block and block timestamp.
- Approximate block interval.
- Gas observations when a reliable free source is available.
- Public RPC availability and response latency.
- Chain ID, source, checked time, and freshness.

Do not label a network healthy from one failed endpoint. Do not promise real-time data when observations are cached or periodic.

### D. Multi-Chain Web3 Names
- ENS / Ethereum.
- Base naming systems.
- Doma.
- Other naming ecosystems only after source, terms, and coverage are verified.

### E. Web3 Daily Intelligence
- Official protocol announcements and release notes.
- Network upgrades and maintenance.
- Public incident and outage reports.
- Security advisories.
- Developer ecosystem updates.

Each item must include publisher/source, original URL, publication time when supplied, retrieval time, category, and concise factual summary. Separate official announcements, third-party reporting, and DomainScope analysis.

### F. On-Chain Intelligence
- Network-level transaction and block activity.
- Historical comparisons only when source coverage is consistent.
- No unsupported wallet profiling, financial inference, or speculative scoring.

### G. Security Intelligence
- Extend existing DNS, RDAP, HTTPS, TLS, and mail-authentication evidence.
- Evaluate DNSSEC and further SPF/DKIM checks after validating data quality.
- Diagnostics are not certifications or full vulnerability audits.

### H. Developer & AI Agent Hub
- Maintain public read-only REST API and Streamable HTTP MCP.
- Add tools to the existing MCP endpoint where safe.
- Publish OpenAPI, JSON examples, integration guides, source notes, and client setup instructions.
- Measure genuine operational usage only.

## 4. Audited technical baseline

As checked on 2026-12-26:
- Production deployment `dpl_HwbSL4fhZdP16QcExihParJ1Zn9Y` was READY.
- The latest `main` commit was `7b229da50bb624e30efe4bb41885685a93ed7255`.
- Vercel runtime error query for the preceding 24 hours returned no runtime errors.
- The repository contained 11 files under `api/`.
- The MCP entrypoint registered 11 tools.
- Doma Wallet Rank was present on `doma.html` and implemented in `assets/app.js`.

### Serverless Function budget

The project has previously encountered the Vercel Hobby limit of 12 Serverless Functions. With 11 current API files, assume only one function slot remains until a fresh project configuration check proves otherwise.

**Do not add a new top-level `api/*` function by default.** Prefer:
- A validated mode on an existing handler exposed through a Vercel rewrite.
- Reuse of existing data adapters.
- A new MCP tool in `api/mcp.ts` that safely calls an existing handler.
- Function consolidation only as a separately tested refactor.

Before any API change, recount deployable functions and inspect `vercel.json`.

### Data-source rules
- Prefer official chain RPCs or documented public APIs with clear terms and limits.
- Free public endpoints are best-effort, not unlimited or guaranteed.
- Never expose API credentials in browser code.
- Avoid new databases, schedulers, or paid-provider dependencies until justified and explicitly approved.
- If a reliable free source is unavailable, defer the feature rather than display misleading data.

## 5. Delivery roadmap checklist

### Phase 0 — Stabilize and audit
- [x] Confirm repository and current `main` baseline.
- [x] Confirm production deployment is READY.
- [x] Check recent Vercel runtime errors.
- [x] Count current API files and MCP tools.
- [x] Confirm Doma Wallet Rank exists in the current site and code.
- [ ] Review all open pull requests and reconcile stale documentation.
- [ ] Run the full repository validation suite against the current baseline.
- [ ] Record existing page/API/MCP dependencies before structural changes.

### Phase 1 — Product architecture and navigation
- [ ] Finalize product taxonomy and page hierarchy.
- [ ] Design an expanded homepage without removing existing tools.
- [ ] Keep Doma Explorer and Doma Wallet Rank easy to find.
- [ ] Define shared data freshness and provenance conventions.
- [ ] Review mobile navigation and existing visual identity.

### Phase 2 — Web3 Network Pulse MVP
- [ ] Validate free Ethereum and Base sources, terms, and limits.
- [ ] Define a small network-observation JSON schema.
- [ ] Implement within existing API/function capacity.
- [ ] Display source, chain ID, checked time, and freshness.
- [ ] Test timeout, invalid source response, and unavailable data.
- [ ] Add documentation and MCP access after the REST response is stable.

### Phase 3 — Daily Intelligence MVP
- [ ] Identify a small set of official RSS/API sources.
- [ ] Validate reliability, timestamps, and reuse terms.
- [ ] Define normalized update schema and duplicate handling.
- [ ] Build a source-attributed daily feed.
- [ ] Display last-updated information transparently.
- [ ] Add an archive only if it can be maintained without paid storage.

### Phase 4 — Multi-chain expansion
- [ ] Expand naming-system coverage beyond Doma.
- [ ] Evaluate Polygon and Arbitrum data sources.
- [ ] Add on-chain comparisons only when source coverage is comparable.
- [ ] Publish limitations and provenance for every ecosystem.

### Phase 5 — Security and developer adoption
- [ ] Extend DNS and email-authentication diagnostics.
- [ ] Evaluate DNSSEC and DKIM support.
- [ ] Expand MCP tools without exceeding infrastructure limits.
- [ ] Publish integration examples and compatibility notes.
- [ ] Invite real developers to test and provide feedback.

### Phase 6 — Public launch and growth
- [ ] Verify production behavior and accessibility.
- [ ] Verify docs, API, MCP, robots, sitemap, and metadata.
- [ ] Prepare announcements only after capabilities are live.
- [ ] Track genuine usage, errors, and developer feedback.
- [ ] Prioritize improvements based on observed demand.

## 6. Release gates

A feature is not complete until:
- Source, terms, freshness, and limitations are documented.
- Missing or failed data is reported as unavailable, not guessed.
- Validation, timeouts, and bounded responses are tested.
- API/function count remains within the verified Vercel limit.
- MCP schemas and documentation match actual behavior.
- Mobile and desktop UI are checked.
- Production is verified after an approved merge.

## 7. Explicit initial non-goals

- No token-price or trading terminal.
- No speculative token rankings or investment signals.
- No fake traffic, agent visits, or ecosystem statistics.
- No paid data provider or infrastructure purchase without approval.
- No removal or silent redesign of Doma Wallet Rank.
- No claim of DDoS immunity, complete chain coverage, or full security audit.

## 8. Immediate next actions

1. Review open PRs and reconcile stale documentation.
2. Confirm current Vercel function limits and deployment settings.
3. Design the Network Pulse data contract before implementation.
4. Validate free Ethereum and Base sources.
5. Implement a small MVP within the existing infrastructure budget.
6. Keep all work on feature branches until checks and preview review pass.


## 9. Follow-up review notes (2026-12-26)

### Open pull request review
- One open pull request was found: [#30 — Add current MCP discovery links and setup details](https://github.com/Tazzaka27/domain-intelligence-lab/pull/30).
- It changes only `about.html` and is documentation/UI copy, not API behavior.
- Its description says “nine read-only tools”; this count is stale relative to the newer development branch and must be reconciled against the exact target commit before merging.
- PR #30 targets `main` from `growth/mcp-discovery-about-refresh`. It is not part of `planning/domainscope-web3-expansion`.
- Do not merge or close it as part of this planning work. Review the final rendered About page and current MCP tool list first.

### Daily Intelligence research
- Added `DAILY-INTELLIGENCE-PLAN.md` as a research-only plan.
- Ethereum Foundation's official blog RSS endpoint is a candidate, pending a controlled live fetch and terms review.
- Base, Optimism, Arbitrum, and Polygon official blogs are identified as human-review sources; no RSS endpoint was verified for them in this pass.
- Do not invent feed URLs or scrape publisher HTML on a schedule. Keep unverified sources out of automated ingestion.
- Daily Intelligence implementation is deferred until Network Pulse passes the user's local runtime checks and the source admission checklist is met.
