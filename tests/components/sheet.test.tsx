// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { Sheet } from "@/components/ui/sheet"

/** Chrome's own, as far as this app uses it: the last one made hears Back first. */
const watchers: FakeWatcher[] = []
class FakeWatcher extends EventTarget {
  constructor() {
    super()
    watchers.push(this)
  }
  destroy() {
    const at = watchers.indexOf(this)
    if (at >= 0) watchers.splice(at, 1)
  }
}
function pressBack() {
  const top = watchers.at(-1)
  if (!top) return "left the page"
  if (top.dispatchEvent(new Event("cancel", { cancelable: true }))) {
    top.destroy()
    top.dispatchEvent(new Event("close"))
  }
  return "stayed"
}

function Screen({ dismissible = true, onYes = () => {} }: { dismissible?: boolean; onYes?: () => void }) {
  const [open, setOpen] = useState(false)
  const { confirm, confirmDialog } = useConfirm()
  return (
    <>
      <button onClick={() => setOpen(true)}>Bea Santos</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Bea" dismissible={dismissible}>
        <button onClick={async () => (await confirm({ title: "Delete Bea?", confirmLabel: "Delete" })) && onYes()}>Delete</button>
      </Sheet>
      {confirmDialog}
    </>
  )
}
const openIt = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Bea Santos" }))
  return screen.findByRole("dialog")
}

afterEach(() => {
  cleanup()
  watchers.length = 0
  vi.unstubAllGlobals()
})

describe("the sheet", () => {
  it("gives focus back to what opened it", async () => {
    render(<Screen />)
    await openIt()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() => expect(screen.getByRole("button", { name: "Bea Santos" })).toHaveFocus())
  })

  it("closes on Android's Back button instead of leaving the page, and then Back works as usual", async () => {
    vi.stubGlobal("CloseWatcher", FakeWatcher)
    render(<Screen />)
    await openIt()
    expect(pressBack()).toBe("stayed")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(pressBack()).toBe("left the page")
  })

  it("stays open on Back when closing it would lose something", async () => {
    vi.stubGlobal("CloseWatcher", FakeWatcher)
    render(<Screen dismissible={false} />)
    await openIt()
    pressBack()
    pressBack()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  it("waits while a question is open on top of it", async () => {
    vi.stubGlobal("CloseWatcher", FakeWatcher)
    const onYes = vi.fn()
    render(<Screen onYes={onYes} />)
    await openIt()
    for (const dismiss of [() => userEvent.keyboard("{Escape}"), async () => void pressBack()]) {
      await userEvent.click(screen.getByRole("button", { name: "Delete" }))
      await screen.findByRole("alertdialog")
      await dismiss()
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
      expect(screen.getByRole("dialog")).toBeInTheDocument()
    }
    expect(onYes).not.toHaveBeenCalled()
  })
})
