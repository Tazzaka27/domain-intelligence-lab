# Wallet Explorer — Chain Capability Audit

**Audit date:** 2026-12-29  
**Repository baseline:** `main` at `949216ece46d4141cecaee186f03519beb1a529d` (post PR #72)  
**Scope:** Read-only repository-source audit. Provider documentation is not evidence of DomainScope integration unless the corresponding adapter and tests exist in this repository.

## Executive decision

Wallet Explorer now has a narrow, real cross-chain foundation, but it is not yet a complete multichain portfolio explorer.

Implemented:
- Doma-indexed wallet activity and Doma Season leaderboard/profile data.
- Ethereum and Base native-asset balance lookups through public JSON-RPC, with chain ID validation.
- Ethereum/Base network pulse observations.
- ENS and Base Basenames name/profile observations, with distinct provider/indexer scopes.
- Base Basenames BaseRegistrar ERC-721 token-holder inventory via Base Blockscout.

Not implemented:
- ERC-20 token portfolio balances.
- NFT portfolio inventory across chains.
- Normalized cross-chain wallet transaction history.
- Solana wallet adapter.
- Arbitrum wallet balance/history adapter.
- Fiat portfolio valuation or historical portfolio snapshots.

The product must label each capability independently. A chain name in the selector must never imply that balances, tokens, NFTs, history and name ownership are all supported.

## Repository evidence

| Network / data domain | Existing implementation | What it proves | What it does not prove |
|---|---|---|---|
| Doma | `api/doma-wallet.js`, `api/doma-wallet-activity.js`, `lib/doma-graphql.js` | Indexed Doma wallet activity/profile/rank fields from Doma GraphQL. | Not a general-purpose native/token balance API; indexed activity is not a complete raw transaction history. |
| Ethereum native balance | `lib/evm-wallet.js`, `api/wallet-balance.js` | `eth_getBalance` at latest block via PublicNode; `eth_chainId` is checked against chain ID 1; raw amount and exact decimal formatting are returned. | No ERC-20/NFT portfolio, transaction history, fiat value, or proof of wallet ownership. |
| Base native balance | Same shared EVM adapter and API | Same native balance behavior, with chain ID checked against 8453. | No ERC-20/NFT portfolio, transaction history, fiat value, or proof of wallet ownership. |
| Ethereum/Base Network Pulse | `api/domain-ecosystem.js?mode=network-pulse` | Point-in-time network observations such as chain ID, block number, gas price, latest block metadata and latency. | Not a wallet portfolio capability. |
| ENS / Base Basenames name observations | `api/domain-ecosystem.js`, `api/wallet-names.js`, `api/wallet-basename.js` | Provider/indexer-reported name search and primary profile observations, depending on endpoint. | Indexed/profile results are not complete resolver coverage or universal ownership proof. |
| Base Basenames token-holder inventory | `api/wallet-basenames.js` | Base Blockscout ERC-721 instances for the BaseRegistrar contract, filtered by queried holder address; pagination and expiry timestamp are exposed. | Token-holder observation is not manager authority, complete subdomain control, or a live ownership proof. Expiry timestamp alone does not establish grace/release state. |
| Solana | No Solana wallet adapter found in audited application files. | Official Solana RPC supports native account balance retrieval through `getBalance`. | Provider capability is not DomainScope integration. |
| Arbitrum | No Arbitrum wallet adapter found in audited application files. | PublicNode documents an Arbitrum One RPC endpoint and standard EVM methods. | Provider capability is not a tested DomainScope integration. |

## Current API behavior and constraints

### Native balance endpoint

`GET /api/wallet-balance?chain=ethereum|base&address=0x...`

- GET only; address and supported chain are validated.
- Rate limit is enforced through the shared guard.
- Uses a bounded 6.5-second timeout.
- Validates the JSON-RPC envelope and returned chain ID.
- Uses `BigInt` and exact unit formatting to avoid floating-point precision loss.
- Returns raw balance, formatted balance, source RPC, checkedAt and `status: available`.
- Upstream failure returns an explicit 502/unavailable state; it is not converted to zero.
- Cache policy is 15 seconds with 60 seconds stale-while-revalidate.

### Basenames endpoints

- `/api/wallet-basename` is a Web3.bio provider-reported primary profile only.
- `/api/wallet-basenames` is Base Blockscout indexed BaseRegistrar ERC-721 token-holder inventory.
- These are intentionally distinct sources and relations.
- A missing indexed result is not proof that a wallet has no Basenames.
- An expired timestamp does not prove that a grace or release period has ended.

## Recommended staged scope

### Stage A — truthful wallet identity and native balances (partially complete)

1. Keep a capability registry per chain and per data type, not a flat list of supported chain names.
2. Ethereum and Base native balance are implemented; retain chain-ID verification and exact integer formatting.
3. Keep Doma indexed activity/rank in a separate Doma-specific section.
4. Keep native coin balance distinct from ERC-20/token holdings.
5. Expose per-section source, checkedAt, status and methodology in UI/API.
6. Do not infer common ownership from the same EVM address across chains.

Remaining Stage A work:
- Review UI copy to ensure Ethereum/Base balance availability is not mistaken for token/NFT support.
- Add explicit capability states for each chain/data category.
- Verify partial-provider failure and stale-response presentation in browser tests.

### Stage B — indexed history and token data

Before adding wallet history, token balances, NFTs, or USD portfolio value, select a provider/API whose exact endpoint, chain coverage, pagination, rate limits, caching and plan entitlement are verified. Keep each capability independent: native balance may be available while token holdings or history are unavailable.

### Stage C — expand chains

- Arbitrum is a reasonable next EVM candidate after a live smoke test, provider reliability review and rate-limit assessment.
- Solana requires a separate non-EVM adapter and address validation; do not force it through EVM address/CAIP assumptions.
- Polygon, Optimism, BNB Chain, Avalanche, Monad and others remain unapproved until each required wallet capability is tested end-to-end.

## Upstream capability references

These references describe provider capabilities, not DomainScope integration status:
- Alchemy Chain APIs: https://www.alchemy.com/docs/chains
- Alchemy supported chains: https://www.alchemy.com/docs/reference/node-supported-chains
- Solana RPC getBalance: https://solana.com/docs/rpc/http/getbalance
- PublicNode Ethereum RPC: https://ethereum-rpc.publicnode.com
- PublicNode Base RPC: https://base-rpc.publicnode.com
- PublicNode Arbitrum RPC: https://arbitrum-rpc.publicnode.com

## Implementation guardrails

- Read-only only. No wallet connection, private keys, signing, or transaction submission.
- Keep API credentials server-side if an indexed provider is selected.
- Use bounded timeouts, rate limits, cache TTLs and explicit upstream error states.
- Preserve decimal precision; never convert large raw integer balances to JavaScript floating-point numbers.
- Timeout, missing field or upstream error is unavailable/unknown, never zero.
- No fabricated historical snapshots, inferred ownership, or estimated wallet rankings.
- Add tests for valid/invalid addresses, chain-ID mismatch, RPC error envelopes, timeouts, null results, pagination and partial provider failure.

## Audit limitations

This is a repository-source and public-provider-documentation audit. It does not inspect secret environment-variable values, provider account dashboards, paid plan entitlements, or perform live queries for arbitrary wallet addresses. Those must be verified before enabling additional providers or advertising new capabilities.
