# Connect any compatible AI agent to DomainScope

DomainScope is an open, public, read-only Model Context Protocol (MCP) server for domain infrastructure research, DNS, RDAP, TLS certificates, IANA TLD data, Ethereum and Base observations, and Doma indexed domain and wallet research.

## Open access and compatibility

- **Endpoint:** https://www.domainscopelab.xyz/api/mcp
- **Transport:** MCP Streamable HTTP (remote HTTP)
- **Authentication:** none for the documented public tools
- **Compatibility:** any AI agent or client that supports remote MCP over Streamable HTTP can connect, regardless of vendor. The client examples below are not an exclusive supported-client list.
- **Safety:** read-only; no wallet transactions, token transfers, DNS changes, or account-changing actions.

A client that supports MCP only over local stdio, but not remote Streamable HTTP, cannot connect directly to this hosted endpoint. Do not configure it as a local stdio command. Use the client's remote MCP server interface or configuration format.

## Generic connection details

Use these values in the client's remote MCP server configuration:

- **Name:** domainscope
- **URL:** https://www.domainscopelab.xyz/api/mcp
- **Transport:** Streamable HTTP
- **Authentication:** none

Generic configuration shape (adapt property names to the client; this is illustrative, not a universal schema):

```json
{
  "name": "domainscope",
  "type": "http",
  "url": "https://www.domainscopelab.xyz/api/mcp"
}
```

## Claude Code

Run:

```bash
claude mcp add --transport http domainscope https://www.domainscopelab.xyz/api/mcp
```

Then check the connection with:

```bash
claude mcp list
```

## Cursor

Add a remote MCP server in Cursor Settings → MCP, or add this project configuration to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "domainscope": {
      "url": "https://www.domainscopelab.xyz/api/mcp",
      "type": "http"
    }
  }
}
```

## VS Code

In a workspace, add `.vscode/mcp.json`:

```json
{
  "servers": {
    "domainscope": {
      "type": "http",
      "url": "https://www.domainscopelab.xyz/api/mcp"
    }
  }
}
```

Use a VS Code version and agent mode that support remote MCP servers. Review the server details before enabling it.

## Claude Desktop

Open Claude Desktop Settings → Developer → Edit Config and add:

```json
{
  "mcpServers": {
    "domainscope": {
      "type": "http",
      "url": "https://www.domainscopelab.xyz/api/mcp"
    }
  }
}
```

Restart the client after saving configuration, then verify that the DomainScope tools appear in its MCP server list.

## OpenAI Codex CLI

Run:

```bash
codex mcp add domainscope --url https://www.domainscopelab.xyz/api/mcp
```

Then inspect the registered server with:

```bash
codex mcp list
```

Codex stores remote MCP server configuration in its user-level `config.toml`. Restart or refresh the client if the tools do not appear immediately.

## ChatGPT (custom remote MCP)

On ChatGPT web, open Settings → Apps & Connectors (or the available MCP/developer connection settings for your workspace) and add a custom remote MCP server with:

- **Name:** DomainScope
- **URL:** `https://www.domainscopelab.xyz/api/mcp`
- **Transport:** Streamable HTTP

Availability of custom MCP connections depends on the ChatGPT plan and workspace controls. The user must approve the connection; publishing a registry listing does not install it automatically.

## Cline

In Cline, open MCP Servers → Configure MCP Servers and add a remote HTTP server using the client-supported Streamable HTTP format:

```json
{
  "mcpServers": {
    "domainscope": {
      "url": "https://www.domainscopelab.xyz/api/mcp",
      "type": "streamableHttp"
    }
  }
}
```

If your installed Cline version expects a different configuration shape, use its MCP server UI and choose the remote Streamable HTTP transport rather than stdio.

## Other MCP-compatible clients

Add a remote MCP server using the endpoint above and select **Streamable HTTP** as the transport. Client configuration screens and file formats differ; do not configure it as a local stdio command.

### Browser-origin compatibility

- Native or server-side MCP clients that omit the `Origin` header are supported.
- Browser clients that send an `Origin` header are accepted only when it is a valid HTTPS origin matching the DomainScope endpoint's own origin.
- Cross-origin browser clients are rejected by default as a DNS-rebinding protection. Supporting a specific browser-hosted client requires a separately reviewed origin allowlist; do not weaken the check to allow every HTTPS origin.

## Available tools

