import { QrCode } from "@/components/admin/qr-code"
import type { ConsoleEvent } from "@/lib/api-types"
import { cn } from "@/lib/utils"

/** The code people point their phones at, on a solid plate so any camera can read it. */
export function ScanToCheckIn({ event, open, large, origin }: { event: ConsoleEvent; open: boolean; large: boolean; origin: string }) {
  // A retreat's list comes from its sign-up form, so nobody can scan themselves in.
  if (!open) {
    if (event.mode !== "retreat" || event.phase === "past") return null
    return (
      <p className="relative w-full max-w-[28rem] rounded-2xl border-4 border-edge bg-card p-[4vh] text-[clamp(1.5rem,5vh,3.25rem)] font-black leading-[1.08] tracking-[-0.02em] lg:max-w-[27vw]">
        Find a leader at the door to check in.
      </p>
    )
  }

  return (
    <div
      className={cn(
        "by-day relative w-full max-w-[20rem] rounded-2xl border-4 border-edge bg-card p-7 text-foreground",
        large ? "lg:max-w-[min(38vw,64vh)] lg:p-[2.8vw]" : "lg:max-w-[min(27vw,56vh)] lg:p-[2.4vw]",
      )}
    >
      <div className="aspect-square w-full">
        {/* Whoever can see this is here, also an hour and a half before it starts. */}
        <QrCode text={`${origin}/attend?event=${event.id}&here=1`} label="QR code for checking in" />
      </div>
      <p className="mt-[0.7em] text-balance text-center text-xl font-black leading-tight tracking-[-0.02em] lg:text-[length:min(3.6vh,1.85vw)]">
        Scan to check in
      </p>
    </div>
  )
}
