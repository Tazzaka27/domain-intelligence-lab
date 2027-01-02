import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const DOMA_CAIP = /^eip155:97477:(0x[a-fA-F0-9]{40})$/;

function readSingle(query, key, fallback) {
  if (!Object.prototype.hasOwnProperty.call(query || {}, key)) return { value: fallback };
  if (typeof query[key] !== "string") return { error: true };
  return { value: query[key] };
}

function integer(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

const QUERY = [
  "query DomainScopeWalletOwnedNames($addresses: [AddressCAIP10!]!, $take: Int!, $skip: Int!) {",
  "  names(ownedBy: $addresses, claimStatus: CLAIMED, take: $take, skip: $skip) {",
  "    items { name expiresAt tokenizedAt detokenizedAt eoi transferLock claimedBy isFractionalized activeOffersCount }",
  "    totalCount pageSize currentPage totalPages hasPreviousPage hasNextPage",
  "  }",
  "}"
].join("\n");

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 10, scope: "doma-wallet-names" })) return;

  const addressParam = readSingle(req.query, "address", "");
  const takeParam = readSingle(req.query, "take", "10");
  const skipParam = readSingle(req.query, "skip", "0");
  if ([addressParam, takeParam, skipParam].some(item => item.error)) {
    return res.status(400).json({ ok: false, error: "Each query parameter must be supplied only once." });
  }

  const rawAddress = addressParam.value.trim();
  let walletAddress = "";
  if (ADDRESS.test(rawAddress)) walletAddress = "eip155:97477:" + rawAddress.toLowerCase();
  else {
    const match = DOMA_CAIP.exec(rawAddress);
    if (match) walletAddress = "eip155:97477:" + match[1].toLowerCase();
  }
  if (!walletAddress) {
    return res.status(400).json({ ok: false, error: "Enter a valid EVM address or Doma Mainnet CAIP-10 address (eip155:97477)." });
  }

  const take = integer(takeParam.value, 10, 1, 25);
  const skip = integer(skipParam.value, 0, 0, 10000);
  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(500).json({ ok: false, error: "DOMA_API_KEY is not configured." });

  try {
    const { response, payload } = await fetchDomaGraphQL({
      apiKey,
      query: QUERY,
      variables: { addresses: [walletAddress], take, skip }
    });
    const page = payload?.data?.names;
    if (!response.ok || payload?.errors?.length || !page || !Array.isArray(page.items)) {
      return res.status(502).json({
        ok: false,
        status: "unavailable",
        error: "Doma Subgraph did not return a valid wallet-owned names page.",
        upstreamStatus: response.status
      });
    }

    const items = page.items
      .filter(item => item && typeof item.name === "string" && item.name.trim())
      .map(item => ({
        name: item.name.trim(),
        expiresAt: item.expiresAt ?? null,
        tokenizedAt: item.tokenizedAt ?? null,
        detokenizedAt: item.detokenizedAt ?? null,
        eoi: item.eoi ?? null,
        transferLock: item.transferLock ?? null,
        claimedBy: item.claimedBy ?? null,
        ownerMatch: typeof item.claimedBy === "string"
          ? item.claimedBy.toLowerCase() === walletAddress.toLowerCase()
          : null,
        isFractionalized: item.isFractionalized === true,
        activeOffersCount: Number.isInteger(item.activeOffersCount) ? item.activeOffersCount : null
      }));

    const totalCount = Number.isInteger(Number(page.totalCount)) && page.totalCount !== null
      ? Number(page.totalCount) : null;
    return res.status(200).json({
      ok: true,
      status: "indexed",
      source: "Doma Mainnet Subgraph",
      sourceQuery: "names(ownedBy, claimStatus: CLAIMED)",
      checkedAt: new Date().toISOString(),
      wallet: walletAddress,
      items,
      page: {
        totalCount,
        pageSize: Number.isInteger(page.pageSize) ? page.pageSize : take,
        currentPage: Number.isInteger(page.currentPage) ? page.currentPage : Math.floor(skip / take) + 1,
        totalPages: Number.isInteger(page.totalPages) ? page.totalPages : null,
        hasPreviousPage: page.hasPreviousPage === true,
        hasNextPage: page.hasNextPage === true
      },
      methodology: "Names are returned by the Doma Mainnet Subgraph names query filtered by ownedBy and CLAIMED. This is an indexed protocol observation, not a live contract proof or a complete cross-chain wallet inventory. Missing results do not prove that an address has no names outside the indexer's coverage."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: error?.name === "AbortError"
        ? "Doma wallet-owned names lookup timed out."
        : "Doma wallet-owned names lookup is temporarily unavailable."
    });
  }
}