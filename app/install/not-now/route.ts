import { stopOffering } from "@/lib/install-offer"

/** POST /install/not-now: this phone has the app, or somebody on it said no. The front page leaves them alone for half a year. */
export async function POST() {
  await stopOffering()
  return new Response(null, { status: 204 })
}
