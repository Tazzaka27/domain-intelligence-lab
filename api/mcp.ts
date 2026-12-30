import { AsyncLocalStorage } from "node:async_hooks";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { DNS_QUERY_NAME } from "../lib/dns-name.js";
import { consumeRateLimit } from "../lib/guard.js";
import { combineDnsEvidenceStatus, dnsEvidenceStatus } from "../lib/dns-evidence.js";

import domaStatusHandler from "./doma-schema.js";
import domaNamesHandler from "./doma-names.js";
import domaActivitiesHandler from "./doma-activities.js";
import domaWalletHandler from "./doma-wallet.js";
import domaWalletActivityHandler from "./doma-wallet-activity.js";
import dnsLookupHandler from "./dns-lookup.js";
import domainHttpsHandler from "./domain-https.js";
import tldRegistryHandler from "./tld-registry.js";
import domainEcosystemHandler from "./domain-ecosystem.js";

export function rankTldRegistryDomains(domains, query, type, status) {
  const needle = query?.trim().toLowerCase().replace(/^\.+/, "");
  const scoreItem = (item) => {
    if (!needle) return 0;
    const name = String(item.name || "").toLowerCase();
    const manager = String(item.manager || "").toLowerCase();
    if (name === needle) return 0;
    if (name.startsWith(needle)) return 1;
    if (name.includes(needle)) return 2;
    if (manager.includes(needle)) return 3;
    return -1;
  };

  return domains
    .map((item) => ({ item, score: scoreItem(item) }))
    .filter(({ item, score }) => {
      if (needle && score < 0) return false;
      const typeMatch = !type || String(item.type || "").toLowerCase() === type.toLowerCase();
      const statusMatch = !status || String(item.status || "").toLowerCase() === status.toLowerCase();
      return typeMatch && statusMatch;
    })
    .sort((a, b) => a.score - b.score || String(a.item.name || "").localeCompare(String(b.item.name || "")))
    .map(({ item }) => item);
}

const requestContext = new AsyncLocalStorage<{ ip: string }>();

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
const WALLET = /^(?:0x[a-fA-F0-9]{40}|eip155:[0-9]+:0x[a-fA-F0-9]{40})$/;
const DNS_TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "DS"];

function isAllowedOrigin(origin, requestUrl) {
  if (!origin) return true;

  try {
    const parsedOrigin = new URL(origin);
    const endpoint = new URL(requestUrl);

    // Native MCP clients commonly omit Origin. Browser clients must be
    // same-origin; arbitrary HTTPS origins are not trusted by default.
    return parsedOrigin.protocol === "https:" &&
      endpoint.protocol === "https:" &&
      parsedOrigin.origin === origin &&
      parsedOrigin.origin === endpoint.origin;
  } catch {
    return false;
  }
}

function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0].trim() || "unknown";
}



async function invokeApi(apiHandler, query = {}) {
  const ip = requestContext.getStore()?.ip || "unknown";
  const response = {
    statusCode: 200,
    body: undefined,
    setHeader() {
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  const req = {
    method: "GET",
    query,
    headers: { "x-forwarded-for": ip },
    socket: { remoteAddress: ip }
  };

  try {
    await apiHandler(req, response);
    return {
      statusCode: response.statusCode,
      data: response.body ?? { ok: false, error: "The API returned an empty response." }
    };
  } catch {
    return {
      statusCode: 502,
      data: { ok: false, error: "The requested DomainScope data source is temporarily unavailable." }
    };
  }
}

const MCP_OUTPUT_SCHEMA = z.object({ data: z.record(z.string(), z.unknown()) });

function resultForMcp(result) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(result.data) }],
    structuredContent: { data: result.data },
    ...(result.statusCode >= 400 ? { isError: true } : {})
  };
}

