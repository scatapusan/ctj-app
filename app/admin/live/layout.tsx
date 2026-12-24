import type { Metadata } from "next"
import { ConsoleProvider } from "@/components/admin/console"
import { requireAdminPage } from "@/lib/admin-auth"

export const metadata: Metadata = {
  title: "Big screen · CTJ leaders",
  robots: { index: false, follow: false },
}

/** Outside the console's own layout: a projector has no use for a menu. */
export default async function LiveLayout({ children }: { children: React.ReactNode }) {
  const { memberId, email, role } = await requireAdminPage()
  return <ConsoleProvider leader={{ memberId, email, role }}>{children}</ConsoleProvider>
}
