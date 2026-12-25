import { enforceRateLimit } from "../lib/guard.js";
import { lookupRdap } from "../lib/rdap.js";
let cache = null;
let cacheUntil = 0;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (req.query?.mode === "rdap") {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!enforceRateLimit(req, res, { limit: 8, scope: "rdap-lookup" })) return;
    try {
      const result = await lookupRdap(typeof req.query.domain === "string" ? req.query.domain : "");
      return res.status(200).json({ ok: true, ...result });
    } catch (error) {
      if (error?.code === "INVALID_DOMAIN") return res.status(400).json({ ok: false, error: error.message });
      if (error?.code === "NO_SERVICE" || error?.code === "NO_HTTPS") return res.status(422).json({ ok: false, error: error.message });
      return res.status(502).json({ ok: false, error: error?.code === "RATE_LIMITED" ? "The registry is rate limiting requests. Try again later." : error?.code === "TIMEOUT" ? "RDAP lookup timed out. Try again." : "The authoritative RDAP service is temporarily unavailable." });
    }
  }

  if (!enforceRateLimit(req, res, { limit: 30, scope: "tld-registry" })) return;

  res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');

  try {
    const now = Date.now();
    if (!cache || now >= cacheUntil) {
      const upstream = await fetch('https://data.iana.org/TLD/v1/tlds.json', {
        headers: { Accept: 'application/json' }
      });
      if (!upstream.ok) {
        return res.status(502).json({ ok: false, error: 'IANA registry data is temporarily unavailable.' });
      }

      const source = await upstream.json();
      if (!Array.isArray(source?.domains)) {
        return res.status(502).json({ ok: false, error: 'IANA returned an unexpected registry data format.' });
      }

      const domains = source.domains.map(item => ({
        name: item.name || '',
        status: item.status || 'unknown',
        type: item.type || 'unclassified',
        scriptCode: item.script_code || null,
        manager: item.manager?.organization || null,
        delegationDate: item.events?.delegation || null,
        revocationDate: item.events?.revocation || null,
        lastUpdated: item.last_updated || null,
        nameserverCount: Array.isArray(item.nameservers) ? item.nameservers.length : 0,
        dsRecordCount: Array.isArray(item.ds_records) ? item.ds_records.length : 0,
        rdapUrl: Array.isArray(item.rdap_base_urls) ? item.rdap_base_urls[0] || null : null,
        whoisServer: item.whois_server || null,
        registrationUrl: item.registration_url || null
      })).filter(item => item.name);

      cache = {
        sourceGeneratedAt: source.meta?.generated || null,
        sourceUrl: 'https://data.iana.org/TLD/v1/tlds.json',
        retrievedAt: new Date().toISOString(),
        domains
      };
      cacheUntil = now + 6 * 60 * 60 * 1000;
    }

    return res.status(200).json({ ok: true, ...cache });
  } catch {
    return res.status(502).json({ ok: false, error: 'Could not retrieve IANA registry data.' });
  }
}
