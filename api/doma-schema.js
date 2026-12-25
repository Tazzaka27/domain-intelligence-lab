import { enforceRateLimit } from "../lib/guard.js";
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!enforceRateLimit(req, res, { limit: 6, scope: "doma-schema" })) return;

  if (req.query?.mode === "status") {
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

  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: 'DOMA_API_KEY is not configured.' });
  }

  const query = `
    query DomainScopeSchemaDiscovery {
      __schema {
        queryType {
          fields {
            name
            description
            args {
              name
              description
              type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
            }
            type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
          }
        }
      }
      namesResponse: __type(name: "PaginatedNamesResponse") {
        name
        fields {
          name
          description
          type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
        }
      },
      nameActivitiesResponse: __type(name: "PaginatedNameActivitiesResponse") {
        name
        fields {
          name
          description
          type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
        }
      },
      nameActivityModel: __type(name: "NameActivityModel") {
        name
        fields {
          name
          description
          type { kind name ofType { kind name ofType { kind name ofType { kind name } } } }
        }
      },
      nameActivity: __type(name: "NameActivity") {

        name
        fields {
          name
          description
          args {
            name
            type { kind name ofType { kind name ofType { kind name } } }
          }
          type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
        }
      },

      leaderboardModel: __type(name: "LeaderboardModel") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      paginatedLeaderboardResponse: __type(name: "PaginatedLeaderboardResponse") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      leaderboardActivityModel: __type(name: "LeaderboardActivityModel") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      paginatedLeaderboardActivitiesResponse: __type(name: "PaginatedLeaderboardActivitiesResponse") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      walletLevelModel: __type(name: "WalletLevelModel") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      weeklyRewardTierModel: __type(name: "WeeklyRewardTierModel") {
        name
        fields { name description type { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
      },
      nameModel: __type(name: "NameModel") {
        name
        fields {
          name
          description
          type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }
        }
      }
    }
  `;

  try {
    const upstream = await fetch('https://api.doma.xyz/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey },
      body: JSON.stringify({ query })
    });
    const payload = await upstream.json().catch(() => null);

    if (!upstream.ok || payload?.errors?.length || !payload?.data?.__schema) {
      return res.status(upstream.status || 502).json({
        ok: false,
        error: 'Could not inspect the Doma GraphQL schema.',
        upstreamStatus: upstream.status
      });
    }

    return res.status(200).json({
      ok: true,
      service: 'Doma Multi-Chain Subgraph',
      checkedAt: new Date().toISOString(),
      queryFields: payload.data.__schema.queryType.fields,
      namesResponse: payload.data.namesResponse,
      nameModel: payload.data.nameModel,
      leaderboardModel: payload.data.leaderboardModel,
      paginatedLeaderboardResponse: payload.data.paginatedLeaderboardResponse,
      leaderboardActivityModel: payload.data.leaderboardActivityModel,
      paginatedLeaderboardActivitiesResponse: payload.data.paginatedLeaderboardActivitiesResponse,
      walletLevelModel: payload.data.walletLevelModel,
      weeklyRewardTierModel: payload.data.weeklyRewardTierModel
    });
  } catch {
    return res.status(502).json({ ok: false, error: 'Could not reach Doma Subgraph.' });
  }
}
