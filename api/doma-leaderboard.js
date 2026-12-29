import { enforceRateLimit } from "../lib/guard.js";

export default async function handler(req, res) {
  // Wallet-specific results must not be stored in shared or browser caches.
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: 'doma-leaderboard' })) return;

  const input = typeof req.query?.walletAddress === 'string'
    ? req.query.walletAddress.trim()
    : '';
  const plain = /^0x[a-fA-F0-9]{40}$/;
  const caip = /^eip155:[0-9]+:0x[a-fA-F0-9]{40}$/;
  if (!plain.test(input) && !caip.test(input)) {
    return res.status(400).json({
      ok: false,
      error: 'Enter a valid EVM wallet address or EIP-155 CAIP-10 address.'
    });
  }
  const rawWallet = caip.test(input) ? input : 'eip155:97477:' + input;

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });
  }

  const endpoint = 'https://api.doma.xyz/graphql';
  const headers = { 'Content-Type': 'application/json', 'Api-Key': apiKey };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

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
      body: JSON.stringify({ query: introspectionQuery }),
      signal: controller.signal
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
    // Omitting seasonNumber lets Doma resolve the active season. The response
    // below reports the seasonNumber actually returned by the upstream API.
    const query = `
      query DomainScopeCurrentSeasonLeaderboard($walletAddress: AddressCAIP10!) {
        leaderboard(walletAddress: $walletAddress, scope: SEASON) {
          ${selection}
        }
      }
    `;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query, variables: { walletAddress: rawWallet } }),
      signal: controller.signal
    });
    const payload = await upstream.json().catch(() => null);

    if (!upstream.ok || payload?.errors?.length) {
      return res.status(502).json({
        ok: false,
        error: 'Doma could not return the current-season leaderboard entry.',
        upstreamStatus: upstream.status,
        details: payload?.errors?.map((item) => item.message).slice(0, 3) ?? []
      });
    }

    const leaderboard = payload?.data?.leaderboard ?? null;
    return res.status(200).json({
      ok: true,
      source: 'Doma Multi-Chain Subgraph',
      scope: 'SEASON',
      seasonNumber: leaderboard?.seasonNumber ?? null,
      walletAddress: rawWallet,
      checkedAt: new Date().toISOString(),
      data: leaderboard,
      note: 'Rank, points, and season number are returned only when supplied by Doma. No values are estimated.'
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === 'AbortError'
        ? 'Doma leaderboard lookup timed out. Please try again.'
        : 'Could not reach Doma Subgraph.'
    });
  } finally {
    clearTimeout(timeout);
  }
}
