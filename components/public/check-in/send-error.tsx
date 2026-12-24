import { FormError } from "@/components/ui/field"
import { ApiFailure, messageOf } from "@/lib/api-client"

/** Why a check-in didn't go through, in the server's own words. */
export function SendError({ failure }: { failure: unknown }) {
  if (!failure) return null
  const closed = failure instanceof ApiFailure && failure.code === "NOT_OPEN"
  return (
    <FormError>
      {messageOf(failure)}
      {closed && (
        // A full page load: this page has been open since another day.
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a href="/attend" className="mt-1 flex min-h-11 items-center text-foreground underline underline-offset-4">
          Tingnan ang event ngayon
        </a>
      )}
    </FormError>
  )
}
