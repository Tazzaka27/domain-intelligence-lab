const TYPE_KINDS = Object.freeze({
  UserMarketplaceListingActivity: "listing",
  UserMarketplaceListingCancelledActivity: "listing_cancelled",
  UserMarketplacePurchaseActivity: "purchase",
  PoolSwapActivity: "swap",
  LaunchpadSwapActivity: "swap",
  LiquidityMintActivity: "liquidity",
  LiquidityBurnActivity: "liquidity",
  LiquidityCollectionActivity: "liquidity",
  UserCurrencyTransferActivity: "transfer",
  LeaderboardPointsActivity: "leaderboard_points"
});

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const CAIP10_PATTERN = /^(eip155:[0-9]+):(0x[a-fA-F0-9]{40})$/;

export function chainIdFromAddress(address) {
  if (typeof address !== "string") return null;
  const match = address.match(CAIP10_PATTERN);
  return match ? match[1] : null;
}

export function chainScope(requestedAddress) {
  const requestedChainId = chainIdFromAddress(requestedAddress)
    || (typeof requestedAddress === "string" && ADDRESS_PATTERN.test(requestedAddress)
      ? "eip155:97477"
      : null);
  return {
    requestedChainId,
    mayIncludeOtherChains: true,
    note: "The Doma indexer has been observed returning records from other chains. This is not a guaranteed rule. A matching hexadecimal address does not prove the same controller."
  };
}

export function normalizePrice(payment) {
  if (payment === null || payment === undefined) return null;

  const price = payment.price;
  const decimals = payment.decimals;

  if (price === null || price === undefined) {
    return { status: "missing_price", amount: null };
  }

  const validNumber = typeof price === "number" && Number.isFinite(price)
    && Number.isInteger(price) && price >= 0;
  const validDigits = typeof price === "string" && /^\d+$/.test(price);

  if (!validNumber && !validDigits) {
    return { status: "invalid_price", amount: null };
  }
  if (typeof price === "number" && price > Number.MAX_SAFE_INTEGER) {
    return { status: "unsafe_number", amount: null };
  }
  if (decimals === null || decimals === undefined) {
    return { status: "missing_decimals", amount: null };
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    return { status: "invalid_decimals", amount: null };
  }

  return { status: "unverified_semantics", amount: null };
}

function marketplaceMeaning(kind) {
  if (kind === "listing") {
    return {
      eventLabel: "Listing (not a sale)",
      priceMeaning: "asking_price_not_sale",
      buyerSemantics: "The upstream buyer field is preserved; it is not evidence of a counterparty or completed sale on a listing."
    };
  }
  if (kind === "listing_cancelled") {
    return {
      eventLabel: "Listing cancelled",
      priceMeaning: "withdrawn_ask_not_sale",
      buyerSemantics: "A cancelled listing is a withdrawn ask, not a completed sale."
    };
  }
  if (kind === "purchase") {
    return {
      eventLabel: "Completed purchase",
      priceMeaning: "completed_sale_price",
      buyerSemantics: "Buyer is treated as confirmed only because this is a distinct purchase activity with a non-null buyer."
    };
  }
  return {};
}

export function annotateActivity(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return {
      kind: "unknown",
      chainId: null,
      buyerConfirmed: false,
      price: null,
      eventLabel: "Unclassified activity"
    };
  }

  const kind = TYPE_KINDS[item.__typename] || "unknown";
  const marketplace = marketplaceMeaning(kind);
  return {
    kind,
    chainId: chainIdFromAddress(item.originAddress),
    buyerConfirmed: kind === "purchase" && item.buyer !== null && item.buyer !== undefined,
    price: normalizePrice(item.payment),
    eventLabel: marketplace.eventLabel || (kind === "unknown" ? "Unclassified activity" : kind),
    ...(marketplace.priceMeaning ? { priceMeaning: marketplace.priceMeaning } : {}),
    ...(marketplace.buyerSemantics ? { buyerSemantics: marketplace.buyerSemantics } : {})
  };
}

export const activityKinds = TYPE_KINDS;
