const RCODE_LABELS = {
  0: "NOERROR",
  1: "FORMERR",
  2: "SERVFAIL",
  3: "NXDOMAIN",
  4: "NOTIMP",
  5: "REFUSED"
};

export function interpretDnsResponse(status, answers) {
  const rcode = Number.isInteger(status) ? status : null;
  const answerList = Array.isArray(answers) ? answers : [];
  let state = "inconclusive";
  if (rcode === 0) state = answerList.length ? "answer" : "nodata";
  else if (rcode === 3) state = "nxdomain";
  else if (rcode === 2) state = "servfail";
  else if (rcode === 1) state = "formerr";
  else if (rcode === 4) state = "notimp";
  else if (rcode === 5) state = "refused";
  else if (rcode !== null) state = "other_rcode";

  const descriptions = {
    answer: "The resolver returned one or more records for this query.",
    nodata: "The queried name resolved with NOERROR, but no record of this type was returned. This does not mean the domain is unregistered.",
    nxdomain: "The resolver returned NXDOMAIN: the queried DNS name does not exist at check time.",
    servfail: "The resolver returned SERVFAIL. The result is inconclusive; do not infer that the name or record is absent.",
    formerr: "The resolver returned FORMERR. The query could not be processed; the result is inconclusive.",
    notimp: "The resolver does not implement this query operation; the result is inconclusive.",
    refused: "The resolver refused this query; the result is inconclusive.",
    other_rcode: "The resolver returned an unclassified DNS response code; the result is inconclusive.",
    inconclusive: "No valid DNS response code was available; the result is inconclusive."
  };

  return {
    state,
    rcode,
    rcodeName: rcode === null ? null : RCODE_LABELS[rcode] || "UNKNOWN",
    hasAnswers: answerList.length > 0,
    description: descriptions[state]
  };
}
