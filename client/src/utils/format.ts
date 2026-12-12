export function formatSalaryRange(
  currency?: string,
  min?: number | null,
  max?: number | null,
  isPredicted?: boolean
): string {
  if (min == null && max == null) return "Undisclosed";
  const cur = currency || "";
  const minStr = min != null ? min.toLocaleString() : "?";
  const maxStr = max != null ? max.toLocaleString() : "?";
  const suffix = isPredicted ? " (provider est.)" : "";
  return `${cur} ${minStr} – ${maxStr}${suffix}`.trim();
}
