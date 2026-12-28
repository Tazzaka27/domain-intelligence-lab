export function classifyNameMatch(candidate, query) {
  const name = String(candidate || "").trim().toLowerCase().replace(/\.$/, "");
  const target = String(query || "").trim().toLowerCase().replace(/\.$/, "");
  if (!name || !target) return "unrelated";
  if (name === target) return "exact";
  const nameLabel = name.split(".")[0];
  const targetLabel = target.split(".")[0];
  if (nameLabel === targetLabel) return "same_label";
  if (name.endsWith("." + target) || target.endsWith("." + name)) return "suffix_related";
  if (targetLabel.length >= 3 && name.includes(targetLabel)) return "contains";
  return "unrelated";
}

export function assessIndexedName(candidate) {
  const name = String(candidate || "").trim();
  const labels = name.split(".");
  const flags = [];
  if (/[\$!@#%^&*()=+\[\]{};:'",<>?\\|]/.test(name)) flags.push("special_characters");
  if (labels.length > 3) flags.push("deep_name");
  if (name.length > 64) flags.push("long_name");
  if (/(.)\1{4,}/i.test(name)) flags.push("repeated_character_run");
  return { quality: flags.length ? "review" : "no_obvious_flag", qualityFlags: flags };
}

export function rankIndexedNames(items, query) {
  const order = { exact: 0, same_label: 1, suffix_related: 2, contains: 3, unrelated: 4 };
  return (Array.isArray(items) ? items : [])
    .map(item => {
      const matchType = classifyNameMatch(item?.name, query);
      const quality = assessIndexedName(item?.name);
      return { ...item, matchType, ...quality };
    })
    .sort((a, b) => order[a.matchType] - order[b.matchType] ||
      String(a.name || "").localeCompare(String(b.name || "")));
}
