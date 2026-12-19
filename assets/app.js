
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
      const types = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS'];

      const rows = await Promise.all(types.map(async t => {
        const r = await fetch(
          'https://dns.google/resolve?name=' +
          encodeURIComponent(d) + '&type=' + t
        );

        if (!r.ok) throw new Error('DNS request failed');

        const j = await r.json();

        return {
          type: t,
          answers: (j.Answer || []).map(x => x.data)
        };
      }));

      o.innerHTML =
        '<h2>Public DNS observations</h2>' +
        '<p>Hostname: ' + esc(d) +
        ' · Source: Google Public DNS</p>' +
        rows.map(x =>
          '<h3>' + x.type + '</h3>' +
          (x.answers.length
            ? '<pre>' + x.answers.map(esc).join('\n') + '</pre>'
            : '<p class="muted">No answer returned.</p>')
        ).join('') +
        '<p class="muted">DNS data does not prove legal ownership, registration status, security, or market value.</p>';

    } catch (err) {
      o.textContent = 'DNS lookup unavailable right now. Try again later.';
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
