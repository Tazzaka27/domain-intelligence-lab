/* Re-runnable page bootstrap: persistent navigation evaluates this shared script
   after each internal page transition. Keep page-scoped declarations local. */
(() => {

document.querySelectorAll('#year').forEach(e => {
  e.textContent = new Date().getFullYear();
});

const f = document.querySelector('#dns-form');

if (f) {
  f.addEventListener('submit', async e => {
    e.preventDefault();

    const d = document.querySelector('#domain').value.trim().toLowerCase();
    const o = document.querySelector('#result');

    const validDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

    if (!validDomain.test(d)) {
      o.textContent = 'Enter a valid hostname, such as example.com.';
      return;
    }

    o.textContent = 'Looking up public DNS records…';

    try {
      const response = await fetch('/api/dns-lookup?domain=' + encodeURIComponent(d));
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'DNS lookup failed.');
      const rows = payload.records || [];
      const totalRecords = payload.summary?.answerCount ?? rows.reduce((sum, row) => sum + (row.answers || []).length, 0);
      const activeTypes = payload.summary?.recordTypesWithAnswers ?? rows.filter(row => row.answers?.length).length;
      o.innerHTML =
        '<div class="dns-result-head"><div><span class="eyebrow">LIVE PUBLIC DNS LOOKUP</span><h2>' + esc(d) + '</h2><p>' + esc(payload.source || 'Public DNS') + ' · ' + esc(new Date(payload.checkedAt).toLocaleString()) + '</p></div><span class="dns-status-pill">' + (totalRecords ? 'RECORDS FOUND' : 'NO ANSWERS') + '</span></div>' +
        '<div class="dns-overview-grid"><article><small>RECORDS FOUND</small><strong>' + totalRecords + '</strong></article><article><small>RECORD TYPES</small><strong>' + activeTypes + ' / ' + rows.length + '</strong></article><article><small>DNS PROVIDER</small><strong>Google DNS</strong></article></div>' +
        '<div class="dns-record-grid">' + rows.map(row => '<article class="dns-record-card"><div class="dns-record-title"><h3>' + esc(row.type) + '</h3><span>' + (row.answers || []).length + ' answer' + (row.answers?.length === 1 ? '' : 's') + '</span></div>' +
        (row.answers?.length ? '<ul>' + row.answers.map(answer => '<li><code>' + esc(answer.data) + '</code><button type="button" class="dns-copy" data-copy-dns="' + esc(answer.data) + '">Copy</button></li>').join('') + '</ul>' : '<p class="muted dns-empty">No answer returned for this record type.</p>') + '</article>').join('') + '</div>' +
        '<p class="dns-disclaimer">' + esc(payload.methodology || 'Public DNS observations at lookup time. DNS records do not prove legal ownership, registration status, or security.') + '</p>';
      o.querySelectorAll('[data-copy-dns]').forEach(button => button.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(button.getAttribute('data-copy-dns')); button.textContent = 'Copied'; }
        catch (_) { button.textContent = 'Copy unavailable'; }
      }));
    } catch (err) {
      o.textContent = err.message || 'DNS lookup unavailable right now. Try again later.';
    }
  });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}


const domaTestButton = document.querySelector('#doma-test-button');

if (domaTestButton) {
  domaTestButton.addEventListener('click', async () => {
    const result = document.querySelector('#doma-connection-result');
    const title = document.querySelector('#doma-connection-title');
    const message = document.querySelector('#doma-connection-message');
    const badge = document.querySelector('#doma-connection-badge');

    domaTestButton.disabled = true;
    domaTestButton.textContent = 'Testing connection…';
    result.textContent = 'Contacting Doma Subgraph through the secure server endpoint…';

    try {
      const response = await fetch('/api/doma-status');
      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Connection test failed.');
      }

      title.textContent = 'Doma Subgraph connected';
      message.textContent = 'The server successfully authenticated with Doma Mainnet Subgraph.';
      result.textContent = 'Connection verified at ' + new Date(data.checkedAt).toLocaleString() + '.';
      badge.textContent = 'CONNECTED';
      badge.style.color = 'var(--accent)';
    } catch (error) {
      title.textContent = 'Connection test unsuccessful';
      message.textContent = 'The live data connection could not be verified. Check deployment logs and API key permissions.';
      result.textContent = error.message;
      badge.textContent = 'CHECK REQUIRED';
      badge.style.color = 'var(--blue)';
    } finally {
      domaTestButton.disabled = false;
      domaTestButton.textContent = 'Test Doma connection';
    }
  });
}


const domaSchemaButton = document.querySelector('#doma-schema-button');

if (domaSchemaButton) {
  domaSchemaButton.addEventListener('click', async () => {
    const output = document.querySelector('#doma-schema-result');
    domaSchemaButton.disabled = true;
    domaSchemaButton.textContent = 'Inspecting schema…';
    output.textContent = 'Reading available query fields from Doma Subgraph…';

    try {
      const response = await fetch('/api/doma-schema');
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || 'Schema inspection failed.');
      }

      const fields = payload.queryFields || [];
      const focus = fields.filter(field => ['names', 'name'].includes(field.name));
      const describeType = type => {
        if (!type) return 'Unknown';
        if (type.kind === 'NON_NULL') return describeType(type.ofType) + '!';
        if (type.kind === 'LIST') return '[' + describeType(type.ofType) + ']';
        return type.name || type.kind;
      };
      const details = focus.map(field => {
        const args = (field.args || []).map(arg =>
          '<li><code>' + esc(arg.name) + '</code>: ' + esc(describeType(arg.type)) +
          (arg.description ? ' — ' + esc(arg.description) : '') + '</li>'
        ).join('');
        return '<article class="research-note" style="margin-top:14px">' +
          '<h3><code>' + esc(field.name) + '</code></h3>' +
          '<p>' + esc(field.description || '') + '</p>' +
          '<p><strong>Returns:</strong> <code>' + esc(describeType(field.type)) + '</code></p>' +
          '<p><strong>Arguments:</strong></p><ul>' + (args || '<li>No arguments</li>') + '</ul>' +
          '</article>';
      }).join('');

      output.innerHTML =
        '<h3>Available Doma query fields (' + fields.length + ')</h3>' +
        '<p class="muted">Source: Doma Mainnet GraphQL schema · ' +
        esc(new Date(payload.checkedAt).toLocaleString()) + '</p>' +
        '<p>Domain lookup focus: <strong>names</strong> and <strong>name</strong>.</p>' +
        (details || '<p>Those fields were not found in the schema response.</p>') +
        (payload.namesResponse ? '<article class="research-note" style="margin-top:14px"><h3>names result structure: ' +
          esc(payload.namesResponse.name) + '</h3><ul>' +
          (payload.namesResponse.fields || []).map(field =>
            '<li><code>' + esc(field.name) + '</code>: ' + esc(describeType(field.type)) +
            (field.description ? ' — ' + esc(field.description) : '') + '</li>'
          ).join('') + '</ul></article>' : '<p class="muted">Names response type details were not returned.</p>') +
        (payload.nameModel ? '<article class="research-note" style="margin-top:14px"><h3>Domain record structure: ' +
          esc(payload.nameModel.name) + '</h3><ul>' +
          (payload.nameModel.fields || []).map(field =>
            '<li><code>' + esc(field.name) + '</code>: ' + esc(describeType(field.type)) +
            (field.description ? ' — ' + esc(field.description) : '') + '</li>'
          ).join('') + '</ul></article>' : '<p class="muted">NameModel fields were not returned.</p>');
    } catch (error) {
      output.textContent = error.message;
    } finally {
      domaSchemaButton.disabled = false;
      domaSchemaButton.textContent = 'Inspect available data fields';
    }
  });
}


const domaSearchForm = document.querySelector('#doma-search-form');

