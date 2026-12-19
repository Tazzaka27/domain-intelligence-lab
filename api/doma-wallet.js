export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });

  const input = typeof req.query.address === 'string' ? req.query.address.trim() : '';
  const plain = /^0x[a-fA-F0-9]{40}$/;
  const caip = /^eip155:[0-9]+:0x[a-fA-F0-9]{40}$/;
  if (!plain.test(input) && !caip.test(input)) {
    return res.status(400).json({ ok: false, error: 'Enter a valid EVM wallet address.' });
  }

  const address = caip.test(input) ? input : 'eip155:97477:' + input;
  const query = `
    query DomainScopeWalletCoverage($addresses: [AddressCAIP10!]!, $walletAddress: AddressCAIP10!) {
      all: userActivities(addresses: $addresses, take: 1, skip: 0) {
        totalCount
      }
      defi: userActivities(addresses: $addresses, categories: [DEFI], take: 1, skip: 0) {
        totalCount
      }
      marketplace: userActivities(addresses: $addresses, categories: [MARKETPLACE], take: 1, skip: 0) {
        totalCount
      }
      transfers: userActivities(addresses: $addresses, categories: [TRANSFERS], take: 1, skip: 0) {
        totalCount
      }
      leaderboard: leaderboardActivities(walletAddress: $walletAddress, take: 1, skip: 0) {
        totalCount
      }
    }
  `;

  try {
    const response = await fetch('https://api.doma.xyz/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey },
      body: JSON.stringify({ query, variables: { addresses: [address], walletAddress: address } })
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok || payload?.errors?.length || !payload?.data?.all) {
      return res.status(502).json({
        ok: false,
        error: 'Doma wallet activity query failed. Category coverage could not be verified.',
        upstreamStatus: response.status
      });
    }

    const count = value => Number(value?.totalCount || 0);
    const data = payload.data;
    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph · userActivities',
      checkedAt: new Date().toISOString(),
      wallet: address,
      indexedActivityCount: count(data.all),
      activityBreakdown: {
        defi: count(data.defi),
        marketplace: count(data.marketplace),
        transfers: count(data.transfers)
      },
      leaderboardEventCount: count(data.leaderboard),
      rank: null,
      methodology: {
        status: 'VALIDATION — NO RANK ASSIGNED',
        volume: 'Not verified. No trading-volume value is reported until swap activity fields, token decimals, price source, and wallet attribution are validated.',
        note: 'The all-category count is the Doma Subgraph userActivities total. DEFI includes swap and liquidity activity; MARKETPLACE includes listings, cancellations, purchases, and offers; TRANSFERS includes currency transfers. Category counts are subsets of the all-category feed and must not be added to it. Leaderboard activity is a separate points feed and may overlap. These indexed records are not guaranteed to equal every raw blockchain transaction or every quest/campaign counter.'
      }
    });
  } catch {
    return res.status(502).json({ ok: false, error: 'Doma wallet lookup is temporarily unavailable.' });
  }
}