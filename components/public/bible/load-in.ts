import { versionById, type VersionId } from "@/lib/bible/versions"
import { isBack } from "@/lib/signal"
import { toast } from "@/lib/toast"

/** The address is that Bible's already, and there was no signal, so the page shows another one. To the router there's nowhere to go. */
export async function loadIn(id: VersionId): Promise<void> {
  if (await isBack()) return window.location.reload()
  toast.info("No signal", { description: `The ${versionById(id).short} opens when it's back.` })
}
