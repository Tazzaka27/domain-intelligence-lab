export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow','GET'); return res.status(405).json({ok:false,error:'Method not allowed'}); }
  const apiKey = process.env.DOMA_API_KEY;
  if (!apiKey) return res.status(500).json({ok:false,error:'DOMA_API_KEY is not configured.'});
  const input = typeof req.query.address === 'string' ? req.query.address.trim() : '';
  const plain = /^0x[a-fA-F0-9]{40}$/;
  const caip = /^eip155:[0-9]+:0x[a-fA-F0-9]{40}$/;
  if (!plain.test(input) && !caip.test(input)) return res.status(400).json({ok:false,error:'Enter a valid EVM wallet address.'});
  const address = caip.test(input) ? input : 'eip155:97477:' + input;
  try {
    const response = await fetch('https://api.doma.xyz/graphql', {
      method:'POST', headers:{'Content-Type':'application/json','Api-Key':apiKey},
      body:JSON.stringify({query:`query DomainScopeWalletPilot($addresses:[AddressCAIP10!]!) {
        userActivities(addresses:$addresses,take:1,skip:0) {
          totalCount
          items { __typename }
        }
      }`,variables:{addresses:[address]}})
    });
    const payload = await response.json().catch(()=>null);
    if (!response.ok || payload?.errors?.length || !payload?.data?.userActivities) return res.status(502).json({ok:false,error:'Doma wallet activity query failed.'});
    const count = Number(payload.data.userActivities.totalCount || 0);
    return res.status(200).json({
      ok:true,source:'Doma Mainnet Subgraph · userActivities / all available categories',
      checkedAt:new Date().toISOString(),wallet:address,indexedActivityCount:count,rank:null,
      methodology:{status:'VALIDATION — NO RANK ASSIGNED',volume:'Not calculated. Trade-value fields and wallet roles must be verified before volume is reported.',note:'Count includes Doma Subgraph userActivities across all available categories, not every raw blockchain transaction or quest counter. No reputation rank is assigned until completeness and activity semantics are validated.'}
    });
  } catch { return res.status(502).json({ok:false,error:'Doma wallet lookup is temporarily unavailable.'}); }
}