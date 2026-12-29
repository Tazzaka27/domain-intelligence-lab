const CHAINS = Object.freeze({
  ethereum: {
    id: "ethereum",
    name: "Ethereum",
    chainId: 1,
    symbol: "ETH",
    decimals: 18,
    rpc: "https://ethereum-rpc.publicnode.com"
  },
  base: {
    id: "base",
    name: "Base",
    chainId: 8453,
    symbol: "ETH",
    decimals: 18,
    rpc: "https://base-rpc.publicnode.com"
  }
});

const HEX_QUANTITY = /^0x(?:0|[1-9a-f][0-9a-f]*)$/i;
const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export function getEvmWalletChain(chainId) {
  return CHAINS[chainId] || null;
}

export function formatUnitsExact(rawValue, decimals) {
  const value = BigInt(rawValue);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? whole.toString() + "." + fraction : whole.toString();
}

export async function fetchEvmNativeBalance({ chain, address, fetchImpl = fetch, timeoutMs = 6500 }) {
  const network = getEvmWalletChain(chain);
  if (!network) throw new Error("unsupported_chain");
  if (!EVM_ADDRESS.test(address || "")) throw new Error("invalid_address");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const rpc = async (method, params) => {
      const response = await fetchImpl(network.rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error("rpc_http_error");
      const payload = await response.json();
      if (!payload || payload.jsonrpc !== "2.0" || payload.id !== 1 ||
          payload.error || !Object.prototype.hasOwnProperty.call(payload, "result")) {
        throw new Error("rpc_invalid_response");
      }
      return payload.result;
    };

    const [chainIdHex, balanceHex] = await Promise.all([
      rpc("eth_chainId", []),
      rpc("eth_getBalance", [address, "latest"])
    ]);
    if (typeof chainIdHex !== "string" || !HEX_QUANTITY.test(chainIdHex) ||
        BigInt(chainIdHex) !== BigInt(network.chainId)) {
      throw new Error("rpc_chain_mismatch");
    }
    if (typeof balanceHex !== "string" || !HEX_QUANTITY.test(balanceHex)) {
      throw new Error("rpc_invalid_balance");
    }

    const raw = BigInt(balanceHex);
    return {
      chain: network.id,
      chainName: network.name,
      chainId: network.chainId,
      address,
      asset: network.symbol,
      decimals: network.decimals,
      rawBalance: raw.toString(),
      balance: formatUnitsExact(raw, network.decimals),
      source: network.rpc,
      checkedAt: new Date().toISOString(),
      status: "available"
    };
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("rpc_timeout");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
