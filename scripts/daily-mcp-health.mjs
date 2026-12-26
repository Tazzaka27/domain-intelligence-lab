import assert from "node:assert/strict";

const endpoint = "https://www.domainscopelab.xyz/api/mcp";
const expectedTools = [
  "domainscope_health",
  "doma_search_domains",
  "doma_get_domain_activity",
  "doma_get_wallet_profile",
  "doma_get_wallet_activity",
  "dns_lookup",
  "https_reachability_check",
  "tld_registry_search"
];

function parseRpcResponse(text, contentType) {
  if (contentType.includes("text/event-stream")) {
    const dataLines = text.split(/\r?\n/).filter(line => line.startsWith("data:"));
    for (const line of dataLines.reverse()) {
      const value = line.slice(5).trim();
      if (!value || value === "[DONE]") continue;
      try { return JSON.parse(value); } catch {}
    }
    throw new Error("MCP response did not contain a JSON data event.");
  }
  return JSON.parse(text);
}

async function rpc(method, id, params, sessionId) {
  const headers = {
    "content-type": "application/json",
    "accept": "application/json, text/event-stream"
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params })
  });
  const body = await response.text();
  assert.ok(response.ok, `${method} failed: HTTP ${response.status} ${body.slice(0, 500)}`);
  return {
    data: parseRpcResponse(body, response.headers.get("content-type") || ""),
    sessionId: response.headers.get("mcp-session-id") || sessionId
  };
}

const init = await rpc("initialize", 1, {
  protocolVersion: "2025-03-26",
  capabilities: {},
  clientInfo: { name: "domainscope-daily-healthcheck", version: "1.0.0" }
});
assert.ok(init.data.result?.protocolVersion, "MCP initialize did not negotiate a protocol version.");
assert.ok(init.data.result?.serverInfo?.name, "MCP initialize did not identify the server.");

const notificationHeaders = {
  "content-type": "application/json",
  "accept": "application/json, text/event-stream"
};
if (init.sessionId) notificationHeaders["mcp-session-id"] = init.sessionId;
const initialized = await fetch(endpoint, {
  method: "POST",
  headers: notificationHeaders,
  body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })
});
assert.ok([200, 202, 204].includes(initialized.status),
  `notifications/initialized failed: HTTP ${initialized.status}`);

const listed = await rpc("tools/list", 2, {}, init.sessionId);
const actualTools = listed.data.result?.tools?.map(tool => tool.name) || [];
for (const name of expectedTools) {
  assert.ok(actualTools.includes(name), `Missing MCP tool: ${name}`);
}

const discoveryUrls = [
  "https://www.domainscopelab.xyz/llms.txt",
  "https://www.domainscopelab.xyz/agents.md",
  "https://www.domainscopelab.xyz/MCP.md",
  "https://www.domainscopelab.xyz/docs.html",
  "https://www.domainscopelab.xyz/robots.txt",
  "https://www.domainscopelab.xyz/sitemap.xml"
];
for (const url of discoveryUrls) {
  const response = await fetch(url, { redirect: "follow" });
  assert.ok(response.ok, `Discovery resource unavailable: ${url} (HTTP ${response.status})`);
}
const registryUrl = "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.Tazzaka27%2Fdomainscope";
const registryResponse = await fetch(registryUrl);
assert.ok(registryResponse.ok, `Official MCP Registry lookup failed: HTTP ${registryResponse.status}`);
const registryBody = await registryResponse.text();
assert.ok(registryBody.includes("io.github.Tazzaka27/domainscope"),
  "DomainScope was not found in the Official MCP Registry response.");

console.log("DomainScope daily discovery health check passed.");
console.log(`MCP server: ${init.data.result.serverInfo.name}`);
console.log(`Negotiated protocol: ${init.data.result.protocolVersion}`);
console.log(`Tools verified: ${actualTools.length}/${expectedTools.length}`);
console.log(`Discovery resources verified: ${discoveryUrls.length}/${discoveryUrls.length}`);
console.log("Official MCP Registry: listing found.");
