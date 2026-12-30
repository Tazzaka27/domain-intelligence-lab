import assert from "node:assert/strict";
import handler from "../api/doma-names.js";

const originalFetch = globalThis.fetch;
const originalKey = process.env.DOMA_API_KEY;
process.env.DOMA_API_KEY = "test-key";

function responseFor(page) {
  return {
    ok: true,
    status: 200,
    async json() { return { data: { names: page } }; }
  };
}

function makePage(items, skip, totalPages = 3) {
  return {
    items,
    totalCount: 30,
    pageSize: 10,
    currentPage: Math.floor(skip / 10) + 1,
    totalPages,
    hasPreviousPage: skip > 0,
    hasNextPage: skip < (totalPages - 1) * 10
  };
}

async function call(query, ip) {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  await handler({
    method: "GET",
    query,
    headers: { "x-forwarded-for": ip },
    socket: { remoteAddress: ip }
  }, res);
  return res;
}

try {
  let requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    if (variables.skip === 0) {
      return responseFor(makePage(Array.from({ length: 10 }, (_, i) => ({ name: `mydoma${i}.eth` })), 0));
    }
    return responseFor(makePage([{ name: "doma.xyz" }, ...Array.from({ length: 9 }, (_, i) => ({ name: `doma-related-${i}.eth` }))], variables.skip));
  };

  const found = await call({ name: "doma.xyz", take: "10", skip: "0" }, "198.51.100.31");
  assert.equal(found.statusCode, 200);
  assert.equal(found.body.items[0].name, "doma.xyz");
  assert.equal(found.body.items[0].matchType, "exact");
  assert.equal(found.body.exactMatchInPage, true);
  assert.equal(found.body.exactMatchSearch.found, true);
  assert.equal(found.body.exactMatchSearch.pagesScanned, 3);
  assert.equal(requests, 3);

  requests = 0;
  let aliasName = null;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    aliasName = variables.name;
    return responseFor(makePage([{ name: "doma.xyz" }], 0, 1));
  };
  const alias = await call({ q: "doma.xyz", take: "10", skip: "0" }, "198.51.100.36");
  assert.equal(alias.statusCode, 200);
  assert.equal(aliasName, "doma.xyz");
  assert.equal(alias.body.items[0].name, "doma.xyz");
  assert.equal(alias.body.exactMatchSearch.found, true);
  assert.equal(requests, 1);

  const conflict = await call({ name: "alpha.eth", q: "beta.eth" }, "198.51.100.37");
  assert.equal(conflict.statusCode, 400);
  assert.match(conflict.body.error, /either name or q/i);

  const invalidAlias = await call({ q: ["alpha.eth", "beta.eth"] }, "198.51.100.38");
  assert.equal(invalidAlias.statusCode, 400);
  assert.match(invalidAlias.body.error, /single text value/i);

  requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    return responseFor(makePage(Array.from({ length: 10 }, (_, i) => ({ name: `related-${variables.skip}-${i}.eth` })), variables.skip, 20));
  };
  const missing = await call({ name: "doma.xyz", take: "10", skip: "0" }, "198.51.100.32");
  assert.equal(missing.statusCode, 200);
  assert.equal(missing.body.exactMatchSearch.found, false);
  assert.equal(missing.body.exactMatchSearch.pagesScanned, 5);
  assert.match(missing.body.exactMatchSearch.note, /not proof/i);
  assert.equal(requests, 5);


  requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    return responseFor(makePage([{ name: "doma.xyz" }], variables.skip));
  };
  const offset = await call({ name: "doma.xyz", take: "10", skip: "10" }, "198.51.100.33");
  assert.equal(offset.statusCode, 200);
  assert.equal(offset.body.exactMatchSearch.searched, false);
  assert.equal(offset.body.exactMatchSearch.status, "skipped_offset");
  assert.equal(offset.body.exactMatchSearch.pagesScanned, 0);
  assert.equal(requests, 1);

  requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    if (variables.skip === 0) {
      return responseFor(makePage(Array.from({ length: 10 }, (_, i) => ({ name: "related-" + i + ".eth" })), 0, 20));
    }
    if (variables.skip === 10) throw new Error("temporary page failure");
    return responseFor(makePage([{ name: "other.eth" }], variables.skip, 20));
  };
  const partial = await call({ name: "doma.xyz", take: "10", skip: "0" }, "198.51.100.34");
  assert.equal(partial.statusCode, 200);
  assert.equal(partial.body.exactMatchSearch.status, "partial");
  assert.equal(partial.body.exactMatchSearch.complete, false);
  assert.deepEqual(partial.body.exactMatchSearch.failedOffsets, [10]);
  assert.equal(partial.body.items.length, 10);
  assert.equal(requests, 5);


  requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests += 1;
    const { variables } = JSON.parse(options.body);
    if (variables.skip === 0) {
      return responseFor(makePage(Array.from({ length: 10 }, (_, i) => ({ name: "retained-" + i + ".eth" })), 0, 20));
    }
    throw new Error("all extra pages unavailable");
  };
  const allExtraFailed = await call({ name: "doma.xyz", take: "10", skip: "0" }, "198.51.100.35");
  assert.equal(allExtraFailed.statusCode, 200);
  assert.equal(allExtraFailed.body.items.length, 10);
  assert.equal(allExtraFailed.body.exactMatchSearch.status, "partial");
  assert.equal(allExtraFailed.body.exactMatchSearch.failedOffsets.length, 4);
  assert.equal(allExtraFailed.body.exactMatchSearch.pagesScanned, 1);
  assert.equal(requests, 5);

  console.log("Doma exact-name bounded search and promotion tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.DOMA_API_KEY;
  else process.env.DOMA_API_KEY = originalKey;
}
