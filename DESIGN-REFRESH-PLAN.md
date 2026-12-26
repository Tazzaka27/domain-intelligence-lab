# DomainScope Unified Experience Refresh

**Status:** Active design and implementation branch  
**Base:** `planning/domainscope-web3-expansion` at `692f3cb6a31a22135d87198694f6e50f118bddb4`  
**Production:** `main` remains untouched. No production deployment is authorized.

## Product intent

Make DomainScope feel like one coherent, calm, useful Web3 & Internet Intelligence workspace. Reduce visual noise without reducing capability. Prioritize mobile usability, clear hierarchy, readable typography, and honest data provenance.

## Design direction

- Preserve the official DomainScope logo and navy / panel / turquoise / blue palette.
- Use Manrope for body text, Plus Jakarta Sans for headings and controls, and DM Mono only for compact technical labels.
- Use restrained borders, fewer gradients, consistent radii, comfortable line length, and purposeful spacing.
- Use motion only to communicate state or provide subtle feedback; respect reduced-motion preferences.
- Keep navigation compact and accessible on mobile.
- Keep music opt-in and visually secondary. Remove the floating streak widget from normal page views while retaining the dedicated streak page.
- Do not use decorative LIVE labels unless the adjacent data is actually refreshed and its freshness is explained.

## Product information architecture

1. **Domain Intelligence:** DNS Research, RDAP, TLD Explorer, HTTPS/TLS, Domain Report.
2. **Doma Intelligence:** Doma Explorer, indexed activity, wallet profile, Doma Wallet Rank.
3. **Network Intelligence:** Network Pulse first; Multi-Chain Explorer only after endpoint and source gates pass.
4. **Daily Intelligence:** curated, source-attributed protocol updates only after feed admission and terms checks.
5. **Security Intelligence:** DNSSEC and mail-authentication diagnostics only when validated and clearly scoped.
6. **Developer & AI Hub:** REST API, MCP, OpenAPI, setup guides, provenance and limitations.

## Changes started in this branch

- Added `assets/design-system.css` as an additive visual layer.
- Reworked the homepage hero visual into an evidence-led research overview; removed the decorative glyph and misleading static LIVE label.
- Added visible RPC source attribution to Network Pulse cards, with HTTPS and PublicNode-host validation before rendering links.
- Added `scripts/design-refresh-check.mjs` and wired it into `npm run check` to guard page stylesheet coverage, brand tokens, mobile navigation, accessibility basics, Doma diagnostic removal and RPC source attribution.
- Applied the design-system stylesheet link to the main site pages.
- Removed the public Doma connection-test panel from `doma.html`; it was a developer diagnostic rather than a user-facing research feature.
- Removed the obsolete client-side Doma connection-test handler from `assets/app.js`. The old handler called `/api/doma-status`, which is not present in the current planning branch.
- Kept Doma search, activity, wallet profile, and Wallet Rank paths intact.
- Kept radio playback opt-in; no autoplay behavior is introduced.
- Hid the floating streak widget globally while preserving `streak.html`.

## Required review before this branch is considered complete

### UX / visual
- [ ] Review all page headers, nav links and mobile menu behavior.
- [ ] Review homepage content hierarchy and ensure every feature is discoverable without crowding.
- [ ] Review Doma Explorer and Wallet Rank at desktop and mobile widths.
- [ ] Review DNS, RDAP, TLD, Network Pulse, Domain Report, Agent Hub, Docs, Knowledge, About, Privacy and Security pages.
- [ ] Verify radio panel opens only on user action, can close, and does not cover important controls.
- [ ] Verify streak remains reachable from an intentional community/navigation entry point.

### Functional / regression
- [ ] Confirm Doma search and wallet forms initialize after navigation and direct page load.
- [ ] Confirm removal of the old diagnostic does not leave dead references or smoke-test assumptions.
- [ ] Confirm persistent radio navigation still works without duplicate players or event handlers.
- [ ] Confirm all internal links resolve and no mobile horizontal overflow exists.
- [ ] Run `npm run check` and inspect GitHub Actions results.
- [ ] Check browser console and keyboard focus behavior.

### Roadmap features
- [x] Add Network Pulse source provenance display with safe PublicNode host validation.
- [ ] Review cache-aware refresh behavior and ensure the displayed checked time is not confused with block time.
- [ ] Only then proceed to Multi-Chain Explorer, initially Ethereum and Base; expand networks after source verification.
- [ ] Keep Daily Intelligence research-only until official feeds and terms are verified.
- [ ] Do not invent live data, source feeds, network health, agent traffic, or adoption metrics.

## Safety gates

- No changes to `main`.
- No merge, production deployment, DNS change, or Vercel configuration change without explicit owner approval.
- No new top-level `api/*` function by default; respect the known Vercel function budget.
- No paid services or additional spend.
- Preserve all existing backend contracts and Doma Wallet Rank tier mapping unless a separately tested change is approved.
