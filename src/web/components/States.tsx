import { SearchX } from "lucide-react";
import type { ReactNode } from "react";
import type { Progress } from "../../server/screen";
import type { Chip, Filters } from "../filter";
import { formatCount, progressText } from "../format";
import { Chips } from "./FilterBar";
import { Button } from "./ui/button";

/** Before the first refresh: what the app does, and the one thing to do. */
export function FirstRun({ busy, progress, onRun }: { busy: boolean; progress: Progress | null; onRun: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <div className="flex w-[440px] flex-col items-start gap-4 rounded-panel border border-border bg-surface p-6">
        <h2 className="text-xl font-semibold">No screen yet</h2>
        <p className="text-base text-text-muted">
          Pair Screener tests every pair of crypto Bybit USDT perpetuals for a lasting link on daily closes,
          and shows how far apart each linked pair is today.
        </p>
        <Button variant="primary" onClick={onRun} disabled={busy}>
          {progress ? `${progressText(progress)}…` : busy ? "Screening…" : "Run first screen"}
        </Button>
      </div>
    </div>
  );
}

/** While the last screen loads: the table's shape, still. */
export function LoadingRows() {
  return (
    <div aria-busy="true" aria-label="Loading the last screen" className="mx-4 my-4 flex flex-1 flex-col overflow-hidden rounded-panel border border-border bg-surface">
      <div className="h-9 border-b border-border" />
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="flex h-8 items-center gap-6 border-b border-border px-3">
          <span className="h-3 w-28 rounded-control bg-surface-2" />
          <span className="h-3 w-20 rounded-control bg-surface-2" />
          <span className="h-3 w-14 rounded-control bg-surface-2" />
          <span className="h-3 w-24 rounded-control bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <SearchX size={20} className="text-text-muted" aria-hidden />
      <p className="text-lg font-medium">{title}</p>
      {children}
    </div>
  );
}

/** No row passes the filters: say so, and show the way back. */
export function NoMatches({ chips, onChange }: { chips: Chip[]; onChange: (update: (f: Filters) => Filters) => void }) {
  return (
    <Empty title="No pairs match these filters">
      <Chips chips={chips} onChange={onChange} />
    </Empty>
  );
}

/** Setups is on and there is none today: calm, not an error. */
export function NoSetups({ strong, onOff }: { strong: number; onOff: () => void }) {
  return (
    <Empty title="No setups today">
      <p className="text-base text-text-muted">
        {formatCount(strong)} pairs are Strong but none are stretched past 2.
      </p>
      <Button onClick={onOff}>Show every pair</Button>
    </Empty>
  );
}
