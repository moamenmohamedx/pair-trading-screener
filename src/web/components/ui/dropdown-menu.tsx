import { DropdownMenu as M } from "radix-ui";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../cn";
import { PANEL } from "./panel";

/** A menu of on/off items, such as which columns the table shows. */
export function CheckboxMenu({ trigger, label, items }: { trigger: ReactNode; label: string; items: { id: string; text: string; checked: boolean; onChange: (on: boolean) => void }[] }) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content aria-label={label} align="end" sideOffset={6} className={cn(PANEL, "min-w-56 p-1")}>
          {items.map((item) => (
            <M.CheckboxItem
              key={item.id}
              checked={item.checked}
              onCheckedChange={item.onChange}
              onSelect={(e) => e.preventDefault()}
              className="motion-state flex h-8 cursor-default items-center gap-2 rounded-control px-2 text-base text-text outline-none data-[highlighted]:bg-border"
            >
              <span className="flex size-4 items-center justify-center text-accent">
                <M.ItemIndicator>
                  <Check size={14} />
                </M.ItemIndicator>
              </span>
              {item.text}
            </M.CheckboxItem>
          ))}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
