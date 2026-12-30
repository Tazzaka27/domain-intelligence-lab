# DomainScope — Domain Intelligence & MCP

[![DomainScope MCP connector – tool definition quality and endpoint health on Glama](https://glama.ai/mcp/connectors/io.github.Tazzaka27/domainscope/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.Tazzaka27/domainscope)

DomainScope is an independent, read-only domain intelligence platform for Doma tokenized domains, indexed Ethereum ENS and Base Basenames, public DNS, HTTPS reachability, authoritative IANA RDAP registration data, TLS certificate inspection, and the IANA top-level-domain registry.

Website: https://www.domainscopelab.xyz  
Agent Utility Hub: https://www.domainscopelab.xyz/agent-hub.html  
Public MCP endpoint: `https://www.domainscopelab.xyz/api/mcp`  
Public project contact: algamerz172@gmail.com

## MCP server and agent discovery

DomainScope is published in the official [Model Context Protocol Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.Tazzaka27%2Fdomainscope) and listed on [Glama](https://glama.ai/mcp/connectors/io.github.Tazzaka27/domainscope).

- **Transport:** Streamable HTTP
- **Access:** Public read-only tools; no API key required for the documented tools
- **Tools:** 12
- **Domain research:** Doma indexed-name and activity data, wallet profile and activity, indexed Ethereum ENS and Base Basenames
- **Infrastructure research:** Public DNS records, guarded HTTPS reachability, IANA RDAP registration metadata, TLS certificate inspection, and IANA TLD registry search
- **Composite report:** Domain Intelligence Report / Domain Passport combining DNS, email-authentication presence, HTTPS, TLS certificate observations, Doma, IANA, ENS and Base indexed evidence
- **Endpoint:** `https://www.domainscopelab.xyz/api/mcp`
- **Human setup guide:** [MCP.md](./MCP.md)
- **Technical documentation:** https://www.domainscopelab.xyz/docs.html
- **Privacy notice:** https://www.domainscopelab.xyz/privacy.html

### Available MCP tools

1. `domainscope_health`
2. `doma_search_domains`
3. `doma_get_domain_activity`
4. `doma_get_wallet_profile`
5. `doma_get_wallet_activity`
6. `dns_lookup`
7. `https_reachability_check`
8. `tld_registry_search`
9. `domain_intelligence_report`
10. `rdap_domain_lookup`
11. `tls_certificate_inspect`
12. `web3_network_pulse`

### Data coverage and limitations

- Doma domain and wallet activity reflects records indexed by the Doma Mainnet Subgraph; it is not guaranteed to include every raw-chain event.
- Ethereum ENS owner/manager relationships use indexed ENS sources. Base Basenames token-holder records are queried from Base Blockscout's BaseRegistrar ERC-721 index, while the primary Basename profile uses Web3.bio. These are separate indexed observations: a token holder is not necessarily the manager, and neither source is a live ownership proof or a complete subdomain-control inventory.
- RDAP returns public registration metadata from authoritative registry services. Personal registrant contact details are intentionally omitted.
- DNS, HTTPS, and TLS certificate results are point-in-time observations, not security certifications or full vulnerability audits.
- Wallet activity counts or volume indicators must not be represented as verified trading volume unless the underlying swaps, token decimals, prices, and wallet attribution have been validated.
- Marketplace listings are asking prices, not sales; cancellations are withdrawn asks. Only distinct purchase activity is labelled as a completed sale. Upstream buyer fields are preserved and never treated as proof of a listing counterparty.
- Wallet activity annotations retain chain-qualified identifiers from each activity. Cross-chain records are documented as observed indexer behavior, not a protocol guarantee; matching hexadecimal addresses do not prove common control.
- Raw price, currency symbol, and decimals are preserved. Normalized amounts remain null until base-unit semantics are independently verified; no assumed decimal scaling is applied.
- Activity category totals may overlap. The uncategorized remainder is arithmetic only; unknown activity types remain counted. Events are never deduplicated solely by transaction hash.
- Transaction hashes in indexed records are references, not independent proof of receipt success, finality, or legal ownership. Block numbers, log indices, and receipt status may be unavailable.

Registry publication and directory listings make the server discoverable; they do not automatically connect an agent or prove active agent usage. A user or MCP client must choose to add and use the server. Do not generate synthetic traffic or claim that listings equal active agent adoption.

## API and security notes

- `/api/wallet-basenames` returns BaseRegistrar ERC-721 token-holder records indexed by Base Blockscout, validates that each returned holder matches the queried wallet, and uses provider pagination. Expiry timestamps are indexer metadata; an expired timestamp does not independently establish whether a registrar grace period has ended or a token has been released.
- `/api/wallet-basename` returns a provider-reported primary `.base.eth` profile from Web3.bio. It is not a complete name inventory or an on-chain ownership proof.

- Public DNS lookups are served through `/api/dns-lookup`; supported record types include A, AAAA, CNAME, MX, TXT, NS, and DS. Individual resolver transport failures are reported per record as inconclusive, without discarding successful record types. DNS service-label names such as `_dmarc.example.com` and `_sip._tcp.example.com` are also supported. Each record exposes an explicit resolution state (answer, nodata, nxdomain, servfail, or inconclusive); NODATA and NXDOMAIN are valid conclusive DNS responses. Top-level `ok` means the resolver request completed, not that the domain exists. Domain Passport aggregation reports all-inconclusive records as inconclusive, some as partial, and none as the existing observed/success state.
- The HTTPS reachability check rejects private/reserved IP destinations, pins the validated public IPv4 address, and does not follow redirects.
- TLS certificate inspection uses public-IPv4-only DNS validation and a pinned destination. It reports hostname match, trust, validity dates, expiry, issuer, subject, fingerprint, and negotiated protocol/cipher; it is not a full vulnerability audit.
- Fully-qualified Doma exact-name searches scan at most five indexed pages only from the first page. Nonzero offsets skip the scan; partial upstream failures are surfaced explicitly. The maximum record depth scales with the upstream page size.
- `/api/doma-leaderboard` is a REST-only endpoint and is not exposed as an MCP tool.
- API routes use in-process per-instance guards, with an additional Vercel Firewall rate-limit rule on `/api/`. The edge rule is per region, not one globally shared cross-region quota. Respect HTTP 429 and `Retry-After` responses.
- Keep `DOMA_API_KEY` in Vercel Project Settings → Environment Variables. Never commit it or expose it in browser JavaScript.
- Do not submit passwords, private keys, API keys, or personal documents to public research tools.
- No wallet transactions, token transfers, DNS modifications, or account-changing operations are supported.

## Development and validation

- Run `npm run check` before proposing code changes. It checks key JavaScript syntax and core crawler/API/documentation wiring.
- Test changes on a Preview deployment before production.
- Manually verify Doma connection and lookups, DNS lookup, TLD registry, RDAP, Domain Passport, MCP initialize/tools/list/tools/call, mobile navigation, and canonical redirects.
- Do not deploy to production until Preview checks pass.

## DNA by D3

Start at https://ai.d3.com/docs/getting-started and use the install plan for the actual hostname/host. Never put a DNA API key in public frontend code.

## Project independence

DomainScope is an independent research project and is not affiliated with or endorsed by Doma or D3. Third-party names and services remain the property of their respective owners.
