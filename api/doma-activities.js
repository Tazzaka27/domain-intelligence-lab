export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });
  }

  const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
  if (!name || name.length > 100 || /[<>{}]/.test(name)) {
    return res.status(400).json({ ok: false, error: 'Enter one valid domain name.' });
  }

  const endpoint = 'https://api.doma.xyz/graphql';
  const headers = { 'Content-Type': 'application/json', 'Api-Key': apiKey };
  const postGraphQL = async query => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query })
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.errors?.length) {
      throw new Error('Doma Subgraph rejected the activity query.');
    }
    return payload?.data;
  };

  const namedType = type => {
    let current = type;
    while (current && !current.name && current.ofType) current = current.ofType;
    return current?.name || null;
  };

  const introspectionType = async typeName => {
    const safeName = typeName.replace(/[^_0-9A-Za-z]/g, '');
    if (!safeName) return null;
    const data = await postGraphQL(`
      query DomainScopeNestedType {
        inspected: __type(name: "${safeName}") {
          name
          kind
          fields {
            name
            args { name type { kind name ofType { kind name ofType { kind name } } } }
            type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
          }
        }
      }
    `);
    return data?.inspected || null;
  };

  // Build a selection set recursively. Doma's activity fields can be nested
  // objects rather than directly queryable scalar values.
  const buildSelection = async (typeName, visited = new Set(), depth = 0) => {
    if (depth > 4 || visited.has(typeName)) return [];
    const nextVisited = new Set(visited);
    nextVisited.add(typeName);
    const typeInfo = await introspectionType(typeName);
    const selections = [];

    for (const field of typeInfo?.fields || []) {
      if (!/^[_A-Za-z][_0-9A-Za-z]*$/.test(field.name)) continue;
      // Skip fields requiring arguments; a generic activity view cannot
      // safely guess the values those arguments need.
      if ((field.args || []).some(arg => arg.type?.kind === 'NON_NULL')) continue;
      const leaf = namedType(field.type);
      if (!leaf) continue;

      let current = field.type;
      while (current && (current.kind === 'NON_NULL' || current.kind === 'LIST')) current = current.ofType;
      if (current?.kind === 'SCALAR' || current?.kind === 'ENUM') {
        selections.push(field.name);
      } else if (current?.kind === 'OBJECT' || current?.kind === 'INTERFACE') {
        const nested = await buildSelection(leaf, nextVisited, depth + 1);
        if (nested.length) selections.push(field.name + ' { ' + nested.join(' ') + ' }');
      }
    }
    return selections;
  };

  try {
    const nameSchema = await postGraphQL(`
      query DomainScopeActivitySchema {
        nameModel: __type(name: "NameModel") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
          }
        }
      }
    `);

    const activityField = nameSchema?.nameModel?.fields?.find(field => field.name === 'activities');
    const activityTypeName = namedType(activityField?.type);
    if (!activityTypeName) {
      return res.status(200).json({
        ok: true,
        source: 'Doma Mainnet Subgraph',
        checkedAt: new Date().toISOString(),
        domain: name,
        activities: [],
        notice: 'The current NameModel schema does not expose an activities field.'
      });
    }

    const activitySelection = await buildSelection(activityTypeName);
    if (!activitySelection.length) {
      return res.status(200).json({
        ok: true,
        source: 'Doma Mainnet Subgraph',
        checkedAt: new Date().toISOString(),
        domain: name,
        activities: [],
        activityType: activityTypeName,
        notice: 'The activity type contains no queryable scalar fields within the supported nesting depth.'
      });
    }

    const domainLiteral = JSON.stringify(name);
    const result = await postGraphQL(`
      query DomainScopeDomainActivities {
        names(name: ${domainLiteral}, take: 1, skip: 0) {
          items {
            name
            activities { ${activitySelection.join(' ')} }
          }
        }
      }
    `);

    const record = result?.names?.items?.[0];
    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph',
      checkedAt: new Date().toISOString(),
      domain: record?.name || name,
      activityType: activityTypeName,
      activities: record?.activities || [],
      notice: record ? null : 'No indexed domain record was found for this name.'
    });
  } catch {
    return res.status(502).json({
      ok: false,
      error: 'Could not retrieve indexed activity history from Doma Subgraph.'
    });
  }
}
