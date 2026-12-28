import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";
import { rankIndexedNames } from "../lib/domain-match.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!enforceRateLimit(req, res, { limit: 30, scope: "doma-names" })) return;

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'Doma API key is not configured on the server.' });
  }

  const rawName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (rawName.length > 100 || /[<>{}]/.test(rawName)) {
    return res.status(400).json({ ok: false, error: 'Enter a valid domain search term.' });
  }

  const take = Math.min(Math.max(Number.parseInt(req.query.take, 10) || 10, 1), 25);
  const skip = Math.min(Math.max(Number.parseInt(req.query.skip, 10) || 0, 0), 10000);

  const query = `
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

  try {
    const { response: upstream, payload } = await fetchDomaGraphQL({
      apiKey,
      query,
      variables: { name: rawName || null, take, skip }
    });
    if (!upstream.ok || payload?.errors?.length || !payload?.data?.names) {
      return res.status(502).json({
        ok: false,
        error: 'Doma could not complete the domain query. Check the API response and schema.'
      });
    }

    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph',
      checkedAt: new Date().toISOString(),
      ...payload.data.names,
      exactMatchInPage: (payload.data.names.items || []).some(item => String(item.name || "").toLowerCase() === rawName.toLowerCase()),
      items: rankIndexedNames(payload.data.names.items, rawName)
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === 'AbortError'
        ? 'Doma domain search timed out. Please try again.'
        : 'Could not reach Doma Subgraph.'
    });
  }
}
