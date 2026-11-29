// The visitor's network address, for limits (lib/rate-limit.ts) and the audit log (lib/audit.ts). Server only.

/**
 * The visitor's address as the proxy in front of the site reports it, or null. Only the header named by
 * CLIENT_IP_HEADER in .env.local counts (cf-connecting-ip behind the Cloudflare tunnel, x-real-ip behind nginx…):
 * any header can be typed by the visitor, and only the one the proxy itself sets (overwriting what came in) can be
 * believed. Not set, or not in this request: null, and limits by address are skipped (limits by account still apply).
 * A shared "unknown" key instead would let one person lock everybody out
 */
export function clientIp(h: Headers): string | null {
  const header = process.env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (!header) return null;
  const value = h.get(header)?.split(",")[0]?.trim();
  return value ? value.slice(0, 64) : null;
}

/**
 * The best guess at the address, for the audit log to show: the trusted header when there is one, otherwise whatever
 * the request says (which the visitor may have made up, so never use this to allow or limit anything)
 */
export function reportedIp(h: Headers): string | null {
  const ip = clientIp(h) ?? (h.get("cf-connecting-ip") || h.get("x-forwarded-for")?.split(",")[0] || h.get("x-real-ip"))?.trim();
  return ip ? ip.slice(0, 64) : null;
}
