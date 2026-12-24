const HOME = "/admin"

/**
 * Where to go after signing in. Only ever a console page: a link that signs a
 * leader in and then lands them on someone else's site is how PINs get stolen.
 *
 * The address is worked out the way a browser would, dots and all, before it is
 * checked. Checking the raw text would let "/admin/../" through.
 */
export function nextPath(wanted: unknown): string {
  if (typeof wanted !== "string" || !wanted.startsWith(HOME) || wanted.includes("\\")) return HOME
  try {
    const { pathname, search } = new URL(wanted, "https://console.invalid")
    const inConsole = pathname === HOME || pathname.startsWith(`${HOME}/`)
    const isSignIn = pathname === `${HOME}/login` || pathname.startsWith(`${HOME}/login/`)
    return inConsole && !isSignIn ? pathname + search : HOME
  } catch {
    return HOME
  }
}
