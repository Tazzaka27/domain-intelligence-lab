import assert from "node:assert/strict";
import domainscopeMcp, { rankTldRegistryDomains } from "../api/mcp.ts";

const sampleTlds = [
  { name: "xyzb", manager: "Other Registry", type: "generic", status: "active" },
  { name: "xyz", manager: "XYZ Registry", type: "generic", status: "active" },
  { name: "axyz", manager: "Other Registry", type: "generic", status: "active" },
  { name: "abc", manager: "XYZ Registry", type: "generic", status: "active" },
  { name: "xyza", manager: "Other Registry", type: "country-code", status: "active" }
];
for (const query of [".xyz", "xyz"]) {
  const ranked = rankTldRegistryDomains(sampleTlds, query, "generic", "active");
  assert.equal(ranked[0]?.name, "xyz", "Exact TLD must rank first: " + query);
  assert.deepEqual(ranked.map(item => item.name), ["xyz", "xyzb", "axyz", "abc"]);
}

const endpoint = "https://domainscope-ci.local/api/mcp";
const protocolVersion = "2025-03-26";
const originalFetch = globalThis.fetch;
const fetchCalls = [];
globalThis.fetch = async (input, init = {}) => {
  const url = input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
  fetchCalls.push(url.toString());
  assert.equal(url.origin, "https://dns.google", "Unexpected network access in offline test.");
  const type = url.searchParams.get("type");
  const answer = type === "TXT"
    ? [{ name: "_dmarc.example.com.", type: 16, TTL: 300, data: "v=DMARC1; p=none" }]
    : [{ name: "example.com.", type: 1, TTL: 300, data: "93.184.216.34" }];
  return new Response(JSON.stringify({ Status: 0, AD: false, Answer: answer }), {
    status: 200,
    headers: { "content-type": "application/dns-json" }
  });
};

const originalLog = console.log;
const capturedLogs = [];
console.log = (...args) => capturedLogs.push(args.join(" "));

function decodeRpcBody(body, contentType = "") {
  if (contentType.includes("text/event-stream") || body.startsWith("event:")) {
    const dataLine = body.split(/\r?\n/).find(line => line.startsWith("data:"));
    assert.ok(dataLine, "MCP SSE response must contain a data event.");
    return JSON.parse(dataLine.slice(5).trim());
  }
  return JSON.parse(body);
}

async function modernRpc(method, id, params = {}) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream"
  };
  if (method !== "initialize") {
    headers["mcp-protocol-version"] = "2026-07-28";
    headers["mcp-method"] = method;
  }
  const requestParams = method === "initialize" ? params : {
    ...params,
    _meta: {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  };
  const response = await domainscopeMcp.fetch(new Request(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      ...(id === null ? {} : { id }),
      method,
      ...(Object.keys(requestParams).length ? { params: requestParams } : {})
    })
  }));
  const body = await response.text();
  assert.ok(response.status >= 200 && response.status < 300,
    "Modern MCP " + method + " returned HTTP " + response.status + ": " + body.slice(0, 500));
  if (id === null || response.status === 202 || !body.trim()) return { response, message: null };
  return {
    response,
    message: decodeRpcBody(body, response.headers.get("content-type") || "")
  };
}

async function rpc(method, id, params = {}, sessionId = null, origin = null) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "x-forwarded-for": "203.0.113.10"
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  if (origin) headers.origin = origin;
  if (method !== "initialize") headers["mcp-protocol-version"] = protocolVersion;

  const response = await domainscopeMcp.fetch(new Request(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      ...(id === null ? {} : { id }),
      method,
      ...(Object.keys(params).length ? { params } : {})
    })
  }));
  const body = await response.text();
  assert.ok(response.status >= 200 && response.status < 300,
    "MCP " + method + " returned HTTP " + response.status + ": " + body.slice(0, 500));
  if (id === null || response.status === 202 || !body.trim()) return { response, result: null };
  const message = decodeRpcBody(body, response.headers.get("content-type") || "");
  assert.equal(message.jsonrpc, "2.0");
  assert.equal(message.id, id);
  assert.ok(!message.error, JSON.stringify(message.error));
  return { response, result: message.result };
}

