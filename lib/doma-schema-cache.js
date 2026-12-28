import { getCache } from "@vercel/functions";

const DEFAULT_TTL_SECONDS = 6 * 60 * 60;
const memoryCache = new Map();
let runtimeCache;

function getRuntimeCache() {
  if (runtimeCache !== undefined) return runtimeCache;
  try {
    runtimeCache = getCache({ namespace: "domainscope-doma-schema" });
  } catch {
    runtimeCache = null;
  }
  return runtimeCache;
}

export async function getCachedSchemaValue(key, builder, options = {}) {
  const {
    ttl = DEFAULT_TTL_SECONDS,
    validate = value => value !== undefined && value !== null,
    cache = getRuntimeCache(),
    tags = ["doma-schema"],
    name = key
  } = options;
  const safeTtl = Number.isFinite(ttl) && ttl > 0
    ? Math.floor(ttl)
    : DEFAULT_TTL_SECONDS;
  const now = Date.now();

  const memoryEntry = memoryCache.get(key);
  if (memoryEntry && memoryEntry.expiresAt > now && validate(memoryEntry.value)) {
    return { value: memoryEntry.value, cacheHit: true, cacheSource: "memory" };
  }
  if (memoryEntry) memoryCache.delete(key);

  if (cache && typeof cache.get === "function") {
    try {
      const cached = await cache.get(key);
      if (cached !== undefined && cached !== null && validate(cached)) {
        memoryCache.set(key, { value: cached, expiresAt: now + safeTtl * 1000 });
        return { value: cached, cacheHit: true, cacheSource: "runtime" };
      }
      if (cached !== undefined && cached !== null && !validate(cached)
        && typeof cache.delete === "function") {
        try {
          await cache.delete(key);
        } catch {
          // A failed cache eviction must not prevent rebuilding the schema value.
        }
      }
    } catch {
      // Runtime Cache is an optimization; the in-memory/build path remains available.
    }
  }

  const value = await builder();
  if (value === undefined || value === null || !validate(value)) {
    throw new Error("Generated Doma schema cache value is invalid for " + key + ".");
  }

  memoryCache.set(key, { value, expiresAt: Date.now() + safeTtl * 1000 });
  if (cache && typeof cache.set === "function") {
    try {
      await cache.set(key, value, {
        ttl: safeTtl,
        tags,
        name
      });
    } catch {
      // Keep the in-memory value; the next cold instance can rebuild safely.
    }
  }

  return { value, cacheHit: false, cacheSource: "builder" };
}
