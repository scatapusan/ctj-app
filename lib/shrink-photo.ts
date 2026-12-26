/**
 * Make a photo small enough to send from a church hall. As phones take them
 * they are 4 to 12 MB, and the server can't receive more than four.
 *
 * Drawing it again also leaves behind what phones hide inside a photo, such as
 * where it was taken. For pictures of minors that matters more than the size.
 */

/**
 * Pixels on the long side. A profile photo is a small circle in a long list,
 * and every leader's phone downloads the whole list. A childhood photo is for a
 * guessing game on a big screen.
 */
const LONG_SIDE = { profile: 512, baby: 1600 }
const SENDABLE = 4 * 1024 * 1024

/** Carries words for whoever picked the photo. */
export class PhotoProblem extends Error {}

async function open(file: File): Promise<{ image: HTMLImageElement; done: () => void }> {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    // An <img> already turns a sideways phone photo the right way up.
    await image.decode()
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
  return { image, done: () => URL.revokeObjectURL(url) }
}

export async function shrinkPhoto(file: File, kind: keyof typeof LONG_SIDE): Promise<Blob> {
  try {
    const { image, done } = await open(file)
    try {
      const scale = Math.min(1, LONG_SIDE[kind] / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext("2d")
      if (!context) throw new Error("no canvas")
      // A see-through PNG would turn black as a JPEG.
      context.fillStyle = "#fff"
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
      if (!blob) throw new Error("no blob")
      return blob
    } finally {
      done()
    }
  } catch {
    // Some Androids can't open an iPhone's HEIC. If the server can take the
    // file as it is, send that. If not, say what to do instead.
    if (/^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= SENDABLE) return file
    throw new PhotoProblem("Your phone can't open that photo here. Pick another one, or take a screenshot of it and use that.")
  }
}