try {
  // Native clients without Origin are supported; untrusted browser Origins are rejected.
  for (const [origin, expected] of [
    [null, 204],
    ["https://domainscope-ci.local", 204],
    ["https://attacker.example", 403],
    ["http://domainscope-ci.local", 403],
    ["not-a-valid-origin", 403]
  ]) {
    const response = await domainscopeMcp.fetch(new Request(endpoint, {
      method: "OPTIONS",
      headers: origin ? { origin } : {}
    }));
    assert.equal(response.status, expected, "Unexpected OPTIONS status for " + origin);
  }
  for (const origin of ["https://attacker.example", "http://domainscope-ci.local", "not-a-valid-origin"]) {
    const response = await domainscopeMcp.fetch(new Request(endpoint, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 90, method: "initialize", params: {} })
    }));
    assert.equal(response.status, 403, "Invalid Origin POST should be rejected.");
  }

  // The current MCP protocol supports subscription streams. This server's
  // tool registry is static, so it must not advertise or accept them.
  const modernInitialized = await modernRpc("initialize", 10, {
    protocolVersion: "2026-07-28",
    capabilities: {},
    clientInfo: { name: "domainscope-ci-modern", version: "1.0.0" }
  });
  assert.ok(modernInitialized.message?.result?.capabilities);
  assert.equal(modernInitialized.message.result.capabilities.tools?.listChanged, false,
    "Modern MCP must advertise a static tool list.");
  const listen = await modernRpc("subscriptions/listen", 11, { notifications: {} });
  assert.equal(listen.message?.error?.code, -32603,
    "Long-lived subscriptions/listen streams must be rejected on serverless MCP.");

  const initialized = await rpc("initialize", 1, {
    protocolVersion,
    capabilities: {},
    clientInfo: { name: "domainscope-ci", version: "1.0.0" }
  }, null, "https://domainscope-ci.local");
  assert.ok(initialized.result?.serverInfo);
  assert.ok(initialized.result?.capabilities);
  assert.equal(initialized.result.capabilities.tools?.listChanged, false,
    "Static MCP tool lists must not advertise change subscriptions.");
  const sessionId = initialized.response.headers.get("mcp-session-id");
  await rpc("notifications/initialized", null, {}, sessionId);

  const listed = await rpc("tools/list", 2, {}, sessionId);
  const tools = listed.result?.tools || [];
  const expectedNames = [
    "domainscope_health", "doma_search_domains", "doma_get_domain_activity",
    "doma_get_wallet_profile", "doma_get_wallet_activity", "dns_lookup",
    "https_reachability_check", "tld_registry_search", "domain_intelligence_report",
    "rdap_domain_lookup", "tls_certificate_inspect", "web3_network_pulse"
  ];
  assert.equal(tools.length, 12, "Expected exactly 12 MCP tools.");
  for (const name of expectedNames) {
    const tool = tools.find(item => item.name === name);
    assert.ok(tool, "Missing MCP tool " + name);
    assert.ok(tool.title, "Missing human-readable title for " + name);
    assert.equal(tool.annotations?.readOnlyHint, true, "Tool must be read-only: " + name);
    assert.equal(tool.annotations?.destructiveHint, false);
    assert.equal(tool.annotations?.idempotentHint, true);
    assert.equal(tool.annotations?.openWorldHint, true);
  }

  const dns = await rpc("tools/call", 3, {
    name: "dns_lookup",
    arguments: { domain: "example.com", types: ["A"] }
  }, sessionId);
  assert.equal(dns.result.isError, undefined, JSON.stringify(dns.result));
  const dnsPayload = JSON.parse(dns.result.content[0].text);
  assert.equal(dnsPayload.ok, true);
  assert.equal(dnsPayload.domain, "example.com");
  assert.equal(dnsPayload.source, "Google Public DNS-over-HTTPS");

  const extraArg = await rpc("tools/call", 5, {
    name: "dns_lookup",
    arguments: { domain: "example.com", types: ["A"], unexpected: true }
  }, sessionId);
  assert.equal(extraArg.result.isError, true, "Unknown tool arguments must be rejected, not silently ignored.");

  const dmarc = await rpc("tools/call", 4, {
    name: "dns_lookup",
    arguments: { domain: "_dmarc.example.com", types: ["TXT"] }
  }, sessionId);
  assert.equal(dmarc.result.isError, undefined, JSON.stringify(dmarc.result));
  const dmarcPayload = JSON.parse(dmarc.result.content[0].text);
  assert.equal(dmarcPayload.ok, true);
  assert.equal(dmarcPayload.domain, "_dmarc.example.com");
  assert.equal(fetchCalls.length, 2, "All external DNS calls must be mocked.");
  const usageEvents = capturedLogs
    .filter(line => line.includes('"event":"mcp_tool_call"'))
    .map(line => JSON.parse(line));
  assert.equal(usageEvents.length, 2, "Expected one usage event per MCP tool call.");
  for (const event of usageEvents) {
    assert.deepEqual(Object.keys(event).sort(), ["event", "ms", "ok", "tool"]);
    assert.equal(event.event, "mcp_tool_call");
    assert.equal(event.ok, true);
    assert.ok(Number.isFinite(event.ms) && event.ms >= 0);
  }
  originalLog("DomainScope MCP protocol smoke test passed (network-independent mocks).");
} finally {
  globalThis.fetch = originalFetch;
  console.log = originalLog;
}
