import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "../../cn";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "focus-ring motion-state h-8 rounded-control border border-border bg-surface-2 px-2.5 text-base text-text placeholder:text-text-muted hover:border-text-faint",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
