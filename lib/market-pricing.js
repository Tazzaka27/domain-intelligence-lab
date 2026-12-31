import { MARKET_PROVIDERS } from "./market-providers/index.js";

export const MARKET_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const MARKET_CACHE_KEY = "domainscope:market:pricing:v1";
const REDIS_TIMEOUT_MS = 1500;
let cachedCatalog = null;
let cacheUntil = 0;
let pending = null;

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function redisCommand(command, config) {
  const response = await fetch(config.url, {
    method: "POST",
    headers: { Authorization: "Bearer " + config.token, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(REDIS_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error("Shared market cache is unavailable.");
  const payload = await response.json();
  if (payload?.error) throw new Error("Shared market cache returned an error.");
  return payload?.result;
}

function isCatalog(value) {
  return value && value.ok === true && Array.isArray(value.providers) &&
    value.providers.some(provider => provider?.id === "porkbun" && provider.prices && typeof provider.prices === "object") &&
    Array.isArray(value.extensions) && typeof value.checkedAt === "string";
}

async function readSharedCatalog(config) {
  if (!config) return null;
  try {
    const value = await redisCommand(["GET", MARKET_CACHE_KEY], config);
    if (typeof value !== "string") return null;
    const catalog = JSON.parse(value);
    return isCatalog(catalog) ? catalog : null;
  } catch {
    return null;
  }
}

async function writeSharedCatalog(catalog, config) {
  if (!config) return;
  try {
    await redisCommand(["SET", MARKET_CACHE_KEY, JSON.stringify(catalog), "EX", String(MARKET_CACHE_TTL_MS / 1000)], config);
  } catch {
    // The in-memory and Vercel CDN caches remain available if Redis is degraded.
  }
}

export async function loadMarketPricing({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (cachedCatalog && now < cacheUntil) return cachedCatalog;
  if (pending) return pending;

  pending = (async () => {
    const sharedConfig = redisConfig();
    const sharedCatalog = await readSharedCatalog(sharedConfig);
    if (sharedCatalog) {
      const checkedAt = Date.parse(sharedCatalog.checkedAt);
      if (Number.isFinite(checkedAt) && now < checkedAt + MARKET_CACHE_TTL_MS) {
        cachedCatalog = sharedCatalog;
        cacheUntil = checkedAt + MARKET_CACHE_TTL_MS;
        return sharedCatalog;
      }
    }

    const results = await Promise.allSettled(MARKET_PROVIDERS.map(provider =>
      provider.fetchPricing({ fetchImpl, now })
    ));
    const providers = results.filter(result => result.status === "fulfilled").map(result => result.value);
    if (!providers.length) {
      const reason = results.find(result => result.status === "rejected")?.reason;
      throw reason instanceof Error ? reason : new Error("All registrar pricing sources are unavailable.");
    }

    const extensions = [...new Set(providers.flatMap(provider => Object.keys(provider.prices || {})))].sort();
    const catalog = {
      ok: true,
      checkedAt: providers.map(provider => provider.checkedAt).sort().at(-1) || new Date(now).toISOString(),
      cacheTtlSeconds: MARKET_CACHE_TTL_MS / 1000,
      providers,
      extensions,
      unavailableProviders: results.filter(result => result.status === "rejected").length
    };
    cachedCatalog = catalog;
    cacheUntil = now + MARKET_CACHE_TTL_MS;
    await writeSharedCatalog(catalog, sharedConfig);
    return catalog;
  })().finally(() => { pending = null; });

  return pending;
}

export function resetMarketPricingCacheForTests() {
  cachedCatalog = null;
  cacheUntil = 0;
  pending = null;
}
