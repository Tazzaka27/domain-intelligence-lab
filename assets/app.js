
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
