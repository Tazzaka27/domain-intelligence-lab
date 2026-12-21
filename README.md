# Domain Intelligence Lab — MVP starter

Static website starter with home, DNS research tool, TLD explainer, knowledge base, about page, robots.txt, sitemap.xml and llms.txt.

## Before publishing
1. Replace `YOUR-SITE.example` in sitemap.xml and llms.txt with the real public URL.
2. Add primary sources and review all educational content.
3. Test the DNS tool; it uses Google's public DNS-over-HTTPS endpoint from the visitor's browser.
4. Never claim DNS records prove legal ownership.
5. Do not generate fake visits or automated traffic.

## DNA by D3
Start at https://ai.d3.com/docs/getting-started and use the install plan for the actual hostname/host. Never put a DNA API key in public frontend code.

## Doma API endpoints
- `/api/doma-activities?name=DOMAIN&take=20` returns indexed domain activity.
- `/api/doma-wallet-activity?address=0x...&take=20` returns indexed wallet activity from the Doma Mainnet Subgraph.
- The wallet endpoint does not calculate trading volume. Volume must be derived only after swap amounts, token decimals, pricing, and wallet attribution are verified.

The project is independent and not affiliated with Doma or D3.
