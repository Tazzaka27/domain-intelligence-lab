export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const domain = typeof req.query.domain === 'string' ? req.query.domain.trim().toLowerCase() : '';
  const validDomain = domain.length <= 253 &&
    domain.includes('.') &&
    domain.split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
    );

  if (!validDomain || /^\d+(\.\d+){3}$/.test(domain)) {
    return res.status(400).json({ ok: false, error: 'Enter a valid public domain name.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch('https://rdap.org/domain/' + encodeURIComponent(domain), {
      headers: { Accept: 'application/rdap+json, application/json' },
      redirect: 'follow',
      signal: controller.signal
    });

    if (response.status === 404) {
      return res.status(200).json({
        ok: true,
        found: false,
        domain,
        source: 'RDAP bootstrap via rdap.org',
        checkedAt: new Date().toISOString(),
        note: 'No RDAP domain record was returned. This does not by itself prove that the domain is available.'
      });
    }

    if (!response.ok) {
      return res.status(502).json({ ok: false, error: 'The RDAP registry did not return a usable response.' });
    }

    const data = await response.json();
    const entities = Array.isArray(data.entities) ? data.entities : [];
    const registrarEntity = entities.find(entity => (entity.roles || []).includes('registrar'));
    let registrar = null;
    const vcard = registrarEntity?.vcardArray?.[1];
    if (Array.isArray(vcard)) {
      const fn = vcard.find(item => item[0] === 'fn');
      registrar = Array.isArray(fn) ? fn[3] : null;
    }

    const event = action => {
      const item = (data.events || []).find(entry => entry.eventAction === action);
      return item?.eventDate || null;
    };

    return res.status(200).json({
      ok: true,
      found: true,
      domain,
      source: response.url || 'RDAP bootstrap via rdap.org',
      checkedAt: new Date().toISOString(),
      ldhName: data.ldhName || domain,
      handle: data.handle || null,
      status: data.status || [],
      registrar,
      registrationDate: event('registration'),
      expirationDate: event('expiration'),
      lastChangedDate: event('last changed'),
      nameservers: (data.nameservers || []).map(item => item.ldhName).filter(Boolean),
      note: 'RDAP fields depend on the registry. Missing or redacted fields are not inferred.'
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error.name === 'AbortError'
        ? 'RDAP lookup timed out. Please try again.'
        : 'RDAP lookup is temporarily unavailable.'
    });
  } finally {
    clearTimeout(timeout);
  }
}