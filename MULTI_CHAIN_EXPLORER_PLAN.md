# DomainScope Multi-Chain Explorer — MVP Plan

Status: planning only. Do not deploy or merge until Network Pulse has passed local runtime tests and the user approves implementation.

## Product goal

Give people and MCP-compatible AI clients one read-only place to inspect supported public blockchain networks. Every observation must identify its chain, source, retrieval time, and limitations. The explorer must never imply that a chain is healthy based on a single successful RPC call.

## Relationship to Network Pulse

- Network Pulse remains the first operational milestone and must be tested locally before this feature is implemented.
- Reuse the existing `api/domain-ecosystem.js` Vercel function with a new explicit mode (proposed: `mode=multi-chain`) rather than adding a new API route/function.
- Share a small internal RPC helper only if it reduces duplication without making the existing ENS/Basenames lookup harder to maintain.
- Preserve existing `mode=network-pulse` and default ENS/Basenames behavior unchanged.
- Keep separate rate-limit scopes, but remember the existing global `domain-ecosystem` limit also applies.

## Proposed network rollout

Do not launch all five networks at once. Start with the two networks already used by Network Pulse, then expand only after their data contract and operational behavior are stable.

| Rollout | Network | Chain ID | Type | Native asset | Recommended RPC candidate | Explorer |
|---|---|---:|---|---|---|---|
| MVP | Ethereum | 1 | L1 | ETH | https://ethereum-rpc.publicnode.com | https://etherscan.io |
| MVP | Base | 8453 | L2 rollup | ETH | https://mainnet.base.org | https://basescan.org |
| Expansion 1 | Arbitrum One | 42161 | L2 rollup | ETH | https://arb1.arbitrum.io/rpc | https://arbiscan.io |
| Expansion 1 | OP Mainnet | 10 | L2 rollup | ETH | https://mainnet.optimism.io | https://explorer.optimism.io |
| Expansion 2 | Polygon PoS | 137 | EVM-compatible PoS chain | POL | https://polygon.drpc.org | https://polygonscan.com |

Each expansion is separately gated by endpoint policy review, same-region live probes, chain-ID verification, rate-limit behavior, and a successful mocked test suite. A network may be listed as planned without being enabled in the live product.

### RPC source notes

The endpoints above are documented public candidates, not production-grade service commitments. Ethereum's PublicNode endpoint is free without an account but shared and rate-limited. Base's official public endpoint is free, rate-limited, and best-effort, and its docs say it is not suitable for production apps. Arbitrum documents its public RPC for general use but provides no uptime, latency, or rate-limit guarantees. OP Mainnet's official public RPC is rate-limited. Polygon's official developer documentation lists dRPC as a public RPC and warns that public RPCs may have rate limits or traffic restrictions.

Use server-side calls from the existing API. Never expose provider secrets or place arbitrary user-supplied RPC URLs into fetch requests. A secondary endpoint may be added only after its owner documents the endpoint and its usage policy; do not silently rotate between providers and mix their latency observations.

Before implementation, run a controlled probe for each endpoint from the same server-side environment, verify `eth_chainId`, `eth_blockNumber`, `eth_getBlockByNumber`, and `eth_gasPrice`, and record success/failure, response latency, and HTTP status. This is a readiness check, not an uptime guarantee.

Official references:
- Ethereum JSON-RPC overview: https://ethereum.org/developers/docs/apis/json-rpc/
- PublicNode Ethereum endpoint and shared-rate-limit notes: https://ethereum.publicnode.com/
- Base network details and public RPC limitations: https://docs.base.org/get-started/connect-to-base
- Arbitrum One public RPC and operational caveats: https://docs.arbitrum.io/chain-info
- OP Mainnet network details and public RPC limitations: https://docs.optimism.io/op-mainnet/network-information/connecting-to-op
- Polygon PoS RPC endpoints and POL gas token: https://docs.polygon.technology/pos/reference/rpc-endpoints

Monad is a later candidate. Add it only after its network identity, public RPC policy, and stable endpoint are independently verified.

## MVP scope

1. Enable only Ethereum and Base initially; keep later networks disabled until their expansion gates pass.
2. Network overview cards: network name, chain ID, network category, native asset, explorer link, and current availability.
3. Live public-RPC observations: latest block number, block timestamp/age, request latency, and RPC-reported gas price where the network supports the same method.
4. Per-network source URL and `checkedAt` timestamp.
5. Explicit states: `online`, `degraded`, and `unavailable`. One network failing must not hide healthy results from other networks.
6. Manual refresh and modest polling interval; do not poll aggressively.
7. Accessible responsive UI matching DomainScope's existing navy/turquoise/blue identity.
8. MCP read-only tool (proposed: `web3_multi_chain_status`) with a bounded optional network filter. The tool must return the same provenance and limitations as the HTTP API.

## Explicitly out of scope for MVP

- Wallet connection, transaction signing, broadcasting, or private-key handling.
- Transaction submission or any write operation.
- Portfolio balances, token prices, DeFi positions, bridge tracking, or arbitrary contract calls.
- Claiming decentralization, security, uptime SLA, finality, or canonical chain health from a public RPC snapshot.
- Adding new Vercel function routes.
- Adding paid APIs or mandatory API keys.

## Data contract (proposed)

Top-level fields:
- `ok`
- `checkedAt` (ISO-8601 UTC)
- `sourceType: "public-rpc"`
- `status` (`operational | degraded | unavailable`)
- `summary` (`networksChecked`, `networksOnline`)
- `networks[]`
- `methodology`

