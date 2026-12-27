"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { PinDeclined, useConsole, useLeaderData } from "@/components/admin/console"
import { AdminActions } from "@/components/admin/people/admin-actions"
import { Details } from "@/components/admin/people/details"
import { Discipleship } from "@/components/admin/people/discipleship"
import { saveRecord } from "@/components/admin/people/export-record"
import type { MemberPatch } from "@/components/admin/people/fields"
import { forgetPerson, readView, recallPeople } from "@/components/admin/people/list-memory"
import { MakeMember } from "@/components/admin/people/make-member"
import { Milestones } from "@/components/admin/people/milestones"
import { PersonHeader, type HeaderPerson } from "@/components/admin/people/person-header"
import { wayBack } from "@/components/admin/people/person-href"
import { ReachOut } from "@/components/admin/people/reach-out"
import { TheirYear } from "@/components/admin/people/their-year"
import { callName, Chevron } from "@/components/admin/person-line"
import { BackLink } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import type { PersonDetail } from "@/lib/api-types"
import { ageGroup, treatAsMinor } from "@/lib/insights"
import { ageOn } from "@/lib/manila"
import { toast } from "@/lib/toast"

const fromDetail = ({ member, group, age }: PersonDetail): HeaderPerson => ({
  memberId: member.id,
  firstName: member.first_name,
  lastName: member.last_name,
  nickname: member.nickname,
  photoUrl: member.photo_url,
  group,
  age,
  core: member.is_youth_ya_core,
  admin: member.is_admin,
  guest: member.is_guest,
})

/** Everything about one person, on one page. */
export function PersonPage({ id }: { id: string }) {
  const router = useRouter()
  const back = wayBack(useSearchParams().get("from"))
  const { isAdmin, memberId: leaderId, call } = useConsole()
  const { data: detail, error, failure, reload, setData } = useLeaderData<PersonDetail>(`/api/admin/members/${encodeURIComponent(id)}`)
  const gone = failure?.status === 404

  // What the list already told us: a face and a name while the rest loads.
  const known = useMemo(() => recallPeople(leaderId)?.find((person) => person.memberId === id) ?? null, [leaderId, id])
  const person = detail ? fromDetail(detail) : gone ? null : known

  /** Put a saved change on screen, with whatever follows from it. */
  const change = useCallback(
    (patch: MemberPatch) =>
      setData((now) => {
        if (!now) return now
        const member = { ...now.member, ...patch }
        if (!("birthdate" in patch)) return { ...now, member }
        const { birthdate } = member
        return { ...now, member, age: ageOn(birthdate), group: ageGroup(birthdate), minor: treatAsMinor(birthdate) }
      }),
    [setData],
  )

  const exportRecord = useCallback(async () => {
    if (!detail) return
    // Not waited for: a phone only opens its share sheet right after a tap.
    void call(`/api/admin/members/${id}/exported`, { method: "POST", keepalive: true }).catch(() => {})
    const saved = await saveRecord(detail)
    toast.success(saved ? "Record saved to this device" : "Take care of that file", {
      description: "It has personal details. Send it only to them or their parent, then delete it.",
    })
  }, [detail, call, id])

  function onDeleted() {
    forgetPerson(id)
    router.replace("/admin/members")
  }

  return (
    <>
      {back ? <BackLink {...back} /> : <BackToPeople />}
      {person ? <PersonHeader person={person} detail={detail} /> : !error ? <HeaderSkeleton /> : <h1 className="title-xl">{gone ? "Not on file" : "Their page"}</h1>}

      {error && detail && (
        <div className="mt-4">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      {detail ? (
        <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5">
          <div className="min-w-0 space-y-4 lg:space-y-5">
            {detail.member.is_guest && <MakeMember id={id} name={callName(fromDetail(detail))} onChange={change} />}
            {id !== leaderId && <ReachOut id={id} detail={detail} onChange={change} />}
            {detail.discipling && <Discipleship id={id} detail={detail} discipling={detail.discipling} setDetail={setData} />}
            <Milestones id={id} name={callName(fromDetail(detail))} member={detail.member} onChange={change} />
            <TheirYear detail={detail} />
          </div>
          <div className="min-w-0 space-y-4 lg:space-y-5">
            <Details id={id} detail={detail} onChange={change} />
            <div className="px-1">
              <Button variant="outline" className="w-full" onClick={exportRecord}>
                Export their record
              </Button>
              <p className="mt-2 text-sm text-muted-foreground">
                A spreadsheet of what&apos;s on this page, for when they or a parent ask for a copy.
                {detail.discipling && detail.discipling.hopedBy.length > 0 && " Who hopes to disciple them isn't in it."}
              </p>
            </div>
            {isAdmin ? (
              <AdminActions id={id} detail={detail} onChange={change} reload={reload} onExport={exportRecord} onDeleted={onDeleted} />
            ) : (
              !detail.member.is_guest &&
              id !== leaderId && (
                <p className="px-1 text-[0.9375rem]">
                  <strong className="font-extrabold">Forgot their PIN, or changed their email?</strong> An admin can fix that.
                </p>
              )
            )}
          </div>
        </div>
      ) : failure instanceof PinDeclined ? (
        <div className="mt-6 rounded-2xl border-2 border-dashed border-foreground px-5 py-6">
          <p className="title-md">The rest opens with your PIN</p>
          <p className="mt-1 max-w-md text-[0.9375rem] text-muted-foreground">
            Their number, address and parents&apos; details are here, along with their seminars and events.
          </p>
          <Button className="mt-4" onClick={reload}>
            Type my PIN
          </Button>
        </div>
      ) : gone ? (
        <Empty
          className="mt-6"
          title="This person is no longer on file"
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/members">See everyone</Link>
            </Button>
          }
        >
          Someone may have deleted their record. An admin can check.
        </Empty>
      ) : error ? (
        <LoadError className="mt-6" message={error} onRetry={reload} />
      ) : (
        <BodySkeleton />
      )}
    </>
  )
}

/** Back to the list as it was: same filters, same search, same place. */
function BackToPeople() {
  const [filters, setFilters] = useState<string | null>(null)
  useEffect(() => setFilters(readView()?.filters ?? null), [])
  return (
    <Link
      href={`/admin/members${filters ?? ""}`}
      // The list scrolls itself back to where it was.
      scroll={filters === null}
      className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1.5 px-1 text-[0.9375rem] font-bold text-muted-foreground hover:text-foreground print:hidden"
    >
      <Chevron className="rotate-180" />
      People
    </Link>
  )
}

function HeaderSkeleton() {
  return (
    <div className="flex items-center gap-4">
      <h1 className="sr-only">Loading someone&apos;s page</h1>
      <Skeleton className="size-24 rounded-full" />
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-8 w-40 max-w-full" />
        <Skeleton className="h-4 w-28" />
      </div>
    </div>
  )
}

function BodySkeleton() {
  return (
    <div role="status" className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-5">
      <span className="sr-only">Loading their details</span>
      {[0, 1].map((column) => (
        <div key={column} aria-hidden="true" className="space-y-4">
          {[0, 1].map((panel) => (
            <div key={panel} className="space-y-3 rounded-2xl border-2 border-disabled bg-card p-4">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-14" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
