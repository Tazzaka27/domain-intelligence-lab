const DOMAIN_PATTERN = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i;
const CACHE_TTL_MS = 60_000;
const cache = new Map();

function money(value, divisor = 1) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Number((number / divisor).toFixed(2)) : null;
}
function result(id, name, status, extra = {}) {
  return { id, name, status, currency: "USD", checkedAt: new Date().toISOString(), ...extra };
}
async function requestJson(fetchImpl, url, options = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error("Provider returned HTTP " + response.status);
      error.status = response.status;
      throw error;
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}
function classify(error) {
  if (error?.name === "AbortError") return "timeout";
  if (error?.status === 401 || error?.status === 403) return "authentication_error";
  if (error?.status === 429) return "rate_limited";
  if (error?.status >= 500) return "upstream_error";
  return "request_error";
}

async function porkbun(domain, fetchImpl, env) {
  const key = env.PORKBUN_API_KEY;
  const secret = env.PORKBUN_SECRET_API_KEY || env.PORKBUN_SECRET_KEY;
  if (!key || !secret) return result("porkbun", "Porkbun", "not_configured", { setup: "PORKBUN_API_KEY + PORKBUN_SECRET_API_KEY" });
  try {
    const payload = await requestJson(fetchImpl, "https://api.porkbun.com/api/json/v3/domain/checkDomain/" + encodeURIComponent(domain), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ apikey: key, secretapikey: secret })
    });
    if (payload?.status !== "SUCCESS" || !payload.response) throw new Error("Invalid Porkbun response");
    const data = payload.response;
    const renewal = data.additional?.renewal?.price ?? data.renewalPrice ?? data.renewal;
    const transfer = data.additional?.transfer?.price ?? data.transferPrice ?? data.transfer;
    return result("porkbun", "Porkbun", "available", {
      availability: data.avail === "yes" ? "available" : data.avail === "no" ? "taken" : "unknown",
      premium: data.premium === true || data.premium === "yes",
      pricing: { registration: money(data.price), renewal: money(renewal), transfer: money(transfer) },
      sourceUrl: "https://porkbun.com/api/json/v3/documentation",
      searchUrl: "https://porkbun.com/products/domains?search=" + encodeURIComponent(domain)
    });
  } catch (error) {
    return result("porkbun", "Porkbun", classify(error), { errorCode: error?.status ? "HTTP_" + error.status : error?.name === "AbortError" ? "TIMEOUT" : "PROVIDER_ERROR" });
  }
}

async function godaddy(domain, fetchImpl, env) {
  const token = env.GODADDY_PAT;
  if (!token) return result("godaddy", "GoDaddy", "not_configured", { setup: "GODADDY_PAT (domains.domain:read scope)" });
  try {
    const url = new URL("https://api.godaddy.com/v3/domains/check-availability");
    url.searchParams.set("domain", domain);
    url.searchParams.set("optimizeFor", "ACCURACY");
    const payload = await requestJson(fetchImpl, url.toString(), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" }
    });
    const price = Array.isArray(payload.prices) ? payload.prices.find(item => item.period === 1) || payload.prices[0] : null;
    return result("godaddy", "GoDaddy", "available", {
      availability: payload.available === true ? "available" : payload.available === false ? "taken" : "unknown",
      definitive: payload.definitive === true,
      premium: payload.inventory === "PREMIUM" || Boolean(price?.fees?.length),
      pricing: {
        registration: money(price?.firstTermPrice?.value ?? price?.price?.value, 100),
        renewal: money(price?.renewalPrice?.value, 100),
        transfer: null
      },
      sourceUrl: "https://developer.godaddy.com/en/docs/api-users/domains/search",
      searchUrl: "https://www.godaddy.com/domainsearch/find?domainToCheck=" + encodeURIComponent(domain)
    });
  } catch (error) {
    return result("godaddy", "GoDaddy", classify(error), { errorCode: error?.status ? "HTTP_" + error.status : error?.name === "AbortError" ? "TIMEOUT" : "PROVIDER_ERROR" });
  }
}

async function dynadot(domain, fetchImpl, env) {
  const token = env.DYNADOT_API_KEY;
  if (!token) return result("dynadot", "Dynadot", "not_configured", { setup: "DYNADOT_API_KEY" });
  try {
    const url = new URL("https://api.dynadot.com/restful/v2/domains/" + encodeURIComponent(domain) + "/search");
    url.searchParams.set("show_price", "true");
    url.searchParams.set("currency", "usd");
    const payload = await requestJson(fetchImpl, url.toString(), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" }
    });
    const data = payload?.data || payload;
    const prices = Array.isArray(data.price_list) ? data.price_list[0] : data.price_list;
    return result("dynadot", "Dynadot", "available", {
      availability: data.available === true ? "available" : data.available === false ? "taken" : "unknown",
      premium: data.premium === "yes" || data.premium === true,
      pricing: {
        registration: money(prices?.registration_price),
        renewal: money(prices?.renewal_price),
        transfer: money(prices?.transfer_price)
      },
      sourceUrl: "https://www.dynadot.com/domain/api-document",
      searchUrl: "https://www.dynadot.com/domain/search?domain=" + encodeURIComponent(domain)
    });
  } catch (error) {
    return result("dynadot", "Dynadot", classify(error), { errorCode: error?.status ? "HTTP_" + error.status : error?.name === "AbortError" ? "TIMEOUT" : "PROVIDER_ERROR" });
  }
}

export async function compareDomainAcrossRegistrars(domain, { fetchImpl = fetch, env = process.env, now = Date.now(), forceRefresh = false } = {}) {
  const normalized = String(domain || "").trim().toLowerCase();
  if (!DOMAIN_PATTERN.test(normalized)) {
    const error = new Error("Enter a valid fully qualified domain name.");
    error.code = "INVALID_DOMAIN";
    throw error;
  }
  const cached = cache.get(normalized);
  if (!forceRefresh && cached && now < cached.expiresAt) return cached.value;
  const providers = await Promise.all([
    porkbun(normalized, fetchImpl, env),
    godaddy(normalized, fetchImpl, env),
    dynadot(normalized, fetchImpl, env)
  ]);
  const resultPayload = {
    ok: true,
    domain: normalized,
    checkedAt: new Date(now).toISOString(),
    providers,
    configuredProviders: providers.filter(item => item.status !== "not_configured").length,
    methodology: "Each provider checks the exact fully qualified name. Availability and prices are provider-specific and indicative; verify again at checkout. Missing credentials are reported as not_configured, not as provider outages."
  };
  cache.set(normalized, { value: resultPayload, expiresAt: now + CACHE_TTL_MS });
  return resultPayload;
}
