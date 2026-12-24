/**
 * Where this site lives, for links that have to be absolute: share previews and
 * the poster's QR when it's made on the server. Vercel sets the first two.
 */
export function siteUrl(): URL {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL
  return new URL(host ? `https://${host}` : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"))
}