1. `domainscope_health` — check Doma Subgraph connectivity without exposing credentials.
2. `doma_search_domains` — search or browse paginated Doma domain records. Fully-qualified exact-name scans run only from the first page, are bounded to five pages, and report partial failures; a bounded miss is not proof of global absence.
3. `doma_get_domain_activity` — read indexed activity history for a domain.
4. `doma_get_wallet_profile` — read wallet level, indexed activity counts, and leaderboard information.
5. `doma_get_wallet_activity` — read one bounded page of wallet activities.
6. `dns_lookup` — query public DNS record types, including service-label names such as `_dmarc.example.com` and `_sip._tcp.example.com`. NODATA and NXDOMAIN are valid conclusive DNS responses, not resolver failures. Domain Passport aggregates all-inconclusive records as `inconclusive`, mixed records as `partial`, and no inconclusive records as the existing observed/success state.
7. `https_reachability_check` — perform a guarded public HTTPS reachability check.
8. `tld_registry_search` — search IANA TLD registry records.
9. `domain_intelligence_report` — combine DNS, email-authentication presence, HTTPS, Doma and IANA evidence with Ethereum ENS and Base Basenames indexed observations. Ethereum and Base data comes from Goldsky's indexed API, not live RPC verification.
10. `rdap_domain_lookup` — retrieve public registration metadata from authoritative RDAP services while omitting personal registrant contacts.
11. `tls_certificate_inspect` — inspect public TLS certificate hostname match, chain trust, validity dates, expiry, issuer, subject, fingerprint, protocol and cipher. Only public IPv4 destinations are contacted and the selected address is pinned.
12. `web3_network_pulse` — read Ethereum and Base latest block height, block age, RPC-reported gas price and public RPC latency from fixed public JSON-RPC endpoints.

## Network Pulse

- Dashboard: https://www.domainscopelab.xyz/network-pulse.html
- REST mode: `GET /api/domain-ecosystem?mode=network-pulse`
- MCP tool: `web3_network_pulse` (no inputs)
- Data is a point-in-time public RPC observation. Block age is not a finality guarantee, gas price is not a complete fee quote, and RPC latency is measured from the server region.

## Data handling

- Unknown MCP tool arguments are rejected rather than silently ignored.
- Additional REST-only endpoint: `GET https://www.domainscopelab.xyz/api/doma-leaderboard?walletAddress=0x...` for Season 1 leaderboard lookup; it is not an MCP tool.
- Preserve source labels and retrieval timestamps returned by tools.
- Doma activity is indexed upstream data and may not represent complete raw-chain history.
- DNS service-label queries such as `_dmarc` are supported for TXT presence checks. Domain Passport preserves DMARC DNS response status and TXT answers. DNS aggregation is `inconclusive` when all record queries are inconclusive, `partial` when some are inconclusive, and retains observed/success when none are inconclusive. NODATA and NXDOMAIN are valid, conclusive responses. DNS, HTTPS and TLS results are point-in-time observations, not proof of domain ownership or a full security audit.
- TLS certificate inspection is a diagnostic only; it is not a vulnerability scan or compliance certification.
- ENS and Base Basenames observations are indexed data; they may be incomplete or delayed and do not prove legal ownership.
- Do not infer missing values, ranks, ownership, or financial value.
- Do not send credentials, private keys, or secrets to this server.

## Discovery

DomainScope is published in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.Tazzaka27%2Fdomainscope). This helps compatible clients and downstream catalogs discover its metadata. It does not automatically install or activate the server; the user or client must explicitly connect it.

- Website: https://www.domainscopelab.xyz/
- Technical documentation: https://www.domainscopelab.xyz/docs.html
- Machine-readable instructions: https://www.domainscopelab.xyz/llms.txt
- OpenAPI: https://www.domainscopelab.xyz/openapi.json
- Source: https://github.com/Tazzaka27/domain-intelligence-lab

## Domain Intelligence Report

- Human report: https://www.domainscopelab.xyz/domain-report.html
- Machine-readable Domain Passport schema: https://www.domainscopelab.xyz/schemas/domain-passport-v1.schema.json
- The report combines public DNS and mail-authentication presence checks, guarded HTTPS reachability, pinned TLS certificate trust and expiry observations, Doma indexed-name search, and IANA TLD registry context. Each observation carries provenance and timestamps where available.
- Ethereum ENS (chain ID 1) and Base Basenames (chain ID 8453) are queried through Goldsky's indexed-only API. Results include per-chain block metadata; indexed records are not live RPC verification and do not prove legal ownership.

## Domain Passport schema

- Report page: https://www.domainscopelab.xyz/domain-report.html
- JSON Schema: https://www.domainscopelab.xyz/schemas/domain-passport-v1.schema.json
- MCP tool: `domain_intelligence_report` with one `domain` input.
- Cross-ecosystem REST endpoint: `GET /api/domain-ecosystem?name=example.com`.

## Privacy and security
- Privacy notice: https://www.domainscopelab.xyz/privacy.html
- Responsible disclosure: https://www.domainscopelab.xyz/security.html
- Security contact: mailto:algamerz172@gmail.com
- Use only public read-only tools and do not send credentials, private keys, or other secrets.
