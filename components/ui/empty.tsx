import { cn } from "@/lib/utils"

/** Nothing here, in one warm line, with the next thing to do. No icon needed. */
export function Empty({
  title,
  children,
  action,
  className,
}: {
  title: string
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("rounded-2xl border-2 border-dashed border-border px-5 py-8 text-center", className)}>
      <p className="title-md">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-[0.9375rem] text-muted-foreground">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
