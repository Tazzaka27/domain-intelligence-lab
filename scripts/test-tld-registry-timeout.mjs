import assert from "node:assert/strict";
import { fetchIanaTldRegistry } from "../api/tld-registry.js";

const valid = await fetchIanaTldRegistry({
  fetchImpl: async (_url, options) => {
    assert.equal(options.headers.Accept, "application/json");
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(JSON.stringify({ meta: { generated: "2026-12-27" }, domains: [{ name: "com" }] }), { status: 200 });
  }
});
assert.equal(valid.ok, true);
assert.equal(valid.source.domains[0].name, "com");

const malformed = await fetchIanaTldRegistry({
  fetchImpl: async () => new Response(JSON.stringify({ domains: "not-an-array" }), { status: 200 })
});
assert.equal(malformed.ok, false);
assert.equal(malformed.status, 502);

const unavailable = await fetchIanaTldRegistry({
  fetchImpl: async () => new Response("unavailable", { status: 503 })
});
assert.equal(unavailable.ok, false);
assert.equal(unavailable.status, 503);

await assert.rejects(
  fetchIanaTldRegistry({
    timeoutMs: 5,
    fetchImpl: (_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    })
  }),
  error => error?.name === "AbortError"
);

console.log("DomainScope IANA registry timeout tests passed.");
