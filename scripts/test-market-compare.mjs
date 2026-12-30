import assert from "node:assert/strict";
import { compareDomainAcrossRegistrars } from "../lib/market-compare.js";

const env = {
  PORKBUN_API_KEY: "pk_test",
  PORKBUN_SECRET_API_KEY: "sk_test",
  GODADDY_PAT: "gd_test",
  DYNADOT_API_KEY: "dd_test"
};
const calls = [];
const fetchImpl = async (url, options) => {
  calls.push({ url: String(url), options });
  if (String(url).includes("porkbun.com")) {
    return { ok: true, json: async () => ({ status: "SUCCESS", response: {
      avail: "yes", price: "10.25", premium: false,
      additional: { renewal: { price: "14.25" }, transfer: { price: "9.25" } }
    } }) };
  }
  if (String(url).includes("api.godaddy.com")) {
    return { ok: true, json: async () => ({ available: true, definitive: true, prices: [
      { period: 1, price: { currencyCode: "USD", value: 999 }, renewalPrice: { currencyCode: "USD", value: 1299 } }
    ] }) };
  }
  return { ok: true, json: async () => ({ data: {
    domain_name: "sample.com", available: true, premium: "no",
    price_list: [{ currency: "USD", registration_price: "10.50", renewal_price: "13.50", transfer_price: "8.50" }]
  } }) };
};

const result = await compareDomainAcrossRegistrars("sample.com", { fetchImpl, env, now: 1000, forceRefresh: true });
assert.equal(result.configuredProviders, 3);
assert.equal(result.providers.length, 3);
assert.equal(result.providers[0].availability, "available");
assert.equal(result.providers[0].pricing.registration, 10.25);
assert.equal(result.providers[0].pricing.renewal, 14.25);
assert.equal(result.providers[1].pricing.registration, 9.99);
assert.equal(result.providers[1].pricing.renewal, 12.99);
assert.equal(result.providers[2].pricing.transfer, 8.5);
assert.equal(calls.length, 3);
assert.ok(calls.some(call => call.options.body?.includes("secretapikey")));
assert.ok(calls.some(call => call.options.headers.Authorization === "Bearer gd_test"));
assert.ok(calls.some(call => call.options.headers.Authorization === "Bearer dd_test"));

const unconfigured = await compareDomainAcrossRegistrars("no-creds.xyz", {
  fetchImpl,
  env: {},
  now: 2000,
  forceRefresh: true
});
assert.equal(unconfigured.configuredProviders, 0);
assert.ok(unconfigured.providers.every(item => item.status === "not_configured"));
assert.equal(unconfigured.providers[0].pricing, undefined);
await assert.rejects(compareDomainAcrossRegistrars("not a domain", { env: {} }), /valid fully qualified/i);
console.log("Multi-registrar domain comparison, price normalization, auth, no-credential states and validation tests passed.");