const handler = createMcpHandler((server) => {
  const toolTitles = {
    domainscope_health: "Check DomainScope service health",
    doma_search_domains: "Search Doma domains",
    doma_get_domain_activity: "Read Doma domain activity",
    doma_get_wallet_profile: "Read Doma wallet profile",
    doma_get_wallet_activity: "Read Doma wallet activity",
    dns_lookup: "Look up public DNS records",
    https_reachability_check: "Check HTTPS reachability",
    tld_registry_search: "Search the IANA TLD registry",
    tls_certificate_inspect: "Inspect a TLS certificate",
    rdap_domain_lookup: "Look up domain registration data",
    domain_intelligence_report: "Generate a domain intelligence report",
    web3_network_pulse: "Read Ethereum and Base network status"
  };

  function registerTool(name, config, callback) {
    if (!config.inputSchema || typeof config.inputSchema.shape !== "object") {
      throw new TypeError("MCP tool " + name + " must use a Zod object input schema.");
    }
    const strictInputSchema = z.strictObject(config.inputSchema.shape);
    const toolConfig = {
      ...config,
      inputSchema: strictInputSchema,
      outputSchema: MCP_OUTPUT_SCHEMA,
      title: toolTitles[name] || name,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    };
    server.registerTool(name, toolConfig, async (...args) => {
      const startedAt = Date.now();
      let ok = false;
      try {
        const result = await callback(...args);
        ok = !result?.isError;
        return result;
      } finally {
        try {
          console.log(JSON.stringify({
            event: "mcp_tool_call",
            tool: name,
            ok,
            ms: Date.now() - startedAt
          }));
        } catch {
          // Operational logging must never change a tool result.
        }
      }
    });
  }
  registerTool(
    "domainscope_health",
    {
      description: "Check whether DomainScope can authenticate to the Doma Mainnet Subgraph. This is an agent-facing health tool, not a public website connection-test panel. Returns the source and check timestamp; does not reveal credentials.",
      inputSchema: z.object({})
    },
    async () => resultForMcp(await invokeApi(domaStatusHandler, { mode: "status" }))
  );

  registerTool(
    "doma_search_domains",
    {
      description: "Search or browse indexed tokenized-domain records from the Doma Mainnet Subgraph. Fully-qualified exact-name scans run only when skip is zero, are bounded to at most five pages, and expose status, pagesScanned, pagesAttempted, failedOffsets, and a page-size-dependent record budget. A partial scan or bounded miss does not prove global absence.",
      inputSchema: z.object({
        name: z.string().trim().max(100).optional().describe("Optional domain search term. Omit to browse recent indexed records."),
        take: z.number().int().min(1).max(25).default(10).describe("Number of records to return, maximum 25."),
        skip: z.number().int().min(0).max(10000).default(0).describe("Pagination offset.")
      })
    },
    async ({ name, take, skip }) => resultForMcp(await invokeApi(domaNamesHandler, {
      ...(name ? { name } : {}),
      take: String(take),
      skip: String(skip)
    }))
  );

  registerTool(
    "doma_get_domain_activity",
    {
      description: "Read indexed activity history for one domain in the Doma Mainnet Subgraph. Results are indexed upstream data, not guaranteed complete raw-chain history.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe("Domain name to inspect."),
        take: z.number().int().min(1).max(50).default(20),
        skip: z.number().int().min(0).max(10000).default(0)
      })
    },
    async ({ name, take, skip }) => resultForMcp(await invokeApi(domaActivitiesHandler, {
      name,
      take: String(take),
      skip: String(skip)
    }))
  );

  registerTool(
    "doma_get_wallet_profile",
    {
      description: "Read a Doma wallet's indexed activity counts, season leaderboard information, level, and official thresholds when available.",
      inputSchema: z.object({
        address: z.string().regex(WALLET).describe("EVM wallet address or Doma CAIP-10 address.")
      })
    },
    async ({ address }) => resultForMcp(await invokeApi(domaWalletHandler, { address }))
  );

  registerTool(
    "doma_get_wallet_activity",
    {
      description: "Read one bounded page of indexed Doma wallet activities. This tool does not run the expensive all-history volume summary.",
      inputSchema: z.object({
        address: z.string().regex(WALLET).describe("EVM wallet address or Doma CAIP-10 address."),
        take: z.number().int().min(1).max(50).default(20),
        skip: z.number().int().min(0).max(10000).default(0)
      })
    },
    async ({ address, take, skip }) => resultForMcp(await invokeApi(domaWalletActivityHandler, {
      address,
      take: String(take),
      skip: String(skip),
      summary: "false"
    }))
  );

  registerTool(
    "dns_lookup",
    {
      description: "Look up public A, AAAA, CNAME, MX, TXT, NS, or DS records using Google Public DNS-over-HTTPS. Each record includes an explicit resolution.state (answer, nodata, nxdomain, servfail, or inconclusive) and raw RCODE. Individual transport failures are isolated as inconclusive so successful record types are retained. Top-level ok means the resolver requests completed as a response, not that the domain exists. Results are point-in-time observations, not proof of ownership or security.",
      inputSchema: z.object({
        domain: z.string().trim().min(3).max(253).regex(DNS_QUERY_NAME).describe("DNS query name, including service labels such as _dmarc.example.com or _sip._tcp.example.com."),
        types: z.array(z.enum(DNS_TYPES)).min(1).max(7).default(DNS_TYPES).describe("Record types to query. Defaults to all supported types.")
      })
    },
    async ({ domain, types }) => resultForMcp(await invokeApi(dnsLookupHandler, {
      domain,
      types: types.join(",")
    }))
  );

  registerTool(
    "https_reachability_check",
    {
      description: "Check whether HTTPS HEAD requests can reach a public hostname. The existing API rejects private/reserved IP destinations, pins the validated public IPv4 address, and does not follow redirects. This is not a full TLS or security audit.",
      inputSchema: z.object({
        domain: z.string().trim().min(3).max(253).regex(HOSTNAME).describe("Public hostname to check.")
      })
    },
    async ({ domain }) => resultForMcp(await invokeApi(domainHttpsHandler, { domain }))
  );

  registerTool(
    "tld_registry_search",
    {
      description: "Search the cached IANA Root Zone TLD registry by extension name, registry type, or status. Returns a bounded result set with source metadata.",
      inputSchema: z.object({
        query: z.string().trim().max(80).optional().describe("Optional TLD name or registry manager search."),
        type: z.string().trim().max(40).optional().describe("Optional exact TLD type filter, as returned by IANA."),
        status: z.string().trim().max(40).optional().describe("Optional exact registry status filter, as returned by IANA."),
        limit: z.number().int().min(1).max(50).default(20)
      })
    },
    async ({ query, type, status, limit }) => {
      const upstream = await invokeApi(tldRegistryHandler);
      if (upstream.statusCode >= 400) return resultForMcp(upstream);

      const all = Array.isArray(upstream.data?.domains) ? upstream.data.domains : [];
      const matches = rankTldRegistryDomains(all, query, type, status);

      return resultForMcp({
        statusCode: 200,
        data: {
          ok: true,
          source: upstream.data?.sourceUrl || "IANA Root Zone Database",
          sourceGeneratedAt: upstream.data?.sourceGeneratedAt || null,
          retrievedAt: upstream.data?.retrievedAt || null,
          totalRecords: all.length,
          matchingRecords: matches.length,
          returned: Math.min(matches.length, limit),
          items: matches.slice(0, limit)
        }
      });
    }
  );
  registerTool("tls_certificate_inspect",{
    description:"Inspect a public TLS certificate: hostname match, chain trust, validity dates, expiry, issuer, subject, fingerprint, negotiated protocol and cipher. Only public IPv4 destinations are contacted and the selected address is pinned. Point-in-time diagnostic, not a full vulnerability audit.",
    inputSchema:z.object({domain:z.string().trim().min(3).max(253).regex(HOSTNAME).describe("Public DNS hostname, such as example.com.")})
  },async({domain})=>resultForMcp(await invokeApi(domainHttpsHandler,{mode:"tls",domain})));

  registerTool("rdap_domain_lookup",{description:"Look up public domain registration metadata through the authoritative HTTPS RDAP service discovered from IANA bootstrap data. Returns registrar, registration events, status, nameservers and DNSSEC delegation while omitting personal registrant contacts.",inputSchema:z.object({domain:z.string().trim().min(3).max(253)})},async({domain})=>resultForMcp(await invokeApi(tldRegistryHandler,{mode:"rdap",domain})));

  registerTool(
    "domain_intelligence_report",
    {
      description: "Build an evidence-backed Domain Passport from public DNS and mail-authentication presence checks, guarded HTTPS reachability, pinned TLS certificate observations, Doma indexed-name search, and IANA TLD registry context. Ethereum ENS and Base Basenames are queried from an indexed-only third-party source with per-chain block metadata. Missing sources are reported as unavailable, never inferred.",
      inputSchema: z.object({
        domain: z.string().trim().min(3).max(253).regex(HOSTNAME).describe("Public hostname, such as example.com.")
      })
    },
    async ({ domain }) => {
      const normalized = domain.toLowerCase().replace(/\.$/, "");
      const [dns, dmarc, https, tls, doma, tld, ecosystem] = await Promise.all([
        invokeApi(dnsLookupHandler, { domain: normalized, types: DNS_TYPES.join(",") }),
        invokeApi(dnsLookupHandler, { domain: "_dmarc." + normalized, types: "TXT" }),
        invokeApi(domainHttpsHandler, { domain: normalized }),
        invokeApi(domainHttpsHandler, { mode: "tls", domain: normalized }),
        invokeApi(domaNamesHandler, { name: normalized, take: "10", skip: "0" }),
        invokeApi(tldRegistryHandler),
        invokeApi(domainEcosystemHandler, { name: normalized })
      ]);
      const successful = result => result.statusCode < 400 && result.data?.ok === true;
      const tldName = normalized.split(".").pop();
      const tldRecord = successful(tld)
        ? (tld.data.domains || []).find(item => String(item.name).toLowerCase() === tldName) || null
        : null;
      const passport = {
        schema: "https://www.domainscopelab.xyz/schemas/domain-passport-v1.schema.json",
        schemaVersion: "1.0.0",
        subject: { domain: normalized },
        generatedAt: new Date().toISOString(),
        project: { name: "DomainScope", website: "https://www.domainscopelab.xyz", contact: "algamerz172@gmail.com" },
        ecosystems: {
          domaMainnet: { status: successful(doma) ? "queried" : "unavailable", source: "Doma Mainnet Subgraph", checkedAt: doma.data?.checkedAt || null, matchingRecords: successful(doma) ? doma.data.items || [] : [], error: successful(doma) ? null : doma.data?.error || "Source unavailable" },
          ethereum: successful(ecosystem) ? { status: ecosystem.data.ethereum?.status || "unavailable", chainId: 1, network: "ethereum", namespace: "ens", source: ecosystem.data.source, asOf: ecosystem.data.ethereum?.asOf || null, exact: ecosystem.data.exact?.data?.namespace === "ens" ? ecosystem.data.exact.data : null, relatedNames: ecosystem.data.ethereum?.items || [] } : { status: "unavailable", error: ecosystem.data?.error || "Source unavailable" },
          base: successful(ecosystem) ? { status: ecosystem.data.base?.status || "unavailable", chainId: 8453, network: "base", namespace: "basenames", source: ecosystem.data.source, asOf: ecosystem.data.base?.asOf || null, exact: ecosystem.data.exact?.data?.namespace === "basenames" ? ecosystem.data.exact.data : null, relatedNames: ecosystem.data.base?.items || [] } : { status: "unavailable", error: ecosystem.data?.error || "Source unavailable" }
        },
        observations: {
          dns: successful(dns) ? { status: dnsEvidenceStatus(dns.data.records) || "observed", source: dns.data.source, checkedAt: dns.data.checkedAt, records: dns.data.records, methodology: dns.data.methodology } : { status: "unavailable", error: dns.data?.error || "Source unavailable" },
          emailAuthentication: successful(dmarc) && successful(dns) ? {
            status: combineDnsEvidenceStatus([
              (dns.data.records || []).filter(item => item.type === "MX" || item.type === "TXT"),
              dmarc.data.records || []
            ]) || "observed",
            checkedAt: dmarc.data.checkedAt,
            mxAnswers: (dns.data.records || []).find(item => item.type === "MX")?.answers || [],
            spfAnswers: (dns.data.records || []).find(item => item.type === "TXT")?.answers?.filter(item => /^v=spf1\b/i.test(item.data || "")) || [],
            dmarcDnsStatus: (dmarc.data.records || []).find(item => item.type === "TXT")?.status ?? null,
            dmarcAnswers: (dmarc.data.records || []).find(item => item.type === "TXT")?.answers || [],
            note: (() => {
              const record = (dmarc.data.records || []).find(item => item.type === "TXT");
              if (!record) return "DMARC TXT query result was not returned; no policy conclusion can be made.";
              if (record.status === 3 || (record.status === 0 && !(record.answers || []).length)) return "No DMARC TXT record observed at check time. DNS status and empty answers are preserved; this is not a policy validation.";
              if (record.status === 0 && (record.answers || []).length) return "DMARC TXT record(s) returned. Presence check only; no policy correctness, alignment, delivery, or DKIM selector validation.";
              return "DNS resolver returned status " + record.status + "; no conclusion about DMARC record absence can be made.";
            })()
          } : { status: "unavailable", error: dmarc.data?.error || dns.data?.error || "Source unavailable" },
          https: successful(https) ? { status: "observed", checkedAt: https.data.checkedAt, reachable: https.data.httpsReachable, httpStatus: https.data.httpStatus, note: https.data.note } : { status: "unavailable", error: https.data?.error || "Source unavailable" },
          tls: successful(tls) && tls.data?.tlsAvailable ? { status: "observed", source: "DomainScope pinned TLS certificate inspector", checkedAt: tls.data.checkedAt, address: tls.data.address, protocol: tls.data.protocol, cipher: tls.data.cipher, certificate: tls.data.certificate, note: tls.data.note } : { status: "unavailable", checkedAt: tls.data?.checkedAt || null, error: tls.data?.note || tls.data?.error || "TLS certificate unavailable" },
          tld: successful(tld) && tldRecord ? { status: "observed", source: tld.data.sourceUrl, sourceGeneratedAt: tld.data.sourceGeneratedAt, retrievedAt: tld.data.retrievedAt, record: tldRecord } : { status: "unavailable", error: tld.data?.error || "TLD not found in IANA dataset" }
        },
        relationships: { domaNameSearch: successful(doma) ? doma.data.items || [] : [], note: "Search-result similarity does not establish common ownership or a legal relationship." },
        provenance: [
          { source: "Google Public DNS-over-HTTPS", status: successful(dns) ? ((dnsEvidenceStatus(dns.data.records) === "observed") ? "success" : dnsEvidenceStatus(dns.data.records) || "success") : "unavailable", checkedAt: dns.data?.checkedAt || null },
          { source: "Doma Mainnet Subgraph", status: successful(doma) ? "success" : "unavailable", checkedAt: doma.data?.checkedAt || null },
          { source: "DomainScope guarded HTTPS checker", status: successful(https) ? "success" : "unavailable", checkedAt: https.data?.checkedAt || null },
          { source: "DomainScope pinned TLS certificate inspector", status: successful(tls) && tls.data?.tlsAvailable ? "success" : "unavailable", checkedAt: tls.data?.checkedAt || null },
          { source: "IANA Root Zone Database", status: successful(tld) ? "success" : "unavailable", checkedAt: tld.data?.retrievedAt || null },
          { source: "Goldsky ENS Indexer API", status: successful(ecosystem) ? "success" : "unavailable", checkedAt: ecosystem.data?.checkedAt || null, ethereumBlock: ecosystem.data?.ethereum?.asOf?.["1"]?.block_number || null, baseBlock: ecosystem.data?.base?.asOf?.["8453"]?.block_number || null }
        ],
        limitations: [
          "Public read-only observations only; no domain ownership verification.",
          "Doma results reflect indexed upstream records and may not represent complete raw-chain history.",
          "Ethereum ENS and Base Basenames are queried through an indexed-only source; results are not live RPC verification.",
          "DNS and HTTPS checks are point-in-time observations, not security certifications.",
          "TLS certificate data is a point-in-time diagnostic, not a full vulnerability scan or compliance certification.",
          "Missing or unavailable evidence is not proof of absence."
        ]
      };
      return resultForMcp({ statusCode: 200, data: { ok: true, passport } });
    }
  );


  registerTool(
    "web3_network_pulse",
    {
      description: "Read a point-in-time Network Pulse snapshot for Ethereum and Base, including latest block height, block age, RPC-reported gas price and public RPC latency. No wallet connection or transaction signing. Sources and limitations are included.",
      inputSchema: z.object({})
    },
    async () => resultForMcp(await invokeApi(domainEcosystemHandler, { mode: "network-pulse" }))
  );

}, {
  serverInfo: { name: "DomainScope", version: "1.3.1" },
  // The tool registry is static. Do not advertise change subscriptions or
  // allow long-lived subscriptions/listen streams on serverless functions.
  capabilities: { tools: { listChanged: false } },
  maxSubscriptions: 0
});

function withCors(response) {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID");
  headers.set("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get("origin");
    if (!isAllowedOrigin(origin, request.url)) {
      return withCors(new Response(
        JSON.stringify({ error: "Invalid Origin header." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      ));
    }

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    const ip = clientIp(request);
    if (request.method === "POST") {
      const limit = await consumeRateLimit(ip, { limit: 30, windowMs: 60_000, scope: "mcp" });
      if (!limit.allowed) {
        return withCors(new Response(
          JSON.stringify({ error: "Too many MCP requests. Please wait before trying again." }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": String(limit.retryAfter),
              "X-RateLimit-Limit": "30",
              "X-RateLimit-Remaining": String(limit.remaining),
              "X-RateLimit-Mode": limit.mode
            }
          }
        ));
      }
    }

    const response = await requestContext.run({ ip }, () => handler(request));
    return withCors(response);
  }
};
