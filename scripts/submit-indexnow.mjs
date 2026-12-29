import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HOST = "www.domainscopelab.xyz";
const MAX_URLS = 10_000;

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function sitemapUrls(xml) {
  const urls = [...xml.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)]
    .map((match) => decodeXml(match[1].trim()));
  if (!urls.length) throw new Error("sitemap.xml contains no <loc> URLs.");
  if (urls.length > MAX_URLS) throw new Error(`sitemap.xml exceeds IndexNow's ${MAX_URLS.toLocaleString()} URL limit.`);
  return urls;
}

const key = process.env.INDEXNOW_KEY || "";
if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) {
  fail("Set INDEXNOW_KEY to the 8-128 character key stored in the matching root-level .txt file.");
} else {
  const keyFile = resolve(ROOT, `${key}.txt`);
  let hostedKey = "";
  try {
    hostedKey = (await readFile(keyFile, "utf8")).trim();
  } catch {
    fail(`IndexNow key file is missing: ${key}.txt`);
  }

  if (hostedKey && hostedKey !== key) {
    fail("IndexNow key file contents do not match INDEXNOW_KEY.");
  }

  const args = process.argv.slice(2);
  let rawUrls = [];
  if (args.length === 1 && args[0] === "--sitemap") {
    try {
      rawUrls = sitemapUrls(await readFile(resolve(ROOT, "sitemap.xml"), "utf8"));
    } catch (error) {
      fail(`Unable to read sitemap URLs: ${error.message}`);
    }
  } else if (args.length && !args.includes("--sitemap")) {
    rawUrls = args;
  } else {
    fail("Choose --sitemap for the initial sitemap submission, or pass only the exact changed URLs. Nothing is submitted by default.");
  }

  const urls = [];
  for (const raw of rawUrls) {
    let parsed;
    try {
      parsed = new URL(raw);
    } catch {
      fail(`Invalid URL: ${raw}`);
      continue;
    }
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== HOST ||
      parsed.username ||
      parsed.password ||
      parsed.hash ||
      parsed.pathname.startsWith("/api/")
    ) {
      fail(`URL is outside the allowed canonical public-page scope: ${raw}`);
      continue;
    }
    urls.push(parsed.href);
  }

  const uniqueUrls = [...new Set(urls)];
  if (uniqueUrls.length > MAX_URLS) {
    fail(`Submission exceeds IndexNow's ${MAX_URLS.toLocaleString()} URL limit.`);
  }

  if (process.exitCode !== 1 && uniqueUrls.length) {
    const payload = {
      host: HOST,
      key,
      keyLocation: `https://${HOST}/${key}.txt`,
      urlList: uniqueUrls
    };
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const responseText = await response.text();
    if (response.status !== 200 && response.status !== 202) {
      fail(`IndexNow submission failed (HTTP ${response.status}): ${responseText.slice(0, 500)}`);
    } else {
      console.log(`IndexNow accepted ${uniqueUrls.length} URL(s) for ${HOST} (HTTP ${response.status}).`);
      console.log("The shared IndexNow endpoint distributes notifications to participating engines, including Bing and Yandex.");
      console.log("Acceptance is not a guarantee of crawling or indexing.");
    }
  }
}
