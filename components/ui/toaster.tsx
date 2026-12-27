"use client"

import { Toaster as Sonner } from "sonner"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { usePageCovered } from "@/lib/open-sheets"

/**
 * An ink bar in the app's own font, above the tab bar. While a sheet is open it
 * shows at the top instead: a sheet's buttons are at the bottom, and it used to
 * lie across them with an Undo that pressed whatever was underneath.
 * The door does the same, because its own Undo is down there.
 *
 * With two of them up, one takes the other's place the moment it's answered. The
 * second tap of a double tap mustn't undo that one too.
 */
export function Toaster() {
  const covered = usePageCovered()
  const top = "max(12px, env(safe-area-inset-top))"
  // The tab bar is taller on an iPhone, by the line at the bottom of its screen.
  const bottom = "calc(88px + env(safe-area-inset-bottom))"
  return (
    <SteadyTaps>
      <Sonner
        position={covered ? "top-center" : "bottom-center"}
        offset={{ bottom, top }}
        mobileOffset={{ bottom, top, left: 12, right: 12 }}
        gap={8}
        toastOptions={{
          unstyled: true,
          // An open sheet switches taps off for the rest of the page, this included.
          style: { pointerEvents: "auto" },
          classNames: {
            // The ring is for the door, where it shows on ink. On a page nobody sees it, but at night it would be as bright as the letters.
            toast:
              "on-ink flex w-full items-center gap-3 rounded-xl bg-foreground py-2.5 pl-4 pr-2.5 font-sans text-background ring-2 ring-background night:ring-1 night:ring-ink-line sm:w-[24rem]",
            content: "min-w-0 flex-1 py-1",
            title: "text-base font-extrabold leading-snug",
            description: "mt-0.5 text-sm font-semibold leading-snug text-on-ink",
            actionButton:
              "min-h-11 shrink-0 rounded-lg bg-primary px-4 text-[0.9375rem] font-extrabold text-primary-foreground hover:bg-primary-hover",
            cancelButton: "-mr-1.5 min-h-11 shrink-0 rounded-lg px-1.5 text-[0.9375rem] font-extrabold underline underline-offset-4",
            closeButton: "hidden",
            icon: "hidden",
            error: "border-l-8 border-destructive",
          },
        }}
      />
    </SteadyTaps>
  )
}
