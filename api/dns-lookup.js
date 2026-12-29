import { enforceRateLimit } from "../lib/guard.js";
import { isValidDnsQueryName } from "../lib/dns-name.js";
import { interpretDnsResponse } from "../lib/dns-response.js";

const TYPES = new Set(["A", "AAAA", "CNAME", "MX", "TXT", "NS", "DS"]);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 20, scope: "dns-lookup" })) return;

  const domain = typeof req.query.domain === "string"
    ? req.query.domain.trim().toLowerCase().replace(/\.$/, "")
    : "";
  if (!isValidDnsQueryName(domain)) {
    return res.status(400).json({ ok: false, error: "Enter a valid public DNS name, such as example.com or _dmarc.example.com." });
  }

  const wanted = typeof req.query.types === "string"
    ? req.query.types.split(",").map(value => value.trim().toUpperCase()).filter(Boolean)
    : [...TYPES];
  const types = [...new Set(wanted)];
  if (!types.length || types.length > TYPES.size || types.some(type => !TYPES.has(type))) {
    return res.status(400).json({ ok: false, error: "Supported record types: A, AAAA, CNAME, MX, TXT, NS, DS." });
  }

  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const records = await Promise.all(types.map(async type => {
      try {
      const url = new URL("https://dns.google/resolve");
      url.searchParams.set("name", domain);
      url.searchParams.set("type", type);
      if (type === "DS") url.searchParams.set("do", "1");

      const response = await fetch(url, {
        headers: { Accept: "application/dns-json" },
        signal: controller.signal
      });
      if (!response.ok) throw new Error("resolver");
      const data = await response.json();
      const answers = Array.isArray(data.Answer)
        ? data.Answer.map(answer => ({
            name: String(answer.name || ""),
            type: answer.type,
            ttl: answer.TTL,
            data: String(answer.data || "")
          }))
        : [];
      const resolution = interpretDnsResponse(
        Number.isInteger(data.Status) ? data.Status : null,
        answers
      );

      return {
        type,
        status: resolution.rcode,
        rcodeName: resolution.rcodeName,
        resolution,
        authenticatedData: data.AD === true,
        answers
      };
      } catch (error) {
        return {
          type,
          status: null,
          rcodeName: null,
          resolution: {
            state: "inconclusive",
            rcode: null,
            rcodeName: null,
            hasAnswers: false,
            reason: error?.name === "AbortError" ? "timeout" : "resolver_unavailable"
          },
          transportError: error?.name === "AbortError" ? "timeout" : "resolver_unavailable",
          authenticatedData: false,
          answers: []
        };
      }
    }));

    const states = records.reduce((counts, record) => {
      counts[record.resolution.state] = (counts[record.resolution.state] || 0) + 1;
      return counts;
    }, {});

    return res.status(200).json({
      ok: true,
      domain,
      source: "Google Public DNS-over-HTTPS",
      checkedAt,
      records,
      summary: {
        recordTypesChecked: records.length,
        recordTypesWithAnswers: records.filter(record => record.answers.length).length,
        answerCount: records.reduce((total, record) => total + record.answers.length, 0),
        resolutionStates: states,
        recordTypesInconclusive: records.filter(record => record.resolution.state === "inconclusive").map(record => record.type),
        recordTypesWithTransportErrors: records.filter(record => record.transportError).map(record => record.type),
        interpretation: "ok indicates the resolver request completed, not that the domain exists. Interpret each record's resolution.state and rcode."
      },
      methodology: "Point-in-time public DNS resolver observations. NOERROR with no answers is NODATA for the queried type; NXDOMAIN means the queried DNS name was not found; SERVFAIL and other resolver errors are inconclusive. DNS data does not establish legal ownership, registration status, or security."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === "AbortError"
        ? "DNS lookup timed out. Please try again."
        : "Public DNS lookup is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
}
