import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../cn";

const VARIANTS = {
  // The one primary action on a screen.
  primary: "bg-accent text-bg font-medium hover:bg-accent/90 disabled:bg-surface-2 disabled:text-text-muted",
  default: "border border-border bg-surface-2 text-text hover:border-text-faint disabled:text-text-muted",
  ghost: "text-text-muted hover:bg-surface-2 hover:text-text disabled:text-text-muted",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant = "default", type = "button", ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn(
      "focus-ring motion-state inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control px-3 text-base whitespace-nowrap disabled:cursor-not-allowed",
      VARIANTS[variant],
      className,
    )}
    {...props}
  />
));
Button.displayName = "Button";
