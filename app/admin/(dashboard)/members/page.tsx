import type { Metadata } from "next"
import { PeopleList } from "@/components/admin/people/people-list"

export const metadata: Metadata = { title: "People" }

export default function PeoplePage() {
  return <PeopleList />
}
