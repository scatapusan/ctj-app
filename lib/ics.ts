import { addDays } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"

const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n")

/** Lines longer than 75 bytes have to be folded, counted in bytes so an ñ isn't cut in half. */
function fold(line: string): string {
  const lines: string[] = []
  let current = ""
  for (const letter of line) {
    if (Buffer.byteLength(current + letter) > 73) {
      lines.push(current)
      current = ""
    }
    current += letter
  }
  lines.push(current)
  return lines.join("\r\n ")
}

/**
 * An event as a calendar file, with a reminder the day before. Events are about
 * a month apart, which is long enough to forget one.
 */
export function eventToIcs(event: Pick<PublicEvent, "id" | "name" | "day" | "startTime" | "location">, link: string, now = new Date()): string {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "")
  const day = event.day.replace(/-/g, "")
  const time = event.startTime?.match(/^\d{2}:\d{2}/)?.[0]
  const when = time
    ? [`DTSTART:${stamp(new Date(`${event.day}T${time}:00+08:00`))}`, "DURATION:PT3H"]
    : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${addDays(event.day, 1).replace(/-/g, "")}`]
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CTJCC Marikina//Youth and Young Adults//EN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${event.id}@ctjcc-marikina`,
      `DTSTAMP:${stamp(now)}`,
      ...when,
      `SUMMARY:${escape(event.name)}`,
      ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
      `DESCRIPTION:${escape(`CTJCC Marikina Youth & Young Adults. ${link}`)}`,
      `URL:${link}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(event.name)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  )
}
