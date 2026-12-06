import type { Skipped } from "../../server/screen";
import { baseSymbol } from "../format";
import { Dialog } from "./ui/dialog";

/** Every coin left out of the screen, with its reason. */
export function SkippedPanel({ skipped, open, onOpenChange }: { skipped: Skipped[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Skipped coins"
      description={skipped.length === 0 ? "Every coin in the universe was screened." : "These coins were left out of today's screen."}
    >
      {skipped.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {skipped.map((s) => (
            <li key={s.symbol} className="flex gap-4 py-2 text-base">
              <span className="num w-24 shrink-0 text-warn">{baseSymbol(s.symbol)}</span>
              <span className="text-text-muted first-letter:uppercase">{s.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
