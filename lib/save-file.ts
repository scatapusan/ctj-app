import { isIPhoneApp } from "@/components/public/install/this-phone"
import { toast } from "@/lib/toast"

/**
 * Files on their way out of the app: a poster, a picture, a spreadsheet.
 *
 * On an iPhone's home screen an app has no downloads. The file would open in
 * place of the app, with no way back. There the share sheet takes it, which can
 * save it as well as send it. Everywhere else it's an ordinary download.
 */
async function share(file: File) {
  try {
    await navigator.share({ files: [file] })
  } catch (error) {
    const why = error instanceof DOMException ? error.name : ""
    if (why === "AbortError") return
    // It only opens right after a tap, and getting the file ready took longer than that.
    if (why === "NotAllowedError") toast.info("It's ready", { action: { label: "Save or send", onClick: () => void share(file) } })
    else toast.error("Couldn't save it here", { description: "Open the site in Safari, and save it there." })
  }
}

/** The browser shows it coming, and puts it where downloads go. */
function download(address: string, name: string) {
  const link = document.createElement("a")
  link.href = address
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
}

/** True when it's in the downloads now, and somebody could be told to look there. */
export async function saveFile(file: File): Promise<boolean> {
  if (isIPhoneApp()) {
    await share(file)
    return false
  }
  const address = URL.createObjectURL(file)
  download(address, file.name)
  // Some phones are still reading it long after the click.
  setTimeout(() => URL.revokeObjectURL(address), 60_000)
  return true
}

/** The same for a file that the server makes. Without a name it gets the one the server gives it. */
export async function saveFrom(address: string, name = ""): Promise<boolean> {
  if (!isIPhoneApp()) {
    download(address, name)
    return true
  }
  const answer = await fetch(address)
  if (!answer.ok) throw new Error(`${address} answered ${answer.status}`)
  const given = /filename="(.+?)"/.exec(answer.headers.get("Content-Disposition") ?? "")?.[1]
  await share(new File([await answer.blob()], name || given || "file", { type: answer.headers.get("Content-Type")?.split(";")[0] }))
  return false
}

/** For a link to a file. It stays an ordinary link, except in the app on an iPhone. */
export function saveOnTap(event: React.MouseEvent<HTMLAnchorElement>) {
  if (!isIPhoneApp()) return
  event.preventDefault()
  const { href, download: name } = event.currentTarget
  saveFrom(href, name).catch(() => toast.error("That didn't load", { description: "It's usually weak signal. Try again in a moment." }))
}

/** An app on an iPhone may not be able to print. Then it says so, instead of doing nothing. */
export function print() {
  if (isIPhoneApp()) {
    const cant = setTimeout(
      () => toast.info("The app can't print on this phone", { description: "Share it instead, open the link in Safari, and print it there." }),
      2000,
    )
    window.addEventListener("beforeprint", () => clearTimeout(cant), { once: true })
  }
  window.print()
}
