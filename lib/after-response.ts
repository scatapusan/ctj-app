import { after } from "next/server"

/**
 * Do something once the person already has their answer.
 *
 * Copying a check-in to the Google Sheet takes a second or three, and used to
 * happen before the phone heard back. At the door, on weak signal, that was the
 * wait people felt. The work still runs to completion on Vercel; it just no
 * longer holds up the queue.
 */
export function afterResponse(work: () => Promise<unknown>): void {
  const run = async () => {
    try {
      await work()
    } catch (error) {
      console.error("after-response work failed:", error)
    }
  }
  try {
    after(run)
  } catch {
    // Outside a request (unit tests, scripts) there is nothing to wait for.
    void run()
  }
}
