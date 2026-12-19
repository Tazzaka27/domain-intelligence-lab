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

  const unwrapType = type => {
    let current = type;
    while (current && !current.name && current.ofType) current = current.ofType;
    return current?.name || null;
  };

  try {
    // Discover the activity model from the live NameModel schema instead of
    // assuming field names that may change between Subgraph versions.
    const schema = await postGraphQL(`
      query DomainScopeActivitySchema {
        nameModel: __type(name: "NameModel") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
          }
        }
      }
    `);

    const activityField = schema?.nameModel?.fields?.find(field => field.name === 'activities');
    const activityTypeName = unwrapType(activityField?.type);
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

    const activitySchema = await postGraphQL(`
      query DomainScopeActivityFields {
        activityModel: __type(name: "${activityTypeName}") {
          name
          fields {
            name
            description
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
      }
    `);

    const activityModel = activitySchema?.activityModel;
    const fields = (activityModel?.fields || []).filter(field => {
      let type = field.type;
      while (type && (type.kind === 'NON_NULL' || type.kind === 'LIST')) type = type.ofType;
      return type && (type.kind === 'SCALAR' || type.kind === 'ENUM');
    });
    if (!fields.length) {
      return res.status(200).json({
        ok: true,
        source: 'Doma Mainnet Subgraph',
        checkedAt: new Date().toISOString(),
        domain: name,
        activities: [],
        notice: 'The activity model has no directly queryable scalar fields.'
      });
    }

    const selection = fields.map(field => field.name).join(' ');
    const result = await postGraphQL(`
      query DomainScopeDomainActivities {
        names(name: "${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}", take: 1, skip: 0) {
          items {
            name
            activities { ${selection} }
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
      activityType: activityModel?.name || activityTypeName,
      availableFields: fields.map(field => field.name),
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
