import type { Metadata } from "next"
import { ConsoleProvider } from "@/components/admin/console"
import { ConsoleShell } from "@/components/admin/shell"
import { requireAdminPage } from "@/lib/admin-auth"

export const metadata: Metadata = {
  title: { default: "Leaders", template: "%s · CTJ leaders" },
  robots: { index: false, follow: false },
}

/**
 * Every console page. The guard runs in the Node.js runtime (a server
 * component), and each API route checks again for itself.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { memberId, email, role } = await requireAdminPage()
  return (
    <ConsoleProvider leader={{ memberId, email, role }}>
      <ConsoleShell>{children}</ConsoleShell>
    </ConsoleProvider>
  )
}
