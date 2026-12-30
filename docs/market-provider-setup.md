# Domain Market source policy

Domain Market separates three kinds of evidence. Do not present one as another.

## Live sources currently enabled

| Source | What it actually provides | Access |
|---|---|---|
| Porkbun public TLD catalog | Standard registration, renewal and transfer reference prices by extension | Public read-only API; no key |
| Doma Multi-Chain Subgraph | Indexed token activity used for the seven-day activity sample and activity stream | Server-side `DOMA_API_KEY` |
| RDAP | Public registration records for a full domain name | Registry RDAP lookup; queried on demand |
| IANA Root Zone Database | Reference information about delegated TLDs | Public registry reference |

Porkbun prices are **extension-level catalog references**, not exact-name quotes. A domain can be premium, excluded from the public standard price, discounted, or subject to taxes and checkout changes. Never label a TLD catalog price as the verified price of a particular domain.

Doma counts represent the records returned and normalized in the requested sample. They are not search demand, total market volume, completed sales, or a complete ranking of all domain activity.

An RDAP response with no matching object is not proof that a name is available. Only the registrar's own current search and checkout flow can confirm that.

## Registrar hand-offs

DomainScope currently offers direct search hand-offs to:
- Porkbun
- Namecheap
- Dynadot
- GoDaddy

These are external search links, not live API integrations, endorsements, reseller relationships, or price quotes. The user must verify availability, premium status, currency, renewal and final checkout price at the registrar.

## Why only one live price feed?

Porkbun's public TLD catalog is the only registrar price feed currently enabled and tested end-to-end. GoDaddy and Dynadot API adapters were removed from the Market page until their credentials, response handling and live behavior can be verified in Preview. Namecheap's API is not enabled.

Do not add a registrar to the live comparison UI merely because an API endpoint exists. Require:
1. documented read-only access;
2. live Preview request success;
3. validated availability, premium status, currency and price fields;
4. explicit handling of missing renewal or transfer values;
5. an independently tested failure state;
6. clear source and checked-at labels.

## Safe provider rules

- Keep all API credentials server-side. Never expose keys in browser JavaScript, HTML, Git or API responses.
- A timeout, authentication failure, rate limit or missing credential is not evidence that a domain is available or taken.
- Do not infer missing prices as zero.
- Do not compare prices in different currencies or registration terms without explicit normalization.
- Do not use a registration endpoint to check availability.
- DomainScope does not process payments or claim registrar partnerships.
