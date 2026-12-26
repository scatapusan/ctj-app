import type { Metadata } from "next"
import { ConsoleProvider } from "@/components/admin/console"
import { requireAdminPage } from "@/lib/admin-auth"

export const metadata: Metadata = {
  title: "Praying together · CTJ leaders",
  robots: { index: false, follow: false },
}

/** Outside the console's own layout, like the big screen: there's nothing to press here but the next one. */
export default async function PrayLayout({ children }: { children: React.ReactNode }) {
  const { memberId, email, role } = await requireAdminPage()
  return <ConsoleProvider leader={{ memberId, email, role }}>{children}</ConsoleProvider>
}
