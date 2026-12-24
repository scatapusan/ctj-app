/** Copying and sharing text. Leaders live in Messenger; the app gives them the words. */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Messenger's own browser blocks the clipboard, so do it the old way.
    const box = document.createElement("textarea")
    box.value = text
    box.setAttribute("readonly", "")
    box.style.cssText = "position:fixed;top:0;left:0;opacity:0"
    // Inside an open dialog, focus can't leave it, so the box goes in there too.
    const host = document.querySelector<HTMLElement>("[role=dialog]") ?? document.body
    host.append(box)
    box.select()
    box.setSelectionRange(0, text.length)
    let ok = false
    try {
      ok = document.execCommand("copy")
    } catch {
      ok = false
    }
    box.remove()
    return ok
  }
}

export type ShareResult = "shared" | "copied" | "cancelled" | "failed"

/** The phone's own share sheet, or the clipboard where there isn't one. */
export async function shareText(text: string, title?: string): Promise<ShareResult> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text })
      return "shared"
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled"
    }
  }
  return (await copyText(text)) ? "copied" : "failed"
}
