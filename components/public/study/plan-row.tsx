import { PlanCards } from "@/components/public/study/plan-cards"
import { planBriefs } from "@/lib/studies/plans"

/** The reading plans, side by side. Which days somebody has read is on their own phone, so the cards fill that in there. */
export function PlanRow() {
  return <PlanCards plans={planBriefs} />
}
