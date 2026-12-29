import { enforceRateLimit } from "../lib/guard.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const PROFILE_BASE = "https://api.web3.bio/profile/basenames/";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: "wallet-basename" })) return;

  const addressValue = req.query?.address;
  if (typeof addressValue !== "string" || !ADDRESS.test(addressValue.trim())) {
    return res.status(400).json({ ok: false, error: "Enter a valid 0x EVM wallet address." });
  }
  const address = addressValue.trim().toLowerCase();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const response = await fetch(PROFILE_BASE + address, {
      headers: { Accept: "application/json" },
      signal: controller.signal
    });
    const profile = await response.json().catch(() => null);
    const identity = typeof profile?.identity === "string" ? profile.identity.trim() : "";
    const reportedAddress = typeof profile?.address === "string" ? profile.address.toLowerCase() : "";

    if (response.status === 404) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({
        ok: true,
        status: "not_found",
        address,
        basename: null,
        source: "web3.bio",
        verification: "provider_profile_only",
        scope: "primary_basename_only"
      });
    }
    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        status: "unavailable",
        error: "The Basenames profile source returned HTTP " + response.status + "."
      });
    }
    if (!profile || reportedAddress !== address || !identity.toLowerCase().endsWith(".base.eth")) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({
        ok: true,
        status: "not_found",
        address,
        basename: null,
        source: "web3.bio",
        verification: "provider_profile_only",
        scope: "primary_basename_only"
      });
    }

    res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({
      ok: true,
      status: "profile_indexed",
      address,
      basename: {
        name: identity,
        displayName: typeof profile.displayName === "string" ? profile.displayName : identity,
        avatar: typeof profile.avatar === "string" ? profile.avatar : null,
        createdAt: typeof profile.createdAt === "string" ? profile.createdAt : null
      },
      source: "web3.bio",
      verification: "provider_profile_only",
      scope: "primary_basename_only",
      methodology: "This is a provider-reported primary Basename profile associated with the queried address. It is not a complete list of Basenames and is not an onchain ownership proof."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: error?.name === "AbortError"
        ? "The Basenames profile source timed out."
        : "The Basenames profile source is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
}
