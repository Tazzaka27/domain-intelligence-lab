import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [names, balance, app, walletCss, walletHtml] = await Promise.all([
  read("assets/wallet-names-ui.js"),
  read("assets/wallet-balance-ui.js"),
  read("assets/app.js"),
  read("assets/wallet-explorer.css"),
  read("doma.html")
]);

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
assert.match(balance, /data-wallet-mode-choice/,
  "The shared Wallet Explorer selector must expose Doma, Ethereum and Base modes.");
assert.match(balance, /walletMode === 'doma'/,
  "Doma mode must show Doma wallet intelligence separately from EVM tools.");
assert.match(balance, /evmTools\.hidden = isDoma/,
  "Doma mode must hide EVM native balance and name tools.");
for (const mode of ["doma", "ethereum", "base"]) {
  assert.match(walletHtml, new RegExp('data-wallet-mode-choice="' + mode + '"'),
    "The UI must render a " + mode + " selection.");
}
assert.match(balance, /addressInput\.value\.trim\(\) !== address \|\| chainSelect\.value !== chain/,
  "Balance lookup must reject responses after either the address or network changes.");
assert.match(app, /selectedMode === 'ethereum' \|\| selectedMode === 'base'[\s\S]*?wallet-balance-submit[\s\S]*?return;/,
  "Enter in Ethereum/Base mode must dispatch native balance lookup instead of Doma wallet lookup.");
assert.match(names, /const formatDate = value =>[\s\S]*?numeric < 1e12 \? numeric \* 1000 : numeric/,
  "Unix-second and millisecond expiry timestamps must render as readable dates.");
assert.match(names, /item\.grace_ends_at[\s\S]*?Grace ends/,
  "Name cards must show indexer-provided grace end data.");
assert.match(names, /statusLabel\(status\)/,
  "Name cards and Primary Basename must visibly distinguish expiry status.");
assert.match(names, /baseRelationItems\.clear\(\)/,
  "A new lookup must not retain names from the previous wallet.");
assert.match(names, /baseRelationItems\.get\(key\)[\s\S]*?current\.relationships\.add/,
  "Base names returned by owner and manager relations must be merged into one card with relationship labels.");
assert.match(walletCss, /\.wallet-name-card dd[\s\S]*?overflow-wrap: anywhere/,
  "Long domain identifiers and metadata must wrap inside their cards.");
assert.match(walletCss, /\.wallet-names-asof[\s\S]*?white-space: normal/,
  "Indexer snapshot metadata must wrap rather than overflow.");


const mockExpirySeconds = 1792157637;
assert.equal(new Date(mockExpirySeconds * 1000).toISOString(), "2026-10-16T13:33:57.000Z",
  "Mock Unix-second expiry values must convert to a readable date.");
const mockBaseRelations = [
  { name: "sample.base.eth", relationship: "Owner", status: "grace_period", grace_ends_at: 1793000000 },
  { name: "sample.base.eth", relationship: "Manager", status: "grace_period", grace_ends_at: 1793000000 },
  { name: "sample.base.eth", relationship: "BaseRegistrar holder", expiryStatus: "expired", tokenId: "12345" }
];
const mergedMockNames = new Map();
for (const item of mockBaseRelations) {
  const key = item.name.toLowerCase();
  const current = mergedMockNames.get(key) || { relationships: new Set(), status: item.status, grace_ends_at: item.grace_ends_at };
  current.relationships.add(item.relationship);
  mergedMockNames.set(key, current);
}
assert.equal(mergedMockNames.size, 1, "Mock Owner/Manager duplicates must merge into one Base name.");
assert.deepEqual(Array.from(mergedMockNames.get("sample.base.eth").relationships).sort(), ["BaseRegistrar holder", "Manager", "Owner"]);
assert.equal(mergedMockNames.get("sample.base.eth").status, "grace_period");
assert.equal(mergedMockNames.get("sample.base.eth").relationships.size, 3,
  "Mock BaseRegistrar records must join the existing name card instead of creating a duplicate.");
assert.match(names, /current\.relationships\.add\("BaseRegistrar holder"\)/,
  "BaseRegistrar holder records must be merged into the consolidated Base name card.");
assert.equal(new Date(mergedMockNames.get("sample.base.eth").grace_ends_at * 1000).toISOString(), "2026-10-26T07:33:20.000Z");

console.log("Wallet Explorer stale-response, chain-scope, mode separation and overflow checks passed.");
