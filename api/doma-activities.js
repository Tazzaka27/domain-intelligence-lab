import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";
import { getCachedSchemaValue } from "../lib/doma-schema-cache.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!await enforceRateLimit(req, res, { limit: 15, scope: "doma-activities" })) return;

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });
  }

  const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  const skipValue = Number.parseInt(req.query.skip, 10);
  const takeValue = Number.parseInt(req.query.take, 10);
  const skip = Number.isFinite(skipValue) ? Math.max(0, skipValue) : 0;
  const take = Number.isFinite(takeValue) ? Math.min(50, Math.max(1, takeValue)) : 20;

  if (!name || name.length > 100 || /[<>{}]/.test(name)) {
    return res.status(400).json({ ok: false, error: 'Enter one valid domain name.' });
  }

  const endpoint = 'https://api.doma.xyz/graphql';
  const postGraphQL = async (query, variables = {}) => {
    const { response, payload } = await fetchDomaGraphQL({ apiKey, query, variables });
    if (!response.ok || payload?.errors?.length) {
      throw new Error('Doma Subgraph request failed.');
    }
    return payload?.data;
  };

  const unwrap = type => {
    let current = type;
    while (current && (current.kind === 'NON_NULL' || current.kind === 'LIST')) current = current.ofType;
    return current;
  };

  const safeName = value => /^[A-Za-z_][A-Za-z0-9_]*$/.test(value || '');
  const typeInfoCache = new Map();

  const inspectType = async typeName => {
    if (!safeName(typeName)) return null;
    if (typeInfoCache.has(typeName)) return typeInfoCache.get(typeName);
    const data = await postGraphQL(`
      query DomainScopeInspectActivityType($typeName: String!) {
        inspected: __type(name: $typeName) {
          name
          kind
          possibleTypes { name }
          fields {
            name
            args { name type { kind name ofType { kind name } } }
            type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
          }
        }
      }
    `, { typeName });
    const inspected = data?.inspected || null;
    typeInfoCache.set(typeName, inspected);
    return inspected;
  };

  const scalarSelection = async (typeName, depth = 0, visited = new Set()) => {
    if (depth > 2 || visited.has(typeName)) return [];
    const nextVisited = new Set(visited);
    nextVisited.add(typeName);
    const info = await inspectType(typeName);
    const selections = [];

    for (const field of info?.fields || []) {
      if (!safeName(field.name) || (field.args || []).length) continue;
      const type = unwrap(field.type);
      if (!type) continue;
      if (type.kind === 'SCALAR' || type.kind === 'ENUM') {
        selections.push(field.name);
      } else if (type.kind === 'OBJECT') {
        const nested = await scalarSelection(type.name, depth + 1, nextVisited);
        if (nested.length) selections.push(`${field.name} { ${nested.join(' ')} }`);
      }
    }
    return selections;
  };

  try {
    const cachedFragments = await getCachedSchemaValue(
      "name-activity-fragments:v1",
      async () => {
        const unionInfo = await inspectType('NameActivity');
        if (!unionInfo || unionInfo.kind !== 'UNION' || !unionInfo.possibleTypes?.length) {
          throw new Error('NameActivity union is unavailable.');
        }

        const builtFragments = [];
        for (const possibleType of unionInfo.possibleTypes) {
          if (!safeName(possibleType.name)) continue;
          const fields = await scalarSelection(possibleType.name);
          if (fields.length) {
            builtFragments.push(`... on ${possibleType.name} { ${fields.join(' ')} }`);
          }
        }
        if (!builtFragments.length) throw new Error('No selectable activity fields found.');
        return builtFragments;
      },
      {
        validate: value => Array.isArray(value) && value.length > 0,
        name: "doma-name-activity-fragments"
      }
    );
    const fragments = cachedFragments.value;
    if (!cachedFragments.cacheHit) {
      console.log("doma_schema_cache_miss", {
        key: "name-activity-fragments:v1",
        source: cachedFragments.cacheSource
      });
    }

    const query = `
      query DomainScopeNameActivities($name: String!, $skip: Int!, $take: Int!) {
        nameActivities(name: $name, skip: $skip, take: $take) {
          items {
            __typename
            ${fragments.join('\n')}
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

    const data = await postGraphQL(query, { name, skip, take });
    const page = data?.nameActivities;
    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph',
      checkedAt: new Date().toISOString(),
      domain: name,
      activities: page?.items || [],
      pagination: {
        totalCount: page?.totalCount ?? 0,
        pageSize: page?.pageSize ?? take,
        currentPage: page?.currentPage ?? Math.floor(skip / take) + 1,
        totalPages: page?.totalPages ?? 0,
        hasPreviousPage: page?.hasPreviousPage ?? skip > 0,
        hasNextPage: page?.hasNextPage ?? false
      }
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === 'AbortError'
        ? 'Doma activity lookup timed out. Please try again later.'
        : 'Could not retrieve activity history from Doma Subgraph. Please try again later.'
    });
  }
}
