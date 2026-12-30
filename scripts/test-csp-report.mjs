import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import handler from "../api/csp-report.js";

function response() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; }
  };
}

const valid = response();
await handler({
  method: "POST", headers: { "content-length": "120" },
  body: { "csp-report": {
    "violated-directive": "script-src-elem",
    "blocked-uri": "https://blocked.example/path?secret=not-logged",
    "document-uri": "https://www.domainscopelab.xyz/market.html?private=not-logged"
  } }, socket: { remoteAddress: "203.0.113.21" }
}, valid);
assert.equal(valid.statusCode, 204);
assert.equal(valid.headers["cache-control"], "no-store");

const method = response();
await handler({ method: "GET", headers: {}, socket: { remoteAddress: "203.0.113.22" } }, method);
assert.equal(method.statusCode, 405);
assert.equal(method.headers.allow, "POST");

const invalid = response();
await handler({ method: "POST", headers: {}, body: "not-json", socket: { remoteAddress: "203.0.113.23" } }, invalid);
assert.equal(invalid.statusCode, 400);

const oversized = response();
await handler({ method: "POST", headers: { "content-length": "17000" }, body: {}, socket: { remoteAddress: "203.0.113.24" } }, oversized);
assert.equal(oversized.statusCode, 413);

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const headers = config.headers.find(item => item.source === "/(.*)").headers;
const policy = headers.find(item => item.key === "Content-Security-Policy-Report-Only")?.value || "";
assert.match(policy, /default-src 'self'/);
assert.match(policy, /object-src 'none'/);
assert.match(policy, /frame-ancestors 'none'/);
assert.match(policy, /report-uri \/api\/csp-report/);
console.log("CSP report-only policy and bounded report collector tests passed.");
