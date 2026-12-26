import type { Metadata } from "next"
import { ConsoleProvider } from "@/components/admin/console"
import { requireAdminPage } from "@/lib/admin-auth"
import { proofOf } from "@/lib/sign-in-code"

export const metadata: Metadata = {
  title: "Big screen · CTJ leaders",
  robots: { index: false, follow: false },
}

/** Outside the console's own layout: a projector has no use for a menu. */
export default async function LiveLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage()
  const { memberId, email, role } = session
  return <ConsoleProvider leader={{ memberId, email, role }} proof={proofOf(session)}>{children}</ConsoleProvider>
}
