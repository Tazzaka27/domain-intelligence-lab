(() => {
  const root = document.querySelector("#pulse-networks");
  const statusLabel = document.querySelector("#pulse-status");
  const statusDot = document.querySelector("#pulse-dot");
  const checkedLabel = document.querySelector("#pulse-checked");
  const refreshButton = document.querySelector("#pulse-refresh");
  const methodology = document.querySelector("#pulse-methodology");
  if (!root || !refreshButton || window.__domainScopeNetworkPulse) return;
  window.__domainScopeNetworkPulse = true;

  const number = value => Number(value).toLocaleString("en-US");
  const age = seconds => {
    if (!Number.isFinite(seconds)) return "—";
    if (seconds < 60) return seconds + " sec";
    if (seconds < 3600) return Math.floor(seconds / 60) + " min " + (seconds % 60) + " sec";
    return Math.floor(seconds / 3600) + " hr " + Math.floor((seconds % 3600) / 60) + " min";
  };
  const metric = (label, value) => {
    const box = document.createElement("div");
    box.className = "pulse-metric";
    const title = document.createElement("span");
    title.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = value;
    box.append(title, strong);
    return box;
  };
  const renderNetwork = network => {
    const card = document.createElement("article");
    card.className = "pulse-card";
    const heading = document.createElement("h2");
    heading.textContent = network.name;
    const meta = document.createElement("p");
    meta.className = "pulse-meta";
    meta.textContent = "CHAIN ID " + network.chainId + " · " + (network.status === "online" ? "RPC ONLINE" : "DATA UNAVAILABLE");
    card.append(heading, meta);

    // The API only returns the fixed, server-side allowlisted public RPC endpoints.
    if (typeof network.source === "string") {
      try {
        const sourceUrl = new URL(network.source);
        if (sourceUrl.protocol === "https:" && (sourceUrl.hostname === "publicnode.com" || sourceUrl.hostname.endsWith(".publicnode.com"))) {
          const source = document.createElement("a");
          source.className = "pulse-meta pulse-source";
          source.href = sourceUrl.href;
          source.target = "_blank";
          source.rel = "noopener noreferrer";
          source.textContent = "RPC SOURCE ↗ " + sourceUrl.hostname;
          card.append(source);
        }
      } catch {
        // Ignore malformed provider metadata; never render an unvalidated URL.
      }
    }

    if (network.status !== "online") {
      const message = document.createElement("p");
      message.className = "pulse-meta";
      message.textContent = network.error || "This public RPC did not return a usable response.";
      card.append(message);
      return card;
    }
    const grid = document.createElement("div");
    grid.className = "pulse-metrics";
    grid.append(
      metric("LATEST BLOCK", number(network.blockNumber)),
      metric("BLOCK AGE", age(network.blockAgeSeconds)),
      metric("GAS PRICE", network.gasPriceGwei == null ? "—" : network.gasPriceGwei.toFixed(4) + " Gwei"),
      metric("RPC LATENCY", network.latencyMs + " ms")
    );
    card.append(grid);
    const timestamp = document.createElement("p");
    timestamp.className = "pulse-meta";
    timestamp.textContent = "Block timestamp: " + new Date(network.blockTimestamp).toLocaleString();
    card.append(timestamp);
    return card;
  };

  let loading = false;
  let activeController = null;
  async function load() {
    if (loading) return;
    loading = true;
    activeController = new AbortController();
    refreshButton.disabled = true;
    refreshButton.textContent = "Checking…";
    statusLabel.textContent = "Querying public RPC endpoints";
    statusDot.className = "pulse-dot";
    try {
      const response = await fetch("/api/domain-ecosystem?mode=network-pulse", {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: activeController.signal
      });
      const contentType = response.headers.get("content-type") || "";
      if (!/json/i.test(contentType)) throw new Error("Network Pulse is temporarily unavailable. Tap Refresh data to try again.");
      let payload;
      try { payload = await response.json(); }
      catch (_) { throw new Error("Network Pulse is temporarily unavailable. Tap Refresh data to try again."); }
      if (!response.ok || !payload.ok || !Array.isArray(payload.networks)) {
        throw new Error(payload.error || "Network pulse data is temporarily unavailable.");
      }
      root.replaceChildren(...payload.networks.map(renderNetwork));
      statusLabel.textContent = payload.status === "operational" ? "All networks responding" : payload.status === "degraded" ? "Partial network response" : "Network data unavailable";
      statusDot.className = "pulse-dot " + (payload.status === "operational" ? "online" : "");
      checkedLabel.textContent = "Checked " + new Date(payload.checkedAt).toLocaleTimeString();
      methodology.textContent = payload.methodology || methodology.textContent;
    } catch (error) {
      statusLabel.textContent = "Unable to refresh";
      root.replaceChildren();
      const message = document.createElement("p");
      message.className = "pulse-meta";
      message.textContent = error.message || "Network pulse is temporarily unavailable.";
      root.append(message);
    } finally {
      loading = false;
      activeController = null;
      refreshButton.disabled = false;
      refreshButton.textContent = "Refresh data ↻";
    }
  }
  refreshButton.addEventListener("click", load);
  load();
  let refreshTimer = window.setInterval(load, 30000);
  const cleanup = () => {
    if (root.isConnected) return;
    if (refreshTimer) window.clearInterval(refreshTimer);
    refreshTimer = null;
    activeController?.abort();
    window.__domainScopeNetworkPulse = false;
    document.removeEventListener("domainscope:pagechange", cleanup);
  };
  document.addEventListener("domainscope:pagechange", cleanup);
})();