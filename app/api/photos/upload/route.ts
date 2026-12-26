import { NextResponse } from "next/server"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import {
  PHOTO_BUCKET,
  MAX_PHOTO_BYTES,
  generatePhotoPath,
  sniffPhotoType,
} from "@/lib/photos"

// Public photo upload, for the retreat form and for someone's own page. The
// bucket is private and the browser has no key to it, so this is the only way in.
//
// Accepts multipart/form-data: file=<File>, kind=profile|baby
// Returns { path }, the name to store on the row. Never a link: those are made
// for signed-in leaders, and for the member once they've typed their PIN
// (/api/attend/profile).
//
// Guards: IP rate limit, a look at the file's first bytes, size cap,
// server-generated filename. Phones shrink the picture before sending it
// (lib/shrink-photo.ts); the cap is for everything else.

export async function POST(request: Request) {
  const ip = getClientIp(request)
  const rl = rateLimit(`photo-upload:${ip}`, 40, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 })
  }

  const file = form.get("file")
  const kind = form.get("kind") === "baby" ? "baby" : "profile"

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No file received." }, { status: 400 })
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: "That file looks empty." }, { status: 400 })
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "That photo is too big. Try a smaller one." }, { status: 413 })
  }

  // Go by what the file is, not by what the browser says it is.
  const bytes = new Uint8Array(await file.arrayBuffer())
  const contentType = sniffPhotoType(bytes)
  if (!contentType) {
    return NextResponse.json({ error: "Please pick a photo (JPG, PNG or WEBP)." }, { status: 400 })
  }

  const path = generatePhotoPath(kind, contentType)
  const supabase = createRouteHandlerClient()

  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType, upsert: false })

  if (error) {
    console.error("photo upload error:", error.message)
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 })
  }

  return NextResponse.json({ ok: true, path })
}
