import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";
import { rankIndexedNames } from "../lib/domain-match.js";

const EXACT_DOMAIN = /^(?=.{1,100}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const EXACT_SCAN_MAX_PAGES = 5;

const QUERY = `
  query DomainScopeNames($name: String, $take: Int!, $skip: Int!) {
    names(name: $name, take: $take, skip: $skip) {
      items {
        name
        expiresAt
        tokenizedAt
        detokenizedAt
        eoi
        transferLock
        claimedBy
        isFractionalized
        activeOffersCount
      }
      totalCount
      pageSize
      currentPage
      totalPages
      hasPreviousPage
      hasNextPage
    }
  }
`;

async function fetchNamesPage(apiKey, name, take, skip) {
  const { response, payload } = await fetchDomaGraphQL({
    apiKey,
    query: QUERY,
    variables: { name: name || null, take, skip }
  });
  if (!response.ok || payload?.errors?.length || !payload?.data?.names) {
    throw new Error("Doma domain search failed.");
  }
  return payload.data.names;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  const query = req.query || {};
  const hasName = Object.prototype.hasOwnProperty.call(query, "name");
  const hasQ = Object.prototype.hasOwnProperty.call(query, "q");
  const nameValue = hasName && typeof query.name === "string" ? query.name.trim() : null;
  const qValue = hasQ && typeof query.q === "string" ? query.q.trim() : null;
  if ((hasName && nameValue === null) || (hasQ && qValue === null)) {
    return res.status(400).json({ ok: false, error: "Use a single text value for name or q." });
  }
  if (nameValue && qValue && nameValue.toLowerCase() !== qValue.toLowerCase()) {
    return res.status(400).json({ ok: false, error: "Use either name or q, or provide the same value in both." });
  }
  const rawQuery = nameValue || qValue || "";
  const exactLookupRequest = EXACT_DOMAIN.test(rawQuery);
  if (!await enforceRateLimit(req, res, exactLookupRequest
    ? { limit: 10, scope: "doma-names-exact" }
    : { limit: 30, scope: "doma-names" })) return;

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: "Doma API key is not configured on the server." });
  }

  const rawName = rawQuery;
  if (rawName.length > 100 || /[<>{}]/.test(rawName)) {
    return res.status(400).json({ ok: false, error: "Enter a valid domain search term." });
  }

  const take = Math.min(Math.max(Number.parseInt(req.query.take, 10) || 10, 1), 25);
  const skip = Math.min(Math.max(Number.parseInt(req.query.skip, 10) || 0, 0), 10000);

  try {
    const page = await fetchNamesPage(apiKey, rawName, take, skip);
    const originalItems = Array.isArray(page.items) ? page.items : [];
    const exactLookup = EXACT_DOMAIN.test(rawName);
    let exactItem = originalItems.find(item =>
      String(item?.name || "").toLowerCase() === rawName.toLowerCase()
    ) || null;
    let pagesScanned = 1;
    let pagesAttempted = 1;
    const failedOffsets = [];

    // Doma's fuzzy search can place an exact domain beyond page one. For a
    // fully-qualified domain query, scan a bounded number of following pages
    // and promote a confirmed exact record without claiming a global miss.
    if (exactLookup && !exactItem && skip === 0) {
      const parsedTotalPages = Number(page.totalPages);
      const totalPages = Number.isInteger(parsedTotalPages) && parsedTotalPages > 0 ? parsedTotalPages : null;
      const scanLimit = Math.min(EXACT_SCAN_MAX_PAGES, totalPages || EXACT_SCAN_MAX_PAGES);
      const pageSize = Math.max(1, Number(page.pageSize) || take);
      for (let pageIndex = 1; pageIndex < scanLimit; pageIndex += 2) {
        const indexes = [pageIndex, pageIndex + 1].filter(index => index < scanLimit);
        pagesAttempted += indexes.length;
        const settled = await Promise.allSettled(indexes.map(index =>
          fetchNamesPage(apiKey, rawName, pageSize, index * pageSize)
        ));
        const nextPages = [];
        settled.forEach((result, offset) => {
          if (result.status === "fulfilled") {
            pagesScanned += 1;
            nextPages.push(result.value);
          } else {
            failedOffsets.push(indexes[offset] * pageSize);
          }
        });
        for (const nextPage of nextPages) {
          exactItem = (nextPage.items || []).find(item =>
            String(item?.name || "").toLowerCase() === rawName.toLowerCase()
          ) || null;
          if (exactItem) break;
        }
        if (exactItem || nextPages.some(nextPage => nextPage.hasNextPage === false)) break;
      }
    }

    const ranked = rankIndexedNames(originalItems, rawName);
    const promotedItems = exactItem
      ? [rankIndexedNames([exactItem], rawName)[0], ...ranked.filter(item =>
          String(item?.name || "").toLowerCase() !== rawName.toLowerCase()
        )]
      : ranked;
    const items = promotedItems.slice(0, take);

    return res.status(200).json({
      ok: true,
      source: "Doma Mainnet Subgraph",
      checkedAt: new Date().toISOString(),
      ...page,
      items,
      exactMatchInPage: items.some(item =>
        String(item.name || "").toLowerCase() === rawName.toLowerCase()
      ),
      exactMatchSearch: exactLookup ? {
        searched: skip === 0 && !originalItems.some(item => String(item?.name || "").toLowerCase() === rawName.toLowerCase()),
        found: Boolean(exactItem),
        status: skip > 0 ? "skipped_offset" : failedOffsets.length ? "partial" : exactItem ? "exact_found" : "completed",
        complete: skip === 0 && failedOffsets.length === 0,
        pagesScanned: skip > 0 ? 0 : pagesScanned,
        pagesAttempted: skip > 0 ? 0 : pagesAttempted,
        failedOffsets,
        maxPages: EXACT_SCAN_MAX_PAGES,
        pageSize: Math.max(1, Number(page.pageSize) || take),
        maxRecords: Math.max(1, Number(page.pageSize) || take) * EXACT_SCAN_MAX_PAGES,
        scope: "bounded_search_from_first_page",
        note: skip > 0
          ? "The exact-name scan is skipped for nonzero pagination offsets."
          : failedOffsets.length
            ? "Some scan pages failed. Successful pages were retained; the result is partial and a miss does not prove global absence."
            : exactItem
              ? "An exact record was found and promoted to the first result."
              : "No exact record was found in the bounded pages scanned. This is not proof of global absence."
      } : {
        searched: false,
        found: false,
        pagesScanned: 0,
        note: "A bounded exact-name scan is only run for fully-qualified domain queries."
      }
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === "AbortError"
        ? "Doma domain search timed out. Please try again."
        : "Could not reach Doma Subgraph."
    });
  }
}
