const DOMA_TOKEN_ACTIVITIES_URL = "https://api.doma.xyz/graphql";
export const MARKET_INSIGHTS_CACHE_TTL_MS = 60 * 1000;
const DOMAIN_NAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i;

// Names hidden from public highlight lists (Trending, Activity stream, insights).
// Exact label or hyphen-part matches only, so words such as "ashkenazi" are not caught.
// This is a small curated list, not a complete moderation system.
const HIDDEN_NAME_TERMS = new Set(["nazi", "nazis", "hitler", "kkk"]);
const HIDDEN_BRAND_LOOKALIKES = new Set(["usnbc", "usanbc"]);

export function isHiddenMarketName(name) {
  const labels = String(name || "").toLowerCase().split(".").slice(0, -1);
  return labels.some(label => HIDDEN_BRAND_LOOKALIKES.has(label) || label.split("-").some(part => HIDDEN_NAME_TERMS.has(part)));
}

let cached = null;
let cacheUntil = 0;
let pending = null;

function normalizeName(item) {
  const candidates = [
    item?.name, item?.domain, item?.domainName,
    item?.token?.name, item?.nameToken?.name,
    item?.tokenName, item?.tokenId
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const name = candidate.trim().toLowerCase().replace(/\.$/, "");
    if (DOMAIN_NAME.test(name)) return name;
  }
  return null;
}

function normalizeTimestamp(item) {
  const value = item?.timestamp ?? item?.createdAt ?? item?.blockTimestamp ?? item?.occurredAt;
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value < 1e12 ? value * 1000 : value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string") {
    const numeric = /^\d{10,13}$/.test(value) ? Number(value) : null;
    const date = numeric !== null
      ? new Date(numeric < 1e12 ? numeric * 1000 : numeric)
      : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

function normalizeActivity(item) {
  if (!item || typeof item !== "object") return null;
  const name = normalizeName(item);
  const timestamp = normalizeTimestamp(item);
  if (!name || !timestamp) return null;
  const type = String(item.type ?? item.activityType ?? item.__typename ?? "ACTIVITY")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, 48);
  const rawPrice = item.priceUsd ?? item.priceUSD ?? item.usdPrice ?? null;
  const priceUsd = rawPrice === null || rawPrice === "" ? null : Number(rawPrice);
  return {
    name,
    type,
    timestamp,
    networkId: item.networkId === null || item.networkId === undefined ? null : String(item.networkId).slice(0, 40),
    priceUsd: Number.isFinite(priceUsd) && priceUsd >= 0 ? priceUsd : null,
    transactionHash: typeof (item.transactionHash ?? item.txHash) === "string"
      ? String(item.transactionHash ?? item.txHash).slice(0, 100)
      : null
  };
}

