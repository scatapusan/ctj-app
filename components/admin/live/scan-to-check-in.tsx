"use client"

import { useEffect, useState } from "react"
import { QrCode } from "@/components/admin/qr-code"
import type { ConsoleEvent } from "@/lib/api-types"
import { cn } from "@/lib/utils"

/** The code people point their phones at, on a solid plate so any camera can read it. */
export function ScanToCheckIn({ event, open, large }: { event: ConsoleEvent; open: boolean; large: boolean }) {
  // Known only once it's on a screen: the server can't tell which address the room will use.
  const [origin, setOrigin] = useState<string | null>(null)
  useEffect(() => setOrigin(window.location.origin), [])

  // A retreat's list comes from its sign-up form, so nobody can scan themselves in.
  if (!open) {
    if (event.mode !== "retreat" || event.phase === "past") return null
    return (
      <p className="relative w-full max-w-[28rem] rounded-2xl border-4 border-foreground bg-card p-[4vh] text-[clamp(1.5rem,5vh,3.25rem)] font-black leading-[1.08] tracking-[-0.02em] lg:max-w-[27vw]">
        Hanapin ang leader sa pinto para ma-check in ka.
      </p>
    )
  }

  return (
    <div
      className={cn(
        "relative w-full max-w-[20rem] rounded-2xl border-4 border-foreground bg-card p-7",
        large ? "lg:max-w-[min(38vw,64vh)] lg:p-[2.8vw]" : "lg:max-w-[min(27vw,56vh)] lg:p-[2.4vw]",
      )}
    >
      <div className="aspect-square w-full">
        {origin && <QrCode text={`${origin}/attend?event=${event.id}`} label="QR code for checking in" />}
      </div>
      <p className="mt-[0.7em] text-balance text-center text-xl font-black leading-tight tracking-[-0.02em] lg:text-[length:min(3.6vh,1.85vw)]">
        I-scan para mag-check in
      </p>
    </div>
  )
}
