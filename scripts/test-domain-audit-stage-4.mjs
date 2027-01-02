import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [app, tlds, notFound] = await Promise.all([
  read("assets/app.js"),
  read("assets/tlds.js"),
  read("404.html")
]);

assert.match(app, /inconclusiveTypes/);
assert.match(app, /Could not be determined/);
assert.match(app, /NOERROR \/ NODATA/);
assert.match(app, /record\.resolution\?\.state === 'inconclusive'/,
  "Domain Report must distinguish resolver failures from conclusive no-answer results.");
assert.match(tlds, /const exactA = Boolean\(term\) && a\.name\.toLowerCase\(\) === term/);
assert.match(tlds, /if \(exactA !== exactB\) return exactA \? -1 : 1/);
assert.match(tlds, /item\.name\.toLowerCase\(\)\.includes\(term\)/,
  "TLD exact matches must rank first without dropping other relevant matches.");
assert.match(notFound, /HTTP 404/);
assert.match(notFound, /class="site-header"/);
assert.match(notFound, /href="\/market\.html"/);
assert.match(notFound, /href="\/tlds\.html"/);
assert.match(notFound, /href="\/doma\.html"/);

console.log("DomainScope Stage 4 DNS, exact TLD search and branded 404 checks passed.");