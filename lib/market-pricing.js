import { MARKET_PROVIDERS } from "./market-providers/index.js";

export const MARKET_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let cachedCatalog = null;
let cacheUntil = 0;
let pending = null;

export async function loadMarketPricing({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (cachedCatalog && now < cacheUntil) return cachedCatalog;
  if (pending) return pending;

  pending = (async () => {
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
    return catalog;
  })().finally(() => { pending = null; });

  return pending;
}
