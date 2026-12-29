# Wallet Explorer — Chain Capability Audit

**Audit date:** 2026-12-29  
**Repository baseline:** `main` at `2098de31992f6ac677a8284ca0e73280a4dca017` (post PR #75)  
**Scope:** Read-only capability audit for the first Wallet Explorer implementation. This document records what the repository currently implements versus what upstream providers document. It does not claim that a chain is already integrated merely because a provider supports it.

## Executive decision

Do not launch a generic "multichain wallet explorer" yet. The current codebase has:
- Doma-indexed wallet activity and Doma Season leaderboard/profile data.
- Ethereum and Base point-in-time public-RPC network observations.
- Goldsky-indexed ENS and Base Basenames domain observations.

It does **not** yet have a shared wallet-balance adapter, a normalized cross-chain wallet activity model, or a verified token/NFT portfolio source. The safest first release is a capability-labelled Wallet Explorer with a narrow initial scope, rather than implying full parity across chains.

## Repository evidence

| Network / data domain | Existing implementation | What it proves | What it does not prove |
|---|---|---|---|
| Doma | `api/doma-wallet.js`, `api/doma-wallet-activity.js`, `lib/doma-graphql.js` | Authenticated Doma GraphQL queries return indexed wallet activity counts, activity records, and Doma leaderboard/level fields. | It is not a general-purpose native/token balance API. Indexed activity is not a complete raw transaction history. |
| Ethereum | `api/domain-ecosystem.js?mode=network-pulse` | Public JSON-RPC is queried for chain ID, block number, gas price, latest block metadata and latency. Chain ID is checked against 1. | No wallet balance or wallet transaction-history endpoint is implemented here. |
| Base | `api/domain-ecosystem.js?mode=network-pulse` | Same point-in-time network checks, with chain ID checked against 8453. Goldsky indexer is also queried for Base Basenames. | Basenames indexing is not a wallet portfolio API; no Base wallet balance/history endpoint is implemented. |
| ENS / Basenames | `api/domain-ecosystem.js` | Goldsky ENS indexer search and exact-name lookup for ENS and Base Basenames. | Name search results are indexed observations, not proof of common wallet ownership or complete resolver coverage. |
| Solana | No Solana wallet adapter or Solana RPC integration found in the audited application files. | Official Solana RPC documents native account balance retrieval using `getBalance`. | Documentation support alone does not mean DomainScope has integrated, tested, or production-enabled Solana. |
| Arbitrum | No Arbitrum wallet adapter or Arbitrum network monitor found in the audited application files. | PublicNode documents an Arbitrum One RPC endpoint and standard EVM methods such as `eth_getBalance`. | An available upstream endpoint is not yet a tested DomainScope integration; provider rate limits and operational behavior still need validation. |

## Upstream capability references

These references describe provider capabilities, not DomainScope integration status:

- Alchemy Chain APIs overview: https://www.alchemy.com/docs/chains
- Alchemy supported chain list: https://www.alchemy.com/docs/reference/node-supported-chains
- Alchemy feature support by chain: https://www.alchemy.com/docs/reference/feature-support-by-chain
- Solana RPC `getBalance`: https://solana.com/developers/docs/rpc/http/getbalance
- PublicNode Ethereum RPC: https://ethereum.publicnode.com/
- PublicNode Base RPC: https://base.publicnode.com/
- PublicNode Arbitrum RPC: https://arbitrum.publicnode.com/

## Recommended staged scope

### Stage A — truthful wallet identity and native balances (partially complete)

1. Keep a capability registry per chain and per data type, not a flat list of supported chain names.
2. Ethereum and Base native balance are implemented; retain chain-ID verification and exact integer formatting.
3. Keep Doma indexed activity/rank in a separate Doma-specific section.
4. Keep native coin balance distinct from ERC-20/token holdings.
5. Expose per-section `source`, `checkedAt`, `status` (`available`, `partial`, `unavailable`) and an explanatory limitation.
6. Do not infer common ownership from the same hexadecimal address across EVM chains.

The Wallet Explorer UI copy was updated in PR #75 to distinguish Doma profile/activity from Ethereum/Base native ETH balance lookups and to state unsupported ERC-20, NFT and normalized cross-chain history scope.

Remaining Stage A work:
- Add explicit capability states for each chain/data category where the UI still relies on broad chain-level labels.
- Verify partial-provider failure and stale-response presentation in browser tests.

### Stage B — add indexed history and token data

Before adding wallet history, token balances, NFTs, or USD portfolio value, select a provider/API whose exact endpoint, chain coverage, pagination, rate limits, and plan entitlement are verified. Keep each capability independent: native balance may be available while token holdings or history are unavailable.

### Stage C — expand chains

- Arbitrum is a reasonable next EVM candidate after an actual integration smoke test and rate-limit review.
- Solana requires a separate non-EVM adapter and address validation; do not force it through EVM address/CAIP assumptions.
- Polygon, Optimism, BNB Chain, Avalanche, Monad and others remain unapproved until each required wallet capability is tested end-to-end.

## Implementation guardrails

- Read-only only. No wallet connection, private keys, signing, or transaction submission.
- Keep API credentials server-side if a paid/indexed provider is selected.
- Use bounded timeouts, rate limits, cache TTLs and explicit upstream error states.
- Preserve decimal precision for balances and token quantities; avoid converting large raw integer values to JavaScript floating-point numbers.
- A timeout or missing upstream field is `unavailable` / `unknown`, never zero.
- No fabricated historical snapshots, inferred ownership, or estimated wallet rankings.
- Add tests for valid/invalid addresses, chain-ID mismatch, RPC error envelopes, timeouts, null results, pagination and partial provider failure.

## Audit limitations

This is a repository-source and public-provider-documentation audit. It does not inspect secret environment-variable values, provider account dashboards, paid plan entitlements, or perform live wallet-address queries. Those must be verified before enabling additional providers or advertising new capabilities.
