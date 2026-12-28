import assert from "node:assert/strict";
import { annotateActivity, chainIdFromAddress, chainScope, normalizePrice } from "../lib/doma-activity.js";

const address = "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3";
const listing = {
  __typename: "UserMarketplaceListingActivity",
  originAddress: "eip155:8453:" + address,
  seller: address,
  buyer: address,
  payment: { price: 10742000000, currencySymbol: "USDC", decimals: 6, usdValue: null }
};
const original = structuredClone(listing);
const listingAnnotation = annotateActivity(listing);
assert.equal(listingAnnotation.kind, "listing");
assert.equal(listingAnnotation.buyerConfirmed, false);
assert.equal(listingAnnotation.chainId, "eip155:8453");
assert.equal(listingAnnotation.eventLabel, "Listing (not a sale)");
assert.equal(listingAnnotation.priceMeaning, "asking_price_not_sale");
assert.equal(listingAnnotation.price.status, "unverified_semantics");
assert.equal(listingAnnotation.price.amount, null);
assert.deepEqual(listing, original, "Annotation must not mutate upstream fields.");

const cancelled = annotateActivity({
  __typename: "UserMarketplaceListingCancelledActivity",
  buyer: null,
  payment: null
});
assert.equal(cancelled.kind, "listing_cancelled");
assert.equal(cancelled.buyerConfirmed, false);
assert.equal(cancelled.eventLabel, "Listing cancelled");
assert.equal(cancelled.priceMeaning, "withdrawn_ask_not_sale");

assert.equal(annotateActivity({
  __typename: "UserMarketplacePurchaseActivity",
  buyer: address
}).buyerConfirmed, true);
assert.equal(annotateActivity({
  __typename: "UserMarketplacePurchaseActivity",
  buyer: null
}).buyerConfirmed, false);

assert.equal(annotateActivity({ __typename: "UserMarketplaceOfferActivity" }).kind, "unknown");
assert.equal(annotateActivity({ __typename: "UserMarketplaceOfferActivity" }).buyerConfirmed, false);
assert.deepEqual(annotateActivity(null), {
  kind: "unknown",
  chainId: null,
  buyerConfirmed: false,
  price: null,
  eventLabel: "Unclassified activity"
});
assert.equal(annotateActivity({}).chainId, null);

assert.equal(chainIdFromAddress("eip155:8453:" + address), "eip155:8453");
assert.equal(chainIdFromAddress("eip155:97477:" + address), "eip155:97477");
assert.equal(chainIdFromAddress(address), null);
assert.equal(chainScope(address).requestedChainId, "eip155:97477");
assert.equal(chainScope("eip155:8453:" + address).requestedChainId, "eip155:8453");
assert.equal(chainScope(address).mayIncludeOtherChains, true);

for (const [price, decimals] of [
  [10742000000, 6],
  ["100000000000000006", 18],
  ["0", 0]
]) {
  assert.deepEqual(normalizePrice({ price, decimals }), {
    status: "unverified_semantics",
    amount: null
  });
}
assert.equal(normalizePrice({ price: 1000000000000, decimals: null }).status, "missing_decimals");
assert.equal(normalizePrice({ price: Number.MAX_SAFE_INTEGER + 1, decimals: 18 }).status, "unsafe_number");
for (const price of ["1e18", -1, 1.5, "", null]) {
  const result = normalizePrice({ price, decimals: 18 });
  assert.equal(result.status, price === null ? "missing_price" : "invalid_price");
}
for (const decimals of [-1, "6", 1.5, 256]) {
  assert.equal(normalizePrice({ price: "100", decimals }).status, "invalid_decimals");
}
assert.equal(normalizePrice(null), null);
assert.equal(normalizePrice({}).status, "missing_price");

console.log("DomainScope wallet activity annotation tests passed.");
