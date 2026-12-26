import { EventPrint } from "@/components/brand/event-print"

/** A plan's own print. Made from the slug alone, the first three come out in one color. */
export function PlanPrint({ slug, ...print }: { slug: string } & Omit<React.ComponentProps<typeof EventPrint>, "seed">) {
  return <EventPrint seed={`reading ${slug}`} {...print} />
}
