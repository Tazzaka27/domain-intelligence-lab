import { annotateActivity } from "./doma-activity.js";

export const WALLET_SUMMARY_PAGE_SIZE = 50;
export const WALLET_SUMMARY_MAX_PAGES = 5;

const COMPLETE_NOTE = "This is the sum of indexed swap activity amountUsd values. Multi-hop and split-route transactions may be counted across multiple pools. It is not verified wallet-level trading volume. Events are not deduplicated by transaction hash.";

export async function buildWalletVolumeSummary({
  firstPage,
  fetchPage,
  pageSize = WALLET_SUMMARY_PAGE_SIZE,
  maxPages = WALLET_SUMMARY_MAX_PAGES
}) {
  if (!firstPage || !Array.isArray(firstPage.items)) {
    throw new TypeError("A valid first Doma activity page is required.");
  }
  if (typeof fetchPage !== "function") {
    throw new TypeError("A Doma activity page fetcher is required.");
  }

  const safePageSize = Number.isInteger(pageSize) && pageSize > 0
    ? Math.min(pageSize, WALLET_SUMMARY_PAGE_SIZE)
    : WALLET_SUMMARY_PAGE_SIZE;
  const safePageLimit = Number.isInteger(maxPages) && maxPages > 0
    ? Math.min(maxPages, WALLET_SUMMARY_MAX_PAGES)
    : WALLET_SUMMARY_MAX_PAGES;
  const maxRecords = safePageSize * safePageLimit;

  const allItems = [...firstPage.items];
  const parsedTotal = Number(firstPage.totalCount);
  const totalCountKnown = firstPage.totalCount !== null
    && firstPage.totalCount !== undefined
    && Number.isSafeInteger(parsedTotal)
    && parsedTotal >= 0;
  const totalCount = totalCountKnown ? parsedTotal : null;

  let lastPage = firstPage;
  let pagesAttempted = 1;
  let pagesScanned = 1;
  const failedOffsets = [];

  const hasMorePages = () => {
    if (lastPage?.hasNextPage === false) return false;
    if (totalCountKnown && allItems.length >= totalCount) return false;
    if (lastPage?.hasNextPage === true) return true;
    return totalCountKnown && allItems.length < totalCount;
  };

  let needsNextPage = hasMorePages();
  for (let pageIndex = 1; pageIndex < safePageLimit && needsNextPage; pageIndex += 1) {
    const offset = pageIndex * safePageSize;
    pagesAttempted += 1;
    try {
      const nextPage = await fetchPage(offset, safePageSize);
      if (!nextPage || !Array.isArray(nextPage.items)) {
        throw new Error("Doma returned an invalid activity page.");
      }
      pagesScanned += 1;
      allItems.push(...nextPage.items);
      lastPage = nextPage;
      needsNextPage = hasMorePages();
    } catch {
      failedOffsets.push(offset);
      needsNextPage = false;
    }
  }

  const complete = failedOffsets.length === 0 && (
    totalCountKnown
      ? allItems.length >= totalCount
      : lastPage?.hasNextPage === false
  );
  const pageLimitReached = pagesAttempted >= safePageLimit && needsNextPage;
  const truncated = !complete;

  const poolSwaps = allItems.filter(item => item?.__typename === "PoolSwapActivity");
  const launchpadSwaps = allItems.filter(item => item?.__typename === "LaunchpadSwapActivity");
  const sumUsd = records => records.reduce((total, item) => {
    const value = Number(item?.amountUsd);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);

  const activityTypeCounts = {};
  const unknownTypenames = {};
  for (const item of allItems) {
    const annotation = annotateActivity(item);
    activityTypeCounts[annotation.kind] = (activityTypeCounts[annotation.kind] || 0) + 1;
    if (annotation.kind === "unknown") {
      const name = typeof item?.__typename === "string" && item.__typename
        ? item.__typename
        : "(missing __typename)";
      unknownTypenames[name] = (unknownTypenames[name] || 0) + 1;
    }
  }

  const poolSwapVolume = sumUsd(poolSwaps);
  const launchpadSwapVolume = sumUsd(launchpadSwaps);
  const note = complete
    ? COMPLETE_NOTE
    : "This is a bounded sample of up to " + maxRecords + " indexed activities, not a full-history total. " + COMPLETE_NOTE;

  return {
    scope: complete ? "all_indexed_activities" : "bounded_indexed_sample",
    activityCount: allItems.length,
    totalCount,
    totalCountKnown,
    pageSize: safePageSize,
    pageLimit: safePageLimit,
    maxRecords,
    pagesAttempted,
    pagesScanned,
    pageLimitReached,
    failedOffsets,
    truncated,
    poolSwapCount: poolSwaps.length,
    poolSwapActivityVolumeUsd: Number(poolSwapVolume.toFixed(6)),
    launchpadSwapCount: launchpadSwaps.length,
    launchpadSwapActivityVolumeUsd: Number(launchpadSwapVolume.toFixed(6)),
    combinedActivityVolumeUsd: Number((poolSwapVolume + launchpadSwapVolume).toFixed(6)),
    walletTradingVolumeUsd: null,
    activityTypeCounts,
    unknownTypenames,
    unpricedSwapCount: [...poolSwaps, ...launchpadSwaps].filter(item =>
      item?.amountUsd === null
      || item?.amountUsd === undefined
      || item?.amountUsd === ""
      || !Number.isFinite(Number(item.amountUsd))
    ).length,
    complete,
    note
  };
}
