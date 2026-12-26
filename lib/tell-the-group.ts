import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"

/** Into the group chat, by the phone's share sheet, or copied where there isn't one. */
export async function tellTheGroup(text: string, /** Said when neither works. */ instead: string): Promise<void> {
  const result = await shareText(text)
  if (result === "copied") toast.success("Message copied", { description: "Paste it in the group chat." })
  if (result === "failed") toast.error("Couldn't copy it", { description: instead })
}
