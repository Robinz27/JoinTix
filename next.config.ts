import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/**
 * On every response. No other site may show ours in a frame (a hidden หลังบ้าน button under a fake one), the browser
 * never guesses a file type, links out don't carry our URLs (a /pay/<token> or ?token= reset link), and only the
 * device features the site really uses are on: the camera (door, top-up desk, till), location (the map pin's
 * "use my location") and keeping the screen awake (kiosk)
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  // The parts of a CSP that need no per-request nonce: no plugins, no <base> pointing elsewhere, forms (and server
  // actions) only post back here. script-src would need a nonce on every page, which makes every page dynamic and
  // gives up the prerendering and caching this project relies on (cacheComponents)
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), screen-wake-lock=(self), fullscreen=(self), microphone=(), payment=(), usb=()" },
  // Browsers ignore it over plain http (localhost), so it only ever applies to the https site
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

const nextConfig: NextConfig = {
  /* config options here */
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Cloudflare quick tunnel (cloudflared tunnel --url http://localhost:3000) for showing the dev server to others
  allowedDevOrigins: ["*.trycloudflare.com"],
  experimental: {
    serverActions: {
      // plus the hosts in TRUSTED_ORIGINS (.env.local, see src/lib/auth.ts), e.g. a named tunnel's domain. The quick
      // tunnel only for `npm run dev`, like lib/auth.ts: on a real deployment anyone can get a trycloudflare.com address
      allowedOrigins: [
        ...(dev ? ["*.trycloudflare.com"] : []),
        ...(process.env.TRUSTED_ORIGINS ?? "").split(",").map((o) => o.trim().replace(/^https?:\/\//, "")).filter(Boolean),
      ],
      // A poster comes up with the event form (lib/uploads.ts takes up to 10 MB; the browser shrinks it first)
      bodySizeLimit: "11mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
