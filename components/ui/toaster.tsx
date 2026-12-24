"use client"

import { Toaster as Sonner } from "sonner"

/**
 * An ink bar at the bottom, in the app's own font. The library's default look (a
 * mint box in another typeface, with a 24px Undo) was showing through.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      offset={{ bottom: 88 }}
      mobileOffset={{ bottom: 88, left: 12, right: 12 }}
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "on-ink flex w-full items-center gap-3 rounded-xl bg-foreground py-2.5 pl-4 pr-2.5 font-sans text-background sm:w-[24rem]",
          content: "min-w-0 flex-1 py-1",
          title: "text-base font-extrabold leading-snug",
          description: "mt-0.5 text-sm font-semibold leading-snug text-on-ink",
          actionButton:
            "min-h-11 shrink-0 rounded-lg bg-primary px-4 text-[15px] font-extrabold text-foreground hover:bg-primary-hover",
          closeButton: "hidden",
          icon: "hidden",
          error: "border-l-8 border-destructive",
        },
      }}
    />
  )
}
