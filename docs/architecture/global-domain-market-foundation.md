# Global Domain Market — Product and Architecture Foundation

**Status:** Planning / discovery baseline  
**Branch:** `planning/global-domain-market-foundation`  
**Production impact:** None. This document does not implement listings, accept payments, or change production.

## 1. Product decision

DomainScope Global Domain Market should become a cross-ecosystem discovery and due-diligence layer for domain assets, not a scraped copy of other marketplaces and not an immediate custodial marketplace.

The first release should aggregate only listings that DomainScope is authorized to access, normalize their fields, enrich them with independently sourced domain intelligence, and send buyers to the seller or marketplace's official transaction flow. DomainScope must not claim that a domain is available, owned by the seller, transferable, or legally clear unless the corresponding evidence is present and fresh.

The product may eventually support native listings and transactions, but that is a later stage requiring verified seller identity, domain-control proof, payment/escrow arrangements, dispute handling, sanctions/fraud controls, and legal review for relevant jurisdictions.

## 2. Market scope

Treat these as distinct asset classes with separate verification and transfer semantics:

1. **Traditional DNS domains** — ICANN gTLDs, ccTLDs, and other registry-managed names.
2. **Web3 names** — ENS, Base Basenames, Doma and other naming systems, where ownership, resolver, manager, expiry, renewal and transfer rules differ by protocol.
3. **Premium / aftermarket listings** — domains offered for sale by registrants, brokers or marketplaces.
4. **New registration opportunities** — names that appear available through a registrar/registry source. Availability is a point-in-time check, not a guaranteed reservation.

Do not mix these asset classes into one generic "owner" or "available" field. The schema must preserve the protocol and the exact relationship being observed.

## 3. Evidence and listing sources

### Initial source candidates

| Source | Verified capability from public documentation | Integration decision |
|---|---|---|
| Afternic Aftermarket Portfolio API | Seller portfolio management: create/update/delete listings, retrieve listing and Fast Transfer status, portfolio statistics. API docs state 150 requests/minute. | Candidate for an opt-in seller's own portfolio. Do not treat it as a public global listing-search API. Requires seller API credentials and entitlement. |
| Atom API | Public API documentation describes domain search, domain details, seller listing management, analytics and DNS verification endpoints. | Candidate subject to API key approval, terms review, endpoint testing and confirmation of access scope. |
| Sedo | Marketplace terms describe Buy Now, Make Offer and auction listings, buyer/seller agreements, transfer support and commission. | Do not scrape. No public read/search API has been established by this audit; obtain an approved partner/feed/API arrangement first. |
| RDAP / registry / registrar | Registration and registrar observations for supported TLDs. | Enrichment and registration-status evidence only; RDAP is not proof that a listing seller controls a domain or can transfer it. |
| On-chain name registries / indexers | Protocol-specific owner, resolver, manager, expiry or token-holder observations, depending on source. | Keep each relation distinct and label indexer freshness/completeness. Never infer authority from a token-holder record alone. |

### Source admission checklist

Before a source is enabled, record:
- official documentation URL and provider identity;
- permitted use, redistribution and display terms;
- authentication method and account/plan requirements;
- supported asset classes and TLD/protocol coverage;
- pagination, freshness, rate limits, quotas and failure behavior;
- fields supplied by the source versus fields inferred by DomainScope;
- attribution requirements and official listing/checkout URL rules;
- a repeatable fixture or integration test.

No scraping, undocumented endpoints, credential sharing, or copying marketplace listings without permission.

## 4. Canonical listing model

Store normalized records while retaining raw provider provenance:

- `listingId`: DomainScope-generated stable ID.
- `assetName`: normalized display name.
- `assetType`: `dns_domain` | `web3_name`.
- `namespace`: TLD, registry, chain or naming protocol.
- `sourceProvider` and `sourceListingId`.
- `sourceUrl`: official listing URL; never synthesize one.
- `listingStatus`: `active` | `pending` | `sold` | `withdrawn` | `unknown`.
- `saleType`: `buy_now` | `make_offer` | `auction` | `lease_to_own` | `brokerage` | `unknown`.
- `price`: decimal-safe amount, currency, and whether it is fixed, minimum, or indicative.
- `sellerVerification`: `unverified` | `challenge_pending` | `verified_control` | `provider_verified`.
- `registrationEvidence`: provider, observedAt, expiry, registrar and status; nullable.
- `transferConstraints`: source-provided restrictions and unsupported/unknown state.
- `provenance`: provider, observedAt, fetchedAt, source record reference and freshness window.
- `riskFlags`: evidence-backed flags only, with source and explanation.

Never collapse missing, stale, unavailable, unknown and false into one value. Preserve raw prices as decimal strings or integer minor units; do not use JavaScript floating-point arithmetic for money.

## 5. Verification model

A listing must pass independent checks; no single check proves everything.

### DNS domain control
- Prefer a random, short-lived DNS TXT challenge at a dedicated name.
- Verify the exact challenge value through authoritative DNS observation.
- Record challenge issue/expiry/verification timestamps and the domain name.
- Treat RDAP registrant data as corroborating evidence only; privacy/proxy services and stale records make it insufficient as a standalone proof.
- Re-check control before listing activation and before any future transfer workflow.

