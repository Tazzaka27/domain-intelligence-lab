import assert from "node:assert/strict";
import leaderboardHandler from "../api/doma-leaderboard.js";

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.DOMA_API_KEY;
process.env.DOMA_API_KEY = "test-only-key";

function makeResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

async function call(ip) {
  const res = makeRes();
  await leaderboardHandler({
    method: "GET",
    query: { walletAddress: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3" },
    headers: { "x-forwarded-for": ip }
  }, res);
  return res;
}

try {
  const scalar = name => ({
    name,
    type: { kind: "SCALAR", name: "String" }
  });
  const upstreamLeaderboard = {
    walletAddress: "eip155:97477:0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
    rank: 42,
    points: 1200,
    seasonNumber: 2
  };
  let leaderboardRequest = null;

  globalThis.fetch = async (_url, init) => {
    const request = JSON.parse(init.body);
    if (request.query.includes("__type")) {
      return makeResponse({
        data: {
          leaderboard: {
            fields: [scalar("walletAddress"), scalar("rank"), scalar("points"), scalar("seasonNumber")]
          }
        }
      });
    }
    leaderboardRequest = request;
    return makeResponse({ data: { leaderboard: upstreamLeaderboard } });
  };

  const response = await call("198.51.100.71");
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["Cache-Control"], "private, no-store");
  assert.equal(response.body.seasonNumber, 2,
    "The API response must expose the active season returned by Doma.");
  assert.deepEqual(response.body.data, upstreamLeaderboard);
  assert.match(leaderboardRequest.query, /scope:\s*SEASON/);
  assert.doesNotMatch(leaderboardRequest.query, /seasonNumber\s*:/,
    "The query must not pin the request to a hardcoded season.");
  assert.equal(leaderboardRequest.variables.walletAddress,
    "eip155:97477:0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3");

  globalThis.fetch = async (_url, init) => {
    const request = JSON.parse(init.body);
    if (request.query.includes("__type")) {
      return makeResponse({
        data: {
          leaderboard: {
            fields: [scalar("walletAddress"), scalar("rank"), scalar("seasonNumber")]
          }
        }
      });
    }
    return makeResponse({ errors: [{ message: "upstream failure" }] });
  };
  const failed = await call("198.51.100.72");
  assert.equal(failed.statusCode, 502);
  assert.equal(failed.headers["Cache-Control"], "private, no-store",
    "Upstream errors must not be cached.");

  console.log("Doma current-season leaderboard tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.DOMA_API_KEY;
  else process.env.DOMA_API_KEY = originalApiKey;
}
