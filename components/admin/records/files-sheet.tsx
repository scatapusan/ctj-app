"use client"

import { useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { plural } from "@/components/admin/records/record"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { Sheet } from "@/components/ui/sheet"
import type { ConsoleEvent } from "@/lib/api-types"
import { messageOf } from "@/lib/api-client"
import { toast } from "@/lib/toast"

/** An ordinary download, by an ordinary link: the browser shows its progress and puts it where downloads go. */
function download(url: string) {
  const link = document.createElement("a")
  link.href = url
  link.download = ""
  document.body.append(link)
  link.click()
  link.remove()
}

interface FilesSheetProps {
  open: boolean
  onClose: () => void
  event: ConsoleEvent
  people: number
  /** Null while the list behind hasn't loaded. The downloads don't need it. */
  photos: number | null
  onPhotosDeleted: () => void
}

/** What can leave the app, with what's inside it said before the button rather than after. */
export function FilesSheet({ open, onClose, event, people, photos, onPhotosDeleted }: FilesSheetProps) {
  const { call, isAdmin } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [busy, setBusy] = useState<"list" | "photos" | "delete" | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const retreat = event.mode === "retreat"

  async function run(kind: "list" | "photos" | "delete", work: () => Promise<unknown>) {
    if (busy) return
    setBusy(kind)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      if (!(error instanceof PinDeclined)) setProblem(messageOf(error))
    } finally {
      setBusy(null)
    }
  }

  // A link can't show a message or ask for a PIN, so the same question goes
  // through call() first. If that is fine, the download will be too.
  const downloadList = () =>
    run("list", async () => {
      await call(`/api/admin/attendance?eventId=${event.id}`)
      download(`/api/admin/attendance/export?eventId=${event.id}`)
      toast.success("Downloading the list")
    })

  const downloadPhotos = () =>
    run("photos", async () => {
      const { count } = await call<{ count: number }>(`/api/admin/attendance/photos?eventId=${event.id}&probe=1`)
      download(`/api/admin/attendance/photos?eventId=${event.id}`)
      toast.success(`Downloading ${plural(count, "photo")}`)
    })

  async function deletePhotos() {
    const sure = await confirm({
      title: `Delete ${photos === 1 ? "the baby photo" : `all ${photos} baby photos`} from ${event.name}?`,
      body: "They can't be brought back. The sign-ups and everyone's answers stay.",
      confirmLabel: photos === 1 ? "Delete the photo" : `Delete ${photos} photos`,
      cancelLabel: "Keep them",
    })
    if (!sure) return
    await run("delete", async () => {
      const { deleted } = await call<{ deleted: number }>(`/api/admin/attendance/photos?eventId=${event.id}`, { method: "DELETE" })
      onPhotosDeleted()
      toast.success(`${plural(deleted, "photo")} deleted`)
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Download files" description={event.name}>
      <div className="space-y-6">
        <section className="space-y-3">
          <h3 className="title-md">The list</h3>
          <p className="rounded-lg bg-secondary px-3.5 py-3 text-[15px]">
            A spreadsheet of {people === 1 ? "the one person" : `all ${people} people`} on this list, with{" "}
            <strong className="font-extrabold">
              home addresses, phone numbers{retreat ? ", and the number of a parent or guardian for everyone under 18" : " and birthdays"}
            </strong>
            .{retreat && photos !== 0 && " It also has links to the baby photos that work for a week."} Once it&apos;s downloaded the app can&apos;t protect it. Don&apos;t post it in a chat, and delete it when you&apos;re done.
          </p>
          <Button onClick={downloadList} busy={busy === "list"} busyLabel="Getting it ready" className="w-full sm:w-auto">
            Download the list
          </Button>
        </section>

        {retreat && (
          <section className="space-y-3 border-t-2 border-muted pt-5">
            <h3 className="title-md">Baby photos</h3>
            {photos === 0 ? (
              <p className="text-[15px] text-muted-foreground">There are no baby photos for this retreat.</p>
            ) : (
              <>
                <p className="text-[15px] text-muted-foreground">
                  {photos === null ? "Every photo" : plural(photos, "photo")} in one zip file, each named after the person in it. Best on a laptop.
                </p>
                <Button
                  variant="outline"
                  onClick={downloadPhotos}
                  busy={busy === "photos"}
                  busyLabel="Getting them ready"
                  className="w-full sm:w-auto"
                >
                  Download the photos
                </Button>
                {isAdmin && photos !== null && event.phase === "past" && (
                  <div className="space-y-3 pt-2">
                    <p className="text-[15px] text-muted-foreground">
                      Finished with the guessing game? There&apos;s no reason to keep these any longer.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={deletePhotos}
                      busy={busy === "delete"}
                      busyLabel="Deleting"
                      className="border-destructive text-destructive"
                    >
                      Delete the photos
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
        <FormError>{problem}</FormError>
      </div>
      {confirmDialog}
    </Sheet>
  )
}
