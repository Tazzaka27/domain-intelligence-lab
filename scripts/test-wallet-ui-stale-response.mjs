import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [names, balance] = await Promise.all([
  read("assets/wallet-names-ui.js"),
  read("assets/wallet-balance-ui.js")
]);

// Structural regression checks: every asynchronous wallet view must verify that
// the user is still looking at the same input before rendering a response.
assert.match(names, /addressInput\.value\.trim\(\) !== address/, "Name lookup must reject responses for an address that is no longer selected.");
assert.ok((names.match(/addressInput\.value\.trim\(\) !== address/g) || []).length >= 5,
  "Initial results, pagination and failure paths must all guard against stale addresses.");
assert.match(names, /wallet address changed while results were loading/i,
  "A discarded lookup must explain why no results were rendered.");
assert.match(balance, /addressInput\.value\.trim\(\) !== address \|\| chainSelect\.value !== chain/,
  "Balance lookup must reject responses after either the address or network changes.");
assert.match(balance, /wallet address or network changed while the request was running/i,
  "A discarded balance response must explain that the inputs changed.");

console.log("Wallet Explorer stale-response guard checks passed.");
