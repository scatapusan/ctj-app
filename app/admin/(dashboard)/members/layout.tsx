import { ForgetSearchOnLeaving } from "@/components/admin/people/forget-search"

export default function PeopleLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ForgetSearchOnLeaving />
      {children}
    </>
  )
}
