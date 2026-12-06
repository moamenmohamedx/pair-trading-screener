import { Popover as P } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../../cn";
import { PANEL } from "./panel";

/** A control's trigger and the small panel it opens (Esc closes it). */
export function Popover({ trigger, children, label }: { trigger: ReactNode; children: ReactNode; label: string }) {
  return (
    <P.Root>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content aria-label={label} align="start" sideOffset={6} className={cn(PANEL, "w-64 p-3")}>
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
