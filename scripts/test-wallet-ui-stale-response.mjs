import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [names, balance, walletCss] = await Promise.all([
  read("assets/wallet-names-ui.js"),
  read("assets/wallet-balance-ui.js"),
  read("assets/wallet-explorer.css")
]);

// Structural regression checks for stale input and selected-chain isolation.
assert.match(names, /const isCurrent = \(address, chain\) => addressInput\.value\.trim\(\) === address && chainSelect\.value === chain/,
  "Name results must be tied to both the current wallet address and selected chain.");
assert.ok((names.match(/isCurrent\(address, chain\)/g) || []).length >= 5,
  "Initial results, pagination and error paths must reject stale address/network responses.");
assert.match(names, /name\.endsWith\("\.base\.eth"\)/,
  "Base lookups must include only Basenames records.");
assert.match(names, /name\.endsWith\("\.eth"\) && !name\.endsWith\("\.base\.eth"\)/,
  "Ethereum lookups must exclude Base Basenames records.");
assert.match(names, /chain === "base" \? "goldsky" : provider/,
  "Base lookups must not silently fall back to the Ethereum-only Bigname provider.");
assert.match(names, /chainSelect\.addEventListener\("change"/,
  "Changing networks must clear prior chain-specific domain results.");
assert.match(balance, /addressInput\.value\.trim\(\) !== address \|\| chainSelect\.value !== chain/,
  "Balance lookup must reject responses after either the address or network changes.");
assert.match(walletCss, /\.wallet-name-card dd[\s\S]*?overflow-wrap: anywhere/,
  "Long domain identifiers and metadata must wrap inside their cards.");
assert.match(walletCss, /\.wallet-names-asof[\s\S]*?white-space: normal/,
  "Indexer snapshot metadata must wrap rather than overflow.");

console.log("Wallet Explorer stale-response, chain-scope and overflow checks passed.");
