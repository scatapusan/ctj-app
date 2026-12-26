import type { Metadata } from "next"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { nextPath } from "@/components/admin/login/next-path"
import { SignIn } from "@/components/admin/login/sign-in"
import { PublicShell } from "@/components/public/shell"
import { readSession } from "@/lib/admin-session"
import { readSent, SENT_COOKIE } from "@/lib/code-sent"
import { confirmLeader } from "@/lib/leader-check"
import { canSendMail } from "@/lib/mail"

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
      <SignIn
        next={next}
        ended={params.error === "ended"}
        codes={canSendMail()}
        waiting={readSent((await cookies()).get(SENT_COOKIE)?.value)}
      />
    </PublicShell>
  )
}
