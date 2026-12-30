export const PORKBUN_PRICING_URL = "https://api.porkbun.com/api/json/v3/pricing/get";

const TLD_PATTERN = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.)*(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

function normalizePrice(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? text : null;
}

export function normalizePorkbunPricing(payload, { now = Date.now() } = {}) {
  if (payload?.status !== "SUCCESS" || !payload.pricing || typeof payload.pricing !== "object" || Array.isArray(payload.pricing)) {
    throw new Error("Porkbun returned an invalid pricing response.");
  }

  const prices = {};
  for (const [rawTld, rawPrice] of Object.entries(payload.pricing)) {
    const tld = String(rawTld).toLowerCase().replace(/^\.+/, "");
    if (!TLD_PATTERN.test(tld) || !rawPrice || typeof rawPrice !== "object" || Array.isArray(rawPrice)) continue;
    const transfer = normalizePrice(rawPrice.transfer);
    const entry = {
      registration: normalizePrice(rawPrice.registration),
      renewal: normalizePrice(rawPrice.renewal),
      // Porkbun returns 0.00 for the .uk transfer field when no transfer
      // price is published. Do not present that sentinel as a free transfer.
      transfer: tld === "uk" && transfer !== null && Number(transfer) === 0 ? null : transfer
    };
    if (Object.values(entry).some(value => value !== null)) prices[tld] = entry;
  }

  if (!Object.keys(prices).length) throw new Error("Porkbun did not return usable domain prices.");
  return {
    id: "porkbun",
    name: "Porkbun",
    sourceUrl: PORKBUN_PRICING_URL,
    currency: "USD",
    checkedAt: new Date(now).toISOString(),
    prices
  };
}

export async function fetchPorkbunPricing({ fetchImpl = fetch, now = Date.now(), timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = new URL(PORKBUN_PRICING_URL);
    url.searchParams.set("tlds", "com,net,org,xyz,io,ai,dev,app,me,co,online,site,shop,tech,info,biz,us,uk,ca,eu");
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal
    });
    if (!response.ok) {
      const error = new Error("Porkbun pricing service returned HTTP " + response.status + ".");
      error.code = "PORKBUN_HTTP_" + response.status;
      error.upstreamStatus = response.status;
      throw error;
    }
    let payload;
    try { payload = await response.json(); }
    catch { const error = new Error("Porkbun returned unreadable pricing data."); error.code = "PORKBUN_INVALID_JSON"; throw error; }
    return normalizePorkbunPricing(payload, { now });
  } catch (error) {
    if (error?.name === "AbortError") { const timeoutError = new Error("Porkbun pricing request timed out."); timeoutError.code = "PORKBUN_TIMEOUT"; throw timeoutError; }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
