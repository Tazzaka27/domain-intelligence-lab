(() => {
  const form = document.querySelector("#domain-report-form");
  if (!form) return;
  const $ = id => document.getElementById(id);
  let latestPassport = null;
  let lastDomain = "";
  let generating = false;
  let activeController = null;
  const hostnamePattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char]));
  const setText = (id, value) => { $(id).textContent = value ?? "—"; };
  const endpoint = (path, params) => path + "?" + new URLSearchParams(params).toString();
  async function getJson(path, params, signal) {
    const response = await fetch(endpoint(path, params), { headers: { Accept: "application/json" }, signal });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) throw new Error(data?.error || "Source temporarily unavailable.");
    return data;
  }
  function dnsEvidenceStatus(records) {
    if (!Array.isArray(records) || records.length === 0) return null;
    const conclusiveStates = new Set(["answer", "nodata", "nxdomain"]);
    const inconclusive = records.filter(record => !conclusiveStates.has(record?.resolution?.state)).length;
    if (inconclusive === 0) return "observed";
    if (inconclusive === records.length) return "inconclusive";
    return "partial";
  }
  function statusLine(source, state, checkedAt, error) {
    return { source, state, checkedAt: checkedAt || null, ...(error ? { error } : {}) };
  }
  function renderDns(dns) {
    $("dns-records").innerHTML = (dns.records || []).map(record => {
      const answers = (record.answers || []).map(a => safe(a.data)).join("<br>");
      const status = record.status === 0 ? (answers || "No answer returned (NOERROR)") : record.status === 3 ? "Name does not exist (NXDOMAIN)" : Number.isInteger(record.status) ? "Resolver error / inconclusive (status " + record.status + ")" : "Resolver status unavailable";
      return '<p><strong>' + safe(record.type) + '</strong><br>' + (answers || '<span class="report-muted">' + safe(status) + '</span>') + '</p>';
    }).join("") || "<p>No DNS record data returned.</p>";
  }
  function renderMail(dns, dmarc) {
    const record = type => (dns?.records || []).find(r => r.type === type);
    const txtRecord = record("TXT");
    const mxRecord = record("MX");
    const dmarcRecord = (dmarc?.records || []).find(r => r.type === "TXT");
    const state = item => !item ? "Unavailable" : item.status === 0 ? "Resolver returned NOERROR" : item.status === 3 ? "Resolver returned NXDOMAIN" : "Resolver error / inconclusive";
    const txt = txtRecord?.answers || [];
    const mx = mxRecord?.answers || [];
    const spf = txt.some(a => /^v=spf1\b/i.test(a.data || ""));
    const dmarcAnswers = dmarcRecord?.answers || [];
    const dmarcPresent = dmarcAnswers.some(a => /^v=DMARC1\b/i.test(a.data || ""));
    const presence = (item, found, yes, no) => !item ? "Unavailable" : item.status !== 0 ? "Inconclusive (" + state(item) + ")" : found ? yes : no;
    $("mail-posture").innerHTML =
      '<p><strong>MX records:</strong> ' + (mxRecord?.status === 0 ? (mx.length ? mx.length + " answer(s) observed" : "No MX answer returned") : presence(mxRecord, false, "", "No MX answer returned")) + '</p>' +
      '<p><strong>SPF:</strong> ' + presence(txtRecord, spf, "SPF TXT policy observed", "No SPF TXT policy found in returned TXT answers") + '</p>' +
      '<p><strong>DMARC:</strong> ' + presence(dmarcRecord, dmarcPresent, "DMARC TXT record observed", "No DMARC TXT policy found in returned answers") + '</p>' +
      '<p class="report-muted">DNS presence only. Unavailable or resolver-error responses are inconclusive, not proof of absence. This does not validate policy correctness, alignment, delivery, or DKIM selectors.</p>';
  }
  function renderDnssec(dns) {
    const ds = (dns?.records || []).find(r => r.type === "DS");
    const authenticated = Boolean(ds?.authenticatedData);
    const hasDs = Boolean(ds?.answers?.some(a => a.type === 43));
    const dnsStatus = Number.isInteger(ds?.status) ? ds.status : null;
    const statusLabel = dnsStatus === 0 ? "NOERROR" : dnsStatus === 3 ? "NXDOMAIN" : dnsStatus === null ? "not returned" : "resolver status " + dnsStatus;
    $("dnssec-posture").innerHTML = '<p><strong>DS answer:</strong> ' + (!ds ? "Unavailable" : hasDs ? "Observed" : dnsStatus === 0 ? "No DS answer returned (NOERROR)" : dnsStatus === 3 ? "No DS answer returned (NXDOMAIN)" : "Inconclusive") + '</p><p><strong>DNS response:</strong> ' + safe(statusLabel) + '</p><p><strong>Resolver AD flag:</strong> ' + (!ds ? "Unavailable" : authenticated ? "true" : "false") + '</p><p class="report-muted">A missing DS answer is not, by itself, a security incident. Resolver metadata does not independently validate the complete DNSSEC chain.</p>';
  }
  function buildPassport(domain, results) {
    const generatedAt = new Date().toISOString();
    const { dns, dmarc, https, tls, doma, tld, ecosystem } = results;
    return {
      schema: "https://www.domainscopelab.xyz/schemas/domain-passport-v1.schema.json",
      schemaVersion: "1.0.0",
      subject: { domain, normalizedDomain: domain },
      generatedAt,
      project: { name: "DomainScope", website: "https://www.domainscopelab.xyz", contact: "algamerz172@gmail.com" },
      ecosystems: {
        domaMainnet: { status: doma ? "queried" : "unavailable", source: doma?.source || "Doma Mainnet Subgraph", checkedAt: doma?.checkedAt || null, matchingRecords: doma?.items || [] },
        ethereum: ecosystem ? { status: ecosystem.ethereum?.status || "unavailable", chainId: 1, source: ecosystem.source, asOf: ecosystem.ethereum?.asOf || null, exact: ecosystem.exact?.data?.namespace === "ens" ? ecosystem.exact.data : null, relatedNames: ecosystem.ethereum?.items || [] } : { status: "unavailable" },
        base: ecosystem ? { status: ecosystem.base?.status || "unavailable", chainId: 8453, source: ecosystem.source, asOf: ecosystem.base?.asOf || null, exact: ecosystem.exact?.data?.namespace === "basenames" ? ecosystem.exact.data : null, relatedNames: ecosystem.base?.items || [] } : { status: "unavailable" }
      },
      observations: {
        dns: dns ? { status: dnsEvidenceStatus(dns.records) || "observed", source: dns.source, checkedAt: dns.checkedAt, records: dns.records, methodology: dns.methodology } : { status: "unavailable", error: results.errors.dns || null },
        emailAuthentication: dmarc ? { status: dnsEvidenceStatus([...(dns?.records || []).filter(r => r.type === "MX" || r.type === "TXT"), ...(dmarc.records || [])]) || "observed", checkedAt: dmarc.checkedAt, mxAnswers: (dns?.records || []).find(r => r.type === "MX")?.answers || [], spfAnswers: (dns?.records || []).find(r => r.type === "TXT")?.answers?.filter(a => /^v=spf1\b/i.test(a.data || "")) || [], dmarcDnsStatus: (dmarc.records || []).find(r => r.type === "TXT")?.status ?? null, dmarcAnswers: (dmarc.records || []).find(r => r.type === "TXT")?.answers || [], note: "Presence check only. The DNS status and answer set distinguish a returned record, an empty answer, and resolver errors; this does not validate DMARC policy or DKIM selectors." } : { status: "partial", error: results.errors.dmarc || null },
        https: https ? { status: "observed", checkedAt: https.checkedAt, reachable: https.httpsReachable, httpStatus: https.httpStatus, note: https.note } : { status: "unavailable", error: results.errors.https || null },
        tls: tls?.tlsAvailable ? { status: "observed", source: "DomainScope pinned TLS certificate inspector", checkedAt: tls.checkedAt, address: tls.address, protocol: tls.protocol, cipher: tls.cipher, certificate: tls.certificate, note: tls.note } : { status: "unavailable", checkedAt: tls?.checkedAt || null, error: tls?.note || results.errors.tls || "TLS certificate unavailable" },
        tld: tld ? { status: "observed", source: tld.sourceUrl, sourceGeneratedAt: tld.sourceGeneratedAt, retrievedAt: tld.retrievedAt, record: tld.record || null } : { status: "unavailable", error: results.errors.tld || null }
      },
      relationships: { domaNameSearch: doma?.items || [], crossEcosystemNameMatches: { ethereum: ecosystem?.ethereum?.items || [], base: ecosystem?.base?.items || [], exact: ecosystem?.exact?.data || null }, sharedClaimantGroups: Object.values((doma?.items || []).reduce((groups, item) => { const claimant = String(item.claimedBy || "").trim(); if (claimant) (groups[claimant] ||= []).push(item.name); return groups; }, {})).filter(names => names.length > 1), note: "A shared claimedBy field is an indexed association, not proof of legal ownership or beneficial control." },
      provenance: Object.entries(results.sources).map(([key, value]) => ({ key, ...value })),
      limitations: [
        "Public, read-only observations only; no domain ownership verification.",
        "Doma results reflect indexed upstream records and may not represent complete raw-chain history.",
        "Ethereum ENS and Base Basenames are indexed third-party data; arbitrary custom resolvers and offchain CCIP-Read names may not be represented.",
        "DNS, HTTPS and TLS checks are point-in-time observations, not security certifications or full vulnerability audits.",
        "Missing or unavailable evidence is not proof of absence."
      ]
    };
  }
  async function generate(domain) {
    if (generating || !form.isConnected) return;
    generating = true;
    activeController = new AbortController();
    const signal = activeController.signal;
    $("report-refresh").disabled = true;
    $("report-status").textContent = "Collecting DNS, HTTPS, Doma and IANA evidence for " + domain + "…";
    $("report-results").classList.add("report-hidden");
    $("report-submit").disabled = true;
    const labels = ["dns","dmarc","https","tls","doma","tld","ecosystem"];
    const settled = await Promise.allSettled([
      getJson("/api/dns-lookup", { domain, types: "A,AAAA,CNAME,MX,TXT,NS,DS" }, signal),
      getJson("/api/dns-lookup", { domain: "_dmarc." + domain, types: "TXT" }, signal),
      getJson("/api/domain-https", { domain }, signal),
      getJson("/api/tls-inspect", { domain }, signal),
      getJson("/api/doma-names", { name: domain, take: "10", skip: "0" }, signal),
      getJson("/api/tld-registry", {}, signal),
      getJson("/api/domain-ecosystem", { name: domain }, signal)
    ]);
    if (signal.aborted || !form.isConnected) return;
    const results = { errors: {}, sources: {} };
    settled.forEach((item, index) => {
      const key = labels[index];
      if (item.status === "fulfilled") results[key] = item.value;
      else results.errors[key] = item.reason?.message || "Source unavailable";
    });
    const tldName = domain.split(".").pop().toLowerCase();
    if (results.tld) {
      results.tld.record = (results.tld.domains || []).find(item => String(item.name).toLowerCase() === tldName) || null;
      if (!results.tld.record) results.errors.tld = "TLD was not found in the returned IANA registry dataset.";
    }
    for (const key of labels) {
      const data = results[key];
      results.sources[key] = statusLine(
        key === "dns" || key === "dmarc" ? "Google Public DNS-over-HTTPS" : key === "https" ? "DomainScope guarded HTTPS checker" : key === "tls" ? "DomainScope pinned TLS certificate inspector" : key === "doma" ? "Doma Mainnet Subgraph" : key === "ecosystem" ? "Goldsky ENS Indexer API" : "IANA Root Zone Database",
        data && (key !== "tls" || data.tlsAvailable) ? (key === "dns" || key === "dmarc" ? dnsEvidenceStatus(data.records) || "success" : "success") : "unavailable",
        data?.checkedAt || data?.retrievedAt || null,
        results.errors[key] || null
      );
    }
    latestPassport = buildPassport(domain, results);
    lastDomain = domain;
    setText("result-domain", domain);
    setText("result-generated", "Generated " + new Date(latestPassport.generatedAt).toLocaleString());
    const successful = labels.filter(key => results[key] && (key !== "tls" || results.tls.tlsAvailable)).length;
    const attention = (results.https?.httpStatus >= 300 && results.https?.httpStatus < 400 ? 1 : 0) + (results.tls?.tlsAvailable && results.tls?.certificate?.status !== "trusted" ? 1 : 0);
    setText("result-summary", successful + " of " + labels.length + " sources returned data · " + attention + " item(s) need review. A response does not mean a domain is secure or healthy.");
    setText("https-value", results.https ? (results.https.httpStatus >= 300 && results.https.httpStatus < 400 ? "Redirect detected" : results.https.httpsReachable ? "Reachable" : "Not confirmed") : "Unavailable");
    setText("https-detail", results.https ? "HTTP status " + (results.https.httpStatus ?? "not returned") + ". " + (results.https.note || "") : results.errors.https);
    const tlsCert = results.tls?.certificate;
    setText("tls-value", results.tls?.tlsAvailable ? (tlsCert?.status === "trusted" ? "Trusted" : "Untrusted") : "Unavailable");
    setText("tls-detail", results.tls?.tlsAvailable ? [tlsCert?.hostnameMatched ? "Hostname matches" : "Hostname mismatch", tlsCert?.chainTrusted ? "Trusted chain" : "Untrusted chain", tlsCert?.validity || "Validity unknown", Number.isFinite(tlsCert?.daysUntilExpiry) ? tlsCert.daysUntilExpiry + " days until expiry" : "", "Protocol " + (results.tls.protocol || "n/a")].filter(Boolean).join(" · ") : results.tls?.note || results.errors.tls || "No TLS certificate observation returned.");
    setText("doma-value", results.doma ? ((results.doma.items?.length || 0) ? String(results.doma.items.length) + " returned" : "No indexed results") : "Unavailable");
    setText("doma-detail", results.doma ? (results.doma.exactMatchInPage ? "Exact name appears in this returned page. " : "No exact name in this returned page. ") + "The indexed search returned " + (results.doma.items?.length || 0) + " record(s) on this page" + (Number.isFinite(results.doma.totalCount) ? " of " + results.doma.totalCount + " total indexed records." : ".") + " Similar-name results are not exact matches." : results.errors.doma);
    setText("tld-value", results.tld?.record ? "." + results.tld.record.name : "Unavailable");
    setText("tld-detail", results.tld?.record ? [results.tld.record.type, results.tld.record.status, results.tld.record.manager].filter(Boolean).join(" · ") : results.errors.tld || "No registry match.");
    if (results.dns) renderDns(results.dns); else $("dns-records").textContent = results.errors.dns;
    renderMail(results.dns, results.dmarc);
    renderDnssec(results.dns);
    const related = results.doma?.items || [];
    const claimantGroups = Object.entries(related.reduce((groups, item) => {
      const claimant = String(item.claimedBy || "").trim();
      if (claimant) (groups[claimant] ||= []).push(item.name);
      return groups;
    }, {})).filter(([, names]) => names.length > 1);
    const nameList = related.length ? '<h3>Doma indexed search results</h3><p class="report-muted">Results are relevance-ranked. Exact name, same label, and partial text matches are different relationships. A missing exact match on this page does not prove no exact record exists elsewhere in the index.</p><p class="report-pill">' + (results.doma.exactMatchInPage ? "Exact match on returned page" : "No exact match on returned page") + '</p><ul class="report-list">' + related.map(item => '<li><strong>' + safe(item.name) + '</strong> <span class="report-pill">' + safe((item.matchType || "unclassified").replaceAll("_", " ")) + '</span>' + (item.quality === "review" ? ' <span class="report-pill">Needs format review</span>' : '') + '<br><span class="report-muted">' + safe(item.tokenizedAt ? "Tokenized " + item.tokenizedAt : "Indexed Doma record") + (item.qualityFlags?.length ? " · Flags: " + safe(item.qualityFlags.join(", ")) : "") + '</span></li>').join("") + '</ul>' : '<p>No indexed match was returned on this page. Source availability is reported separately.</p>';
    const relationList = claimantGroups.length ? '<h3>Shared Doma claimedBy field</h3>' + claimantGroups.map(([claimant, names]) => '<p><strong>' + safe(claimant) + '</strong><br>' + names.map(safe).join(", ") + '</p>').join("") : '<p class="report-muted">No repeated Doma claimedBy value was found in this result set.</p>';
    const crossItems = [
      ...(results.ecosystem?.ethereum?.items || []).map(item => ({ ...item, network: "Ethereum ENS" })),
      ...(results.ecosystem?.base?.items || []).map(item => ({ ...item, network: "Base Basenames" }))
    ];
    const exactItem = results.ecosystem?.exact?.data;
    if (exactItem && !crossItems.some(item => item.name === exactItem.name)) crossItems.unshift({ ...exactItem, network: exactItem.namespace === "ens" ? "Ethereum ENS" : "Base Basenames" });
    const crossList = crossItems.length ? '<h3>Ethereum and Base indexed matches</h3><p class="report-muted">Same-label matches are not the same domain or proof of common ownership. Format flags are review hints, not spam verdicts.</p><ul class="report-list">' + crossItems.slice(0,10).map(item => '<li><strong>' + safe(item.network) + ' · ' + safe(item.name) + '</strong> <span class="report-pill">' + safe((item.matchType || "unclassified").replaceAll("_", " ")) + '</span>' + (item.quality === "review" ? ' <span class="report-pill">Needs format review</span>' : '') + ' · ' + safe(item.status || "indexed") + (item.qualityFlags?.length ? '<br><span class="report-muted">Review flags: ' + safe(item.qualityFlags.join(", ")) + '</span>' : '') + (item.owner ? '<br><span class="report-muted">Owner field: ' + safe(item.owner) + '</span>' : '') + '</li>').join("") + '</ul>' : '<p class="report-muted">No related ENS or Basename records were returned.</p>';
    $("doma-related").innerHTML = nameList + relationList + crossList;
    setText("ecosystem-doma", results.doma ? "Queried · " + (results.doma.checkedAt || "timestamp unavailable") : "Unavailable");
    const ethExact = results.ecosystem?.exact?.data?.namespace === "ens" ? results.ecosystem.exact.data : null;
    const baseExact = results.ecosystem?.exact?.data?.namespace === "basenames" ? results.ecosystem.exact.data : null;
    setText("ecosystem-ethereum", results.ecosystem ? (ethExact ? "Exact: " + ethExact.name + " · " + ethExact.status : (results.ecosystem.ethereum?.items?.length || 0) + " indexed matches") + " · block " + (results.ecosystem.ethereum?.asOf?.["1"]?.block_number || "n/a") : "Unavailable");
    setText("ecosystem-base", results.ecosystem ? (baseExact ? "Exact: " + baseExact.name + " · " + baseExact.status : (results.ecosystem.base?.items?.length || 0) + " indexed matches") + " · block " + (results.ecosystem.base?.asOf?.["8453"]?.block_number || "n/a") : "Unavailable");
    $("report-evidence").innerHTML = Object.entries(results.sources).map(([key, source]) => '<li><strong>' + safe(key.toUpperCase()) + ':</strong> ' + safe(source.state) + ' · ' + safe(source.source) + ' · ' + safe(source.checkedAt || "timestamp unavailable") + (source.error ? ' — ' + safe(source.error) : "") + '</li>').join("");
    $("report-results").classList.remove("report-hidden");
    $("report-status").textContent = "Report generated. Source responses are available below; review flags and limitations before drawing conclusions.";
    generating = false;
    activeController = null;
    $("report-submit").disabled = false;
    $("report-refresh").disabled = false;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const rawDomain = $("report-domain").value.trim();
    let domain = rawDomain;
    try {
      const candidate = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(rawDomain) ? rawDomain : "https://" + rawDomain);
      if (!["http:", "https:"].includes(candidate.protocol) || candidate.username || candidate.password) throw new Error("Invalid URL");
      domain = candidate.hostname.toLowerCase().replace(/\.$/, "");
    } catch (_) { domain = ""; }
    if (!hostnamePattern.test(domain)) { $("report-status").textContent = "Enter a valid public hostname, for example example.com."; return; }
    try { await generate(domain); } catch {
      generating = false;
      activeController = null;
      $("report-submit").disabled = false;
      $("report-refresh").disabled = false;
      $("report-status").textContent = "The report could not be generated. Please retry in a moment.";
    }
  });
  $("report-refresh").addEventListener("click", () => { if (lastDomain) generate(lastDomain); });
  $("passport-download").addEventListener("click", () => {
    if (!latestPassport) return;
    const blob = new Blob([JSON.stringify(latestPassport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = lastDomain + "-domain-passport.json"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const cleanup = () => {
    if (form.isConnected) return;
    activeController?.abort();
    document.removeEventListener("domainscope:pagechange", cleanup);
  };
  document.addEventListener("domainscope:pagechange", cleanup);

  const initialDomain = new URLSearchParams(window.location.search).get("domain");
  if (initialDomain && hostnamePattern.test(initialDomain.trim())) {
    $("report-domain").value = initialDomain.trim().toLowerCase();
    generate(initialDomain.trim().toLowerCase()).catch(() => {
      generating = false;
      activeController = null;
      $("report-submit").disabled = false;
      $("report-refresh").disabled = false;
      $("report-status").textContent = "The report could not be generated. Please retry in a moment.";
    });
  }
  $("passport-copy").addEventListener("click", async () => {
    if (!latestPassport) return;
    try { await navigator.clipboard.writeText(JSON.stringify(latestPassport, null, 2)); $("passport-copy").textContent = "Copied"; }
    catch { $("report-status").textContent = "Clipboard permission is unavailable. Use Download Domain Passport JSON instead."; }
  });
})();