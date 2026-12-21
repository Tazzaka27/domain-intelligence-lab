import { enforceRateLimit } from "./_lib/guard.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!enforceRateLimit(req, res, { limit: 10, scope: "doma-status" })) return;

  const apiKey = process.env.DOMA_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'DOMA_API_KEY is not configured for this deployment.'
    });
  }

  try {
    const response = await fetch('https://api.doma.xyz/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': apiKey
      },
      body: JSON.stringify({
        query: 'query DomainScopeConnectionTest { __typename }'
      })
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        error: 'Doma Subgraph rejected the connection test.',
        upstreamStatus: response.status
      });
    }

    if (payload?.errors?.length) {
      return res.status(502).json({
        ok: false,
        error: 'Doma returned a GraphQL error during the connection test.'
      });
    }

    return res.status(200).json({
      ok: true,
      service: 'Doma Multi-Chain Subgraph',
      network: 'mainnet',
      message: 'Authenticated connection successful.',
      checkedAt: new Date().toISOString(),
      data: payload?.data ?? null
    });
  } catch {
    return res.status(502).json({
      ok: false,
      error: 'Could not reach the Doma Subgraph.'
    });
  }
}
