import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [names, balance, walletCss, walletHtml, app, styles] = await Promise.all([
  read("assets/wallet-names-ui.js"),
  read("assets/wallet-balance-ui.js"),
  read("assets/wallet-explorer.css"),
  read("doma.html"),
  read("assets/app.js"),
  read("assets/styles.css")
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
assert.match(walletCss, /\.wallet-name-card dd[\s\S]*?overflow-wrap: anywhere/,
  "Long domain identifiers and metadata must wrap inside their cards.");
assert.doesNotMatch(names, /Indexer snapshot|renderIndexerSnapshot|payload\.asOf/,
  "Raw indexer snapshot metadata must not be rendered in wallet name cards.");

assert.match(names, /expiryStatusLabel/,
  "Wallet name cards must show a readable source-reported expiry status.");
assert.match(names, /Past expiry date \(grace\/release state unverified\)/,
  "Past expiry timestamps without registry status must not be presented as confirmed release.");
assert.match(names, /formatExpiry\(expiry\)/,
  "Unix-second, millisecond and ISO expiry values must be formatted for display.");
assert.match(app, /walletActivityPageSize = 10/,
  "Wallet activity must use a bounded page size.");
assert.match(app, /data-wallet-activity-page="next"/,
  "Wallet activity must expose a next-page control.");
assert.match(app, /walletActivityRequestId/,
  "Superseded wallet lookups must not overwrite the latest wallet result.");
assert.match(app, /pagination\?\.totalCount/,
  "Activity pagination must use the source-reported total record count.");
assert.match(styles, /\.wallet-activity-pagination/,
  "Wallet activity pagination controls must have responsive styling.");
console.log("Wallet Explorer stale-response, expiry, snapshot, pagination and responsive checks passed.");
