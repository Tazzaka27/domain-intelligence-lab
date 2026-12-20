const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const form = document.querySelector('#domain-report-form');
const input = document.querySelector('#domain-report-input');
const button = document.querySelector('#domain-report-button');
const output = document.querySelector('#domain-report-output');

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const validDomain = value => {
  const domain = value.trim().toLowerCase().replace(/\.$/, '');
  return domain.length <= 253 && domain.includes('.') &&
    domain.split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
    ) && !/^\d+(\.\d+){3}$/.test(domain);
};

const dateLabel = value => {
  if (!value) return 'Not provided by registry';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? escapeHtml(value) : escapeHtml(date.toLocaleString());
};

const dnsLookup = async (name, type, dnssec = false) => {
  const params = new URLSearchParams({ name, type });
  if (dnssec) params.set('do', '1');
  const response = await fetch('https://dns.google/resolve?' + params.toString());
  if (!response.ok) throw new Error('DNS query failed');
  return response.json();
};

const resultCard = (title, body, source, checkedAt) =>
  '<section class="domain-report-card"><div class="domain-report-card-head"><h3>' + title +
  '</h3><span class="domain-report-source">' + escapeHtml(source) + '</span></div>' +
  body + '<p class="domain-report-meta">Checked ' + dateLabel(checkedAt) + '</p></section>';

const dataRow = (label, value) =>
  '<div class="domain-report-row"><span>' + escapeHtml(label) + '</span><strong>' + value + '</strong></div>';

