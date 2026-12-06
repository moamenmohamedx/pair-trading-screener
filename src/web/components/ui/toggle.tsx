import { Toggle as T, ToggleGroup as G } from "radix-ui";
import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "../../cn";

// On: the accent outline and text; off: a quiet control. A toggle says it is on with
// aria-pressed (a tooltip around it takes over data-state), a group item with aria-checked.
const TOGGLE =
  "focus-ring motion-state inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 text-base text-text-muted hover:text-text aria-pressed:border-accent aria-pressed:text-accent aria-checked:border-accent aria-checked:text-accent";

export const Toggle = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<typeof T.Root>>(({ className, ...props }, ref) => (
  <T.Root ref={ref} className={cn(TOGGLE, className)} {...props} />
));
Toggle.displayName = "Toggle";

export const ToggleGroup = G.Root;

export const ToggleGroupItem = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<typeof G.Item>>(({ className, ...props }, ref) => (
  <G.Item ref={ref} className={cn(TOGGLE, className)} {...props} />
));
ToggleGroupItem.displayName = "ToggleGroupItem";
