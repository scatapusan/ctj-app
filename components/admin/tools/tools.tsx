"use client"

import Link from "next/link"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { PageHeader } from "@/components/admin/shell"
import { EmailCodes } from "@/components/admin/tools/email-codes"
import { GoogleSheet } from "@/components/admin/tools/google-sheet"
import { LeaderLog } from "@/components/admin/tools/leader-log"
import { OldApp } from "@/components/admin/tools/old-app"
import { Button } from "@/components/ui/button"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import type { RepairsResponse } from "@/lib/api-types"

function Part({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="panel min-w-0 px-4 pb-5 pt-4 sm:px-5">
      <h2 id={id} className="title-lg mb-2.5">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function Tools() {
  const { isAdmin } = useConsole()
  return (
    <>
      <PageHeader title="Admin tools" />
      {isAdmin ? (
        <AdminTools />
      ) : (
        <div className="max-w-md">
          <p className="text-[1.0625rem]">
            These change everyone&apos;s records at once, so they&apos;re only for admins. If something here needs doing, ask one
            of them.
          </p>
          <Button asChild variant="outline" className="mt-5">
            <Link href="/admin">Back to Home</Link>
          </Button>
        </div>
      )}
    </>
  )
}

function AdminTools() {
  const { data, error, reload } = useLeaderData<RepairsResponse>("/api/admin/repairs")
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <Part id="old-app" title="From the old app">
          {data ? (
            <>
              {error && (
                <div className="mb-4">
                  <StaleNote message={error} onRetry={reload} />
                </div>
              )}
              <OldApp repairs={data} stale={error !== null} onChanged={reload} />
            </>
          ) : error ? (
            <LoadError message={error} onRetry={reload} />
          ) : (
            <div role="status" className="space-y-3">
              <span className="sr-only">Loading what&apos;s left from the old app</span>
              <Skeleton className="h-5 w-3/5" />
              <Skeleton className="h-16" />
              <Skeleton className="h-12 w-4/5 rounded-full" />
            </div>
          )}
        </Part>
        {data?.sheet && (
          <Part id="google-sheet" title="Google Sheet">
            <GoogleSheet />
          </Part>
        )}
        <Part id="email-codes" title="Codes by email">
          <EmailCodes />
        </Part>
      </div>
      <Part id="leader-log" title="What leaders did">
        <LeaderLog />
      </Part>
    </div>
  )
}
