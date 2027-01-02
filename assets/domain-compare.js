(() => {
  const form = document.querySelector("#domain-compare-form");
  const status = document.querySelector("#compare-status");
  const results = document.querySelector("#compare-results");
  const submit = document.querySelector("#compare-submit");
  if (!form || !status || !results || !submit) return;
  let requestId = 0;

  function normalizeDomain(value) {
    let raw = String(value || "").trim().toLowerCase();
    if (!raw) return "";
    try {
      if (/^https?:\/\//i.test(raw)) raw = new URL(raw).hostname;
    } catch { return ""; }
    raw = raw.replace(/\.$/, "");
    if (raw.length > 253 || raw.includes("/") || raw.includes("@") || raw.includes(":")) return "";
    const labels = raw.split(".");
    if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return "";
    return raw;
  }

  async function getJson(path) {
    try {
      const response = await fetch(path, { headers: { Accept: "application/json" }, cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Source unavailable");
      return { data: payload, error: null };
    } catch (error) {
      return { data: null, error: error?.message || "Source unavailable" };
    }
  }

  async function loadDomain(domain, id) {
    const encoded = encodeURIComponent(domain);
    const requests = await Promise.all([
      getJson("/api/tld-registry?mode=rdap&domain=" + encoded),
      getJson("/api/dns-lookup?domain=" + encoded + "&types=A,AAAA,CNAME,MX,NS,TXT,DS"),
      getJson("/api/domain-https?domain=" + encoded),
      getJson("/api/domain-https?mode=tls&domain=" + encoded)
    ]);
    if (id !== requestId) return null;
    return {
      domain,
      rdap: requests[0].data,
      rdapError: requests[0].error,
      dns: requests[1].data,
      dnsError: requests[1].error,
      https: requests[2].data,
      httpsError: requests[2].error,
      tls: requests[3].data,
      tlsError: requests[3].error
    };
  }

  function formatDate(value) {
    if (!value) return "Not reported";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unrecognized date" : date.toISOString().slice(0, 10);
  }

  function formatTimestamp(value) {
    if (!value) return "unavailable";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "timestamp unavailable" : date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }

  function registrationEvents(rdap) {
    const events = rdap?.record?.events || [];
    const registration = events.find(item => /registration/.test(item.action || ""));
    const expiration = events.find(item => /expiration/.test(item.action || ""));
    return "Registered: " + formatDate(registration?.date) + " · Expires: " + formatDate(expiration?.date);
  }

  function dnsSummary(dns) {
    const records = dns?.records || [];
    const answered = records.filter(record => record.answers?.length).map(record => record.type);
    const inconclusive = records.filter(record => record.resolution?.state === "inconclusive" || ["servfail", "refused"].includes(record.resolution?.state)).map(record => record.type);
    if (!records.length) return "Unavailable";
    return (answered.length ? "Answers: " + answered.join(", ") : "No answers returned") +
      (inconclusive.length ? " · Inconclusive: " + inconclusive.join(", ") : "");
  }

  function nameservers(rdap, dns) {
    const registry = rdap?.record?.nameservers || [];
    const dnsNs = (dns?.records || []).find(record => record.type === "NS")?.answers?.map(item => item.data) || [];
    const unique = values => [...new Set(values.map(value => String(value).toLowerCase().replace(/\.$/, "")))];
    const r = unique(registry), d = unique(dnsNs);
    if (r.length && d.length) {
      const same = r.length === d.length && r.every(value => d.includes(value));
      return (same ? "DNS and RDAP agree: " : "DNS and RDAP differ. RDAP: ") + r.join(", ") + (same ? "" : " · DNS: " + d.join(", "));
    }
    if (r.length) return "RDAP: " + r.join(", ") + " · DNS NS unavailable";
    if (d.length) return "DNS: " + d.join(", ") + " · RDAP nameservers unavailable";
    return "Not reported";
  }

  function tlsSummary(tls) {
    if (!tls?.tlsAvailable) return tls?.note || "TLS certificate unavailable";
    const cert = tls.certificate || {};
    return (cert.status || "Trust unknown") + " · hostname " + (cert.hostnameMatched ? "matches" : "mismatch") +
      " · chain " + (cert.chainTrusted ? "trusted" : "untrusted") + " · validity " + (cert.validity || "unknown") +
      " · expires " + formatDate(cert.validTo);
  }

  function rowsFor(data) {
    const rdap = data.rdap;
    const https = data.https;
    const ds = (data.dns?.records || []).find(record => record.type === "DS");
    return [
      ["RDAP registration", rdap ? (rdap.found ? "Record returned" : "No matching object") : data.rdapError || "Unavailable"],
      ["Registrar", rdap?.record?.registrar?.map(item => item.name).filter(Boolean).join(", ") || "Not reported"],
      ["Registration / expiry", registrationEvents(rdap)],
      ["DNS answers", dnsSummary(data.dns)],
      ["Nameservers", nameservers(rdap, data.dns)],
      ["DNSSEC DS", ds ? (ds.answers?.length ? ds.answers.length + " DS record(s) returned" : ds.resolution?.state === "inconclusive" ? "Inconclusive" : "No DS answer returned") : "Not reported"],
      ["HTTPS", https ? (https.httpsReachable ? "Reachable · HTTP " + (https.httpStatus ?? "status unavailable") : "Not confirmed · " + (https.note || https.errorType || "No response")) : data.httpsError || "Unavailable"],
      ["TLS certificate", tlsSummary(data.tls)]
    ];
  }

  function renderColumn(target, data) {
    target.replaceChildren();
    const heading = document.createElement("h2");
    heading.textContent = data.domain;
    target.append(heading);
    const meta = document.createElement("p");
    meta.className = "compare-meta";
    meta.textContent = "RDAP " + formatTimestamp(data.rdap?.checkedAt) + " · DNS " + formatTimestamp(data.dns?.checkedAt) + " · HTTPS " + formatTimestamp(data.https?.checkedAt) + " · TLS " + formatTimestamp(data.tls?.checkedAt);
    target.append(meta);
    const list = document.createElement("dl");
    for (const [label, value] of rowsFor(data)) {
      const row = document.createElement("div");
      row.className = "compare-row";
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value || "Not reported";
      if (/Unavailable|Not reported|not confirmed/i.test(dd.textContent)) dd.classList.add("is-unavailable");
      row.append(dt, dd);
      list.append(row);
    }
    target.append(list);
    const link = document.createElement("a");
    link.className = "compare-full-report";
    link.href = "/domain-report.html?domain=" + encodeURIComponent(data.domain);
    link.textContent = "Open full Domain Report →";
    target.append(link);
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const domainA = normalizeDomain(document.querySelector("#compare-domain-a").value);
    const domainB = normalizeDomain(document.querySelector("#compare-domain-b").value);
    const id = ++requestId;
    if (!domainA || !domainB) {
      status.textContent = "Enter two valid domain names (for example, example.com and example.org).";
      status.classList.add("is-error");
      results.hidden = true;
      return;
    }
    if (domainA === domainB) {
      status.textContent = "Enter two different domains to compare.";
      status.classList.add("is-error");
      results.hidden = true;
      return;
    }
    status.classList.remove("is-error");
    status.textContent = "Checking RDAP, DNS, HTTPS and TLS independently for both domains…";
    submit.disabled = true;
    submit.textContent = "Comparing…";
    results.hidden = true;
    try {
      const [a, b] = await Promise.all([loadDomain(domainA, id), loadDomain(domainB, id)]);
      if (id !== requestId || !a || !b) return;
      renderColumn(document.querySelector("#compare-result-a"), a);
      renderColumn(document.querySelector("#compare-result-b"), b);
      results.hidden = false;
      status.textContent = "Comparison ready. Source failures and missing data are shown separately; no security score is inferred.";
    } catch {
      if (id === requestId) {
        status.textContent = "The comparison could not be completed. Try again later.";
        status.classList.add("is-error");
      }
    } finally {
      if (id === requestId) {
        submit.disabled = false;
        submit.textContent = "Compare domains";
      }
    }
  });
})();