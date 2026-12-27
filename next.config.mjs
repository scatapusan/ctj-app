const dev = process.env.NODE_ENV !== "production"

/**
 * What a page may load and who may frame it.
 *
 * Scripts allow 'unsafe-inline' because Next writes its own inline bootstrap;
 * everything else is shut. Images allow any https address because 18 profile
 * photos still point at the old Bubble app. The demo serves photos from
 * localhost over plain http.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https: http://127.0.0.1:*`,
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: http://localhost:*" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ")

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets two servers run from one checkout (the demo beside your own `next dev`).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // For lib/our-address.ts, on phones too. Vercel sets it when it builds.
  env: { PRODUCTION_HOST: process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "" },
  // A page's title, manifest and icons belong in its <head>. Next would rather send
  // them later, in the body, to everyone but a few bots. Phones don't look there, so
  // whoever came straight to /install, from the poster, found no app to install.
  htmlLimitedBots: /.*/,
  // Nothing here uses next/image. Off, so its endpoint isn't there to attack.
  images: { unoptimized: true },
  // What's read from disk while the app runs: the fonts for the pictures it draws,
  // and the leaders' guide. Without this they'd be left out of what gets deployed.
  outputFileTracingIncludes: {
    "/og": ["./app/fonts/*.ttf"],
    "/verse": ["./app/fonts/*.ttf"],
    "/install/launch": ["./app/fonts/*.ttf"],
    "/admin/guide": ["./docs/leaders-guide.md"],
    "/guide": ["./docs/leaders-guide.md"],
    "/admin/studies/ready/all": ["./docs/for-the-pastor.md"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // What's kept for when there's no signal. Every phone looks for a new one each time, so it can be switched off the same day.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        // Names, addresses, phone numbers: never in a shared or browser cache.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, private" }],
      },
    ]
  },
}

export default nextConfig
