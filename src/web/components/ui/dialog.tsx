import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../cn";
import { PANEL } from "./panel";

/** A centred panel over a dimmed screen; Esc or the close button closes it. */
export function Dialog({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; children: ReactNode }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-bg/80" />
        <D.Content className={cn(PANEL, "fixed top-1/2 left-1/2 flex max-h-[70vh] w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col bg-surface")}>
          <div className="flex items-start justify-between gap-4 border-b border-border p-4">
            <div>
              <D.Title className="text-lg font-semibold">{title}</D.Title>
              <D.Description className="mt-1 text-base text-text-muted">{description}</D.Description>
            </div>
            <D.Close aria-label="Close" className="focus-ring motion-state rounded-control p-1 text-text-muted hover:bg-surface-2 hover:text-text">
              <X size={16} />
            </D.Close>
          </div>
          <div className="min-h-0 overflow-auto p-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
