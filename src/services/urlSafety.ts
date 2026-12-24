/**
 * Shared URL safety check (security audit L1).
 *
 * Only http/https URLs may be stored as resource links or rendered as
 * anchors. Anything else (javascript:, data:, vbscript:, malformed)
 * is rejected — defense in depth so stored feed data can never become
 * a clickable script URL if CSP rules ever relax.
 */
export function isSafeHttpUrl(value: string): boolean {
  if (!value || typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
