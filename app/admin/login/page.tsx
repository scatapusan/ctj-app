import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { nextPath } from "@/components/admin/login/next-path"
import { SignInForm } from "@/components/admin/login/sign-in-form"
import { PublicShell } from "@/components/public/shell"
import { readSession } from "@/lib/admin-session"
import { confirmLeader } from "@/lib/leader-check"

export const metadata: Metadata = {
  title: "Leader sign-in",
  robots: { index: false, follow: false },
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const next = nextPath(params.next)

  // Only a sign-in the database agrees with. One that has ended would be sent
  // straight back here by the console, round and round.
  const session = await readSession()
  if (session && (await confirmLeader(session)).status === "ok") redirect(next)

  return (
    <PublicShell action={null}>
      <h1 className="title-xl mb-6 mt-2">Leader sign-in</h1>
      {params.error === "ended" && (
        <p className="mb-5 rounded-lg bg-secondary px-3.5 py-3 text-[15px] font-bold">
          Your sign-in ended. Sign in again to carry on.
        </p>
      )}
      <SignInForm next={next} />
      <div className="mt-7 space-y-3 text-[15px] text-muted-foreground">
        <p>
          <span className="font-bold text-foreground">Forgot your PIN, or never had one?</span> Ask an admin to set it for you.
        </p>
        <p>You stay signed in on this phone for 100 days. If you share it with someone, sign out when you&apos;re done.</p>
      </div>
    </PublicShell>
  )
}
