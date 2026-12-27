"use client"

import { Button } from "@/components/ui/button"
import { CopyText } from "@/components/ui/copy-text"
import { Sheet } from "@/components/ui/sheet"
import { ourAddress } from "@/lib/our-address"

export interface NewLeader {
  name: string
  /** Where their codes go. */
  email: string
}

/** Someone can sign in now and doesn't know it yet. There's no PIN in it, so it can go in any chat. */
export function TellLeaderSheet({ leader, onDone }: { leader: NewLeader | null; onDone: () => void }) {
  return (
    <Sheet open={leader !== null} onClose={onDone} title={`${leader?.name} can sign in now`} description="Send them this, so they know how." size="sm">
      {leader && (
        <div className="space-y-4">
          <CopyText title={`For ${leader.name}`} text={howToSignIn(leader.email, ourAddress())} />
          <Button variant="outline" className="w-full" onClick={onDone}>
            Done
          </Button>
        </div>
      )}
    </Sheet>
  )
}

const howToSignIn = (email: string, site: string) =>
  `Hi! You can now sign in to the leaders' side of our app. Open this, type your email (${email}), and we'll send you a code: ${site}/admin/login

Once you're in, tap More, then Choose a PIN. You'll use it for your own page too. If you had one before, it doesn't work anymore.`