if (domaSearchForm) {
  const searchInput = document.querySelector('#doma-search-input');
  const searchButton = document.querySelector('#doma-search-button');
  const searchOutput = document.querySelector('#doma-search-results');
  let currentSkip = 0;
  const pageSize = 10;

  const formatDate = value => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? esc(value) : esc(date.toLocaleString());
  };

  const renderDomainResults = payload => {
    const records = payload.items || [];
    if (!records.length) {
      searchOutput.innerHTML = '<p>No tokenized domains matched this search.</p>';
      return;
    }

    const cards = records.map(record => {
      const walletRaw = record.claimedBy || '';
      const walletAddress = walletRaw.split(':').pop();
      const safeWallet = esc(walletRaw || 'Not provided');
      const walletMarkup = walletRaw
        ? '<div class="wallet-line"><code>' + safeWallet + '</code><button class="button secondary" type="button" data-copy-wallet="' + esc(walletAddress) + '">Copy address</button></div>'
        : '<p>Not provided by source</p>';

      return '<article class="research-note doma-domain-card">' +
        '<div class="domain-card-heading"><div><span class="eyebrow">TOKENIZED DOMAIN RECORD</span><h3>' + esc(record.name) + '</h3></div>' +
        '<a class="header-link" href="https://explorer.doma.xyz/" target="_blank" rel="noopener noreferrer">Official explorer ↗</a></div>' +
        '<div class="domain-detail-grid">' +
          '<div><span class="detail-label">Claimed by · CAIP-10</span>' + walletMarkup + '</div>' +
          '<div><span class="detail-label">Tokenized at</span><strong>' + formatDate(record.tokenizedAt) + '</strong></div>' +
          '<div><span class="detail-label">Expires at</span><strong>' + formatDate(record.expiresAt) + '</strong></div>' +
          '<div><span class="detail-label">Detokenized at</span><strong>' + formatDate(record.detokenizedAt) + '</strong></div>' +
          '<div><span class="detail-label">Transfer lock</span><strong>' + (record.transferLock === null ? 'Not provided' : (record.transferLock ? 'Enabled' : 'Disabled')) + '</strong></div>' +
          '<div><span class="detail-label">Fractionalized</span><strong>' + (record.isFractionalized === null ? 'Not provided' : (record.isFractionalized ? 'Yes' : 'No')) + '</strong></div>' +
          '<div><span class="detail-label">Active offers</span><strong>' + esc(record.activeOffersCount ?? 'Not provided') + '</strong></div>' +
          '<div><span class="detail-label">Expression of interest</span><strong>' + (record.eoi === null ? 'Not provided' : (record.eoi ? 'Yes' : 'No')) + '</strong></div>' +
        '</div>' +
        '<div class="domain-activity-panel">' +
          '<div class="domain-action-row">' +
          '<button class="button secondary" type="button" data-load-activity="' + esc(record.name) + '">Load activity history</button>' +
          '<button class="button" type="button" data-generate-report="' + esc(record.name) + '">Generate intelligence report</button>' +
          '</div>' +
          '<div class="domain-activity-results" id="activity-' + esc(record.name).replace(/[^a-zA-Z0-9_-]/g, '-') + '" aria-live="polite"></div>' +
          '<div class="domain-report-results" id="report-' + esc(record.name).replace(/[^a-zA-Z0-9_-]/g, '-') + '" aria-live="polite"></div>' +
        '</div>' +
        '<p class="muted">This record reflects indexed Doma protocol data. It is not independent proof of legal domain registration or ownership.</p>' +
      '</article>';
    }).join('');

    searchOutput.innerHTML =
      '<p class="muted">Source: ' + esc(payload.source) + ' · Checked ' +
      formatDate(payload.checkedAt) + ' · ' + esc(payload.totalCount) + ' matching records</p>' +
      cards +
      '<div class="pagination-row"><span class="muted">Page ' + esc(payload.currentPage) + ' of ' + esc(payload.totalPages) + '</span>' +
      '<div><button class="button secondary" type="button" id="doma-prev-page" ' + (payload.hasPreviousPage ? '' : 'disabled') + '>Previous</button> ' +
      '<button class="button secondary" type="button" id="doma-next-page" ' + (payload.hasNextPage ? '' : 'disabled') + '>Next</button></div></div>' +
      '<p class="muted">Showing ' + records.length + ' records per page. Results are supplied by Doma Mainnet Subgraph.</p>';

    const previous = document.querySelector('#doma-prev-page');
    const next = document.querySelector('#doma-next-page');
    if (previous) previous.addEventListener('click', () => runSearch(Math.max(0, currentSkip - pageSize)));
    if (next) next.addEventListener('click', () => runSearch(currentSkip + pageSize));

    searchOutput.querySelectorAll('[data-generate-report]').forEach(button => {
      button.addEventListener('click', async () => {
        const domain = button.getAttribute('data-generate-report');
        const panelId = 'report-' + domain.replace(/[^a-zA-Z0-9_-]/g, '-');
        const panel = document.getElementById(panelId);
        button.disabled = true;
        button.textContent = 'Building report…';
        panel.textContent = 'Collecting Doma indexed data and public DNS observations…';
        try {
          const reportCheckedAt = new Date().toISOString();
          const queryDns = async (name, type) => {
            const params = new URLSearchParams({ domain: name, types: type });
            const response = await fetch('/api/dns-lookup?' + params.toString());
            const payload = await response.json();
            if (!response.ok || !payload.ok) throw new Error(payload.error || 'Public DNS lookup failed.');
            const record = (payload.records || []).find(item => item.type === type);
            return {
              Answer: (record?.answers || []).map(answer => ({ data: answer.data })),
              AD: record?.authenticatedData === true
            };
          };
          const [activityResponse, dnsResults, spfResponse, dmarcResponse, dnssecResponse, httpsResponse] = await Promise.all([
            fetch('/api/doma-activities?' + new URLSearchParams({ name: domain, take: '50', skip: '0' })),
            Promise.all(['A', 'AAAA', 'MX', 'NS', 'TXT'].map(async type => {
              const data = await queryDns(domain, type);
              return { type, answers: (data.Answer || []).map(item => item.data) };
            })),
            queryDns(domain, 'TXT'),
            queryDns('_dmarc.' + domain, 'TXT'),
            queryDns(domain, 'DS'),
            fetch('/api/domain-https?' + new URLSearchParams({ domain })).then(response => response.json())
          ]);
          const spfRecords = (spfResponse.Answer || []).map(item => item.data).filter(value => /v=spf1/i.test(value));
          const dmarcRecords = (dmarcResponse.Answer || []).map(item => item.data).filter(value => /v=DMARC1/i.test(value));
          const dnssecAuthenticated = dnssecResponse.AD === true;
          const dsRecords = (dnssecResponse.Answer || []).map(item => item.data);
          const findings = [];
          if (!spfRecords.length) findings.push({
            level: 'Review',
            title: 'No SPF policy detected',
            detail: 'If this domain sends email, publish an SPF policy that lists authorized senders. If it does not send email, assess whether a deliberate restrictive policy is appropriate.'
          });
          if (!dmarcRecords.length) findings.push({
            level: 'Review',
            title: 'No DMARC policy detected',
            detail: 'If this domain receives mail claiming to be from it, consider publishing DMARC and move gradually from monitoring (p=none) toward enforcement after reviewing legitimate senders.'
          });
          if (!dnssecAuthenticated) findings.push({
            level: 'Verify',
            title: 'Review DNSSEC configuration',
            detail: 'Check the domain registrar and DNS provider settings, then validate the DS/DNSKEY chain with an independent DNSSEC validator.'
          });
          if (!httpsResponse.httpsReachable) findings.push({
            level: 'Verify',
            title: 'HTTPS could not be confirmed',
            detail: 'Check site availability, redirects, and certificate configuration. This reachability check does not identify the exact cause.'
          });
          const activityPayload = await activityResponse.json();
          if (!activityResponse.ok || !activityPayload.ok) throw new Error(activityPayload.error || 'Doma activity lookup failed.');
          const activities = activityPayload.activities || [];
          const counts = activities.reduce((result, activity) => {
            const kind = activity.type || activity.__typename || 'Other';
            result[kind] = (result[kind] || 0) + 1;
            return result;
          }, {});
          const dnsMarkup = dnsResults.map(record => '<div class="report-data-row"><strong>' +
            esc(record.type) + '</strong><span>' +
            (record.answers.length ? record.answers.map(value => '<code>' + esc(value) + '</code>').join('<br>') : '<span class="muted">No answer returned</span>') +
            '</span></div>').join('');
          const activityMarkup = Object.keys(counts).length
            ? Object.entries(counts).map(([type, count]) => '<li>' + esc(type) + ': ' + count + '</li>').join('')
            : '<li>No indexed activities returned.</li>';
          panel.innerHTML = '<div class="report-heading"><span class="eyebrow">DOMAIN INTELLIGENCE REPORT</span><strong>' +
            esc(domain) + '</strong><span class="muted">Generated ' + formatDate(new Date().toISOString()) + '</span></div>' +
            '<section class="report-section"><h4>Doma on-chain index</h4><p>' +
            esc(activityPayload.pagination?.totalCount ?? activities.length) + ' indexed activities · ' +
            esc(activityPayload.source) + '</p><ul>' + activityMarkup + '</ul></section>' +
            '<section class="report-section"><h4>Public DNS observations</h4>' + dnsMarkup + '</section>' +
            '<section class="report-section"><h4>Evidence & provenance</h4>' +
            '<div class="report-data-row"><strong>Doma</strong><span>' + esc(activityPayload.source || 'Doma Subgraph') +
            '<br><span class="muted">Source checked: ' + esc(activityPayload.checkedAt ? formatDate(activityPayload.checkedAt) : 'Timestamp not supplied') + '</span></span></div>' +
            '<div class="report-data-row"><strong>DNS</strong><span>Google Public DNS JSON API · A, AAAA, MX, NS, TXT, DS' +
            '<br><span class="muted">Queried: ' + esc(formatDate(reportCheckedAt)) + '</span></span></div>' +
            '<div class="report-data-row"><strong>HTTPS</strong><span>DomainScope server-side HTTPS reachability check' +
            '<br><span class="muted">Checked: ' + esc(httpsResponse.checkedAt ? formatDate(httpsResponse.checkedAt) : 'Timestamp not supplied') + '</span></span></div>' +
            '<p class="muted">Each source reports a separate observation. Results may change after this report is generated; repeat the check before relying on them.</p></section>' +
            '<section class="report-section"><h4>Security findings</h4>' +
            (findings.length
              ? '<ul class="security-findings">' + findings.map(item =>
                  '<li><span class="finding-level finding-' + item.level.toLowerCase() + '">' + esc(item.level) +
                  '</span><div><strong>' + esc(item.title) + '</strong><p>' + esc(item.detail) + '</p></div></li>'
                ).join('') + '</ul>'
              : '<p>No findings were generated by these limited checks.</p>') +
            '<p class="muted">Actionable review items only. Raw DNS and HTTPS observations are listed separately below. These prompts are not a vulnerability score or a full security audit.</p></section>' +
            '<section class="report-section"><h4>Email authentication & DNSSEC</h4>' +
            '<div class="report-data-row"><strong>SPF</strong><span>' +
            (spfRecords.length ? spfRecords.map(value => '<code>' + esc(value) + '</code>').join('<br>') : '<span class="muted">No SPF TXT record detected at the domain root.</span>') +
            '</span></div><div class="report-data-row"><strong>DMARC</strong><span>' +
            (dmarcRecords.length ? dmarcRecords.map(value => '<code>' + esc(value) + '</code>').join('<br>') : '<span class="muted">No DMARC TXT record detected at _dmarc.</span>') +
            '</span></div><div class="report-data-row"><strong>DNSSEC</strong><span>' +
            (dnssecAuthenticated
              ? (dsRecords.length ? 'Authenticated DS record observed at the parent zone.' : 'Resolver authenticated that no DS record was returned for this domain.')
              : 'Inconclusive: resolver did not mark the DS response as authenticated.') +
            '</span></div><div class="report-data-row"><strong>HTTPS</strong><span>' +
            (httpsResponse.httpsReachable
              ? 'HTTPS responded (HTTP ' + esc(httpsResponse.httpStatus) + '); TLS certificate was accepted by the server runtime.'
              : 'HTTPS could not be confirmed from this check.') +
            '</span></div></section>' +
            '<p class="muted report-disclaimer">This report combines indexed Doma protocol records and public DNS responses. SPF/DMARC checks only detect published TXT policies; they do not test enforcement. DNSSEC reflects the validating resolver response to a DS query. HTTPS checks reachability and certificate acceptance only; they do not assess TLS versions, cipher strength, certificate expiry details, or full configuration. These observations are not a security audit and do not independently prove legal registration or ownership. Missing DNS answers may reflect configuration or resolver behavior.</p>';
        } catch (error) {
          panel.textContent = 'Report could not be completed: ' + error.message;
        } finally {
          button.disabled = false;
          button.textContent = 'Refresh intelligence report';
        }
      });
    });

    searchOutput.querySelectorAll('[data-load-activity]').forEach(button => {
      button.addEventListener('click', async () => {
        const domain = button.getAttribute('data-load-activity');
        const panelId = 'activity-' + domain.replace(/[^a-zA-Z0-9_-]/g, '-');
        const panel = document.getElementById(panelId);
        const activityPageSize = 10;

        const loadActivityPage = async skip => {
          button.disabled = true;
          button.textContent = 'Loading activity…';
          panel.textContent = 'Checking indexed activity records from Doma…';
          try {
            const params = new URLSearchParams({
              name: domain,
              take: String(activityPageSize),
              skip: String(skip)
            });
            const response = await fetch('/api/doma-activities?' + params.toString());
            const payload = await response.json();
            if (!response.ok || !payload.ok) {
              throw new Error(payload.error || 'Activity lookup failed.');
            }

            const activities = payload.activities || [];
            const pagination = payload.pagination || {};
            if (!activities.length) {
              panel.innerHTML = '<p class="muted">No indexed activities were returned for this domain.</p>';
              return;
            }

            const activityLabel = value => ({
              NameClaimedActivity: 'Domain claimed',
              NameTokenizedActivity: 'Domain tokenized'
            }[value] || String(value || 'Domain activity').replace(/Activity$/, '').replace(/([A-Z])/g, ' $1').trim());

            const rows = activities.map((activity, index) => {
              const title = activityLabel(activity.__typename);
              const txHash = typeof activity.txHash === 'string' && /^0x[a-fA-F0-9]{64}$/.test(activity.txHash)
                ? activity.txHash : '';
              const createdAt = activity.createdAt ? formatDate(activity.createdAt) : 'Not provided';
              const sid = activity.sid || activity.sId || activity.SId || '';
              const tld = activity.tid || activity.tId || activity.TId || activity.tld || '';
              const claimedBy = activity.claimedBy || '';
              const walletAddress = claimedBy.includes(':') ? claimedBy.split(':').pop() : claimedBy;
              const details = [
                ['Activity ID', activity.id],
                ['Type', activity.type],
                ['Domain', sid && tld ? sid + '.' + tld : ''],
                ['Created', createdAt],
                ['Network', activity.networkId],
                ['Claimed by', claimedBy]
              ].filter(([, value]) => value !== undefined && value !== null && value !== '');

              const detailRows = details.map(([key, value]) => {
                if (key === 'Claimed by' && walletAddress) {
                  return '<div><dt>' + key + '</dt><dd class="activity-wallet"><code>' +
                    esc(value) + '</code><button class="button secondary activity-copy" type="button" data-copy-activity="' +
                    esc(walletAddress) + '">Copy</button></dd></div>';
                }
                return '<div><dt>' + key + '</dt><dd>' + esc(value) + '</dd></div>';
              }).join('');

              const txMarkup = txHash
                ? '<div class="activity-tx"><span class="detail-label">Transaction</span><a href="https://explorer.doma.xyz/tx/' +
                  encodeURIComponent(txHash) + '" target="_blank" rel="noopener noreferrer">' +
                  esc(txHash.slice(0, 12) + '…' + txHash.slice(-8)) + ' <span aria-hidden="true">↗</span></a>' +
                  '<button class="button secondary activity-copy" type="button" data-copy-activity="' +
                  esc(txHash) + '">Copy hash</button></div>'
                : '';

              return '<article class="activity-entry">' +
                '<div class="activity-heading"><span class="activity-index">ACTIVITY ' +
                (skip + index + 1) + '</span><h4>' + esc(title) + '</h4></div>' +
                '<dl>' + detailRows + '</dl>' + txMarkup + '</article>';
            }).join('');

            const pageLabel = 'Page ' + esc(pagination.currentPage ?? (Math.floor(skip / activityPageSize) + 1)) +
              ' of ' + esc(pagination.totalPages ?? '—') + ' · ' +
              esc(pagination.totalCount ?? activities.length) + ' total activities';

            panel.innerHTML = '<p class="muted">Source: ' + esc(payload.source) +
              ' · Checked ' + formatDate(payload.checkedAt) + '</p>' +
              rows +
              '<div class="pagination-row"><span class="muted">' + pageLabel + '</span>' +
              '<div><button class="button secondary" type="button" data-activity-prev ' +
              ((pagination.hasPreviousPage ?? skip > 0) ? '' : 'disabled') + '>Previous</button> ' +
              '<button class="button secondary" type="button" data-activity-next ' +
              (pagination.hasNextPage ? '' : 'disabled') + '>Next</button></div></div>';

            panel.querySelectorAll('[data-copy-activity]').forEach(copyButton => {
              copyButton.addEventListener('click', async () => {
                try {
                  await navigator.clipboard.writeText(copyButton.getAttribute('data-copy-activity'));
                  copyButton.textContent = 'Copied';
                } catch {
                  copyButton.textContent = 'Copy unavailable';
                }
              });
            });

            const previous = panel.querySelector('[data-activity-prev]');
            const next = panel.querySelector('[data-activity-next]');
            if (previous) previous.addEventListener('click', () =>
              loadActivityPage(Math.max(0, skip - activityPageSize)));
            if (next) next.addEventListener('click', () =>
              loadActivityPage(skip + activityPageSize));
          } catch (error) {
            panel.textContent = error.message;
          } finally {
            button.disabled = false;
            button.textContent = 'Refresh activity history';
          }
        };

        await loadActivityPage(0);
      });
    });

    searchOutput.querySelectorAll('[data-copy-wallet]').forEach(button => {
      button.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(button.getAttribute('data-copy-wallet'));
          button.textContent = 'Copied';
        } catch {
          button.textContent = 'Copy unavailable';
        }
      });
    });
  };

  const runSearch = async skip => {
    currentSkip = skip;
    searchButton.disabled = true;
    searchButton.textContent = 'Searching…';
    searchOutput.textContent = 'Querying Doma Mainnet Subgraph…';

    try {
      const params = new URLSearchParams({ name: searchInput.value.trim(), take: String(pageSize), skip: String(skip) });
      const response = await fetch('/api/doma-names?' + params.toString());
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'Domain search failed.');
      renderDomainResults(payload);
    } catch (error) {
      searchOutput.textContent = error.message;
    } finally {
      searchButton.disabled = false;
      searchButton.textContent = 'Search Doma';
    }
  };

  domaSearchForm.addEventListener('submit', event => {
    event.preventDefault();
    runSearch(0);
  });
}


