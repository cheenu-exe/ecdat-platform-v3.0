/** Observed finding share, never a certification. Empty evidence has no score. */
export function readinessPercent(total: number, flagged: number): number | null {
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(flagged) ||
      total <= 0 || flagged < 0 || flagged > total) return null;
  return Math.round(100 * (total - flagged) / total);
}
