import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../../cn";
import { PANEL } from "./panel";

export const TooltipProvider = T.Provider;

/** A brief hover note on a control or value, such as a full-precision number. */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content sideOffset={6} className={cn(PANEL, "max-w-80 px-2.5 py-1.5 text-xs")}>
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