const domaWalletForm = document.querySelector('#doma-wallet-form');
if (domaWalletForm) {
  const walletInput = document.querySelector('#doma-wallet-input');
  const walletButton = document.querySelector('#doma-wallet-button');
  const walletOutput = document.querySelector('#doma-wallet-result');

  if (!document.getElementById('wallet-loading-spinner-style')) {
    const style = document.createElement('style');
    style.id = 'wallet-loading-spinner-style';
    style.textContent = '@keyframes walletSpin{to{transform:rotate(360deg)}}.wallet-loading-spinner{display:inline-block;width:16px;height:16px;margin-right:9px;vertical-align:-2px;border:2px solid rgba(91,214,197,.22);border-top-color:var(--accent);border-radius:50%;animation:walletSpin .8s linear infinite}@media(prefers-reduced-motion:reduce){.wallet-loading-spinner{animation:none}}';
    document.head.appendChild(style);
  }

  if (!document.getElementById('domainscope-rank-effects')) {
    const rankStyle = document.createElement('style');
    rankStyle.id = 'domainscope-rank-effects';
    rankStyle.textContent = `
      .wallet-rank-hero{--badge-boost:1;animation:rankCardFloat 6s ease-in-out infinite;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 12px 38px var(--rank-glow),0 0 0 1px color-mix(in srgb,var(--rank-edge) 32%,transparent)}
      .wallet-rank-hero:after{content:"";position:absolute;inset:-45% auto -45% -55%;width:34%;transform:rotate(18deg);background:linear-gradient(90deg,transparent,rgba(255,255,255,.06),rgba(255,255,255,.24),rgba(255,255,255,.06),transparent);filter:blur(2px);animation:rankShine 6.5s ease-in-out infinite;pointer-events:none;z-index:0}
      .wallet-rank-hero:before{animation:rankOrbit 18s linear infinite}
      .rank-medallion{position:relative;z-index:2;display:grid;place-items:center;width:116px;height:116px;flex:0 0 116px;border-radius:50%;isolation:isolate;background:conic-gradient(from 0deg,var(--rank-edge),rgba(255,255,255,.92),var(--rank-light),var(--rank-edge),transparent,var(--rank-edge));box-shadow:0 0 20px var(--rank-glow),0 0 48px var(--rank-glow),inset 0 0 12px rgba(255,255,255,.35);animation:medallionFloat 4s ease-in-out infinite}
      .rank-medallion:before{content:"";position:absolute;inset:5px;border-radius:50%;background:radial-gradient(circle at 35% 25%,rgba(255,255,255,.22),transparent 35%),linear-gradient(145deg,var(--rank-bg),#07111b 78%);border:1px solid rgba(255,255,255,.42);z-index:-1}
      .rank-medallion:after{content:"";position:absolute;inset:12px;border:1px dashed var(--rank-light);border-radius:50%;opacity:.72;animation:rankOrbit 22s linear infinite reverse}
      .rank-medallion-core{font:700 48px/1 'Space Grotesk',sans-serif;color:var(--rank-light);text-shadow:0 0 8px #fff,0 0 22px var(--rank-glow),0 0 42px var(--rank-edge);filter:drop-shadow(0 3px 7px rgba(0,0,0,.5));animation:corePulse 3s ease-in-out infinite}
      .rank-medallion-orbit{position:absolute;inset:-9px;border:1px solid var(--rank-edge);border-radius:50%;box-shadow:0 0 16px var(--rank-glow),inset 0 0 12px var(--rank-glow)}
      .rank-medallion-spark{position:absolute;right:0;top:2px;color:#fff;font-size:25px;text-shadow:0 0 8px #fff,0 0 20px var(--rank-light);animation:sparkTwinkle 2s ease-in-out infinite}
      .rank-scout .rank-medallion{background:conic-gradient(from 0deg,#4db9aa,#e2fff9,#75e2d1,#167d83,#4db9aa)}
      .rank-navigator .rank-medallion{background:conic-gradient(from 0deg,#579de8,#fff,#8bc4ff,#3156b2,#579de8)}
      .rank-pioneer .rank-medallion{background:conic-gradient(from 0deg,#aa83ed,#fff0ff,#e1b8ff,#7547c6,#aa83ed);box-shadow:0 0 28px rgba(171,126,255,.55),0 0 64px rgba(171,126,255,.32)}
      .rank-legend .rank-medallion{background:conic-gradient(from 0deg,#ffe9a8,#fff,#ffce72,#ff8c42,#e6b8ff,#fff,#ffe9a8);box-shadow:0 0 34px rgba(255,205,120,.7),0 0 80px rgba(220,150,255,.38),0 0 120px rgba(255,190,104,.2)}
      .rank-legend .rank-medallion-core{text-shadow:0 0 10px #fff,0 0 28px #ffd77e,0 0 50px #e6a5ff}
      .rank-pioneer .rank-copy h3,.rank-legend .rank-copy h3{background:linear-gradient(90deg,var(--rank-light),#fff,var(--rank-light));background-clip:text;-webkit-background-clip:text;color:transparent}
      .rank-doma-mark-wrap{position:relative;z-index:2;display:grid;place-items:center;flex:0 0 142px;width:142px;height:142px;transform:rotate(-8deg);animation:domaLogoTurn 34s linear infinite;will-change:transform}
      .rank-doma-mark{position:relative;width:132px;height:132px;background:linear-gradient(115deg,#fff 0%,var(--rank-light) 24%,#fff 38%,var(--rank-edge) 58%,var(--rank-light) 78%,#fff 100%);background-size:240% 240%;-webkit-mask:url('/assets/doma-symbol.svg') center/contain no-repeat;mask:url('/assets/doma-symbol.svg') center/contain no-repeat;filter:drop-shadow(0 0 8px var(--rank-light)) drop-shadow(0 0 20px var(--rank-glow));animation:domaMarkGlow 3.2s ease-in-out infinite,domaMarkShimmer 4.8s linear infinite}
      .rank-doma-mark-wrap{filter:drop-shadow(0 0 12px var(--rank-glow));background:transparent;border:0;outline:0;box-shadow:none}
      .rank-doma-mark-wrap .rank-doma-mark{transform-origin:center}
      .rank-legend .rank-doma-mark{background:linear-gradient(115deg,#fff8df,#ffe0a7 24%,#fff 42%,#d8b4ff 62%,#ffe0a7 82%,#fff);background-size:240% 240%;filter:drop-shadow(0 0 12px #ffe0a7) drop-shadow(0 0 28px rgba(255,190,104,.7)) drop-shadow(0 0 42px rgba(220,150,255,.42))}
      @keyframes domaLogoTurn{from{transform:rotate(-8deg)}to{transform:rotate(352deg)}}
      @keyframes domaMarkGlow{0%,100%{transform:scale(.94);filter:drop-shadow(0 0 5px var(--rank-light)) drop-shadow(0 0 14px var(--rank-glow)) brightness(1)}50%{transform:scale(1.08);filter:drop-shadow(0 0 13px #fff) drop-shadow(0 0 30px var(--rank-light)) drop-shadow(0 0 48px var(--rank-glow)) brightness(1.45)}}
      @keyframes domaMarkShimmer{0%{background-position:0% 50%}100%{background-position:240% 50%}}
      @keyframes domaHalo{0%,100%{transform:scale(.72);opacity:.35}50%{transform:scale(1.22);opacity:.95}}
      @keyframes domaRingPulse{0%,100%{transform:scale(.94);opacity:.3}50%{transform:scale(1.12);opacity:.9}}
      .rank-legend .rank-doma-mark{background:linear-gradient(135deg,#fff8df,#ffe0a7 28%,#fff 48%,#d8b4ff 68%,#ffe0a7 90%);filter:drop-shadow(0 0 10px #ffe0a7) drop-shadow(0 0 25px rgba(255,190,104,.55)) drop-shadow(0 0 38px rgba(220,150,255,.3))}
      .rank-guide-item{position:relative;overflow:hidden;transition:transform .25s ease,border-color .25s ease,box-shadow .25s ease}
      .rank-guide-item:hover{transform:translateY(-5px);border-color:var(--rank-light);box-shadow:0 10px 26px var(--rank-glow)}
      .rank-guide-badge{display:grid;place-items:center;width:36px;height:36px;margin:8px 0 5px;border:1px solid var(--rank-edge);border-radius:50%;font-style:normal;font-size:20px;color:var(--rank-light);background:radial-gradient(circle at 35% 25%,rgba(255,255,255,.2),var(--rank-bg));box-shadow:0 0 14px var(--rank-glow),inset 0 0 9px rgba(255,255,255,.1)}
      .rank-guide-current{outline:1px solid var(--rank-light);box-shadow:0 0 18px var(--rank-glow)}
      .rank-guide-legend .rank-guide-badge{background:conic-gradient(#ffe9a8,#fff,#e6b8ff,#ffb75e,#ffe9a8);color:#432b12;text-shadow:0 1px 3px #fff}
      @keyframes rankShine{0%,12%{left:-55%;opacity:0}22%{opacity:1}48%{left:125%;opacity:0}100%{left:125%;opacity:0}}
      @keyframes rankOrbit{to{transform:rotate(360deg)}}
      @keyframes medallionFloat{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-7px) rotate(3deg)}}
      @keyframes rankCardFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
      @keyframes corePulse{0%,100%{filter:drop-shadow(0 3px 7px rgba(0,0,0,.5)) brightness(1)}50%{filter:drop-shadow(0 3px 10px var(--rank-glow)) brightness(1.3)}}
      @keyframes sparkTwinkle{0%,100%{transform:scale(.75) rotate(0);opacity:.65}50%{transform:scale(1.2) rotate(35deg);opacity:1}}
      @media(max-width:560px){.rank-doma-mark-wrap{flex-basis:82px;width:82px;height:82px}.rank-doma-mark{width:76px;height:76px}.rank-medallion{width:76px;height:76px;flex-basis:76px}.rank-medallion-core{font-size:34px}.rank-medallion-spark{font-size:18px}}
      @media(prefers-reduced-motion:reduce){.rank-doma-mark-wrap,.rank-doma-mark{animation:none!important}}
      @media(prefers-reduced-motion:reduce){.wallet-rank-hero,.wallet-rank-hero:before,.wallet-rank-hero:after,.rank-medallion,.rank-medallion:after,.rank-medallion-core,.rank-medallion-spark{animation:none!important}.rank-guide-item{transition:none}}




      /* Restore the original compact circular rank badge; keep motion restrained */
      .rank-medallion{
        width:116px!important;height:116px!important;flex:0 0 116px!important;
        border-radius:50%!important;overflow:visible!important;isolation:isolate;
        background:radial-gradient(circle at center,#07111b 0 57%,transparent 59%)!important;
        border:2px solid var(--rank-edge)!important;
        box-shadow:0 0 0 5px rgba(255,255,255,.035),0 0 12px var(--rank-glow),inset 0 0 12px rgba(255,255,255,.08)!important;
        animation:medallionFloat 5s ease-in-out infinite!important;
      }
      .rank-medallion:before{
        content:""!important;position:absolute!important;inset:7px!important;border-radius:50%!important;
        background:radial-gradient(circle at 35% 28%,rgba(255,255,255,.08),transparent 45%),#07111b!important;
        border:1px solid color-mix(in srgb,var(--rank-edge) 65%,transparent)!important;z-index:0!important;
      }
      .rank-medallion:after{
        content:""!important;position:absolute!important;inset:13px!important;border:1px dashed var(--rank-edge)!important;
        border-radius:50%!important;opacity:.5!important;animation:rankOrbit 24s linear infinite!important;
      }
      .rank-medallion-core{
        position:relative;z-index:2!important;color:var(--rank-light)!important;
        text-shadow:0 0 8px var(--rank-glow)!important;filter:none!important;
        animation:corePulse 4s ease-in-out infinite!important;
      }
      .rank-medallion-orbit{
        position:absolute;z-index:3!important;inset:-8px!important;border:1px solid var(--rank-edge)!important;
        border-radius:50%!important;box-shadow:0 0 8px var(--rank-glow)!important;animation:rankOrbit 18s linear infinite!important;
      }
      .rank-medallion-spark{z-index:4!important;text-shadow:0 0 6px var(--rank-light)!important}
      .rank-scout .rank-medallion,.rank-navigator .rank-medallion,.rank-pioneer .rank-medallion,.rank-legend .rank-medallion{
        background:radial-gradient(circle at center,#07111b 0 57%,transparent 59%)!important;
      }
      .rank-legend .rank-medallion{border-width:3px!important;box-shadow:0 0 0 5px rgba(255,220,150,.05),0 0 16px rgba(255,205,120,.35),inset 0 0 14px rgba(255,220,160,.08)!important}
      @media(max-width:560px){.rank-medallion{width:76px!important;height:76px!important;flex-basis:76px!important}.rank-medallion-core{font-size:34px!important}}
      @media(prefers-reduced-motion:reduce){.rank-medallion,.rank-medallion:after,.rank-medallion-orbit,.rank-medallion-core{animation:none!important}}


    `;
    document.head.appendChild(rankStyle);
  }

  const walletActivityLabel = value =>
    String(value || 'Activity').replace(/Activity$/, '').replace(/([A-Z])/g, ' $1').trim();

  const renderWalletActivity = activities => {
    if (!activities.length) return '<p class="muted">No detailed indexed activity records were returned for this wallet.</p>';
    return activities.slice(0, 10).map((activity, index) => {
      const entries = Object.entries(activity || {}).filter(([key, value]) =>
        key !== '__typename' && value !== null && value !== undefined &&
        ['string', 'number', 'boolean'].includes(typeof value)
      );
      const txEntry = entries.find(([key, value]) =>
        /tx(hash)?|transaction(hash)?/i.test(key) && /^0x[a-fA-F0-9]{64}$/.test(String(value))
      );
      const rows = entries.filter(([key]) => !/tx(hash)?|transaction(hash)?/i.test(key)).slice(0, 8)
        .map(([key, value]) => '<div><dt>' + esc(walletActivityLabel(key)) + '</dt><dd>' + esc(value) + '</dd></div>').join('');
      const tx = txEntry
        ? '<p class="activity-tx"><span class="detail-label">Transaction</span><a href="https://explorer.doma.xyz/tx/' +
          encodeURIComponent(txEntry[1]) + '" target="_blank" rel="noopener noreferrer">' +
          esc(String(txEntry[1]).slice(0, 12) + '…' + String(txEntry[1]).slice(-8)) + ' ↗</a></p>'
        : '';
      return '<article class="activity-entry"><div class="activity-heading"><span class="activity-index">RECORD ' +
        (index + 1) + '</span><h4>' + esc(walletActivityLabel(activity.__typename || activity.type || activity.category)) +
        '</h4></div><dl>' + rows + '</dl>' + tx + '</article>';
    }).join('');
  };

  domaWalletForm.addEventListener('submit', async event => {
    event.preventDefault();
    const address = walletInput.value.trim();
    walletButton.disabled = true;
    walletButton.textContent = 'Checking…';
    walletOutput.textContent = 'Checking Doma wallet activity and indexed records…';
    try {
      const encoded = encodeURIComponent(address);
      const [coverageResponse, activityResponse] = await Promise.all([
        fetch('/api/doma-wallet?address=' + encoded),
        fetch('/api/doma-wallet-activity?address=' + encoded + '&take=10&skip=0')
      ]);
      const payload = await coverageResponse.json();
      if (!coverageResponse.ok || !payload.ok) throw new Error(payload.error || 'Wallet lookup failed.');
      const activityPayload = await activityResponse.json().catch(() => null);
      const detailedActivities = activityResponse.ok && activityPayload?.ok
        ? activityPayload.activities || [] : [];
      const count = payload.indexedActivityCount;
      const breakdown = payload.activityBreakdown || {};
      const metric = (label, value) =>
        '<div><span class="detail-label">' + label + '</span><strong>' +
        (value !== null && value !== undefined && Number.isFinite(Number(value)) ? esc(Number(value).toLocaleString()) : 'Not available') +
        '</strong></div>';
      const rank = payload.rank;
      const formatDomaPoints = value =>
        value !== null && value !== undefined && Number.isFinite(Number(value))
          ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
          : '—';
      const officialLevels = payload.officialLevels || [];
      const levelThreshold = level => {
        const item = officialLevels.find(entry => entry.level === level);
        return item ? Number(item.threshold) : null;
      };
      const domainScopeRanks = [
        { name: 'Rookie', minLevel: 'TENANT', nextLevel: 'LANDLORD', className: 'rookie' },
        { name: 'Scout', minLevel: 'LANDLORD', nextLevel: 'DEVELOPER', className: 'scout' },
        { name: 'Navigator', minLevel: 'DEVELOPER', nextLevel: 'MOGUL', className: 'navigator' },
        { name: 'Pioneer', minLevel: 'MOGUL', nextLevel: 'TYCOON', className: 'pioneer' },
        { name: 'Legend', minLevel: 'TYCOON', nextLevel: null, className: 'legend' }
      ];
      const pointTotal = Number(rank?.points);
      const currentDomainRank = Number.isFinite(pointTotal)
        ? [...domainScopeRanks].reverse().find(item => {
            const threshold = levelThreshold(item.minLevel);
            return threshold !== null && pointTotal >= threshold;
          }) || domainScopeRanks[0]
        : null;
      const currentRankIndex = currentDomainRank
        ? domainScopeRanks.findIndex(item => item.name === currentDomainRank.name)
        : -1;
      const nextDomainRank = currentRankIndex >= 0
        ? domainScopeRanks[currentRankIndex + 1] || null
        : null;
      const currentRankThreshold = currentDomainRank
        ? levelThreshold(currentDomainRank.minLevel)
        : null;
      const nextRankThreshold = nextDomainRank
        ? levelThreshold(nextDomainRank.minLevel)
        : null;
      const rankProgress = nextRankThreshold !== null && currentRankThreshold !== null &&
        nextRankThreshold > currentRankThreshold
        ? Math.max(0, Math.min(100,
            ((pointTotal - currentRankThreshold) /
            (nextRankThreshold - currentRankThreshold)) * 100))
        : (currentDomainRank?.name === 'Legend' ? 100 : 0);
      const pointsToNextDomainRank = nextRankThreshold !== null && Number.isFinite(pointTotal)
        ? Math.max(0, nextRankThreshold - pointTotal)
        : null;
      const rankMarkup = rank && currentDomainRank
        ? '<div class="wallet-rank-hero rank-' + currentDomainRank.className + '">' +
            '<div class="rank-orbit" aria-hidden="true"></div>' +
            '<div class="rank-doma-mark-wrap" aria-hidden="true"><span class="rank-doma-mark"></span></div>' +
            '<div class="rank-copy"><span class="rank-kicker">DOMAINSCOPE WALLET CLASS</span>' +
            '<h3>' + currentDomainRank.name + '</h3>' +
            '<p>' + formatDomaPoints(rank.points) + ' points</p>' +
            '<span class="rank-description">Doma level: ' + esc(rank.levelLabel || rank.level) +
            ' · Leaderboard: ' +
            (rank.rank != null ? '#' + esc(Number(rank.rank).toLocaleString()) : 'Not available') +
            (rank.totalEntries != null ? ' of ' + esc(Number(rank.totalEntries).toLocaleString()) + ' wallets' : '') +
            '</span></div><div class="rank-medallion" aria-label="' + currentDomainRank.name + ' badge"><span class="rank-medallion-orbit"></span><span class="rank-medallion-core">' +
            (currentDomainRank.name === 'Rookie' ? '◇' : currentDomainRank.name === 'Scout' ? '⌖' : currentDomainRank.name === 'Navigator' ? '✦' : currentDomainRank.name === 'Pioneer' ? '♜' : '♛') +
            '</span><span class="rank-medallion-spark">✧</span></div></div>' +
            '<div class="wallet-rank-progress">' +
              '<div class="wallet-rank-progress-label"><span>Progress to ' +
              esc(nextDomainRank ? nextDomainRank.name : 'maximum rank') +
              '</span><strong>' + rankProgress.toFixed(1) + '%</strong></div>' +
              '<div class="wallet-rank-progress-track" style="height:8px;background:rgba(121,184,255,.16);border-radius:999px;overflow:hidden;margin-top:8px"><span style="display:block;width:' + rankProgress +
              '%;height:100%;background:var(--accent);border-radius:999px"></span></div>' +
              '<p class="muted">' +
              (nextDomainRank
                ? formatDomaPoints(pointsToNextDomainRank) + ' points remaining · Next threshold: ' + formatDomaPoints(nextRankThreshold)
                : 'Top DomainScope rank · Doma continues to provide higher-level milestones.') +
              '</p></div>'
        : '<div class="wallet-rank-hero rank-none"><div class="rank-copy"><span class="rank-kicker">DOMAINSCOPE WALLET CLASS</span><h3>Rank unavailable</h3><p>Doma points and official level thresholds were not returned for this wallet.</p></div></div>';
      const safeMetric = (label, value, note, icon) =>
        '<article class="wallet-stat-card"><span class="wallet-stat-icon">' + icon + '</span><span class="detail-label">' + label + '</span><strong>' +
        (value !== null && value !== undefined && Number.isFinite(Number(value)) ? esc(Number(value).toLocaleString()) : '—') +
        '</strong><small>' + note + '</small></article>';
      const activityNote = activityResponse.ok && activityPayload?.ok
        ? '<div class="wallet-activity-meta"><span>Recent indexed records</span><strong>' + esc(activityPayload.pagination?.totalCount ?? detailedActivities.length) + '</strong><span class="muted">Source: ' + esc(activityPayload.source) + '</span></div>' +
          renderWalletActivity(detailedActivities)
        : '<p class="muted">Detailed activity records are temporarily unavailable. ' + esc(activityPayload?.error || 'No detail response received.') + '</p>';
      const total = Number(count) || 0;
      const volume = activityPayload?.volumeSummary;

const formatUsd = value =>
  Number.isFinite(Number(value))
    ? '$' + Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    : 'Not available';

const volumeMarkup = volume?.scope === 'all_indexed_activities'
    ? '<section class="wallet-volume-card">' +
        '<div><span class="detail-label">INDEXED SWAP ACTIVITY VOLUME</span>' +
        '<h4>' + formatUsd(volume.combinedActivityVolumeUsd) + '</h4>' +
        '<p>Pool Swap: ' + formatUsd(volume.poolSwapActivityVolumeUsd) +
        ' · ' + volume.poolSwapCount + ' records</p>' +
        '<p>Launchpad Swap: ' + formatUsd(volume.launchpadSwapActivityVolumeUsd) +
        ' · ' + volume.launchpadSwapCount + ' records</p>' +
        '<p class="muted">Based on ' + volume.activityCount +
        ' indexed activities. This is activity volume, not verified wallet-level trading volume.</p>' +
      '</div><span class="volume-mark">◌</span></section>'
    : '<section class="wallet-volume-card" id="wallet-volume-summary"><div>' +
        '<span class="detail-label">INDEXED SWAP ACTIVITY VOLUME</span>' +
        '<h4><span class="wallet-loading-spinner" aria-hidden="true"></span> Calculating activity volume…</h4>' +
        '<p class="muted">Wallet rank and recent activity are ready. Full history is being analyzed separately.</p>' +
      '</div><span class="volume-mark">◌</span></section>';
      const categorySum = ['defi','marketplace','transfers'].reduce((sum,key)=>sum+(Number(breakdown[key])||0),0);
      const categoryShare = value => categorySum ? Math.round((Number(value)||0)/categorySum*100) : 0;
      walletOutput.innerHTML =
        '<article class="wallet-intelligence-panel">' +
          '<div class="wallet-panel-top"><div><p class="eyebrow">DOMA WALLET INTELLIGENCE</p><h3>Activity profile</h3><p class="muted">An evidence-led snapshot of this wallet on Doma Mainnet.</p></div><span class="wallet-live-pill"><i></i> INDEXED DATA</span></div>' +
          rankMarkup +
          '<div class="wallet-stat-grid">' +
            safeMetric('Indexed activities',count,'All returned activity records','⌁') +
            safeMetric('DeFi activity',breakdown.defi,'Swaps & liquidity','◉') +
            safeMetric('Marketplace activity',breakdown.marketplace,'Listings, offers & purchases','◇') +
            safeMetric('Transfers',breakdown.transfers,'Currency transfer records','⇄') +
          '</div>' +
          volumeMarkup +
          '<section class="wallet-breakdown"><div class="wallet-section-heading"><div><span class="eyebrow">ACTIVITY MIX</span><h4>Where activity happens</h4></div><span class="muted">' + total.toLocaleString() + ' total indexed</span></div>' +
            ['defi','marketplace','transfers'].map(key => '<div class="wallet-bar-row"><div><span>' + ({defi:'DeFi',marketplace:'Marketplace',transfers:'Transfers'}[key]) + '</span><strong>' + (breakdown[key] == null ? '—' : Number(breakdown[key]).toLocaleString()) + '</strong></div><div class="wallet-bar-track"><i class="wallet-bar-' + key + '" style="width:' + categoryShare(breakdown[key]) + '%"></i></div></div>').join('') +
            '<p class="muted">Category counts can overlap and are not added to the total activity count.</p></section>' +
          '<section class="wallet-rank-guide"><div class="wallet-section-heading"><div><span class="eyebrow">RANK SYSTEM</span><h4>DomainScope classes</h4></div><span class="muted">Doma-calibrated points</span></div><div class="rank-guide-grid">' +
            domainScopeRanks.map((item, i) => {
              const min = levelThreshold(item.minLevel);
              const max = item.nextLevel ? levelThreshold(item.nextLevel) : null;
              const current = currentDomainRank && currentDomainRank.name === item.name;
              const range = max === null
                ? formatDomaPoints(min) + '+ points'
                : formatDomaPoints(min) + '–' + formatDomaPoints(max - 1) + ' points';
              return '<div class="rank-guide-item rank-guide-' + item.className +
                (current ? ' rank-guide-current' : '') + '"><span>' + String(i + 1).padStart(2, '0') +
                '</span><i class="rank-guide-badge" aria-hidden="true">' +
                (item.name === 'Rookie' ? '◇' : item.name === 'Scout' ? '⌖' : item.name === 'Navigator' ? '✦' : item.name === 'Pioneer' ? '♜' : '♛') +
                '</i><strong>' + item.name + '</strong><small>' + range +
                (current ? ' · Current rank' : '') + '</small></div>';
            }).join('') +
          '</div><p class="muted">DomainScope rank names are our own. Point thresholds are calibrated from Doma Mainnet wallet-level milestones and retrieved from the Doma Subgraph. Doma level and leaderboard position remain available as source data.</p></section>' +
          '<div class="wallet-provenance"><span>WALLET</span><code>' + esc(payload.wallet) + '</code><span>SOURCE</span><strong>' + esc(payload.source) + '</strong><span>CHECKED</span><strong>' + esc(new Date(payload.checkedAt).toLocaleString()) + '</strong></div>' +
          '<section class="wallet-recent"><div class="wallet-section-heading"><div><span class="eyebrow">ON-CHAIN FOOTPRINT</span><h4>Recent indexed activity</h4></div></div>' + activityNote + '</section>' +
          '<p class="wallet-disclaimer">Wallet level and leaderboard position are based on Doma Subgraph data. Indexed activity counts and swap activity volume are shown separately and are not used as a substitute for Doma points.</p>' +
        '</article>';

      // The main wallet profile is ready; let the user continue while volume is calculated.
      walletButton.disabled = false;
      walletButton.textContent = 'Check wallet';

      // Fetch the full-history volume summary after the fast wallet view is already visible.
      const volumePanel = walletOutput.querySelector('#wallet-volume-summary');
      if (volumePanel) {
        try {
          const summaryResponse = await fetch('/api/doma-wallet-activity?' + new URLSearchParams({
            address,
            take: '10',
            skip: '0',
            summary: 'true'
          }));
          const summaryPayload = await summaryResponse.json().catch(() => null);
          const summary = summaryPayload?.volumeSummary;
          if (walletInput.value.trim() !== address) return;
          if (!summaryResponse.ok || !summaryPayload?.ok || summary?.scope !== 'all_indexed_activities') {
            throw new Error(summaryPayload?.error || 'Full activity summary is unavailable.');
          }
          volumePanel.innerHTML =
            '<div><span class="detail-label">INDEXED SWAP ACTIVITY VOLUME</span>' +
            '<h4>' + formatUsd(summary.combinedActivityVolumeUsd) + '</h4>' +
            '<p>Pool Swap: ' + formatUsd(summary.poolSwapActivityVolumeUsd) +
            ' · ' + summary.poolSwapCount + ' records</p>' +
            '<p>Launchpad Swap: ' + formatUsd(summary.launchpadSwapActivityVolumeUsd) +
            ' · ' + summary.launchpadSwapCount + ' records</p>' +
            '<p class="muted">Based on ' + summary.activityCount +
            ' indexed activities. This is activity volume, not verified wallet-level trading volume.</p>' +
            '</div><span class="volume-mark">◌</span>';
        } catch (summaryError) {
          volumePanel.innerHTML =
            '<div><span class="detail-label">INDEXED SWAP ACTIVITY VOLUME</span>' +
            '<h4>Temporarily unavailable</h4>' +
            '<p class="muted">The wallet profile loaded, but the full-history volume calculation did not finish. Try refreshing this summary later.</p>' +
            '</div><span class="volume-mark">◌</span>';
        }
      }
    } catch (error) {
      walletOutput.textContent = error.message;
    } finally {
      walletButton.disabled = false;
      walletButton.textContent = 'Check wallet';
    }
  });
}

