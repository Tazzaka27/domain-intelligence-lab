import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import domainscopeMcp from "../api/mcp.ts";

const endpoint = "https://domainscope-ci.local/api/mcp";
const protocolVersion = "2025-03-26";

async function rpc(method, id, params = {}, sessionId = null) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream"
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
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
  assert.ok(response.ok, "MCP " + method + " returned HTTP " + response.status + ": " + body.slice(0, 300));
  if (id === null) return { response, result: null };
  const payload = body.startsWith("event:") || body.startsWith("data:")
    ? JSON.parse(body.split(/\r?\n/).find(line => line.startsWith("data:")).slice(5).trim())
    : JSON.parse(body);
  assert.ok(!payload.error, JSON.stringify(payload.error));
  return { response, result: payload.result };
}

const initialized = await rpc("initialize", 1, {
  protocolVersion,
  capabilities: {},
  clientInfo: { name: "domainscope-contract-test", version: "1.0.0" }
});
assert.equal(initialized.result?.serverInfo?.name, "DomainScope", "MCP initialize must identify DomainScope");
assert.equal(initialized.result?.serverInfo?.version, "1.3.1", "MCP initialize must report the released DomainScope version");
const sessionId = initialized.response.headers.get("mcp-session-id");
await rpc("notifications/initialized", null, {}, sessionId);
const listed = await rpc("tools/list", 2, {}, sessionId);
const current = (listed.result?.tools || [])
  .map(({ name, title, annotations, inputSchema, outputSchema }) => ({ name, title, annotations, inputSchema, outputSchema }))
  .sort((a, b) => a.name.localeCompare(b.name));

const health = await rpc("tools/call", 3, { name: "domainscope_health", arguments: {} }, sessionId);
const healthResult = health.result;
assert.ok(healthResult?.structuredContent?.data && typeof healthResult.structuredContent.data === "object",
  "MCP tool calls must include machine-readable structuredContent.data");
assert.deepEqual(JSON.parse(healthResult.content[0].text), healthResult.structuredContent.data,
  "Structured output must preserve the existing JSON text result for legacy clients");

const fixturePath = new URL("./fixtures/mcp-tools.json", import.meta.url);
if (process.argv.includes("--write-fixture")) {
  await writeFile(fixturePath, JSON.stringify(current, null, 2) + "\n");
  console.log("Wrote MCP contract fixture (" + current.length + " tools).");
} else {
  const expected = JSON.parse(await readFile(fixturePath, "utf8"));
  assert.equal(expected.length, 12, "Fixture must describe exactly 12 tools.");
  assert.equal(current.length, 12, "MCP must expose exactly 12 tools.");
  assert.deepEqual(current, expected, "Public MCP tool contract changed.");
  console.log("DomainScope MCP tool contract test passed (12 tools).");
}
