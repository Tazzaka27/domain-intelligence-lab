# Domain Market data providers

Domain Market separates public catalog data, exact-name registrar checks, and protocol activity. A provider that is not configured must be shown as **not connected**, never as unavailable or as a negative availability result.

## Current sources

| Source | Role | Credential |
|---|---|---|
| Porkbun | Public TLD price catalog; exact-name availability and price check | Public catalog needs no key. Exact-name check needs read-only API key pair |
| GoDaddy | Exact-name availability and indicative term pricing | Personal Access Token with `domains.domain:read` |
| Dynadot | Exact-name availability and registration / renewal / transfer pricing | Restricted API key with Read permission for SEARCH |
| Namecheap | Direct registrar search handoff only | API integration not enabled |
| Doma Multi-Chain Subgraph | On-chain token activity, names and market activity signals | Existing `DOMA_API_KEY`, Subgraph read access |
| IANA | Root-zone TLD registry facts | No key |

## Vercel environment variables

Add these to the Vercel project for **Preview** first. Keep credentials server-side; never add them to browser JavaScript, HTML, Git, or client-visible API responses.

- `PORKBUN_API_KEY`
- `PORKBUN_SECRET_API_KEY`
- `GODADDY_PAT`
- `DYNADOT_API_KEY`

Use read-only scopes only:
- Porkbun: `read` permission, no `purchase`, `funding`, DNS write, or account-management scopes.
- GoDaddy: `domains.domain:read`.
- Dynadot: Restricted API key set to **Read** / SEARCH only.

After setting credentials, redeploy Preview and test a domain that is not in your account. Confirm each source reports its own availability and prices. Never use an actual registration or purchase endpoint for a check.

## Namecheap limitation

Namecheap's `namecheap.domains.check` requires account credentials and a `ClientIp` value, and the account API configuration has IP allowlist requirements. Vercel's ordinary serverless egress is not guaranteed to be a stable fixed IP. Until static egress is available and whitelisted, DomainScope uses a direct Namecheap search link rather than pretending to have a verified API quote.

## Price comparison rules

- Compare registration, renewal, and transfer separately.
- Preserve each provider's currency and price unit; normalize to USD only when the source provides a known conversion.
- Mark premium names and indicative prices.
- A registrar's "available" result is not a guaranteed checkout result; re-check at the registrar.
- An API timeout, authentication failure, or unconfigured key is not evidence that a domain is available or taken.
- DomainScope does not process payment or claim a registrar partnership.
