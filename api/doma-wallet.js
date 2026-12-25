import { enforceRateLimit } from "../lib/guard.js";
import { fetchDomaGraphQL } from "../lib/doma-graphql.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!enforceRateLimit(req, res, { limit: 12, scope: "doma-wallet" })) return;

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
    query DomainScopeWalletRank($addresses: [AddressCAIP10!]!, $walletAddress: AddressCAIP10!) {
      all: userActivities(addresses: $addresses, take: 1, skip: 0) { totalCount }
      defi: userActivities(addresses: $addresses, categories: [DEFI], take: 1, skip: 0) { totalCount }
      marketplace: userActivities(addresses: $addresses, categories: [MARKETPLACE], take: 1, skip: 0) { totalCount }
      transfers: userActivities(addresses: $addresses, categories: [TRANSFERS], take: 1, skip: 0) { totalCount }
      leaderboard(walletAddress: $walletAddress, scope: SEASON) {
        walletAddress
        rank
        points
        weeklyPoints
        seasonPoints
        totalEntries
        scope
        seasonNumber
        level
        currentLevelThreshold
        nextLevel
        nextThreshold
        pointsMultiplier
      }
      walletLevels { level threshold bonusPoints }
    }
  `;

  try {
    const { response, payload } = await fetchDomaGraphQL({
      apiKey,
      query,
      variables: { addresses: [address], walletAddress: address }
    });

    if (!response.ok || payload?.errors?.length || !payload?.data?.all) {
      return res.status(502).json({
        ok: false,
        error: 'Doma wallet and leaderboard query failed.',
        upstreamStatus: response.status
      });
    }

    const data = payload.data;
    const count = value => {
      if (value?.totalCount === null || value?.totalCount === undefined) return null;
      const parsed = Number(value.totalCount);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const leaderboard = data.leaderboard || null;
    const labels = {
      TENANT: 'Tenant',
      LANDLORD: 'Landlord',
      DEVELOPER: 'Developer',
      MOGUL: 'Mogul',
      TYCOON: 'Tycoon',
      BARON: 'Baron'
    };
    const points = leaderboard?.seasonPoints ?? leaderboard?.points ?? null;
    const currentThreshold = leaderboard?.currentLevelThreshold ?? null;
    const nextThreshold = leaderboard?.nextThreshold ?? null;
    const pointsToNextLevel = points !== null && nextThreshold !== null
      ? Math.max(0, Number(nextThreshold) - Number(points))
      : null;
    const progressPercent = points !== null && currentThreshold !== null && nextThreshold !== null &&
      Number(nextThreshold) > Number(currentThreshold)
      ? Math.max(0, Math.min(100,
          ((Number(points) - Number(currentThreshold)) /
          (Number(nextThreshold) - Number(currentThreshold))) * 100))
      : (leaderboard?.level === 'BARON' ? 100 : null);

    const officialLevels = (data.walletLevels || []).map(item => ({
      level: item.level,
      label: labels[item.level] || item.level,
      threshold: item.threshold,
      bonusPoints: item.bonusPoints
    }));

    return res.status(200).json({
      ok: true,
      source: 'Doma Mainnet Subgraph · userActivities + leaderboard + walletLevels',
      checkedAt: new Date().toISOString(),
      wallet: address,
      indexedActivityCount: count(data.all),
      activityBreakdown: {
        defi: count(data.defi),
        marketplace: count(data.marketplace),
        transfers: count(data.transfers)
      },
      rank: leaderboard ? {
        source: 'Doma Subgraph leaderboard',
        scope: leaderboard.scope,
        seasonNumber: leaderboard.seasonNumber,
        rank: leaderboard.rank,
        totalEntries: leaderboard.totalEntries,
        points,
        seasonPoints: leaderboard.seasonPoints,
        weeklyPoints: leaderboard.weeklyPoints,
        level: leaderboard.level,
        levelLabel: labels[leaderboard.level] || leaderboard.level,
        currentLevelThreshold: currentThreshold,
        nextLevel: leaderboard.nextLevel,
        nextLevelLabel: labels[leaderboard.nextLevel] || leaderboard.nextLevel,
        nextThreshold,
        pointsToNextLevel,
        progressPercent,
        pointsMultiplier: leaderboard.pointsMultiplier
      } : null,
      officialLevels,
      methodology: {
        rank: 'Doma level and leaderboard position are returned by the Doma Mainnet Subgraph leaderboard query using SEASON scope. Level thresholds and bonus points are returned by walletLevels.',
        activity: 'Indexed activity counts are separate from Doma leaderboard points and are not used to infer wallet level.'
      }
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === 'AbortError'
        ? 'Doma wallet lookup timed out. Please try again.'
        : 'Doma wallet lookup is temporarily unavailable.'
    });
  }
}
