import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";
import { annotateActivity, chainScope } from "../lib/doma-activity.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!enforceRateLimit(req, res, { limit: 5, scope: "doma-wallet-activity" })) return;

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });

  const input = typeof req.query.address === 'string' ? req.query.address.trim() : '';
  const plain = /^0x[a-fA-F0-9]{40}$/;
  const caip = /^eip155:[0-9]+:0x[a-fA-F0-9]{40}$/;
  if (!plain.test(input) && !caip.test(input)) {
    return res.status(400).json({ ok: false, error: 'Enter a valid EVM wallet address.' });
  }

  const address = caip.test(input) ? input : 'eip155:97477:' + input;
  const skipRaw = Number.parseInt(req.query.skip, 10);
  const takeRaw = Number.parseInt(req.query.take, 10);
  const skip = Number.isFinite(skipRaw) ? Math.max(0, skipRaw) : 0;
  const take = Number.isFinite(takeRaw) ? Math.min(50, Math.max(1, takeRaw)) : 20;
  const wantsSummary = req.query.summary === 'true';
  const endpoint = 'https://api.doma.xyz/graphql';
  const safeName = value => /^[A-Za-z_][A-Za-z0-9_]*$/.test(value || '');

  const post = async (query, variables = {}) => {
    const { response, payload } = await fetchDomaGraphQL({ apiKey, query, variables });
    if (!response.ok || payload?.errors?.length) {
      const message = payload?.errors?.map(error => error.message).filter(Boolean).slice(0, 2).join('; ');
      throw new Error(message || 'Doma Subgraph request failed.');
    }
    return payload?.data;
  };

  const typeRef = `
    kind name
    ofType {
      kind name
      ofType {
        kind name
        ofType {
          kind name
          ofType { kind name }
        }
      }
    }
  `;

  const unwrap = type => {
    let current = type;
    while (current && (current.kind === 'NON_NULL' || current.kind === 'LIST')) current = current.ofType;
    return current;
  };

  const inspect = async name => {
    if (!safeName(name)) return null;
    const data = await post(`
      query DomainScopeInspectWalletType($name: String!) {
        inspected: __type(name: $name) {
          name kind
          possibleTypes { name }
          fields {
            name
            args { name }
            type { ${typeRef} }
          }
        }
      }
    `, { name });
    return data?.inspected || null;
  };

  const buildSelection = async (typeName, depth = 0, visited = new Set()) => {
    if (depth > 3 || visited.has(typeName)) return '';
    const nextVisited = new Set(visited);
    nextVisited.add(typeName);
    const info = await inspect(typeName);
    if (!info) return '';

    if (info.kind === 'UNION' || info.kind === 'INTERFACE') {
      const fragments = [];
      for (const possible of info.possibleTypes || []) {
        if (!safeName(possible.name)) continue;
        const fields = await buildSelection(possible.name, depth + 1, nextVisited);
        if (fields) fragments.push(`... on ${possible.name} { ${fields} }`);
      }
      return ['__typename', ...fragments].join(' ');
    }

    const selections = [];
    for (const field of info.fields || []) {
      if (!safeName(field.name) || (field.args || []).length) continue;
      const type = unwrap(field.type);
      if (!type) continue;
      if (type.kind === 'SCALAR' || type.kind === 'ENUM') {
        selections.push(field.name);
      } else if (type.kind === 'OBJECT' || type.kind === 'INTERFACE' || type.kind === 'UNION') {
        const nested = await buildSelection(type.name, depth + 1, nextVisited);
        if (nested) selections.push(`${field.name} { ${nested} }`);
      }
    }
    if (info.kind === 'OBJECT') selections.unshift('__typename');
    return selections.join(' ');
  };

  try {
    const queryInfo = await inspect('Query');
    const activityField = (queryInfo?.fields || []).find(field => field.name === 'userActivities');
    const responseType = unwrap(activityField?.type);
    if (!responseType?.name) throw new Error('Could not identify the Doma userActivities response type.');

    const responseSelection = await buildSelection(responseType.name);
    if (!responseSelection) throw new Error('Could not inspect the Doma wallet activity response fields.');

    const query = `
      query DomainScopeWalletActivity($addresses: [AddressCAIP10!]!, $skip: Int!, $take: Int!) {
        userActivities(addresses: $addresses, skip: $skip, take: $take) {
          ${responseSelection}
        }
      }
    `;

    const fetchPage = async (pageSkip, pageTake) => {
      const data = await post(query, { addresses: [address], skip: pageSkip, take: pageTake });
      const page = data?.userActivities;
      if (!page) throw new Error('Doma returned no userActivities response.');
      return page;
    };

    const page = await fetchPage(skip, take);
    const items = page.items || [];
    const activities = items.map(item => item && typeof item === "object"
      ? { ...item, domainscope: annotateActivity(item) }
      : item);
    const pageChainIds = [...new Set(activities
      .map(item => item?.domainscope?.chainId)
      .filter(Boolean))].sort();
    let volumeSummary = null;

    if (wantsSummary) {
      const summaryTake = 50;
      const firstPage = await fetchPage(0, summaryTake);
      const allItems = [...(firstPage.items || [])];
      const parsedTotal = Number(firstPage.totalCount);
      const totalCountKnown = firstPage.totalCount !== null && firstPage.totalCount !== undefined
        && Number.isInteger(parsedTotal) && parsedTotal >= 0;
      const totalCount = totalCountKnown ? parsedTotal : allItems.length;
      const maxPages = Math.min(500, Math.ceil(totalCount / summaryTake));

      for (let pageIndex = 1; pageIndex < maxPages; pageIndex += 1) {
        const nextPage = await fetchPage(pageIndex * summaryTake, summaryTake);
        const nextItems = nextPage.items || [];
        allItems.push(...nextItems);
        if (!nextPage.hasNextPage && nextItems.length < summaryTake) break;
      }

      const poolSwaps = allItems.filter(item => item?.__typename === 'PoolSwapActivity');
      const launchpadSwaps = allItems.filter(item => item?.__typename === 'LaunchpadSwapActivity');
      const sumUsd = records => records.reduce((total, item) => {
        const value = Number(item?.amountUsd);
        return total + (Number.isFinite(value) ? value : 0);
      }, 0);

      volumeSummary = {
        scope: 'all_indexed_activities',
        activityCount: allItems.length,
        poolSwapCount: poolSwaps.length,
        poolSwapActivityVolumeUsd: Number(sumUsd(poolSwaps).toFixed(6)),
        launchpadSwapCount: launchpadSwaps.length,
        launchpadSwapActivityVolumeUsd: Number(sumUsd(launchpadSwaps).toFixed(6)),
        combinedActivityVolumeUsd: Number((sumUsd(poolSwaps) + sumUsd(launchpadSwaps)).toFixed(6)),
        walletTradingVolumeUsd: null,
        activityTypeCounts: allItems.reduce((counts, item) => {
          const kind = annotateActivity(item).kind;
          counts[kind] = (counts[kind] || 0) + 1;
          return counts;
        }, {}),
        unknownTypenames: allItems.reduce((counts, item) => {
          if (item && typeof item === 'object' && annotateActivity(item).kind === 'unknown') {
            const name = typeof item.__typename === 'string' && item.__typename ? item.__typename : '(missing __typename)';
            counts[name] = (counts[name] || 0) + 1;
          }
          return counts;
        }, {}),
        unpricedSwapCount: [...poolSwaps, ...launchpadSwaps].filter(item => item?.amountUsd === null || item?.amountUsd === undefined || item?.amountUsd === "" || !Number.isFinite(Number(item.amountUsd))).length,
        complete: totalCountKnown && allItems.length >= totalCount && totalCount <= 500 * summaryTake,
        note: 'This is the sum of indexed swap activity amountUsd values. Multi-hop and split-route transactions may be counted across multiple pools. It is not verified wallet-level trading volume. Events are not deduplicated by transaction hash.'
      };
    }

    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph · userActivities',
      checkedAt: new Date().toISOString(),
      wallet: address,
      activities,
      chainScope: chainScope(address),
      pageChainIds,
      volumeSummary,
      pagination: {
        totalCount: page.totalCount ?? null,
        pageSize: page.pageSize ?? take,
        currentPage: page.currentPage ?? Math.floor(skip / take) + 1,
        totalPages: page.totalPages ?? null,
        hasPreviousPage: page.hasPreviousPage ?? skip > 0,
        hasNextPage: page.hasNextPage ?? false
      },
      methodology: {
        volume: 'Activity volume is the sum of indexed swap records. Multi-hop and split-route transactions may be counted across multiple pools. This is not verified wallet-level trading volume.',
        chain: 'Chain IDs are taken from each activity originAddress and preserved exactly. The indexer has been observed returning records from other chains; this is not a guaranteed protocol rule and a matching hexadecimal address does not prove common control.',
        evidence: 'A transaction hash is an indexed reference, not independent proof of receipt success, finality, or legal ownership. Block number, log index, and receipt status may be unavailable. Events sharing a transaction hash are preserved and are never deduplicated by hash alone.',
        marketplace: 'A listing is an asking price, not a sale; a cancellation is a withdrawn ask; only a distinct purchase activity is treated as a completed sale. The upstream buyer field is preserved and is not evidence of a counterparty on a listing.',
        note: 'This endpoint returns indexed Doma userActivities records for the supplied wallet. It does not claim to represent every raw chain transaction.'
      }
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: 'Could not retrieve detailed wallet activity from Doma Subgraph.',
      diagnostic: error?.name === 'AbortError'
        ? 'Doma upstream request timed out after 8 seconds.'
        : String(error?.message || 'Unknown upstream error').slice(0, 240)
    });
  }
}
