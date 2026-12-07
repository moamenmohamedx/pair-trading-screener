import { HoverCard as H } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../../cn";
import { PANEL } from "./panel";

/** A plain-English card shown on hover or keyboard focus. */
export function HoverCard({ content, children, align = "start" }: { content: ReactNode; children: ReactNode; align?: "start" | "center" | "end" }) {
  return (
    <H.Root openDelay={300} closeDelay={80}>
      <H.Trigger asChild>{children}</H.Trigger>
      <H.Portal>
        <H.Content align={align} sideOffset={6} className={cn(PANEL, "w-72 p-3 text-xs")}>
          {content}
        </H.Content>
      </H.Portal>
    </H.Root>
  );
}
