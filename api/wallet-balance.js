import { enforceRateLimit } from "../lib/guard.js";
import { fetchEvmNativeBalance, getEvmWalletChain } from "../lib/evm-wallet.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=60");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: "wallet-balance" })) return;

  const chain = typeof req.query.chain === "string" ? req.query.chain.toLowerCase() : "";
  const address = typeof req.query.address === "string" ? req.query.address.trim() : "";
  if (!getEvmWalletChain(chain)) {
    return res.status(400).json({ ok: false, error: "Supported chains for native balance: ethereum, base." });
  }
  if (!ADDRESS.test(address)) {
    return res.status(400).json({ ok: false, error: "Enter a valid 0x EVM wallet address." });
  }

  try {
    const balance = await fetchEvmNativeBalance({ chain, address });
    return res.status(200).json({
      ok: true,
      data: balance,
      methodology: "Native asset balance from the selected chain's public JSON-RPC eth_getBalance method at latest. Chain identity is verified with eth_chainId. This endpoint does not return ERC-20 tokens, NFTs, transaction history, fiat valuation, or proof of wallet ownership."
    });
  } catch (error) {
    const reason = error?.message;
    const timeout = reason === "rpc_timeout";
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: timeout
        ? "The selected chain RPC timed out. Please retry."
        : "Native balance is temporarily unavailable from the selected chain RPC."
    });
  }
}
