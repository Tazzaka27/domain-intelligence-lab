import assert from 'node:assert/strict';
import { fetchDomaGraphQL } from '../lib/doma-graphql.js';

const originalFetch = globalThis.fetch;

try {
  let capturedRequest;
  globalThis.fetch = async (url, options) => {
    capturedRequest = { url, options };
    return new Response(JSON.stringify({ data: { __typename: 'Query' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const result = await fetchDomaGraphQL({
    apiKey: 'test-only-not-a-real-key',
    query: 'query TimeoutHelperTest { __typename }'
  });

  assert.equal(capturedRequest.url, 'https://api.doma.xyz/graphql');
  assert.equal(capturedRequest.options.method, 'POST');
  assert.equal(capturedRequest.options.headers['Api-Key'], 'test-only-not-a-real-key');
  assert.ok(capturedRequest.options.signal instanceof AbortSignal);
  assert.equal(result.response.status, 200);
  assert.deepEqual(result.payload, { data: { __typename: 'Query' } });

  globalThis.fetch = (_url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });

  await assert.rejects(
    fetchDomaGraphQL({
      apiKey: 'test-only-not-a-real-key',
      query: 'query TimeoutHelperTest { __typename }',
      timeoutMs: 10
    }),
    error => error?.name === 'AbortError'
  );

  globalThis.fetch = async (_url, { signal }) => ({
    status: 200,
    ok: true,
    json: () => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    })
  });

  await assert.rejects(
    fetchDomaGraphQL({
      apiKey: 'test-only-not-a-real-key',
      query: 'query TimeoutBodyTest { __typename }',
      timeoutMs: 10
    }),
    error => error?.name === 'AbortError'
  );
} finally {
  globalThis.fetch = originalFetch;
}

console.log('Doma GraphQL timeout tests passed.');
