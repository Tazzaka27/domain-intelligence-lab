const RESTRICTED_LABELS = new Set([
  "nazi", "nazis", "hitler", "heilhitler", "kkk",
  "whitepower", "whitesupremacy", "whitesupremacist", "aryanbrotherhood"
]);

export function isPubliclyDisplayableMarketName(value) {
  if (typeof value !== "string") return false;
  const name = value.trim().toLowerCase().replace(/\.$/, "");
  if (!name) return false;
  const labels = name.split(".");
  return !labels.some(label => RESTRICTED_LABELS.has(label.replace(/[^a-z0-9]/g, "")));
}
