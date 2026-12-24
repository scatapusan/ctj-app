"use client"

import { useState } from "react"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { Birthdays, count, type Imported } from "@/components/admin/tools/birthdays"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import type { RepairsResponse } from "@/lib/api-types"
import { ApiFailure, messageOf } from "@/lib/api-client"

/** Two things to put right once, after moving here from the old app. */
export function OldApp({
  repairs,
  stale,
  onChanged,
}: {
  repairs: RepairsResponse
  /** The last refresh failed, so this may not be what's really left. */
  stale: boolean
  onChanged: () => Promise<void>
}) {
  const { birthdays, photos } = repairs
  const { call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [busy, setBusy] = useState<"move" | "keep" | "photos" | null>(null)
  const [done, setDone] = useState<string[]>([])
  const [error, setError] = useState<{ about: "birthdays" | "photos"; message: string } | null>(null)

  async function run<T>(what: NonNullable<typeof busy>, body: Record<string, unknown>, sayDone: (result: T) => string) {
    const about = what === "photos" ? "photos" : "birthdays"
    setBusy(what)
    setError(null)
    try {
      const result = await call<T>("/api/admin/repairs", { method: "POST", body, timeoutMs: 5 * 60_000 })
      setDone((lines) => [...lines, sayDone(result)])
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) {
        const cutOff = failure instanceof ApiFailure && failure.offline
        setError({
          about,
          message: cutOff ? "The connection dropped partway. What's left is shown here now." : messageOf(failure),
        })
      }
    }
    // Whatever happened, show what's really left before anything can be run again.
    await onChanged()
    setBusy(null)
  }

  async function settleBirthdays(late: Imported[]) {
    const staying = birthdays.people.length - late.length
    const yes = await confirm(
      late.length > 0
        ? {
            title: `Move ${count(late.length, "birthday")} one day later?`,
            body: `${staying === 0 ? "" : staying === 1 ? "The other one stays as it is. " : `The other ${staying} stay as they are. `}Do this only once you've asked a few people. There's no undo.`,
            confirmLabel: "Move them a day later",
            tone: "default",
          }
        : {
            title: `Leave all ${birthdays.people.length} as they are?`,
            body: "No birthday changes, and this question won't come back.",
            confirmLabel: "They're right, leave them",
            tone: "default",
          },
    )
    if (!yes) return
    // With the date on screen, so a birthday that has moved already isn't moved again.
    const asShown = Object.fromEntries(late.map(({ memberId, birthdate }) => [memberId, birthdate]))
    await run<{ moved: number }>(late.length > 0 ? "move" : "keep", { action: "birthdays", late: asShown }, ({ moved }) =>
      moved > 0 ? `${count(moved, "birthday")} moved one day later.` : "Birthdays kept as they were.",
    )
  }

  const bringPhotos = () =>
    run<{ done: number; failed: number }>("photos", { action: "photos" }, ({ done: worked, failed }) =>
      failed === 0
        ? `${count(worked, "photo")} brought over.`
        : `${count(worked, "photo")} brought over, ${failed} couldn't be. Try again, or ask those people for a new photo.`,
    )

  return (
    <div className="space-y-6">
      {done.length > 0 && (
        <ul role="status" className="space-y-1 rounded-lg bg-secondary px-3.5 py-3 text-[15px] font-bold">
          {done.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
      {birthdays.count === 0 && photos.count === 0 && (
        <p className="text-[15px]">All done. Nothing is left to bring over or put right.</p>
      )}

      {birthdays.count > 0 && (
        <Birthdays
          // A fresh start whenever what's saved has changed, so nobody already moved stays ticked.
          key={birthdays.people.map(({ stored, edited }) => `${stored} ${edited}`).join()}
          people={birthdays.people}
          busy={busy === "photos" ? null : busy}
          disabled={stale || busy !== null}
          error={error?.about === "birthdays" ? error.message : null}
          onSettle={settleBirthdays}
        />
      )}

      {photos.count > 0 && (
        <div>
          <h3 className="title-md">Photos still on the old app</h3>
          <p className="mb-3.5 mt-1 text-[15px]">
            {count(photos.count, "profile photo")} still {photos.count === 1 ? "lives" : "live"} on the old app. Anyone with the
            link can open {photos.count === 1 ? "it" : "them"}, and the old app takes{" "}
            {photos.count === 1 ? "it" : "them"} along when it closes. Bringing them over can take a minute.
          </p>
          {error?.about === "photos" && (
            <div className="mb-3.5">
              <FormError>{error.message}</FormError>
            </div>
          )}
          <Button
            variant="outline"
            onClick={bringPhotos}
            busy={busy === "photos"}
            busyLabel="Bringing them over"
            disabled={stale || (busy !== null && busy !== "photos")}
          >
            Bring them over
          </Button>
          {busy === "photos" && <p className="mt-2.5 text-[15px] font-bold">Keep this page open until it&apos;s done.</p>}
        </div>
      )}
      {confirmDialog}
    </div>
  )
}
