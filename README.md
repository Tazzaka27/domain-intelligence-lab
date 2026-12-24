# Domain Intelligence Lab — MVP starter

Static website starter with home, DNS research tool, TLD explainer, knowledge base, about page, robots.txt, sitemap.xml and llms.txt.

## Before publishing
1. Replace `YOUR-SITE.example` in sitemap.xml and llms.txt with the real public URL.
2. Add primary sources and review all educational content.
3. Test the DNS tool; it uses Google's public DNS-over-HTTPS endpoint from the visitor's browser.
4. Never claim DNS records prove legal ownership.
5. Do not generate fake visits or automated traffic.

## DNA by D3
Start at https://ai.d3.com/docs/getting-started and use the install plan for the actual hostname/host. Never put a DNA API key in public frontend code.

## Doma API endpoints
- `/api/doma-activities?name=DOMAIN&take=20` returns indexed domain activity.
- `/api/doma-wallet-activity?address=0x...&take=20` returns indexed wallet activity from the Doma Mainnet Subgraph.
- The wallet endpoint does not calculate trading volume. Volume must be derived only after swap amounts, token decimals, pricing, and wallet attribution are verified.

The project is independent and not affiliated with Doma or D3. Public project contact: algamerz172@gmail.com.

## Launch hardening (v1.1)

- Public DNS lookups are served through `/api/dns-lookup`; supported record types are A, AAAA, CNAME, MX, TXT and NS.
- The HTTPS reachability check connects only to hostnames that resolve exclusively to public IPv4 addresses. It pins the selected address for the request and does not follow redirects.
- API routes use best-effort per-instance request limits. This is not a global distributed quota; add a shared rate-limit store before scaling high-volume or paid upstream operations.
- Keep `DOMA_API_KEY` in Vercel Project Settings → Environment Variables. Never commit it or expose it in browser JavaScript.
- Run `npm run check` before creating a Preview deployment. It checks key JavaScript syntax and core crawler/API/documentation wiring.
- On Preview, manually test Doma connection, domain search, wallet lookup, DNS lookup, TLD registry, mobile navigation, radio playback, canonical redirects, robots.txt and sitemap.xml.
- Do not deploy to production until the Preview checks pass.

## MCP server and agent discovery

DomainScope is published in the official [Model Context Protocol Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.Tazzaka27%2Fdomainscope).

- Remote endpoint: `https://www.domainscopelab.xyz/api/mcp`
- Transport: Streamable HTTP
- Access: public read-only tools; no API key required for the documented tools
- Tools: 9 (Doma domain and wallet research, DNS, HTTPS reachability, IANA TLD search, and unified Domain Intelligence Report)
- Cross-ecosystem index: Ethereum ENS v1/v2 and Base Basenames via Goldsky's indexed-only API
- Domain Report: [domain-report.html](https://www.domainscopelab.xyz/domain-report.html)
- Domain Passport JSON Schema: [schema](https://www.domainscopelab.xyz/schemas/domain-passport-v1.schema.json)
- Public project contact: algamerz172@gmail.com
- Human setup guide: [MCP.md](./MCP.md)
- Technical docs: https://www.domainscopelab.xyz/docs.html

Registry publication makes the server discoverable to MCP clients and downstream catalogs that ingest the official registry. It does not automatically connect an agent; a user or client must choose to add and use the server. Do not generate synthetic traffic or claim that registry listings equal active agent usage.
