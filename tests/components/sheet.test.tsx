// @vitest-environment jsdom
import { useState } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { Toaster } from "@/components/ui/toaster"
import { toast } from "@/lib/toast"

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
  vi.restoreAllMocks()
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

  it("lets a question on top of it be answered from the keyboard", async () => {
    const onYes = vi.fn()
    render(<Screen onYes={onYes} />)
    await openIt()
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    const question = await screen.findByRole("alertdialog")
    await waitFor(() => expect(within(question).getByRole("button", { name: "Cancel" })).toHaveFocus())
    await userEvent.tab()
    expect(within(question).getByRole("button", { name: "Delete" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(onYes).toHaveBeenCalledTimes(1))
    // And back to where they were in the sheet.
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" })).toHaveFocus())
  })

  it("moves messages out of its way, and tapping one doesn't close it", async () => {
    // jsdom has no pointers to capture.
    Element.prototype.setPointerCapture ??= () => {}
    const onUndo = vi.fn()
    render(
      <>
        <Toaster />
        <Screen />
      </>,
    )
    act(() => toast.success("Added", { action: { label: "Undo", onClick: onUndo } }))
    await screen.findByText("Added")
    expect(document.querySelector("[data-sonner-toaster]")).toHaveAttribute("data-y-position", "bottom")
    await openIt()
    await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")).toHaveAttribute("data-y-position", "top"))
    await userEvent.click(screen.getByRole("button", { name: "Undo", hidden: true }))
    expect(onUndo).toHaveBeenCalledTimes(1)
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

describe("where the cursor goes when a sheet with a box in it closes", () => {
  /** Three people, each with a button that opens a sheet about them. The box in it takes the cursor by itself. */
  function People({ onSave = () => {} }: { onSave?: () => void }) {
    const [people, setPeople] = useState(["Ana", "Ben", "Carlo"])
    const [open, setOpen] = useState<string | null>(null)
    const [email, setEmail] = useState(false)
    return (
      <main tabIndex={-1}>
        <h1>People</h1>
        <button>Search</button>
        <ul>
          {people.map((name) => (
            <li key={name}>
              <button onClick={() => setOpen(name)}>Open {name}</button>
            </li>
          ))}
        </ul>
        <button>Older</button>
        {/* One that's always there, and one that comes and goes. */}
        <Sheet open={open !== null} onClose={() => setOpen(null)} title={open}>
          <Input aria-label="Name" autoFocus />
          <button
            onClick={() => {
              setPeople((now) => now.filter((name) => name !== open))
              setOpen(null)
              onSave()
            }}
          >
            Take off the list
          </button>
          <button
            onClick={() => {
              setOpen(null)
              setEmail(true)
            }}
          >
            Email instead
          </button>
        </Sheet>
        {email && (
          <Sheet open onClose={() => setEmail(false)} title="Write to them">
            <Input aria-label="Email" autoFocus />
          </Sheet>
        )}
      </main>
    )
  }
  const button = (name: string) => screen.getByRole("button", { name })
  const open = async (name: string) => {
    await userEvent.click(button(`Open ${name}`))
    expect(await screen.findByLabelText("Name")).toHaveFocus()
  }
  const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

  it("is what opened it", async () => {
    render(<People />)
    await open("Ben")
    await userEvent.keyboard("{Escape}")
    await closed()
    await waitFor(() => expect(button("Open Ben")).toHaveFocus())
  })

  it("is the nearest thing in the same list when that's gone: the next one, or the one before", async () => {
    render(<People />)
    for (const [name, next] of [["Ben", "Open Carlo"], ["Carlo", "Open Ana"], ["Ana", "Older"]]) {
      await open(name)
      await userEvent.click(button("Take off the list"))
      await closed()
      await waitFor(() => expect(button(next)).toHaveFocus())
    }
  })

  it("is what opened the first one, when a second one took its place", async () => {
    render(<People />)
    await open("Ben")
    await userEvent.click(button("Email instead"))
    expect(await screen.findByLabelText("Email")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await closed()
    await waitFor(() => expect(button("Open Ben")).toHaveFocus())
  })

  it("is what was tapped, in Safari, where a tap doesn't move the cursor", async () => {
    render(<People />)
    // Without the press before it, a click leaves the cursor where it was.
    fireEvent.click(button("Open Ben"))
    expect(await screen.findByLabelText("Name")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await closed()
    await waitFor(() => expect(button("Open Ben")).toHaveFocus())
  })

  it("is the page when nothing had it, as when a page asks for a PIN before it shows anything", async () => {
    const Page = () => {
      const [asking, setAsking] = useState(true)
      return (
        <main tabIndex={-1}>
          <Sheet open={asking} onClose={() => setAsking(false)} title="Your PIN first">
            <Input aria-label="Your PIN" autoFocus />
          </Sheet>
        </main>
      )
    }
    render(<Page />)
    expect(await screen.findByLabelText("Your PIN")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await closed()
    await waitFor(() => expect(screen.getByRole("main")).toHaveFocus())
  })

  it("is the sheet underneath, when that one was opened on top of it", async () => {
    const Two = () => {
      const [pin, setPin] = useState(false)
      return (
        <Sheet open onClose={() => {}} title="Add a leader">
          <button>Cancel</button>
          <button onClick={() => setPin(true)}>Add leader</button>
          <Sheet open={pin} onClose={() => setPin(false)} title="Your PIN first">
            <Input aria-label="Your PIN" autoFocus />
          </Sheet>
        </Sheet>
      )
    }
    render(<Two />)
    await userEvent.click(button("Add leader"))
    expect(await screen.findByLabelText("Your PIN")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByLabelText("Your PIN")).toBeNull())
    await waitFor(() => expect(button("Add leader")).toHaveFocus())
  })

  it("doesn't close at the second tap of the double tap that opened it", async () => {
    let clock = 10_000
    vi.spyOn(performance, "now").mockImplementation(() => clock)
    render(<People />)
    fireEvent.click(button("Open Ben"))
    // What a finger beside the sheet does, and the moment Radix takes to think about it.
    const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)))
    const tapBeside = async () => {
      const dark = document.querySelector(".scrim-in")!
      fireEvent.pointerDown(dark, { pointerType: "touch", button: 0 })
      fireEvent.click(dark)
      await pause()
    }
    await pause()
    clock += 350
    await tapBeside()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    clock += 1000
    await tapBeside()
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
