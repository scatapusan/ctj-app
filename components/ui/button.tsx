import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/*
 * Pressing moves the button's face into its shadow at once. The shadow itself is
 * never animated: that repaints on every frame, and shows on cheap phones.
 *
 * Disabled is flat and dashed, not faded. A half-transparent yellow button still
 * looks like something you can tap, and its label was unreadable.
 *
 * A label goes on to a second line only when there's no room left beside it, as
 * for someone with very big letters. No rounder than 40px: that's round for any
 * button with one line, and the corners of a taller one would cut off its words.
 *
 * How it looks is in the tokens, because there are two looks: lib/look-tokens.ts.
 */
const buttonVariants = cva(
  "inline-flex max-w-full shrink-0 select-none items-center justify-center gap-2 text-balance rounded-button border-2 py-1.5 text-center font-extrabold leading-tight transition-transform duration-press disabled:pointer-events-none disabled:border-dashed disabled:border-border disabled:bg-disabled disabled:text-muted-foreground disabled:shadow-none aria-busy:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "border-action-edge bg-action text-action-foreground shadow-pop hover:bg-action-hover active:translate-x-press active:translate-y-press active:scale-press active:shadow-none",
        destructive:
          "border-destructive-edge bg-destructive text-destructive-foreground shadow-pop active:translate-x-press active:translate-y-press active:scale-press active:shadow-none",
        outline: "border-button-edge bg-card text-foreground hover:bg-secondary active:scale-[0.98]",
        ghost: "border-transparent text-foreground hover:bg-muted active:bg-muted disabled:border-transparent disabled:bg-transparent",
        /** On an ink surface. */
        ink: "border-background bg-transparent text-background hover:bg-ink-line active:scale-[0.98]",
        link: "h-auto border-transparent px-0 text-accent underline underline-offset-4 hover:text-foreground",
      },
      size: {
        /** Main action on a phone screen. */
        xl: "min-h-16 px-6 py-2 text-[1.375rem] font-black tracking-[-0.01em]",
        lg: "min-h-14 px-6 py-2 text-lg",
        default: "min-h-12 px-5 text-base",
        sm: "min-h-11 px-4 text-[0.9375rem]",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Shows the words in `busyLabel` (or the usual label) and ignores taps, without losing focus. */
  busy?: boolean
  busyLabel?: string
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, busy = false, busyLabel, children, onClick, type, ...props }, ref) => {
    // Nobody can press it on paper.
    const classes = cn(buttonVariants({ variant, size, className }), "print:hidden")
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} onClick={onClick} {...props}>
          {children}
        </Slot>
      )
    }
    return (
      <button
        className={classes}
        ref={ref}
        data-autofocus={props.autoFocus || undefined}
        type={type ?? "button"}
        aria-busy={busy || undefined}
        onClick={busy ? (event) => event.preventDefault() : onClick}
        {...props}
      >
        {busy ? (
          <>
            <span
              aria-hidden="true"
              className="size-4 animate-spin rounded-full border-[3px] border-current border-t-transparent"
            />
            {busyLabel ?? children}
          </>
        ) : (
          children
        )}
      </button>
    )
  },
)
Button.displayName = "Button"

export { Button, buttonVariants }
