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
  assert.equal(ranked[0]?.name, "xyz", `Exact TLD must rank first for query ${query}`);
  assert.deepEqual(ranked.map(item => item.name), ["xyz", "xyzb", "axyz", "abc"]);
}

const endpoint = "https://domainscope-ci.local/api/mcp";
const protocolVersion = "2025-03-26";

// Origin validation: native clients without Origin remain supported, while
// browser requests must be HTTPS and same-origin with the MCP endpoint.
for (const [origin, expectedStatus] of [
  [null, 204],
  ["https://domainscope-ci.local", 204],
  ["https://attacker.example", 403],
  ["http://domainscope-ci.local", 403],
  ["not-a-valid-origin", 403]
]) {
  const headers = origin ? { origin } : {};
  const response = await domainscopeMcp.fetch(new Request(endpoint, {
    method: "OPTIONS",
    headers
  }));
  assert.equal(response.status, expectedStatus, `Unexpected status for Origin ${origin}`);
}

// The same policy must also protect POST requests before JSON-RPC handling.
for (const origin of ["https://attacker.example", "http://domainscope-ci.local", "not-a-valid-origin"]) {
  const response = await domainscopeMcp.fetch(new Request(endpoint, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "initialize", params: {} })
  }));
  assert.equal(response.status, 403, `POST must reject invalid Origin ${origin}`);
}

function decodeRpcBody(body, contentType = "") {
  if (contentType.includes("text/event-stream") || body.startsWith("event:")) {
    const dataLine = body.split(/\r?\n/).find(line => line.startsWith("data:"));
    assert.ok(dataLine, "MCP SSE response must contain a data event.");
    return JSON.parse(dataLine.slice(5).trim());
  }
  return JSON.parse(body);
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

  const text = await response.text();
  assert.ok(
    response.status >= 200 && response.status < 300,
    `MCP ${method} returned HTTP ${response.status}: ${text.slice(0, 600)}`
  );

  if (id === null || response.status === 202 || !text.trim()) {
    return { response, result: null };
  }

  const message = decodeRpcBody(text, response.headers.get("content-type") || "");
  assert.equal(message.jsonrpc, "2.0", "MCP response must use JSON-RPC 2.0.");
  assert.equal(message.id, id, "MCP response ID must match request ID.");
  assert.ok(!message.error, `MCP ${method} returned an RPC error: ${JSON.stringify(message.error)}`);
  return { response, result: message.result };
}

const initialized = await rpc("initialize", 1, {
  protocolVersion,
  capabilities: {},
  clientInfo: { name: "domainscope-ci", version: "1.0.0" }
}, null, "https://domainscope-ci.local");
assert.ok(initialized.result?.serverInfo, "MCP initialize must return serverInfo.");
assert.ok(initialized.result?.capabilities, "MCP initialize must return capabilities.");

const sessionId = initialized.response.headers.get("mcp-session-id");
await rpc("notifications/initialized", null, {}, sessionId);

const listed = await rpc("tools/list", 2, {}, sessionId);
const tools = listed.result?.tools || [];
const expectedTools = [
  "domainscope_health",
  "doma_search_domains",
  "doma_get_domain_activity",
  "doma_get_wallet_profile",
  "doma_get_wallet_activity",
  "dns_lookup",
  "https_reachability_check",
  "tld_registry_search",
  "domain_intelligence_report",
  "rdap_domain_lookup",
  "tls_certificate_inspect",
  "web3_network_pulse"
];
assert.equal(tools.length, 12, "MCP must expose exactly 12 tools.");
for (const name of expectedTools) {
  const tool = tools.find(item => item.name === name);
  assert.ok(tool, `MCP tool missing: ${name}`);
  assert.ok(tool.title, `MCP title missing: ${name}`);
  assert.equal(tool.annotations?.readOnlyHint, true, `MCP tool must be read-only: ${name}`);
  assert.equal(tool.annotations?.destructiveHint, false);
  assert.equal(tool.annotations?.idempotentHint, true);
  assert.equal(tool.annotations?.openWorldHint, true);
}

const called = await rpc("tools/call", 3, {
  name: "dns_lookup",
  arguments: { domain: "example.com", types: ["A"] }
}, sessionId);
assert.ok(Array.isArray(called.result?.content), "MCP tool call must return content.");
assert.equal(called.result.isError, undefined, "DNS tool call must succeed.");
const payload = JSON.parse(called.result.content[0].text);
assert.equal(payload.ok, true, "DNS tool must return a successful public DNS observation.");
assert.equal(payload.domain, "example.com");
assert.equal(payload.source, "Google Public DNS-over-HTTPS");

const dmarcCalled = await rpc("tools/call", 4, {
  name: "dns_lookup",
  arguments: { domain: "_dmarc.example.com", types: ["TXT"] }
}, sessionId);
assert.ok(Array.isArray(dmarcCalled.result?.content), "DMARC DNS tool call must return content.");
assert.equal(dmarcCalled.result.isError, undefined, "DNS service-label tool call must succeed.");
const dmarcPayload = JSON.parse(dmarcCalled.result.content[0].text);
assert.equal(dmarcPayload.ok, true, "DMARC DNS query must return a successful observation.");
assert.equal(dmarcPayload.domain, "_dmarc.example.com");

const tlsCalled = await rpc("tools/call", 5, {
  name: "tls_certificate_inspect",
  arguments: { domain: "example.com" }
}, sessionId);
assert.ok(Array.isArray(tlsCalled.result?.content), "TLS MCP tool call must return content.");
assert.equal(tlsCalled.result.isError, undefined, "TLS MCP tool call must succeed.");
const tlsPayload = JSON.parse(tlsCalled.result.content[0].text);
assert.equal(tlsPayload.ok, true, "TLS tool must return a successful observation.");
assert.equal(tlsPayload.tlsAvailable, true, "TLS tool must retrieve a certificate.");
assert.equal(tlsPayload.certificate.hostnameMatched, true, "TLS tool must verify the hostname.");
console.log("DomainScope MCP protocol smoke test passed.");
