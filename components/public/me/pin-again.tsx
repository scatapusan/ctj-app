import { AskPin } from "@/components/public/me/ask-pin"
import type { Profile } from "@/components/public/me/profile"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure } from "@/lib/api-client"

/** Refused for the PIN: it was changed somewhere else, or an admin cleared it, while this page was open. */
export const wantsPin = (failure: unknown) =>
  failure instanceof ApiFailure && (failure.status === 401 || failure.code === "PIN_NOT_SET")

/** In place of the sheet they were saving, which keeps what they typed and carries on with the new PIN. */
export function PinAgain({
  memberId,
  undoing = false,
  onOpen,
  onClose,
}: {
  memberId: string
  /** They were taking something back. */
  undoing?: boolean
  onOpen: (pin: string, profile: Profile) => void
  onClose: () => void
}) {
  return (
    <Sheet
      open
      onClose={onClose}
      dismissible={false}
      title="Your PIN again, please"
      description={`Your PIN was changed. Type the new one, and we'll ${undoing ? "take it back" : "save what you typed"}.`}
    >
      <AskPin memberId={memberId} onOpen={onOpen} />
      <Button variant="ghost" className="mt-2 w-full" onClick={onClose}>
        {undoing ? "Leave it as it is" : "Don't save"}
      </Button>
    </Sheet>
  )
}
