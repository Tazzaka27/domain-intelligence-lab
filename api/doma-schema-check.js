export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, errorCode: "DOMA_API_KEY_MISSING" });
  const query = "query DomainScopeSchemaCheck { __schema { queryType { fields { name args { name type { kind name ofType { kind name ofType { kind name } } } } type { kind name ofType { kind name } } } } } }";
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
    const fields = payload?.data?.__schema?.queryType?.fields || [];
    return res.status(200).json({ ok: true, endpoint: "https://api.doma.xyz/graphql", queryFields: fields.map(field => ({ name: field.name, args: field.args.map(arg => ({ name: arg.name, type: arg.type.name || arg.type.ofType?.name || arg.type.kind })), returnType: field.type.name || field.type.ofType?.name || field.type.kind })).filter(field => /activit|token|name/i.test(field.name)) });
  } catch (error) {
    return res.status(200).json({ ok: false, errorCode: error?.name === "TimeoutError" ? "DOMA_TIMEOUT" : "DOMA_NETWORK_ERROR" });
  }
}
