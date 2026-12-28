import assert from "node:assert/strict";
import {
  buildWalletVolumeSummary,
  WALLET_SUMMARY_MAX_PAGES,
  WALLET_SUMMARY_PAGE_SIZE
} from "../lib/doma-wallet-summary.js";

const makeItems = (offset, count) => Array.from({ length: count }, (_, index) => {
  const absolute = offset + index;
  return absolute % 2 === 0
    ? { __typename: "PoolSwapActivity", amountUsd: "2.5", txHash: "0xshared" }
    : { __typename: "LaunchpadSwapActivity", amountUsd: "1.25", txHash: "0xshared" };
});

const page = (offset, count, totalCount, hasNextPage) => ({
  items: makeItems(offset, count),
  totalCount,
  hasNextPage
});

async function main() {
  assert.equal(WALLET_SUMMARY_PAGE_SIZE, 50);
  assert.equal(WALLET_SUMMARY_MAX_PAGES, 5);

  const requestedOffsets = [];
  const bounded = await buildWalletVolumeSummary({
    firstPage: page(0, 50, 1000, true),
    fetchPage: async (skip, take) => {
      requestedOffsets.push(skip);
      return page(skip, take, 1000, true);
    },
    maxPages: 500
  });

  assert.deepEqual(requestedOffsets, [50, 100, 150, 200],
    "The summary must never request more than five pages.");
  assert.equal(bounded.activityCount, 250);
  assert.equal(bounded.maxRecords, 250);
  assert.equal(bounded.pagesAttempted, 5);
  assert.equal(bounded.pagesScanned, 5);
  assert.equal(bounded.pageLimitReached, true);
  assert.equal(bounded.truncated, true);
  assert.equal(bounded.complete, false);
  assert.equal(bounded.scope, "bounded_indexed_sample");
  assert.equal(bounded.totalCount, 1000);
  assert.equal(bounded.poolSwapCount, 125);
  assert.equal(bounded.launchpadSwapCount, 125);
  assert.equal(bounded.poolSwapActivityVolumeUsd, 312.5);
  assert.equal(bounded.launchpadSwapActivityVolumeUsd, 156.25);
  assert.equal(bounded.combinedActivityVolumeUsd, 468.75);
  assert.equal(bounded.unpricedSwapCount, 0);
  assert.match(bounded.note, /bounded sample/i);

  const complete = await buildWalletVolumeSummary({
    firstPage: page(0, 50, 75, true),
    fetchPage: async (skip, take) => page(skip, 25, 75, false)
  });
  assert.equal(complete.activityCount, 75);
  assert.equal(complete.complete, true);
  assert.equal(complete.truncated, false);
  assert.equal(complete.scope, "all_indexed_activities");
  assert.equal(complete.pageLimitReached, false);
  assert.equal(complete.totalCount, 75);

  const failedOffsets = [];
  const partialFailure = await buildWalletVolumeSummary({
    firstPage: page(0, 50, 200, true),
    fetchPage: async (skip) => {
      failedOffsets.push(skip);
      throw new Error("simulated upstream page failure");
    }
  });
  assert.deepEqual(failedOffsets, [50]);
  assert.deepEqual(partialFailure.failedOffsets, [50]);
  assert.equal(partialFailure.pagesAttempted, 2);
  assert.equal(partialFailure.pagesScanned, 1);
  assert.equal(partialFailure.activityCount, 50);
  assert.equal(partialFailure.complete, false);
  assert.equal(partialFailure.scope, "bounded_indexed_sample");

  const unknownButComplete = await buildWalletVolumeSummary({
    firstPage: { items: makeItems(0, 2), totalCount: null, hasNextPage: false },
    fetchPage: async () => {
      throw new Error("No additional page should be requested.");
    }
  });
  assert.equal(unknownButComplete.totalCountKnown, false);
  assert.equal(unknownButComplete.totalCount, null);
  assert.equal(unknownButComplete.complete, true);
  assert.equal(unknownButComplete.scope, "all_indexed_activities");

  console.log("DomainScope bounded wallet volume summary tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
