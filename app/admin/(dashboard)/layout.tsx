import type { Metadata } from "next"
import { ConsoleProvider } from "@/components/admin/console"
import { ConsoleShell } from "@/components/admin/shell"
import { requireAdminPage } from "@/lib/admin-auth"
import { proofOf } from "@/lib/sign-in-code"

export const metadata: Metadata = {
  title: { default: "Leaders", template: "%s · CTJ leaders" },
  robots: { index: false, follow: false },
}

/**
 * Every console page. The guard runs in the Node.js runtime (a server
 * component), and each API route checks again for itself.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminPage()
  const { memberId, email, role } = session
  return (
    <ConsoleProvider leader={{ memberId, email, role }} proof={proofOf(session)}>
      <ConsoleShell>{children}</ConsoleShell>
    </ConsoleProvider>
  )
}
