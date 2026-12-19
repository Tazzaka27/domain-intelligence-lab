export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const domain = typeof req.query.domain === 'string' ? req.query.domain.trim().toLowerCase() : '';
  const validDomain = domain.length <= 253 &&
    domain.includes('.') &&
    domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));

  if (!validDomain) {
    return res.status(400).json({ ok: false, error: 'Enter a valid public domain name.' });
  }

  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch('https://' + domain + '/', {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'DomainScope-HTTPS-Check/1.0' }
    });
    clearTimeout(timeout);
    return res.status(200).json({
      ok: true,
      domain,
      checkedAt,
      httpsReachable: true,
      httpStatus: response.status,
      finalUrl: response.url,
      note: 'The HTTPS endpoint responded and the runtime accepted its TLS certificate during this check. This is a reachability observation, not a full TLS configuration or certificate audit.'
    });
  } catch (error) {
    clearTimeout(timeout);
    return res.status(200).json({
      ok: true,
      domain,
      checkedAt,
      httpsReachable: false,
      errorType: error.name === 'AbortError' ? 'timeout' : 'connection_or_tls_error',
      note: 'HTTPS could not be confirmed from this check. This does not identify the exact cause.'
    });
  }
}