// Give the homepage mark a single deliberate rotation on pointer approach or click.
if (!window.__domainScopeLogoMotionBound) {
  window.__domainScopeLogoMotionBound = true;
  const bindDomainScopeLogo = () => {
    const mark = document.querySelector('.hero-visual .visual-symbol');
    if (!mark || mark.dataset.motionBound === 'true') return;
    mark.dataset.motionBound = 'true';
    const spin = () => {
      mark.classList.remove('is-spinning');
      void mark.offsetWidth;
      mark.classList.add('is-spinning');
    };
    mark.addEventListener('pointerenter', spin);
    mark.addEventListener('click', spin);
    mark.addEventListener('animationend', () => mark.classList.remove('is-spinning'));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindDomainScopeLogo);
  else bindDomainScopeLogo();
}


// DomainScope Radio — stable loading and deterministic track starts
(() => {
  if (window.__domainScopeMiniRadio) return;
  window.__domainScopeMiniRadio = true;
  const tracks = [
    { title: 'What I Know', artist: 'Dallerium', src: '/assets/music/dallerium-what-i-know.mp3' },
    { title: 'See You Again', artist: 'Welvish', src: '/assets/music/welvish-see-you-again.mp3' },
    { title: 'As You Fade Away', artist: 'NEFFEX', src: '/assets/music/neffex-as-you-fade-away.mp3' },
    { title: 'Counting Stars (Nakhu Remix)', artist: 'OneRepublic', src: '/assets/music/counting-stars-nakhu-remix.mp3' }
  ];
  const player = document.createElement('aside');
  player.className = 'ds-mini-radio';
  player.innerHTML = `
    <button class="ds-radio-toggle-panel" type="button" aria-expanded="false" aria-label="Open DomainScope Radio"><span class="ds-radio-orbit" aria-hidden="true"></span></button>
    <section class="ds-radio-panel" hidden>
      <div class="ds-radio-head"><span>DOMAINSCOPE RADIO</span><button class="ds-radio-close" type="button" aria-label="Close radio panel">×</button></div>
      <div class="ds-radio-info"><strong class="ds-radio-title">What I Know</strong><small class="ds-radio-artist">Tap play to start</small></div>
      <div class="ds-radio-actions">
        <button type="button" class="ds-radio-prev" aria-label="Previous track">|◀</button>
        <button type="button" class="ds-radio-play" aria-label="Play">▶</button>
        <button type="button" class="ds-radio-next" aria-label="Next track">▶|</button>
        <input class="ds-radio-volume" type="range" min="0" max="1" step="0.01" value="0.65" aria-label="Volume">
      </div>
      <div class="ds-radio-trackline"><span class="ds-radio-current">01 / 04</span><select class="ds-radio-select" aria-label="Choose song">
        <option value="0">What I Know — Dallerium</option>
        <option value="1">See You Again — Welvish</option>
        <option value="2">As You Fade Away — NEFFEX</option>
        <option value="3">Counting Stars — OneRepublic</option>
      </select></div>
      <audio class="ds-radio-audio" preload="auto" playsinline></audio>
    </section>`;
  document.body.appendChild(player);
  const $ = s => player.querySelector(s);
  const audio = $('.ds-radio-audio');
  let index = 0;
  let pendingStartAtZero = true;
  let loadingMessage = false;

  function setPlayButton(playing) {
    $('.ds-radio-play').textContent = playing ? 'Ⅱ' : '▶';
    $('.ds-radio-play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  function showTrack() {
    $('.ds-radio-title').textContent = tracks[index].title;
    $('.ds-radio-artist').textContent = 'Tap play to start';
    $('.ds-radio-select').value = String(index);
    $('.ds-radio-current').textContent = String(index + 1).padStart(2, '0') + ' / 04';
    audio.pause();
    pendingStartAtZero = true;
    audio.src = tracks[index].src;
    audio.load();
    setPlayButton(false);
  }
  function waitUntilPlayable() {
    if (audio.readyState >= 3) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const ready = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(new Error('Audio could not be loaded')); };
      const cleanup = () => {
        audio.removeEventListener('canplay', ready);
        audio.removeEventListener('error', failed);
      };
      audio.addEventListener('canplay', ready, { once: true });
      audio.addEventListener('error', failed, { once: true });
      // showTrack() already called load(); do not restart the request here.
    });
  }
  async function play() {
    try {
      if (!audio.src) showTrack();
      loadingMessage = true;
      $('.ds-radio-artist').textContent = 'Loading audio…';
      await waitUntilPlayable();
      if (pendingStartAtZero) {
        // Wait for metadata so the browser has a valid timeline before seeking.
        if (audio.readyState < 1) {
          await new Promise((resolve, reject) => {
            const ready = () => { cleanup(); resolve(); };
            const failed = () => { cleanup(); reject(new Error('Audio metadata unavailable')); };
            const cleanup = () => {
              audio.removeEventListener('loadedmetadata', ready);
              audio.removeEventListener('error', failed);
            };
            audio.addEventListener('loadedmetadata', ready, { once: true });
            audio.addEventListener('error', failed, { once: true });
          });
        }
        audio.currentTime = 0;
        pendingStartAtZero = false;
      }
      await audio.play();
      loadingMessage = false;
      $('.ds-radio-artist').textContent = audio.muted ? 'Playing muted · tap Play for sound' : tracks[index].artist;
      setPlayButton(true);
    } catch (_) {
      loadingMessage = false;
      $('.ds-radio-artist').textContent = 'Tap play to retry audio';
      setPlayButton(false);
    }
  }
  function pause() {
    audio.pause();
    setPlayButton(false);
    if (!loadingMessage) $('.ds-radio-artist').textContent = tracks[index].artist;
  }
  function changeTrack(n, autoplay) {
    index = (n + tracks.length) % tracks.length;
    showTrack();
    if (autoplay) play();
  }
  $('.ds-radio-toggle-panel').addEventListener('click', () => {
    const panel = $('.ds-radio-panel');
    panel.hidden = !panel.hidden;
    $('.ds-radio-toggle-panel').setAttribute('aria-expanded', String(!panel.hidden));
  });
  $('.ds-radio-close').addEventListener('click', () => {
    $('.ds-radio-panel').hidden = true;
    $('.ds-radio-toggle-panel').setAttribute('aria-expanded', 'false');
  });
  $('.ds-radio-play').addEventListener('click', () => {
    if (audio.muted) {
      audio.muted = false;
      $('.ds-radio-artist').textContent = tracks[index].artist;
      if (audio.paused) play();
      else setPlayButton(true);
      return;
    }
    audio.paused ? play() : pause();
  });
  $('.ds-radio-prev').addEventListener('click', () => changeTrack(index - 1, true));
  $('.ds-radio-next').addEventListener('click', () => changeTrack(index + 1, true));
  $('.ds-radio-select').addEventListener('change', e => changeTrack(Number(e.target.value), true));
  $('.ds-radio-volume').addEventListener('input', e => audio.volume = Number(e.target.value));
  audio.addEventListener('ended', () => changeTrack(index + 1, true));
  audio.addEventListener('waiting', () => {
    loadingMessage = true;
    $('.ds-radio-artist').textContent = 'Buffering audio…';
  });
  audio.addEventListener('playing', () => {
    loadingMessage = false;
    $('.ds-radio-artist').textContent = tracks[index].artist;
    setPlayButton(true);
  });
  audio.addEventListener('error', () => {
    loadingMessage = false;
    $('.ds-radio-artist').textContent = 'Audio unavailable — tap play to retry';
    setPlayButton(false);
  });
  audio.volume = 0.65;
  audio.muted = false;
  showTrack(); // Playback begins only after the visitor presses Play.
})();

