"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useConfirm, type ConfirmOptions } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { andList } from "@/components/admin/disciples/words"
import { ADMIN_CAN, CORE_CAN, MinorWarning } from "@/components/admin/people/add-leader-sheet"
import type { MemberPatch } from "@/components/admin/people/fields"
import { NewPinSheet, type SignIn } from "@/components/admin/people/new-pin-sheet"
import { TellLeaderSheet, type NewLeader } from "@/components/admin/people/tell-leader-sheet"
import { Button } from "@/components/ui/button"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { PersonDetail, SheetCopy } from "@/lib/api-types"
import { leads, ROLES } from "@/lib/discipling-rules"
import { toast } from "@/lib/toast"

type Doing = "core" | "admin" | "pin" | "delete"
/** `pin` when there's a new one to pass on. `sheet` when they were deleted. */
type Reply = { pin?: string; sheet?: SheetCopy }

/** A copy left behind is easy to forget, so the message about it stays up for a minute. */
const COPY_LEFT_MS = 60_000

/** Access, PIN and deleting. Admins only, last on the page, and nothing happens without a yes. */
export function AdminActions({
  id,
  detail,
  onChange,
  reload,
  onExport,
  onDeleted,
}: {
  id: string
  detail: PersonDetail
  onChange: (patch: MemberPatch) => void
  reload: () => Promise<void>
  onExport: () => void
  onDeleted: () => void
}) {
  const router = useRouter()
  const { call, memberId: leaderId, proof } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [doing, setDoing] = useState<Doing | null>(null)
  const [signIn, setSignIn] = useState<SignIn | null>(null)
  const [toTell, setToTell] = useState<NewLeader | null>(null)

  const { member, minor, age, pinUnset } = detail
  const { is_admin: admin, is_youth_ya_core: core } = member
  const name = member.nickname || member.first_name
  const fullName = `${member.first_name} ${member.last_name}`
  const myself = id === leaderId

  /** Ask, do it, and put the result on screen. Every one of these is one call. */
  async function run(what: Doing, question: ConfirmOptions, body: Record<string, unknown> | null, done: (reply: Reply) => void) {
    if (doing || !(await confirm(question))) return
    setDoing(what)
    try {
      done(await call<Reply>(`/api/admin/members/${id}`, body ? { method: "PATCH", body } : { method: "DELETE" }))
    } catch (failure) {
      if (failure instanceof PinDeclined) return
      if (failure instanceof ApiFailure && failure.offline) {
        // It may have gone through with only the answer lost, so look instead of guessing.
        toast.error("No answer, so it may or may not have saved", { description: "Check their page before you try again." })
        void reload()
      } else toast.error(`Nothing changed for ${name}`, { description: messageOf(failure) })
    } finally {
      setDoing(null)
    }
  }

  function changeAccess(role: "core" | "admin", value: boolean) {
    const label = role === "admin" ? "admin" : "core"
    const keeps = role === "admin" ? core : admin
    const keptRole = role === "admin" ? "core leader" : "admin"
    const question: ConfirmOptions = value
      ? {
          title: `Give ${fullName} ${label} access?`,
          body: (
            <div className="space-y-3">
              <p>{role === "admin" ? ADMIN_CAN : CORE_CAN}</p>
              {minor && <MinorWarning name={name} age={age} />}
              {proof.codes ? (
                <p>
                  They sign in with a code we send to <strong className="break-words font-extrabold">{member.email}</strong>. Make sure that&apos;s
                  theirs. Whoever can open that inbox can open everyone&apos;s details.
                </p>
              ) : keeps ? (
                <p>They go on signing in with {member.email} and the PIN they have.</p>
              ) : (
                <p>They sign in with {member.email} and a new PIN. You&apos;ll see it once, to give to them.</p>
              )}
              {!keeps && !pinUnset && <p>The PIN they had for their own page stops working. A leader&apos;s opens much more.</p>}
            </div>
          ),
          confirmLabel: `Give ${label} access`,
          tone: "default",
        }
      : {
          title: `Remove ${fullName}'s ${label} access?`,
          body: keeps
            ? `${myself ? "You stay" : "They stay"} signed in as ${keptRole === "admin" ? "an admin" : "a core leader"}. ${
                role === "admin"
                  ? "Adding leaders, deleting people and opening retreats stop at once."
                  : "An admin can do everything a core leader can, so nothing else changes."
              }`
            : `${
                myself ? "You'll be" : "They're"
              } signed out everywhere at once, on every phone. Their own record and check-ins stay as they are.`,
          confirmLabel: `Remove ${label} access`,
        }
    void run(
      role,
      question,
      { action: role === "admin" ? "toggleAdmin" : "toggleCore", value },
      ({ pin }) => {
        // Changing your own access changes this whole console, so start it again.
        if (myself) return window.location.assign("/admin")
        onChange(role === "admin" ? { is_admin: value } : { is_youth_ya_core: value })
        if (pin) setSignIn({ name, pin, email: member.email, noCodes: proof.codes })
        else if (value && proof.codes && !keeps) setToTell({ name, email: member.email })
        else toast.success(value ? `${name} has ${label} access` : `${name}'s ${label} access is removed`)
      },
    )
  }

  function resetPin() {
    const leader = admin || core
    void run(
      "pin",
      {
        title: `Give ${fullName} a new PIN?`,
        body: leader
          ? "Their old PIN stops working and they're signed out everywhere at once. You'll see the new one once, to give to them."
          : "Their old PIN stops working at once. You'll see the new one once, to give to them. It opens their own profile.",
        confirmLabel: "Make a new PIN",
        tone: "default",
      },
      { action: "resetPin" },
      ({ pin }) => pin && setSignIn({ name, pin, email: leader ? member.email : null }),
    )
  }

  function remove() {
    const events = detail.attendance.length
    // Who is left without someone.
    const { disciples = [], lifelines = [] } = detail.discipling ?? {}
    const led = lifelines.filter((one) => one.active && leads(one.role))
    void run(
      "delete",
      {
        title: `Delete ${fullName} for good?`,
        body: (
          <div className="space-y-3">
            <p>This can&apos;t be undone. It deletes:</p>
            <ul className="list-disc space-y-0.5 pl-5">
              <li>their record: name, birthday, numbers, address and seminars</li>
              <li>{events === 0 ? "their attendance (nothing yet)" : `their place at ${events} ${events === 1 ? "event" : "events"}, sign-ups included`}</li>
              {detail.discipling && <li>who they walk with, and when they met or last talked</li>}
              <li>their photos, retreat photos included</li>
              {(admin || core) && <li>their leader sign-in</li>}
              {detail.sheet && <li>their rows in the Google Sheet, and anything typed beside them</li>}
            </ul>
            {disciples.length + led.length > 0 && (
              <p className="font-bold text-foreground">
                {disciples.length > 0 && `${andList(disciples.map((one) => one.name))} will have no discipler. `}
                {led.map((one) => (
                  <span key={one.id}>
                    {one.name} will lose a <span className="whitespace-nowrap">{ROLES[one.role].toLowerCase()}</span>.{" "}
                  </span>
                ))}
                Find someone for them first, if you can.
              </p>
            )}
            <Button variant="outline" size="sm" onClick={onExport}>
              Export their record first
            </Button>
          </div>
        ),
        confirmLabel: `Delete ${name} for good`,
        cancelLabel: "Keep them",
      },
      null,
      ({ sheet }) => {
        if (sheet === "left") {
          toast.warning(`${fullName} is deleted, but we couldn't reach the Google Sheet`, {
            description: "Their rows may still be in it. Open Admin tools and tap Copy everything to the Sheet.",
            action: { label: "Admin tools", onClick: () => router.push("/admin/tools") },
            duration: COPY_LEFT_MS,
          })
        } else {
          toast.success(`${fullName} is deleted`, sheet === "removed" ? { description: "From the Google Sheet too." } : undefined)
        }
        onDeleted()
      },
    )
  }

  return (
    <section aria-labelledby="admin-only" className="panel p-4 sm:p-5">
      <h2 id="admin-only" className="title-lg">
        Admin only
      </h2>
      <div className="mt-1 divide-y-2 divide-muted">
        {member.is_guest ? (
          <p className="py-3 text-[0.9375rem] text-muted-foreground">
            A guest can&apos;t be a leader or have a PIN. Make them a member first.
          </p>
        ) : (
          <>
            <Action
              title="Core access"
              text={core ? `${name} is a core leader.` : "Runs the door and sees everyone's details."}
              button={core ? "Remove" : "Give"}
              label={core ? "Remove core access" : "Give core access"}
              busy={doing === "core"}
              onClick={() => changeAccess("core", !core)}
            />
            <Action
              title="Admin access"
              text={admin ? `${name} is an admin.` : "Adds leaders and deletes records."}
              button={admin ? "Remove" : "Give"}
              label={admin ? "Remove admin access" : "Give admin access"}
              busy={doing === "admin"}
              onClick={() => changeAccess("admin", !admin)}
            />
            {!myself && (
              <Action
                title="PIN"
                text={
                  proof.codes && (core || admin)
                    ? "They can choose one themselves with a code. This is for when their email doesn't work."
                    : pinUnset
                      ? "They haven't chosen one yet."
                      : "For when they forget theirs."
                }
                button="Reset"
                label="Reset PIN"
                busy={doing === "pin"}
                onClick={resetPin}
              />
            )}
          </>
        )}
        {!myself && (
          <Action
            title="Delete"
            text="Removes their record for good."
            button="Delete"
            label={`Delete ${fullName}`}
            busy={doing === "delete"}
            onClick={remove}
            danger
          />
        )}
      </div>
      {confirmDialog}
      <NewPinSheet
        signIn={signIn}
        onDone={() => {
          setSignIn(null)
          // They have a PIN now, whatever they had before.
          void reload()
        }}
      />
      <TellLeaderSheet
        leader={toTell}
        onDone={() => {
          setToTell(null)
          // They have no PIN now, whatever they had before.
          void reload()
        }}
      />
    </section>
  )
}

function Action({
  title,
  text,
  button,
  label,
  busy,
  onClick,
  danger,
}: {
  title: string
  text: string
  button: string
  /** The whole action, for a screen reader. */
  label: string
  busy: boolean
  onClick: () => void
  danger?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <h3 className="font-extrabold leading-tight">{title}</h3>
        <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{text}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className={danger ? "border-destructive text-destructive" : undefined}
        aria-label={label}
        busy={busy}
        onClick={onClick}
      >
        {button}
      </Button>
    </div>
  )
}