### Web3 name control
- Verify the exact chain/protocol and canonical registry contract or resolver.
- Distinguish owner, manager, resolver, token holder, registrant, controller and subdomain authority.
- Record block number/hash and observation time when possible.
- Respect expiry, grace, renewal, wrapper, subdomain and transfer semantics of each protocol.
- A token-holder record alone must not be described as manager authority or complete control.

### Seller identity and legal checks
- Account verification and domain-control verification are separate.
- Trademark, sanctions, fraud and dispute screening need explicit sources and careful wording.
- A successful technical challenge does not establish legal rights to a name or freedom from third-party claims.

## 6. Transaction model

### MVP
- DomainScope is discovery and intelligence, not the merchant of record.
- Show provider-confirmed listing status and price with an observation timestamp.
- Link to the official source listing for negotiation, checkout, escrow and transfer.
- Clearly state when price/status may have changed since last observation.
- Do not accept payments, hold funds, request auth/EPP codes, or promise successful transfer.

### Later native marketplace gate
Native transactions require, at minimum:
1. jurisdiction-specific legal and compliance review;
2. verified buyer/seller accounts and domain-control re-check;
3. escrow/payment partner agreement and clear funds-flow design;
4. transfer orchestration with registrar/protocol-specific handling;
5. dispute, refund, failed-transfer and chargeback processes;
6. audit logs, fraud controls, abuse reporting and customer support;
7. security review and a tested incident/rollback process.

No smart-contract escrow should be introduced merely because some supported assets are on-chain. Traditional DNS registration rights are not represented by a single universally authoritative token.

## 7. MVP user experience

Build a marketplace workspace with:
- unified search across supported DNS and Web3 assets;
- filters for asset class, namespace, sale type, price/currency and source;
- listing cards showing provider, source link, last checked time and verification state;
- a DomainScope intelligence panel: RDAP, DNS, TLS, supported Web3 registry observations and known limitations;
- comparison/watchlist only after listing identity and refresh behavior are reliable;
- clear empty/error states when a provider is unavailable or a listing is stale.

Do not display unsupported valuation estimates, traffic claims, "verified owner" badges without proof, or fake live/available labels.

## 8. Suggested delivery phases

### Phase 0 — foundation (this document)
- Approve product boundary and source admission rules.
- Confirm provider access, terms, credentials and data display permissions.
- Define canonical listing schema and verification states.

### Phase 1 — read-only market discovery
- Integrate one approved source with real listing-search access.
- Normalize listing data and preserve provenance.
- Add search/filter/detail UI and outbound official transaction links.
- Add source-specific fixtures, rate limits, caching and provider-failure tests.

### Phase 2 — seller portfolio and ownership verification
- Opt-in seller account connection where supported.
- DNS TXT challenge and protocol-specific Web3 verification.
- Seller inventory sync with duplicate/stale/sold listing reconciliation.

### Phase 3 — market intelligence
- Price history only where licensed and backed by observations.
- Comparable sales only where a source permits display and methodology is disclosed.
- Demand/keyword signals only with source, period and limitations.

### Phase 4 — native transactions (separate approval)
- Partner escrow/payment and transfer workflows.
- Legal, compliance, fraud, dispute and security readiness gates.
- Limited pilot before broader availability.

## 9. Technical constraints for this repository

- Preserve the current Vercel Serverless Function budget; do not add one API file per provider by default.
- Prefer a single bounded market adapter/router or consolidate into an existing compatible endpoint after inspecting the current routing architecture.
- Keep provider secrets server-side and never expose them in static assets, logs or MCP output.
- Apply shared rate limiting where configured, bounded timeouts, cache TTLs and explicit upstream error states.
- Read-only endpoints by default. No write operations to marketplace accounts until a separate explicit seller workflow is approved.
- MCP tools should expose only public, permitted, read-only listing and evidence fields; do not leak seller private data or credentials.
- No production changes in the planning phase.

## 10. Open decisions before implementation

- Which approved provider can return public search results for third-party listings, not merely manage the connected seller's own portfolio?
- Which provider permits caching and republication of listing metadata and prices?
- Is the initial market DNS-only, or does the first release include a separately labelled Web3-name market?
- Which countries and seller jurisdictions are in the initial service scope?
- What is the initial revenue model: referral/affiliate, seller subscription, lead generation, or later transaction commission? Do not assume affiliate terms exist until confirmed.

## 11. Public references reviewed

- Afternic Portfolio API overview: https://api.afternic.com/docs/portfolio-api/
- Afternic listing workflows and status fields: https://api.afternic.com/docs/portfolio-api/guides/common-workflows/
- Atom API reference: https://www.atom.com/api-docs
- Atom aftermarket buyer flow and escrow overview: https://www.atom.com/aftermarket-domains
- Sedo Domain Marketplace Agreement: https://sedo.com/us/about-us/policies/domain-marketplace-agreement/

These references describe provider capabilities and terms; they do not establish that DomainScope has partner access, redistribution rights, or transaction authorization.
