import type { Metadata } from "next"
import { Tools } from "@/components/admin/tools/tools"

export const metadata: Metadata = { title: "Admin tools" }

export default function ToolsPage() {
  return <Tools />
}
