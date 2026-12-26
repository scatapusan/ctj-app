import { api } from "@/lib/api-client"
import { shrinkPhoto } from "@/lib/shrink-photo"

/** Photos already sent, so trying the form again doesn't send them again. */
const sent = new WeakMap<File, Promise<string>>()

/**
 * Shrink a photo, send it, and get back the path to save with the form. Call it
 * when the form is submitted, not when the photo is picked: a picture of a
 * child shouldn't sit in our storage because someone changed their mind.
 *
 * Throws with words for the person if it can't. What to do then is up to the
 * form: a retreat's childhood photo is required, a profile picture isn't.
 */
export function uploadPhoto(file: File, kind: "profile" | "baby"): Promise<string> {
  const already = sent.get(file)
  if (already) return already
  const sending = (async () => {
    const form = new FormData()
    form.append("file", await shrinkPhoto(file, kind), "photo.jpg")
    form.append("kind", kind)
    const { path } = await api<{ path: string }>("/api/photos/upload", { method: "POST", body: form, timeoutMs: 60_000 })
    return path
  })()
  sent.set(file, sending)
  sending.catch(() => sent.delete(file))
  return sending
}