Each network record:
- `id`, `name`, `chainId`, `networkType`, `nativeAsset`
- `status`
- `blockNumber`, `blockTimestamp`, `blockAgeSeconds`
- `gasPriceGwei` only when the value is valid and meaningful; otherwise null or omitted
- `latencyMs`
- `rpcSource`, `explorerUrl`
- `error` as a safe generic message on failure (never expose upstream stack traces)

## Reliability and security requirements

- Verify `eth_chainId` for every endpoint and compare it to the configured expected chain ID.
- Validate hexadecimal RPC results before converting them; reject unsafe block numbers, invalid timestamps, negative values, and malformed payloads.
- Use per-network AbortController timeouts and cancel outstanding requests after a network fails.
- Run network checks concurrently, but bound the number of configured networks.
- Treat partial failures as degraded service, not total failure.
- Do not trust arbitrary user-supplied RPC URLs. The first release uses a fixed server-side allowlist.
- Do not return raw upstream errors, credentials, internal IPs, or stack traces.
- Apply rate limits and short shared caching. Avoid a browser refresh storm.
- Make clear that latency is measured from the API region and is not the user's latency.
- Make clear that block age is an observation, not a finality guarantee.
- Gas prices across L1/L2 networks are not directly comparable total transaction fees. Do not create a cross-chain “cheapest network” ranking from `eth_gasPrice` alone.

## Test plan before release

1. Every provider returns its expected chain ID.
2. Healthy responses produce valid block metadata and bounded latency.
3. Wrong chain ID marks only that network unavailable.
4. One provider timing out or returning HTTP 5xx leaves other networks visible and sets overall status to degraded.
5. Malformed JSON, missing result, invalid hex, unsafe block number, and invalid timestamp are rejected safely.
6. POST is rejected; only GET is supported.
7. Rate limits and cache headers are verified.
8. MCP tool returns the same schema, source metadata, and partial-failure behavior as the API.
9. Existing ENS/Basenames mode and Network Pulse tests remain green.
10. Browser checks cover mobile layout, refresh state, accessibility, and no console errors.

## Delivery sequence

1. Finish Network Pulse local tests and review the actual production-safe behavior.
2. Verify provider policies and chain IDs for the five proposed networks.
3. Implement the API mode and mocked tests in the existing API function.
4. Add the responsive page and safe DOM rendering.
5. Add the MCP tool and documentation.
6. Run the full project check suite locally.
7. Review the diff and test evidence with the user.
8. Only after explicit approval, prepare a production release.

## Brand and operating constraints

- Keep the DomainScope palette: `#07111b`, `#0d1c29`, `#5bd6c5`, `#79b8ff`; never use yellow.
- Reuse the official DomainScope logo and existing site components.
- Keep the feature read-only, transparent, source-backed, and free-first.
- Do not fabricate agent visits, network statistics, or adoption metrics.


## Current Network Pulse endpoint alignment review

Verified against the implementation on the planning branch:

- Ethereum Network Pulse currently uses `https://ethereum-rpc.publicnode.com`.
- Base Network Pulse currently uses `https://base-rpc.publicnode.com`.
- The Base endpoint is confirmed by PublicNode's own Base endpoint page as its Mainnet HTTPS JSON-RPC URL; PublicNode describes it as shared and rate-limited.
- The Multi-Chain Explorer table lists `https://mainnet.base.org` as the official Base public RPC candidate. This is a separate provider endpoint and must not be described as the endpoint currently used by Network Pulse.
- Do not switch the Network Pulse Base endpoint as part of this planning update. First compare both endpoints from the same runtime after the user completes local testing. Record chain ID, method support, response latency, HTTP errors/rate limits, and observed block metadata.
- Keep the source URL visible in every result so users can distinguish which provider produced the observation.
- A successful point-in-time probe does not establish uptime, reliability, or an SLA.

Decision gate: choose a single documented Base endpoint for the first Multi-Chain Explorer release only after the controlled comparison. Do not silently rotate providers or combine their latency measurements.


## Pre-implementation review findings (2026-12-26)

Reviewed the current Network Pulse API, page, client script, smoke checks, and expansion roadmap. These are review notes only; no Network Pulse runtime code was changed.

1. **Provider provenance is returned by the API but not yet shown on each UI card.** The API includes a per-network `source` URL, while `assets/network-pulse.js` currently renders chain ID, status, block metrics, and block timestamp without rendering that source URL. Before calling the dashboard release-ready, display a safe, human-readable provider/source link for each network (and a clear unavailable state when the source did not return usable data).
2. **The API-level timestamp and per-network latency should remain distinct.** Keep the top-level `checkedAt` visible as the retrieval time and the per-network latency as a measurement from the API runtime, not the visitor's device.
3. **Rate limiting is layered.** The existing `domain-ecosystem` handler applies a shared 8-request/minute limit before the Network Pulse-specific 12-request/minute limit. Effective requests are therefore also constrained by the shared 8/minute bucket. Any future polling or refresh guidance must respect the tighter shared limit and avoid multiple overlapping requests.
4. **The page currently polls every 30 seconds.** Keep this only if the local runtime test confirms the shared limit behavior is acceptable; consider a longer interval or server-side cache-aware refresh if real users would otherwise share the same rate-limit bucket.
5. **The page's status text should not overstate network health.** “All networks responding” means the configured public RPC calls returned valid observations at check time; it is not a chain-health, finality, or uptime guarantee.

Release gate: after local testing, decide whether to expose source links and adjust refresh behavior before treating Network Pulse as complete. Preserve the existing API response shape unless a separately tested compatibility change is justified.
