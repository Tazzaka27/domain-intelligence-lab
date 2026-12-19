export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const rawWallet = typeof req.query?.walletAddress === 'string'
    ? req.query.walletAddress.trim()
    : '';

  if (!/^[a-z0-9-]+:[a-zA-Z0-9-]+:.+$/i.test(rawWallet)) {
    return res.status(400).json({
      ok: false,
      error: 'walletAddress must use CAIP-10 format: namespace:chain:address.'
    });
  }

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });
  }

  const endpoint = 'https://api.doma.xyz/graphql';
  const headers = { 'Content-Type': 'application/json', 'Api-Key': apiKey };

  try {
    const introspectionQuery = `
      query DomainScopeLeaderboardFields {
        leaderboard: __type(name: "LeaderboardModel") {
          fields {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
        }
      }
    `;

    const schemaResponse = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: introspectionQuery })
    });
    const schemaPayload = await schemaResponse.json().catch(() => null);

    if (!schemaResponse.ok || schemaPayload?.errors?.length) {
      return res.status(502).json({
        ok: false,
        error: 'Could not inspect Doma leaderboard fields.',
        upstreamStatus: schemaResponse.status
      });
    }

    const fields = schemaPayload?.data?.leaderboard?.fields ?? [];
    const scalarFields = fields.filter((field) => {
      let type = field.type;
      while (type?.ofType) type = type.ofType;
      return type && ['SCALAR', 'ENUM'].includes(type.kind)
        && /^[A-Za-z_][A-Za-z0-9_]*$/.test(field.name);
    });

    if (!scalarFields.length) {
      return res.status(502).json({ ok: false, error: 'Doma returned no readable leaderboard fields.' });
    }

    const selection = scalarFields.map((field) => field.name).join('\n');
    const query = `
      query DomainScopeSeasonOneLeaderboard($walletAddress: AddressCAIP10!) {
        leaderboard(walletAddress: $walletAddress, scope: SEASON, seasonNumber: 1) {
          ${selection}
        }
      }
    `;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables: { walletAddress: rawWallet } })
    });
    const payload = await upstream.json().catch(() => null);

    if (!upstream.ok || payload?.errors?.length) {
      return res.status(502).json({
        ok: false,
        error: 'Doma could not return the Season 1 leaderboard entry.',
        upstreamStatus: upstream.status,
        details: payload?.errors?.map((item) => item.message).slice(0, 3) ?? []
      });
    }

    return res.status(200).json({
      ok: true,
      source: 'Doma Multi-Chain Subgraph',
      scope: 'SEASON',
      seasonNumber: 1,
      walletAddress: rawWallet,
      checkedAt: new Date().toISOString(),
      data: payload?.data?.leaderboard ?? null,
      note: 'Rank and points are returned only when supplied by Doma. No values are estimated.'
    });
  } catch {
    return res.status(502).json({ ok: false, error: 'Could not reach Doma Subgraph.' });
  }
}
