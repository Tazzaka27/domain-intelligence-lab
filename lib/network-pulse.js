const NETWORKS = [
  { id:"ethereum", name:"Ethereum Mainnet", chainId:1, endpoint:"https://ethereum-rpc.publicnode.com", sourceName:"PublicNode shared Ethereum RPC", sourceUrl:"https://ethereum.publicnode.com/" },
  { id:"base", name:"Base Mainnet", chainId:8453, endpoint:"https://mainnet.base.org", sourceName:"Base public Mainnet RPC", sourceUrl:"https://docs.base.org/get-started/connect-to-base" }
];

export function parseRpcQuantity(value) {
  if (typeof value !== "string" || !/^0x[0-9a-f]+$/i.test(value)) return null;
  try { const parsed=BigInt(value); return parsed<=BigInt(Number.MAX_SAFE_INTEGER)?Number(parsed):null; }
  catch { return null; }
}

async function rpcCall(fetchImpl, endpoint, method, params, id, signal) {
  const response=await fetchImpl(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({jsonrpc:"2.0",id,method,params}),signal});
  if(!response.ok)throw new Error("RPC_HTTP_ERROR");
  const payload=await response.json().catch(()=>null);
  if(!payload||payload.id!==id||payload.error||!Object.hasOwn(payload,"result"))throw new Error("RPC_INVALID_RESPONSE");
  return payload.result;
}

export async function inspectNetwork(network,options={}) {
  const fetchImpl=options.fetchImpl||fetch,clock=options.now||Date.now,timeoutMs=options.timeoutMs??5000;
  const startedAt=clock(),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),timeoutMs);
  try {
    const [chainIdHex,block,gasPriceHex]=await Promise.all([
      rpcCall(fetchImpl,network.endpoint,"eth_chainId",[],1,controller.signal),
      rpcCall(fetchImpl,network.endpoint,"eth_getBlockByNumber",["latest",false],2,controller.signal),
      rpcCall(fetchImpl,network.endpoint,"eth_gasPrice",[],3,controller.signal)
    ]);
    const chainId=parseRpcQuantity(chainIdHex),blockNumber=parseRpcQuantity(block?.number),blockTimestamp=parseRpcQuantity(block?.timestamp);
    if(chainId!==network.chainId||blockNumber===null||blockTimestamp===null||typeof gasPriceHex!=="string"||!/^0x[0-9a-f]+$/i.test(gasPriceHex))throw new Error("RPC_INVALID_DATA");
    const checkedAtMs=clock(),gasPriceGwei=Number(BigInt(gasPriceHex))/1e9;
    return {id:network.id,name:network.name,chainId,status:"available",sourceName:network.sourceName,sourceUrl:network.sourceUrl,endpoint:network.endpoint,checkedAt:new Date(checkedAtMs).toISOString(),latencyMs:Math.max(0,checkedAtMs-startedAt),latestBlock:{number:blockNumber,timestamp:new Date(blockTimestamp*1000).toISOString(),ageSeconds:Math.max(0,Math.floor(checkedAtMs/1000)-blockTimestamp)},gasPriceGwei:Number.isFinite(gasPriceGwei)?gasPriceGwei:null,currency:"ETH"};
  } catch(error) {
    const checkedAtMs=clock();
    return {id:network.id,name:network.name,chainId:network.chainId,status:"unavailable",sourceName:network.sourceName,sourceUrl:network.sourceUrl,endpoint:network.endpoint,checkedAt:new Date(checkedAtMs).toISOString(),latencyMs:Math.max(0,checkedAtMs-startedAt),error:error?.name==="AbortError"?"RPC request timed out.":"RPC endpoint unavailable or returned invalid data."};
  } finally { clearTimeout(timeout); }
}

export async function getNetworkPulse(options={}) {
  const clock=options.now||Date.now,networks=await Promise.all(NETWORKS.map(network=>inspectNetwork(network,options)));
  const available=networks.filter(network=>network.status==="available").length;
  return {ok:available>0,status:available===networks.length?"available":available>0?"partial":"unavailable",checkedAt:new Date(clock()).toISOString(),sourceType:"public-json-rpc",networks,methodology:"Point-in-time observations from shared public JSON-RPC endpoints. Availability means the selected endpoint returned valid chain ID, latest block, and gas-price responses; it is not an uptime guarantee or a complete assessment of network health.",limitations:["Public RPC endpoints are shared, rate-limited, and best-effort.","Block and gas observations may vary by endpoint and retrieval time.","This is a diagnostic snapshot, not a service-level guarantee or a transaction-fee quote."]};
}
