import { createHash } from "node:crypto";

const buckets = new Map();

const LUA_FIXED_WINDOW = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "return count"
].join("\n");

function clientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  return (Array.isArray(forwarded) ? forwarded[0] : String(forwarded || ""))
    .split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
}

function consumeLocal(key, limit, windowMs, now = Date.now()) {
  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) bucket = { count: 0, resetAt: now + windowMs };
  bucket.count += 1;
  buckets.set(key, bucket);
  if (buckets.size > 5000) {
    for (const [storedKey, value] of buckets) if (now >= value.resetAt) buckets.delete(storedKey);
  }
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    mode: "local"
  };
}

async function consumeShared(key, limit, windowMs, now = Date.now()) {
  // Vercel's Upstash Marketplace integration exposes KV_REST_API_*.
  // Keep UPSTASH_REDIS_REST_* as supported aliases for manual setups.
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;

  const bucketId = Math.floor(now / windowMs);
  const redisKey = "domainscope:ratelimit:" + key + ":" + bucketId;
  const ttlMs = Math.max(1, (bucketId + 1) * windowMs - now);
  const response = await fetch(url.replace(/\/$/, ""), {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(["EVAL", LUA_FIXED_WINDOW, "1", redisKey, String(ttlMs)]),
    signal: AbortSignal.timeout(1200)
  });
  if (!response.ok) throw new Error("Upstash rate-limit request failed.");
  const payload = await response.json();
  const count = Number(payload?.result);
  if (!Number.isSafeInteger(count) || count < 1) throw new Error("Upstash returned an invalid rate-limit count.");
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfter: Math.max(1, Math.ceil(ttlMs / 1000)),
    mode: "shared"
  };
}

export async function consumeRateLimit(clientKey, options = {}) {
  const limit = options.limit ?? 30;
  const windowMs = options.windowMs ?? 60_000;
  const scope = options.scope || "default";
  const clientHash = createHash("sha256").update(String(clientKey || "unknown")).digest("hex");
  const key = scope + ":" + clientHash;
  try {
    const shared = await consumeShared(key, limit, windowMs);
    if (shared) return shared;
  } catch {
    // Fail open to the local guard when Redis is unavailable. Requests remain served.
  }
  return consumeLocal(key, limit, windowMs);
}

export async function enforceRateLimit(req, res, options = {}) {
  const result = await consumeRateLimit(clientIp(req), options);
  res.setHeader("X-RateLimit-Limit", String(options.limit ?? 30));
  res.setHeader("X-RateLimit-Remaining", String(result.remaining));
  res.setHeader("X-RateLimit-Mode", result.mode);
  if (!result.allowed) {
    res.setHeader("Retry-After", String(result.retryAfter));
    res.setHeader("Cache-Control", "no-store");
    res.status(429).json({ ok: false, error: "Too many requests. Please wait before trying again." });
    return false;
  }
  return true;
}
