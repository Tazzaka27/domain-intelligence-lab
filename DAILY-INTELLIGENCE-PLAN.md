# DomainScope Daily Intelligence — MVP Source & Data Plan

**Status:** Research/planning only. No production implementation.
**Prepared:** 2026-12-26
**Budget:** Rp0 additional spend; reuse current Vercel function capacity and public sources only.

## Product goal

A compact, source-attributed feed for important Web3 infrastructure updates: protocol announcements, network upgrades, maintenance, public incidents, security advisories, and developer releases. The feed is an intelligence index, not a general crypto-news aggregator.

## MVP scope

Start with a small, high-confidence source set. Prefer official RSS/Atom feeds when the publisher explicitly exposes one. An official HTML blog page is a source for human review, but must not be scraped on a schedule or treated as a feed until its terms, stable structure, and update behavior are verified.

### Initial source registry

| Publisher | Official source | Feed status | Initial category | Readiness |
|---|---|---|---|---|
| Ethereum Foundation | https://blog.ethereum.org/ | RSS endpoint documented as https://blog.ethereum.org/en/feed.xml | Protocol / research / ecosystem | Candidate feed; verify live fetch, XML format, publication dates, and terms before coding |
| Base | https://www.base.org/blog | No RSS endpoint verified in this research pass | Network / engineering / ecosystem | Official page only; do not invent a feed URL |
| Optimism | https://optimism.io/blog | No RSS endpoint verified in this research pass | OP Stack / governance / network | Official page only; do not invent a feed URL |
| Arbitrum | https://blog.arbitrum.io/ | No RSS endpoint verified in this research pass | Network / upgrades / developer | Official page only; do not invent a feed URL |
| Polygon | https://www.polygon.technology/blog | No RSS endpoint verified in this research pass | Network / engineering / ecosystem | Official page only; do not invent a feed URL |

Secondary security sources can be considered after the Web3 source pipeline is stable. CISA advisories are authoritative for broad cybersecurity alerts but are not chain-specific; label them separately and only include alerts with a clear relevance to Web3 infrastructure. Do not imply that a general advisory is a vulnerability in a listed chain.

| Doma Foundation | https://blog.doma.xyz/ | Official Ghost-powered blog confirmed; feed URL not verified | Doma protocol / product / ecosystem | Add as official editorial source; do not assume a Ghost RSS path until the publisher's feed link or endpoint is verified |

### Source admission checklist

A source may be enabled only after:
1. Publisher identity and canonical domain are verified.
2. RSS/Atom/API endpoint is explicitly documented or independently verified from the publisher's own page.
3. Automated requests are permitted by the publisher's terms and robots guidance where applicable.
4. Feed parses reliably and supplies stable item URLs and publication timestamps.
5. The same item can be deduplicated across repeated fetches.
6. A source failure can be shown as stale/unavailable without hiding other sources.

No third-party feed aggregator is an authoritative source. It may help discovery but should not be the stored provenance.

## Proposed normalized item contract

Each item:
- `id`: stable deterministic identifier derived from canonical source URL plus normalized item URL (or source GUID when stable).
- `title`
- `summary`: short excerpt only; do not republish full articles.
- `url`: canonical original publisher URL.
- `publisher`
- `sourceType`: `official` | `security-advisory` | `third-party` (MVP should prioritize official).
- `category`: `protocol` | `upgrade` | `incident` | `security` | `developer` | `ecosystem`.
- `publishedAt`: parsed publisher timestamp or null.
- `retrievedAt`: DomainScope fetch timestamp.
- `updatedAt`: publisher update timestamp if explicitly provided, otherwise null.
- `freshness`: `fresh` | `stale` | `unknown`.
- `networkTags`: controlled list such as ethereum, base, arbitrum, optimism, polygon, doma; only tag when the source explicitly concerns that ecosystem.
- `contentHash`: normalized title + canonical URL hash for duplicate/update detection.

Never invent a publication date. Preserve original timezone where possible and normalize timestamps to ISO-8601 UTC. If publication time is absent or malformed, set `publishedAt: null` and show “date not supplied”.

## Ingestion and reliability

- Fetch only a small allowlist of approved feeds from the server; never accept user-supplied feed URLs.
- Use bounded response size, strict content-type/format validation, short timeouts, and per-source failure isolation.
- Limit requests per publisher and cache normalized results; avoid fetching every source on every visitor page load.
- Do not add a cron/scheduler, database, paid service, or new top-level `api/*` function for the MVP.
- First version can fetch a bounded set on demand through an existing handler only if the function budget and rate limits are confirmed. If there is no safe refresh mechanism, keep the first iteration as a manually curated source directory rather than pretending to have an automated live feed.
- Never parse arbitrary HTML with brittle selectors as a production ingestion source.
- Do not fetch full article bodies, bypass paywalls, or mirror copyrighted content.
- A single failed feed must not suppress successful feeds. Report per-source status and last successful retrieval time.
- Cache headers must align with actual refresh cadence; do not label cached items as live.

## UI principles

- DomainScope dark identity: navy #07111b, panel #0d1c29, turquoise #5bd6c5, blue #79b8ff. No yellow. Reuse official logo.
- Filters: All, Protocol, Upgrades, Incidents, Security, Developer.
- Each card shows publisher, category, title, concise summary, published time (or missing-date note), retrieved time, and original-source link.
- Clearly distinguish “Published” from “Retrieved”.
- Provide “Last updated” and source health state.
- Mobile-first list; no auto-playing media or aggressive polling.
- No sentiment scores, token-price narratives, unsupported severity scores, or AI-generated factual claims without source evidence.

## Test plan before release

1. Valid RSS/Atom with timezone and date parsing.
2. Missing, invalid, and future publication timestamps.
3. Duplicate GUID and duplicate canonical URL.
4. Updated item with same URL but changed title/summary.
5. Malformed XML, wrong content type, oversized response, HTTP 429/5xx, timeout.
6. One feed failure while other feeds succeed.
7. Empty feed and stale feed behavior.
8. Safe URL validation: only allowlisted HTTPS publisher hosts.
9. HTML escaping / safe DOM rendering; no raw publisher HTML injection.
10. Cache freshness and source-status labels.
11. Mobile/desktop accessibility and keyboard navigation.
12. Existing ENS/Basenames, Network Pulse, Doma, DNS, RDAP, TLS, and MCP regressions.

## Release gates

- Network Pulse must first pass user local runtime checks.
- The Ethereum RSS endpoint must pass a controlled live fetch; all other publishers remain “official page only” until feed endpoints are verified.
- Vercel function count, rewrites, and shared rate limits must be rechecked before choosing an implementation path.
- The MVP data source and UI must not imply a complete or real-time news index.
- MCP integration is deferred until the REST/data contract is stable and tested.
- No merge or production deployment without explicit owner approval.

## Research references

- Ethereum Foundation blog: https://blog.ethereum.org/
- Ethereum Foundation RSS feed reference: https://blog.ethereum.org/en/feed.xml
- Base official blog: https://www.base.org/blog
- Optimism official blog: https://optimism.io/blog
- Arbitrum official blog: https://blog.arbitrum.io/
- Polygon official blog: https://www.polygon.technology/blog
- Arbitrum official chain information (useful for identifying official network channels and upgrade sources): https://docs.arbitrum.io/chain-info

## Current decision

Do not implement ingestion yet. The safest next step is to verify the Ethereum RSS endpoint and identify documented feeds for Base, Optimism, Arbitrum, Polygon, and Doma. If only one or two feeds qualify, launch a deliberately small source set rather than padding the feed with unverified sources.
