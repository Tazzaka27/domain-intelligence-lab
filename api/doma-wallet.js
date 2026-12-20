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
    query DomainScopeWalletCoverage($addresses: [AddressCAIP10!]!) {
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
    }
  `;

  try {
    const response = await fetch('https://api.doma.xyz/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey },
      body: JSON.stringify({ query, variables: { addresses: [address] } })
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok || payload?.errors?.length || !payload?.data?.all) {
      return res.status(502).json({
        ok: false,
        error: 'Doma wallet activity query failed. Category coverage could not be verified.',
        upstreamStatus: response.status
      });
    }

    const count = value => {
      if (value?.totalCount === null || value?.totalCount === undefined) return null;
      const parsed = Number(value.totalCount);
      return Number.isFinite(parsed) ? parsed : null;
    };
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
      rank: (() => {
        const total = count(data.all);
        if (total === null) return null;
        if (total >= 100) return { tier: 'Legend', label: 'Doma Legend', description: 'A highly active wallet with a substantial indexed footprint.' };
        if (total >= 25) return { tier: 'Pioneer', label: 'Doma Pioneer', description: 'A wallet showing strong and consistent indexed activity.' };
        if (total >= 5) return { tier: 'Navigator', label: 'Doma Navigator', description: 'A wallet building meaningful activity across Doma.' };
        if (total >= 1) return { tier: 'Scout', label: 'Doma Scout', description: 'A wallet beginning to explore Doma activity.' };
        return { tier: 'Rookie', label: 'Doma Rookie', description: 'A wallet at the beginning of its Doma journey.' };
      })(),
      methodology: {
        status: 'PILOT — INTERNAL DOMAINSCOPE ACTIVITY RANK',
        rank: 'Doma Legend: 100+; Doma Pioneer: 25–99; Doma Navigator: 5–24; Doma Scout: 1–4; Doma Rookie: 0 indexed userActivities. These are initial heuristic bands and may be recalibrated after observing a representative wallet sample.',
        volume: 'Not verified. No trading-volume value is reported until swap activity fields, token decimals, price source, and wallet attribution are validated.',
        note: 'Rank is based only on the Doma Subgraph userActivities totalCount for the wallet. It is not an official Doma rank, does not use leaderboard points, and does not measure USD volume. DEFI, MARKETPLACE and TRANSFERS are category breakdowns and may be subsets of the total; do not add them to the total. Indexed activity is not guaranteed to equal every raw blockchain transaction or campaign counter.'
      }
    });
  } catch {
    return res.status(502).json({ ok: false, error: 'Doma wallet lookup is temporarily unavailable.' });
  }
}