form?.addEventListener('submit', async event => {
  event.preventDefault();
  const domain = input.value.trim().toLowerCase().replace(/\.$/, '');
  if (!validDomain(domain)) {
    output.innerHTML = '<div class="domain-report-error">Enter a valid domain name, for example example.com.</div>';
    return;
  }

  button.disabled = true;
  button.textContent = 'Checking…';
  output.setAttribute('aria-busy', 'true');
  output.innerHTML = '<div class="domain-report-loading"><span class="domain-report-spinner"></span><div><strong>Building your domain report</strong><p class="muted">Checking registry records, DNS and HTTPS. Some sources may take a few seconds.</p></div></div>';

  const checkedAt = new Date().toISOString();
  const tasks = await Promise.allSettled([
    fetch('/api/domain-rdap?domain=' + encodeURIComponent(domain)).then(async response => {
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'RDAP unavailable');
      return data;
    }),
    Promise.all(['A', 'AAAA', 'MX', 'NS', 'TXT', 'CAA'].map(async type => {
      const data = await dnsLookup(domain, type);
      return { type, answers: (data.Answer || []).map(item => item.data), status: data.Status };
    })),
    dnsLookup(domain, 'DS', true),
    fetch('/api/domain-https?domain=' + encodeURIComponent(domain)).then(async response => {
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'HTTPS check unavailable');
      return data;
    }),
    dnsLookup('_dmarc.' + domain, 'TXT')
  ]);

  const value = index => tasks[index].status === 'fulfilled' ? tasks[index].value : null;
  const rdap = value(0);
  const dns = value(1);
  const ds = value(2);
  const https = value(3);
  const dmarc = value(4);
  const dnsTime = new Date().toISOString();

  const rdapBody = rdap
    ? (rdap.found
      ? dataRow('Registrar', escapeHtml(rdap.registrar || 'Not disclosed')) +
        dataRow('Registration', dateLabel(rdap.registrationDate)) +
        dataRow('Expiration', dateLabel(rdap.expirationDate)) +
        dataRow('Last changed', dateLabel(rdap.lastChangedDate)) +
        dataRow('Registry status', escapeHtml((rdap.status || []).join(', ') || 'Not provided')) +
        dataRow('Nameservers', escapeHtml((rdap.nameservers || []).join(', ') || 'Not provided'))
      : '<p class="muted">No RDAP record was returned. Domain availability is not confirmed.</p>')
    : '<p class="domain-report-warning">RDAP could not be retrieved: ' + escapeHtml(tasks[0].reason?.message || 'source unavailable') + '</p>';

  const dnsBody = dns
    ? dns.map(record => dataRow(record.type, record.answers.length
      ? record.answers.map(answer => '<code>' + escapeHtml(answer) + '</code>').join('<br>')
      : '<span class="muted">No answer returned</span>')).join('')
    : '<p class="domain-report-warning">DNS observations could not be retrieved from Google Public DNS.</p>';

  const dsBody = ds
    ? dataRow('DS response', (ds.Answer || []).length
      ? (ds.Answer || []).map(item => '<code>' + escapeHtml(item.data) + '</code>').join('<br>')
      : 'No DS answer returned') +
      dataRow('DNSSEC resolver flag', ds.AD === true ? 'Authenticated response (AD=true)' : 'Not authenticated by resolver (AD=false)')
    : '<p class="domain-report-warning">DNSSEC query unavailable.</p>';

  const dmarcRecords = (dmarc?.Answer || []).map(item => item.data).filter(item => /v=DMARC1/i.test(item));
  const dmarcBody = dmarc
    ? dataRow('DMARC at _dmarc', dmarcRecords.length
      ? dmarcRecords.map(record => '<code>' + escapeHtml(record) + '</code>').join('<br>')
      : 'No DMARC TXT record detected')
    : '<p class="domain-report-warning">DMARC lookup unavailable.</p>';

  const httpsBody = https
    ? dataRow('Reachability', https.httpsReachable ? 'HTTPS responded' : 'Could not confirm HTTPS') +
      dataRow('HTTP status', https.httpStatus ?? 'Not available') +
      dataRow('Final URL', https.finalUrl ? '<code>' + escapeHtml(https.finalUrl) + '</code>' : 'Not available') +
      '<p class="muted">' + escapeHtml(https.note || '') + '</p>'
    : '<p class="domain-report-warning">HTTPS check unavailable.</p>';

  const issues = [];
  if (dns && !dns.some(record => record.type === 'A' && record.answers.length)) issues.push('No A record was returned by this DNS query.');
  if (dns && !dns.some(record => record.type === 'MX' && record.answers.length)) issues.push('No MX record was returned. This may be expected if the domain does not receive email.');
  if (dmarc && !dmarcRecords.length) issues.push('No DMARC TXT record was detected at _dmarc.');
  if (https && !https.httpsReachable) issues.push('HTTPS reachability could not be confirmed.');
  if (ds && ds.AD !== true) issues.push('The resolver did not mark the DNSSEC DS response as authenticated; this is inconclusive, not proof of a DNSSEC failure.');

  output.innerHTML =
    '<div class="domain-report-summary"><div><span class="eyebrow">REPORT SUBJECT</span><h2>' + escapeHtml(domain) +
    '</h2><p class="muted">Generated ' + dateLabel(checkedAt) + '</p></div><span class="domain-report-status">PUBLIC DATA SNAPSHOT</span></div>' +
    '<div class="domain-report-grid">' +
    resultCard('Registration & RDAP', rdapBody, rdap?.source || 'RDAP via rdap.org', rdap?.checkedAt || checkedAt) +
    resultCard('DNS records', dnsBody, 'Google Public DNS · A / AAAA / MX / NS / TXT / CAA', dnsTime) +
    resultCard('DNSSEC observation', dsBody, 'Google Public DNS · DS with DNSSEC flag', dnsTime) +
    resultCard('Email policy', dmarcBody, 'Google Public DNS · _dmarc TXT', dnsTime) +
    resultCard('HTTPS reachability', httpsBody, 'DomainScope server-side check', https?.checkedAt || checkedAt) +
    '</div>' +
    '<section class="domain-report-card"><h3>Review notes</h3>' +
    (issues.length ? '<ul>' + issues.map(issue => '<li>' + escapeHtml(issue) + '</li>').join('') + '</ul>' : '<p>No review notes were triggered by the available checks. This is not a clean bill of health or a security rating.</p>') +
    '</section>' +
    '<section class="domain-report-card"><h3>Sources & limitations</h3><ul>' +
    '<li>RDAP: registry registration data discovered through rdap.org. Some fields may be redacted or unavailable.</li>' +
    '<li>DNS and DNSSEC: Google Public DNS JSON API. Answers can be cached and may change.</li>' +
    '<li>HTTPS: server-side reachability and TLS certificate acceptance only; not a full TLS configuration audit.</li>' +
    '<li>This report does not verify legal ownership, domain value, website safety, or absence of vulnerabilities.</li></ul></section>';

  button.disabled = false;
  button.textContent = 'Refresh report';
  output.setAttribute('aria-busy', 'false');
});

