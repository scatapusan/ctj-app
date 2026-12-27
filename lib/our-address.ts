/**
 * Where a link leads that somebody passes on: the real site. Vercel also gives
 * every version an address of its own, often behind a sign-in, and that's what
 * "Visit" opens there. In the demo it's the address they're using.
 */
export const ourAddress = () => (process.env.PRODUCTION_HOST ? `https://${process.env.PRODUCTION_HOST}` : window.location.origin)