export function normalizeDomaMarketActivities(payload, { now = Date.now(), windowDays = 7 } = {}) {
  const items = Array.isArray(payload?.data?.tokenActivities?.items)
    ? payload.data.tokenActivities.items
    : Array.isArray(payload?.data?.items)
      ? payload.data.items
      : Array.isArray(payload?.items) ? payload.items : [];
  const cutoff = now - windowDays * 24 * 60 * 60 * 1000;
  const activities = items
    .map(normalizeActivity)
    .filter(Boolean)
    .filter(item => !isHiddenMarketName(item.name))
    .filter(item => new Date(item.timestamp).getTime() >= cutoff && new Date(item.timestamp).getTime() <= now)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const grouped = new Map();
  for (const activity of activities) {
    const group = grouped.get(activity.name) || {
      name: activity.name,
      eventCount: 0,
      lastActivity: activity.timestamp,
      activityTypes: {},
      latestPriceUsd: null
    };
    group.eventCount += 1;
    group.activityTypes[activity.type] = (group.activityTypes[activity.type] || 0) + 1;
    if (group.latestPriceUsd === null && activity.priceUsd !== null) group.latestPriceUsd = activity.priceUsd;
    if (new Date(activity.timestamp) > new Date(group.lastActivity)) group.lastActivity = activity.timestamp;
    grouped.set(activity.name, group);
  }

  const trending = [...grouped.values()]
    .sort((a, b) => b.eventCount - a.eventCount || new Date(b.lastActivity) - new Date(a.lastActivity) || a.name.localeCompare(b.name))
    .slice(0, 8);

  const suffixCounts = new Map();
  const dailyCounts = new Map();
  const typeCounts = new Map();
  for (const activity of activities) {
    const suffix = activity.name.split(".").slice(1).join(".");
    suffixCounts.set(suffix, (suffixCounts.get(suffix) || 0) + 1);
    const day = activity.timestamp.slice(0, 10);
    dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
    typeCounts.set(activity.type, (typeCounts.get(activity.type) || 0) + 1);
  }

  const topSuffix = [...suffixCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || null;
  const topType = [...typeCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || null;
  const totalCount = Number(payload?.data?.tokenActivities?.totalCount ?? payload?.data?.totalItems ?? payload?.totalItems ?? payload?.data?.totalCount ?? payload?.totalCount);
  return {
    ok: true,
    source: "Doma Multi-Chain Subgraph · tokenActivities",
    sourceUrl: "https://docs.doma.xyz/api-reference/doma-multi-chain-subgraph",
    checkedAt: new Date(now).toISOString(),
    windowDays,
    sampleSize: activities.length,
    totalItems: Number.isFinite(totalCount) ? totalCount : null,
    distinctNames: grouped.size,
    trending,
    recent: activities.slice(0, 12),
    insights: {
      topSuffix: topSuffix ? { suffix: topSuffix[0], eventCount: topSuffix[1] } : null,
      topActivityType: topType ? { type: topType[0], eventCount: topType[1] } : null,
      dailyActivity: (() => {
        const firstDay = new Date(cutoff);
        firstDay.setUTCHours(0, 0, 0, 0);
        const lastDay = new Date(now);
        lastDay.setUTCHours(0, 0, 0, 0);
        const buckets = [];
        for (const date = new Date(firstDay); date <= lastDay; date.setUTCDate(date.getUTCDate() + 1)) {
          const key = date.toISOString().slice(0, 10);
          buckets.push({ date: key, count: dailyCounts.get(key) || 0 });
        }
        return buckets;
      })()
    },
    methodology: "Trending ranks domain names by the number of indexed token activity events returned by Doma in the rolling seven-day query window. It is activity frequency in the returned sample, not search demand, sales volume, investment quality, or a complete market-wide ranking. Only records with a valid domain name and timestamp are included. A small curated list of offensive or brand-lookalike names is left out of these highlights."
  };
}

export async function loadDomaMarketInsights({
  apiKey = process.env.DOMA_API_KEY,
  fetchImpl = fetch,
  now = Date.now(),
  forceRefresh = false
} = {}) {
  if (!apiKey) { const error = new Error("Doma API key is not configured."); error.code = "DOMA_API_KEY_MISSING"; throw error; }
  if (!forceRefresh && cached && now < cacheUntil) return cached;
  if (pending) return pending;

  pending = (async () => {
    const fromDate = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    const query = "query DomainMarketActivity($skip: Int!, $take: Int!, $fromDate: DateTime) { tokenActivities(skip: $skip, take: $take, sortOrder: DESC, fromDate: $fromDate) { items { __typename ... on TokenMintedActivity { id type tokenId name createdAt networkId txHash } ... on TokenTransferredActivity { id type tokenId name createdAt networkId txHash } ... on TokenListedActivity { id type tokenId name createdAt networkId txHash } ... on TokenOfferReceivedActivity { id type tokenId name createdAt networkId txHash } ... on TokenListingCancelledActivity { id type tokenId name createdAt networkId txHash } ... on TokenOfferCancelledActivity { id type tokenId name createdAt networkId txHash } ... on TokenPurchasedActivity { id type tokenId name createdAt networkId txHash } ... on TokenFractionalizedActivity { id type tokenId name createdAt networkId txHash } ... on TokenBoughtOutActivity { id type tokenId name createdAt networkId txHash } } totalCount currentPage pageSize } }";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetchImpl(DOMA_TOKEN_ACTIVITIES_URL, {
        method: "POST",
        headers: { "Api-Key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables: { skip: 0, take: 100, fromDate } }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const error = new Error("Doma upstream returned HTTP " + response.status + ".");
        error.code = response.status === 401 ? "DOMA_AUTH_INVALID" : response.status === 403 ? "DOMA_ACCESS_DENIED" : response.status === 429 ? "DOMA_RATE_LIMITED" : response.status >= 500 ? "DOMA_UPSTREAM_ERROR" : "DOMA_REQUEST_REJECTED";
        error.upstreamStatus = response.status;
        throw error;
      }
      if (!payload || payload.errors?.length) {
        const error = new Error("Doma returned an invalid API payload.");
        error.code = "DOMA_INVALID_PAYLOAD";
        throw error;
      }
      const normalized = normalizeDomaMarketActivities(payload, { now, windowDays: 7 });
      if (!normalized.sampleSize) {
        const error = new Error("Doma returned no usable domain activity records for the requested window.");
        error.code = "DOMA_EMPTY_WINDOW";
        throw error;
      }
      cached = normalized;
      cacheUntil = now + MARKET_INSIGHTS_CACHE_TTL_MS;
      return normalized;
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => { pending = null; });

  return pending;
}

export function resetMarketInsightsCacheForTests() {
  cached = null;
  cacheUntil = 0;
  pending = null;
}
