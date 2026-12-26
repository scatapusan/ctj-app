import type { Metadata } from "next"
import { headers } from "next/headers"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { InstallPage } from "@/components/public/install/install"
import { whichPhone } from "@/components/public/install/this-phone"
import { PublicShell } from "@/components/public/shell"
import { linkPreview } from "@/lib/link-preview"

export const metadata: Metadata = linkPreview("Put CTJ on your phone", "It opens like an app, with one tap. Free, and no app store.")

export default async function Page() {
  const [agent, origin] = await Promise.all([headers(), publicOrigin()])
  return (
    <PublicShell wide action={null} className="lg:pt-4">
      <InstallPage link={`${origin}/install`} guess={whichPhone(agent.get("user-agent") ?? "")} />
    </PublicShell>
  )
}
