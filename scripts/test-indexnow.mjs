import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [home, packageJson, keyFile, submitter] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../package.json", import.meta.url), "utf8"),
  readFile(new URL("../7bbde20ebfe2a8f1387abd0880dd7440.txt", import.meta.url), "utf8"),
  readFile(new URL("./submit-indexnow.mjs", import.meta.url), "utf8")
]);

const key = keyFile.trim();
assert.match(key, /^[A-Za-z0-9-]{8,128}$/);
assert.match(home, /href=["']\/domain-research-guide\.html["']/);
assert.match(home, /Domain research guide/i);
assert.match(packageJson, /"indexnow:submit": "node scripts\/submit-indexnow\.mjs"/);
assert.match(submitter, /https:\/\/api\.indexnow\.org\/indexnow/);
assert.match(submitter, /www\.domainscopelab\.xyz/);
assert.match(submitter, /keyLocation/);
assert.match(submitter, /startsWith\("\/api\/"\)/);
assert.match(submitter, /No URLs are submitted by default/);

console.log("IndexNow key, safe URL validation, submit command and homepage guide link passed.");
