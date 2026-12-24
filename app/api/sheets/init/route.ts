import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { createSpreadsheet, shareWith, spreadsheet } from "@/lib/google-api"
import { ATTENDANCE_HEADERS, MEMBERS_HEADERS } from "@/lib/google-sheets"

/**
 * Make a new, empty Google Sheet for the app to copy into. Admin, with a recent
 * PIN. Only needed once, or when the old sheet has been lost.
 */
export async function POST() {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response

  try {
    const id = await createSpreadsheet("CTJCC Marikina - Youth & YA (App Sync)", ["Members", "Attendance"])
    await Promise.all([
      spreadsheet(id).write("'Members'!A1", [MEMBERS_HEADERS]),
      spreadsheet(id).write("'Attendance'!A1", [ATTENDANCE_HEADERS]),
    ])
    // A sheet made by the service account belongs to it. Without this nobody
    // else can open it.
    const owner = process.env.GOOGLE_SHEET_OWNER_EMAIL
    if (owner) await shareWith(id, owner)

    return NextResponse.json({
      ok: true,
      newSheetId: id,
      url: `https://docs.google.com/spreadsheets/d/${id}/edit`,
      message: "New sheet created. Set GOOGLE_SHEET_ID to this id, then copy everything to it from Admin tools.",
    })
  } catch (error) {
    console.error("sheet create error:", error)
    return NextResponse.json({ error: "Couldn't create the sheet. Check the Google settings on the server." }, { status: 502 })
  }
}
