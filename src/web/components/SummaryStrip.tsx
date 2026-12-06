import type { ReactNode } from "react";
import { cn } from "../cn";
import { formatCount } from "../format";
import type { ScreenCounts } from "../summary";

function Tile({ value, caption, onClick, className, anchor }: { value: number; caption: ReactNode; onClick: () => void; className?: string; anchor?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focus-ring motion-state flex min-w-0 flex-col items-start gap-1 rounded-panel border border-border bg-surface px-4 py-3 text-left hover:bg-surface-2"
    >
      <span className={cn("num font-semibold", anchor ? "text-3xl" : "text-xl", className)}>{formatCount(value)}</span>
      <span className="text-xs text-text-muted">{caption}</span>
    </button>
  );
}

/** Today's answer before any table: four tiles, each applying its filter. */
export function SummaryStrip({
  counts,
  onSetups,
  onStrong,
  onAll,
  onSkipped,
}: {
  counts: ScreenCounts;
  onSetups: () => void;
  onStrong: () => void;
  onAll: () => void;
  onSkipped: () => void;
}) {
  return (
    <section aria-label="Today's summary" className="grid shrink-0 grid-cols-[2fr_1fr_1fr_1fr] gap-3 px-4 pt-4">
      <Tile
        anchor
        value={counts.setups}
        className="text-accent"
        onClick={onSetups}
        caption={
          counts.setups === 0
            ? `No setups today. ${formatCount(counts.strong)} pairs are Strong but none are stretched past 2.`
            : "Setups today: Strong pairs stretched 2 or more either way"
        }
      />
      <Tile value={counts.strong} onClick={onStrong} caption="Strong pairs" />
      <Tile value={counts.cointegrated} onClick={onAll} caption={`Cointegrated pairs, of ${formatCount(counts.tested)} tested`} />
      <Tile value={counts.skipped} className={counts.skipped > 0 ? "text-warn" : undefined} onClick={onSkipped} caption="Skipped coins" />
    </section>
  );
}
