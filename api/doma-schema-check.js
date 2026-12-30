export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, errorCode: "DOMA_API_KEY_MISSING" });
  const query = 'query DomainScopeSchemaCheck { tokenActivitiesType: __type(name: "PaginatedTokenActivitiesResponse") { name fields { name type { kind name ofType { kind name ofType { kind name } } } } } tokenActivityCandidates: __schema { types { name kind } } }';
  try {
    const response = await fetch("https://api.doma.xyz/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Api-Key": apiKey, Accept: "application/json" },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(9000)
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) return res.status(200).json({ ok: false, errorCode: "DOMA_HTTP_" + response.status });
    if (payload?.errors?.length) return res.status(200).json({ ok: false, errorCode: "DOMA_GRAPHQL_ERROR", errors: payload.errors.map(item => item.message).slice(0, 5) });
    const types = payload?.data?.tokenActivityCandidates?.types || [];
    return res.status(200).json({ ok: true, endpoint: "https://api.doma.xyz/graphql", responseType: payload?.data?.tokenActivitiesType, activityTypes: types.filter(item => /activity|token/i.test(item.name)) });
  } catch (error) {
    return res.status(200).json({ ok: false, errorCode: error?.name === "TimeoutError" ? "DOMA_TIMEOUT" : "DOMA_NETWORK_ERROR" });
  }
}
