const DOMA_GRAPHQL_ENDPOINT = 'https://api.doma.xyz/graphql';
const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Send one authenticated Doma GraphQL request.
 * The timeout covers both receiving the response and consuming its JSON body.
 */
export async function fetchDomaGraphQL({ apiKey, query, variables = {}, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(DOMA_GRAPHQL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': apiKey
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      if (error?.name === 'AbortError' || controller.signal.aborted) throw error;
    }

    return { response, payload };
  } finally {
    clearTimeout(timeout);
  }
}
