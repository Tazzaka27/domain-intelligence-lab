# DomainScope Agent Reference

This document is a public navigation and integration note for automated research clients and human developers.

## Canonical origin
https://www.domainscopelab.xyz

## Discovery order
1. Read /llms.txt for a compact project map.
2. Connect to /api/mcp when your client supports MCP over Streamable HTTP.
3. Read /docs.html for endpoint behavior, examples, and limitations.
4. Read /openapi.json for machine-readable REST API paths and parameters.
5. Use /about.html for project scope and independence.
6. Use /sitemap.xml to discover public pages.

## Agent Utility Hub
- https://www.domainscopelab.xyz/agent-hub.html — workflow guide for domain, Doma, Web3 network, DNS/HTTPS and TLD research using MCP.
- https://www.domainscopelab.xyz/network-pulse.html — point-in-time Ethereum and Base public RPC observations.

## Domain Intelligence Report and Domain Passport
- Human workflow: /domain-report.html
- JSON Schema: /schemas/domain-passport-v1.schema.json
- Use the report for evidence aggregation across public DNS, mail DNS presence checks, HTTPS reachability, TLS certificate trust and expiry, Doma indexed-name search, and IANA TLD context.
- Passport exports include provenance, retrieval timestamps, unavailable-source states, and explicit limitations. Ethereum ENS and Base Basenames are queried from Goldsky's indexed-only API; preserve per-chain block metadata and distinguish indexed data from live-verified data.

## MCP server
- Endpoint: https://www.domainscopelab.xyz/api/mcp
- Transport: Streamable HTTP.
- Access: public read-only tools; no authentication required for public data.
- Tools: domainscope_health, doma_search_domains, doma_get_domain_activity, doma_get_wallet_profile, doma_get_wallet_activity, dns_lookup, https_reachability_check, tld_registry_search, domain_intelligence_report, rdap_domain_lookup, tls_certificate_inspect, web3_network_pulse.
- The MCP server reuses existing API validation and limits. It does not expose secrets or write operations.

## API policy
- REST endpoints are read-only GET routes.
- Base URL: https://www.domainscopelab.xyz
- Never request, guess, or expose upstream API keys.
- Respect HTTP status codes and endpoint-specific parameter limits.
- Use modest request frequency and cache responses when practical. Respect HTTP 429 and Retry-After. Current rate limits are best-effort per server instance, not a global quota.
- Keep source labels, retrieval timestamps, and methodology notes with derived results.

## Available interfaces
- /api/mcp — Streamable HTTP MCP endpoint for agent tool calls.
- /api/doma-status
- /api/doma-names
- /api/doma-activities
- /api/doma-schema
- /api/doma-wallet
- /api/doma-wallet-activity
- /api/dns-lookup — public DNS lookup supporting A, AAAA, CNAME, MX, TXT, NS, and DS records.
- /api/domain-ecosystem — indexed ENS v1/v2 and Base Basenames search/detail with per-chain block metadata.
- /api/network-pulse — point-in-time Ethereum and Base chain ID, latest block, block age, gas estimate, and public RPC latency. Shared best-effort endpoints.
- /api/domain-https
- /api/tls-inspect — public TLS certificate metadata, hostname match, trust, validity and expiry; pinned public IPv4 destination.
- /api/rdap-lookup — authoritative HTTPS RDAP metadata; personal registrant contacts omitted.
- /api/tld-registry

## Interpretation rules
- Doma responses are indexed upstream data; they may not represent every raw chain event.
- Wallet swap activity volume is not verified wallet-level trading volume.
- DNS, HTTPS and TLS checks are observations at a particular time, not security certifications. Both HTTPS and TLS inspection only connect to validated public IPv4 addresses and pin the selected address. TLS inspection is not a full vulnerability scan.
- Missing values must remain unknown; do not manufacture estimates.
- DomainScope is an independent project and is not endorsed by Doma or D3.


## Policies and security
- /privacy.html — privacy notice covering analytics, local browser activity, API requests, and upstream services.
- /security.html — responsible vulnerability disclosure policy. Do not perform intrusive or destructive testing.
- /.well-known/security.txt — security contact and policy location.


## DMARC DNS evidence
- Use `_dmarc.example.com` with `dns_lookup` and TXT to check DMARC presence.
- Domain Passport preserves the DNS response status in `emailAuthentication.dmarcDnsStatus` and TXT answers in `emailAuthentication.dmarcAnswers`. An empty answer/NXDOMAIN is not a policy validation and must not be described as a resolver outage.

## Web3 Network Pulse
- MCP tool: `web3_network_pulse`.
- REST endpoint: `/api/network-pulse`.
- Preserve endpoint source and checkedAt metadata. An available RPC response is not a guarantee of overall network health.
