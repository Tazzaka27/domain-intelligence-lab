(() => {
  "use strict";
  const PARKING_PROVIDERS = [
    { suffix: "sedoparking.com", provider: "Sedo" },
    { suffix: "parkingcrew.net", provider: "ParkingCrew" },
    { suffix: "bodis.com", provider: "Bodis" },
    { suffix: "afternic.com", provider: "Afternic" },
    { suffix: "dan.com", provider: "Dan" },
    { suffix: "hugedomains.com", provider: "HugeDomains" },
    { suffix: "parklogic.com", provider: "ParkLogic" },
    { suffix: "above.com", provider: "Above.com" },
    { suffix: "parkingpage.name", provider: "ParkingPage" }
  ];

  function normalizeHost(value) {
    const host = String(value ?? "").trim().toLowerCase().replace(/\.$/, "");
    if (!host || host.length > 253 || host.includes("/") || host.includes("@")) return "";
    return host;
  }

  function uniqueHosts(values) {
    return [...new Set((Array.isArray(values) ? values : [])
      .map(normalizeHost)
      .filter(Boolean))].sort();
  }

  function compareNameservers(dnsNameservers, rdapNameservers) {
    const dns = uniqueHosts(dnsNameservers);
    const rdap = uniqueHosts(rdapNameservers);
    if (!dns.length || !rdap.length) {
      return { state: "unavailable", dns, rdap, dnsOnly: [], rdapOnly: [] };
    }
    const dnsSet = new Set(dns);
    const rdapSet = new Set(rdap);
    const dnsOnly = dns.filter(host => !rdapSet.has(host));
    const rdapOnly = rdap.filter(host => !dnsSet.has(host));
    return {
      state: dnsOnly.length || rdapOnly.length ? "mismatch" : "match",
      dns, rdap, dnsOnly, rdapOnly
    };
  }

  function detectParkingSignals(nameservers, cnameTargets) {
    const inputs = [
      ...(Array.isArray(nameservers) ? nameservers.map(host => ({ host, source: "NS" })) : []),
      ...(Array.isArray(cnameTargets) ? cnameTargets.map(host => ({ host, source: "CNAME" })) : [])
    ];
    const signals = [];
    const seen = new Set();
    for (const item of inputs) {
      const host = normalizeHost(item.host);
      if (!host) continue;
      const provider = PARKING_PROVIDERS.find(entry => host === entry.suffix || host.endsWith("." + entry.suffix));
      if (!provider) continue;
      const key = item.source + "|" + host;
      if (seen.has(key)) continue;
      seen.add(key);
      signals.push({ host, source: item.source, provider: provider.provider });
    }
    return signals;
  }

  window.DomainScopeParking = Object.freeze({ compareNameservers, detectParkingSignals });
})();