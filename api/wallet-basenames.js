import { enforceRateLimit } from "../lib/guard.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const BASE_REGISTRAR = "0x03c4738ee98ae44591e1a4a4f3cab6641d95dd9a";
const BLOCKSCOUT = "https://base.blockscout.com/api/v2";
const CURSOR_KEYS = new Set(["items_count", "token_id", "token_type", "value", "is_unique"]);

function readSingleQuery(query, key, fallback = "") {
  if (!Object.prototype.hasOwnProperty.call(query || {}, key)) return { value: fallback };
  const value = query[key];
  if (typeof value !== "string") return { error: true };
  return { value };
}

function decodeCursor(cursor) {
  if (!cursor) return {};
  if (cursor.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  try {
    const base64 = cursor.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const raw = atob(padded);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const keys = Object.keys(parsed);
    if (keys.length > 5 || keys.some(key => !CURSOR_KEYS.has(key))) return null;
    for (const [key, value] of Object.entries(parsed)) {
      if (!["string", "number", "boolean"].includes(typeof value)) return null;
      if (key === "token_id" && !/^\d+$/.test(String(value))) return null;
      if (key === "items_count" && (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 100)) return null;
      if (key === "token_type" && value !== "ERC-721") return null;
      if (key === "is_unique" && typeof value !== "boolean") return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function encodeCursor(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (!keys.length || keys.length > 5 || keys.some(key => !CURSOR_KEYS.has(key))) return null;
  const json = JSON.stringify(value);
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function normalizeItem(item, address) {
  const name = typeof item?.metadata?.name === "string" ? item.metadata.name.trim() : "";
  const owner = typeof item?.owner?.hash === "string" ? item.owner.hash.toLowerCase() : "";
  const tokenId = typeof item?.id === "string" ? item.id : "";
  if (!name.toLowerCase().endsWith(".base.eth") || owner !== address || item?.token_type !== "ERC-721" || !/^\d+$/.test(tokenId)) return null;
  const expiry = Number(item?.metadata?.nameExpires);
  return {
    name,
    tokenId,
    tokenContract: BASE_REGISTRAR,
    tokenType: item.token_type === "ERC-721" ? "ERC-721" : null,
    holder: owner,
    expiresAt: Number.isFinite(expiry) && expiry > 0 ? new Date(expiry * 1000).toISOString() : null,
    expiryStatus: Number.isFinite(expiry) && expiry > 0
      ? (expiry * 1000 < Date.now() ? "expired" : "not_expired")
      : "unknown"
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: "wallet-basenames" })) return;

  const addressParam = readSingleQuery(req.query, "address");
  const cursorParam = readSingleQuery(req.query, "cursor");
  if (addressParam.error || cursorParam.error) {
    return res.status(400).json({ ok: false, error: "Each query parameter must be supplied only once." });
  }

  const address = addressParam.value.trim().toLowerCase();
  const cursor = cursorParam.value;
  if (!ADDRESS.test(address)) {
    return res.status(400).json({ ok: false, error: "Enter a valid 0x EVM wallet address." });
  }
  const cursorParams = decodeCursor(cursor);
  if (cursorParams === null) {
    return res.status(400).json({ ok: false, error: "Invalid Basenames pagination cursor." });
  }

  const url = new URL(BLOCKSCOUT + "/tokens/" + BASE_REGISTRAR + "/instances");
  for (const [key, value] of Object.entries(cursorParams)) url.searchParams.set(key, String(value));
  url.searchParams.set("holder_address_hash", address);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "DomainScope/1.0 (+https://www.domainscopelab.xyz)",
        "Referer": "https://base.blockscout.com/"
      },
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(payload?.items)) {
      return res.status(502).json({
        ok: false,
        status: "unavailable",
        error: "Base Blockscout did not return a valid Basenames token page.",
        sourceStatus: response.status
      });
    }

    const items = payload.items.map(item => normalizeItem(item, address)).filter(Boolean);
    const nextCursor = encodeCursor(payload.next_page_params);
    res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
    return res.status(200).json({
      ok: true,
      status: "indexed",
      source: "Base Blockscout",
      sourceType: "indexed_erc721_holder",
      chainId: 8453,
      address,
      relation: "base_registrar_token_holder",
      tokenContract: BASE_REGISTRAR,
      items,
      page: {
        nextCursor,
        hasMore: Boolean(nextCursor)
      },
      methodology: "This list contains Basenames ERC-721 token instances indexed by Base Blockscout for the queried holder address. It represents BaseRegistrar token-holder observations, not manager authority, complete subdomain control, or a live ownership proof. An expired timestamp does not independently establish whether a grace or release period has ended. A missing result is not proof that the wallet has no Basenames."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: error?.name === "AbortError"
        ? "The Base Basenames indexer timed out."
        : "The Base Basenames indexer is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
}
