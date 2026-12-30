export function dnsEvidenceStatus(records) {
  if (!Array.isArray(records) || records.length === 0) return null;
  const conclusiveStates = new Set(["answer", "nodata", "nxdomain"]);
  const inconclusive = records.filter(record => !conclusiveStates.has(record?.resolution?.state)).length;
  if (inconclusive === 0) return "observed";
  if (inconclusive === records.length) return "inconclusive";
  return "partial";
}

export function combineDnsEvidenceStatus(groups) {
  return dnsEvidenceStatus(groups.flatMap(group => Array.isArray(group) ? group : []));
}