// Mobile navigation: a dedicated expandable menu for narrow screens.
(() => {
  document.querySelectorAll('header').forEach(header => {
    const nav = header.querySelector('.main-nav, nav');
    if (!nav || header.querySelector('.ds-mobile-menu-button')) return;
    const button = document.createElement('button');
    button.className = 'ds-mobile-menu-button';
    button.type = 'button';
    button.textContent = '☰ Menu';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Open site navigation');
    button.addEventListener('click', () => {
      const open = header.classList.toggle('ds-mobile-nav-open');
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? '× Close' : '☰ Menu';
    });
    nav.parentNode.insertBefore(button, nav);
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      header.classList.remove('ds-mobile-nav-open');
      button.setAttribute('aria-expanded', 'false');
      button.textContent = '☰ Menu';
    }));
  });
})();

// Preserve the single radio player while navigating between internal pages.
// The player node (including its live audio element) is moved, never recreated.
(() => {
  if (window.__domainScopePersistentNavigation) return;
  window.__domainScopePersistentNavigation = true;

  const internalPage = url =>
    url.origin === location.origin &&
    (url.pathname === "/" || url.pathname.endsWith(".html"));

  async function navigate(url, pushState) {
    const response = await fetch(url.href, { credentials: "same-origin" });
    if (!response.ok) throw new Error("Page request failed: " + response.status);
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    if (!next.body) throw new Error("Page content unavailable");

    const radio = document.querySelector(".ds-mini-radio");
    const nextScripts = [
      ...Array.from(next.head.querySelectorAll("script")),
      ...Array.from(next.body.querySelectorAll("script"))
    ];
    nextScripts.forEach(node => node.remove());

    document.title = next.title || document.title;

    // Refresh page metadata and canonical URL without a full document reload.
    const managedMeta = ['description', 'theme-color', 'og:title', 'og:description', 'og:image'];
    managedMeta.forEach(name => {
      const selector = name.startsWith("og:") ? 'meta[property="' + name + '"]' : 'meta[name="' + name + '"]';
      const incoming = next.head.querySelector(selector);
      const current = document.head.querySelector(selector);
      if (incoming) {
        const clone = incoming.cloneNode(true);
        if (current) current.replaceWith(clone);
        else document.head.appendChild(clone);
      } else if (current && name !== "theme-color") current.remove();
    });
    const canonical = next.head.querySelector('link[rel="canonical"]');
    const currentCanonical = document.head.querySelector('link[rel="canonical"]');
    if (canonical) {
      const clone = canonical.cloneNode(true);
      if (currentCanonical) currentCanonical.replaceWith(clone);
      else document.head.appendChild(clone);
    }

    // Page-specific stylesheets (for example TLD Explorer) follow the new page.
    const nextStyles = Array.from(next.head.querySelectorAll('link[rel="stylesheet"]'));
    document.querySelectorAll('link[rel="stylesheet"][data-page-style="true"]').forEach(node => node.remove());
    nextStyles.forEach(link => {
      const href = new URL(link.href, location.href);
      if (href.pathname === "/assets/styles.css") return;
      const clone = link.cloneNode(true);
      clone.dataset.pageStyle = "true";
      document.head.appendChild(clone);
    });

    const bodyAttributes = Array.from(next.body.attributes);
    Array.from(document.body.attributes).forEach(attr => document.body.removeAttribute(attr.name));
    bodyAttributes.forEach(attr => document.body.setAttribute(attr.name, attr.value));
    document.body.replaceChildren(...Array.from(next.body.childNodes));
    if (radio) document.body.appendChild(radio);

    if (pushState) history.pushState({ domainscope: true }, "", url.href);
    window.scrollTo(0, 0);

    // Re-run page scripts in their authored order so page-specific tools initialize.
    for (const oldScript of nextScripts) {
      const script = document.createElement("script");
      Array.from(oldScript.attributes).forEach(attr => script.setAttribute(attr.name, attr.value));
      if (oldScript.src) {
        script.async = false;
        await new Promise((resolve, reject) => {
          script.onload = resolve;
          script.onerror = () => reject(new Error("Could not load " + oldScript.src));
          document.body.appendChild(script);
        });
      } else {
        script.textContent = oldScript.textContent;
        document.body.appendChild(script);
      }
    }

    document.dispatchEvent(new CustomEvent("domainscope:pagechange", { detail: { url: url.href } }));
  }

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.target || link.hasAttribute("download") ||
        link.relList.contains("external")) return;
    let url;
    try { url = new URL(link.href, location.href); } catch (_) { return; }
    if (!internalPage(url) || url.href === location.href ||
        (url.hash && url.pathname === location.pathname)) return;
    event.preventDefault();
    navigate(url, true).catch(() => { location.href = url.href; });
  });

  window.addEventListener("popstate", () => {
    navigate(new URL(location.href), false).catch(() => location.reload());
  });
})();

})();
