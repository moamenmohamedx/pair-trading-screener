// Every column of the table, named once: its plain-English name and hover card, its width,
// whether it shows by default and how its cells draw. A column's id is the key filter.ts sorts
// it by; TanStack Table reads this list for headers and visibility, never to sort or filter.
import type { ColumnDef, RowData, VisibilityState } from "@tanstack/react-table";
import type { ReactNode } from "react";
import type { PairRow } from "../server/screen";
import { SETUP_MIN_STRETCH, type Label } from "../stats/score";
import { cn } from "./cn";
import { HoverCard } from "./components/ui/hover-card";
import { Tooltip } from "./components/ui/tooltip";
import type { SortKey } from "./filter";
import {
  CHECKS,
  checkLines,
  formatFull,
  formatHalfLife,
  formatHedgeRatio,
  formatPair,
  formatPValue,
  formatStat,
  formatStretch,
  stretchBar,
  stretchSentence,
} from "./format";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    /** One sentence in plain English. */
    hint: string;
    /** The statistical name, after the sentence. */
    statName: string;
    numeric?: boolean;
    hiddenByDefault?: boolean;
  }
}

/** The label's token colour: the score bar's fill. */
const LABEL_FILL: Record<Label, string> = { Strong: "bg-strong", Moderate: "bg-moderate", Weak: "bg-weak" };
// Pill text: `weak` (#5B6370) is below AA for text, so a Weak pill reads in text-muted.
const LABEL_TEXT: Record<Label, string> = { Strong: "text-strong", Moderate: "text-moderate", Weak: "text-text-muted" };

/** A right-aligned number with its full stored value on hover. */
function Num({ children, full }: { children: ReactNode; full?: string }) {
  const value = <span className="num">{children}</span>;
  return full === undefined ? value : <Tooltip content={<span className="num">{full}</span>}>{value}</Tooltip>;
}

function ScoreCell({ p }: { p: PairRow }) {
  const { total, label } = p.score;
  return (
    <HoverCard
      content={
        <div className="flex flex-col gap-2">
          <p className="font-medium">
            Score <span className="num">{total}</span> of 10, the sum of four checks
          </p>
          {checkLines(p.score).map((c) => (
            <div key={c.key} className="flex gap-3">
              <span className="num w-8 shrink-0 text-right">
                {c.points}/{c.max}
              </span>
              <span>
                <span className="font-medium">{c.name}.</span> <span className="text-text-muted">{c.hint}</span>
              </span>
            </div>
          ))}
        </div>
      }
    >
      <span className="flex items-center justify-end gap-2.5">
        <span className="num w-5 text-right">{total}</span>
        <span className="flex gap-0.5" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={cn("h-3 w-1.5", i < total ? LABEL_FILL[label] : "bg-border")} />
          ))}
        </span>
      </span>
    </HoverCard>
  );
}

function StretchCell({ p }: { p: PairRow }) {
  const up = p.stretch >= 0;
  const half = `${stretchBar(p.stretch) * 50}%`;
  return (
    <Tooltip
      content={
        <span>
          {stretchSentence(p)}. <span className="num text-text-muted">{formatFull(p.stretch)}</span>
        </span>
      }
    >
      <span className="flex items-center justify-end gap-3">
        <span className={cn("num flex items-center gap-1", up ? "text-up" : "text-down", Math.abs(p.stretch) >= SETUP_MIN_STRETCH && "font-bold")}>
          <span aria-hidden className="text-xs">
            {up ? "▲" : "▼"}
          </span>
          {formatStretch(p.stretch)}
        </span>
        {/* −4…+4: the bar grows from the centre line toward its sign. */}
        <span aria-hidden className="relative h-1.5 w-16 bg-surface-2">
          <span className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-border" />
          <span
            className={cn("absolute top-0 h-full", up ? "left-1/2 bg-up" : "right-1/2 bg-down")}
            style={{ width: half }}
          />
        </span>
      </span>
    </Tooltip>
  );
}

const column = (
  id: SortKey,
  header: string,
  // `width` in px is the column's TanStack size; the table spreads any spare width across all.
  meta: NonNullable<ColumnDef<PairRow>["meta"]> & { width?: number },
  cell: (p: PairRow) => ReactNode,
): ColumnDef<PairRow> => ({
  id,
  header,
  // TanStack only offers sorting on a column with an accessor; filter.ts does the sorting.
  accessorFn: (p) => p,
  cell: ({ row }) => cell(row.original),
  size: meta.width ?? 200,
  meta,
});

const check = (key: (typeof CHECKS)[number]["key"], header: string, full?: (p: PairRow) => string) => {
  const c = CHECKS.find((x) => x.key === key)!;
  return column(key, header, { hint: `0 to ${c.max}. ${c.hint}`, statName: `Score check: ${c.name.toLowerCase()}`, width: 110, numeric: true, hiddenByDefault: true }, (p) => (
    <Num full={full?.(p)}>
      {p.score[key]}/{c.max}
    </Num>
  ));
};

export const COLUMNS: ColumnDef<PairRow>[] = [
  column(
    "pair",
    "Pair",
    { hint: "Coin A and coin B. The gap between them is A minus the hedge ratio times B.", statName: "Spread = A − β × B" },
    (p) => <span className="num text-text">{formatPair(p.symbolA, p.symbolB)}</span>,
  ),
  column(
    "score",
    "Score",
    { hint: "0 to 10: how real, lasting and useful the link between the two coins is.", statName: "Relationship score, four checks", width: 150, numeric: true },
    (p) => <ScoreCell p={p} />,
  ),
  column(
    "label",
    "Label",
    { hint: "Strong (8 or more, and the link is real), Moderate (worth watching) or Weak (probably chance).", statName: "Label from the relationship score", width: 110 },
    (p) => (
      <span className={cn("inline-flex h-5 items-center rounded-control border border-border bg-surface-2 px-2 text-xs font-medium", LABEL_TEXT[p.score.label])}>
        {p.score.label}
      </span>
    ),
  ),
  column(
    "stretch",
    "Stretch",
    { hint: "How far apart the pair is now compared with its normal gap. 2 or more either way is unusual.", statName: "z-score of the spread", width: 190, numeric: true },
    (p) => <StretchCell p={p} />,
  ),
  column(
    "halfLife",
    "Days to half-close",
    { hint: "The usual number of days for the gap to close halfway.", statName: "Half-life of mean reversion", width: 150, numeric: true },
    (p) => (
      <Num full={p.halfLife === null ? "the gap does not tend to close" : formatFull(p.halfLife)}>
        <span className={p.halfLife === null ? "text-text-muted" : undefined}>{formatHalfLife(p.halfLife)}</span>
      </Num>
    ),
  ),
  column(
    "beta",
    "Hedge ratio",
    { hint: "For every 1 coin of A, about this many coins of B.", statName: "OLS β, A regressed on B", width: 140, numeric: true },
    (p) => <Num full={formatFull(p.beta)}>{formatHedgeRatio(p.beta)}</Num>,
  ),
  column(
    "pAdjusted",
    "Adjusted p-value",
    { hint: "The chance the link is luck, after allowing for every pair tested. Below 0.05 counts as real.", statName: "Benjamini–Hochberg adjusted p-value", width: 140, numeric: true },
    (p) => <Num full={formatFull(p.pAdjusted)}>{formatPValue(p.pAdjusted)}</Num>,
  ),
  column(
    "stat",
    "Test statistic",
    { hint: "How strongly the gap pulls back to normal; more negative is stronger.", statName: "Engle–Granger ADF statistic", width: 130, numeric: true, hiddenByDefault: true },
    (p) => <Num full={formatFull(p.stat)}>{formatStat(p.stat)}</Num>,
  ),
  column(
    "pValue",
    "Raw p-value",
    { hint: "The chance the link is luck for this pair alone, before allowing for every pair tested.", statName: "MacKinnon p-value", width: 130, numeric: true, hiddenByDefault: true },
    (p) => <Num full={formatFull(p.pValue)}>{formatPValue(p.pValue)}</Num>,
  ),
  check("real", "Real?", (p) => `p-value ${formatFull(p.pValue)}, adjusted ${formatFull(p.pAdjusted)}`),
  check("held", "Held?", (p) => `first half p-value ${formatFull(p.halves[0].pValue)}, second half ${formatFull(p.halves[1].pValue)}`),
  check("speed", "Speed"),
  check("steady", "Steady hedge?", (p) => `first half ${formatFull(p.halves[0].beta)}, second half ${formatFull(p.halves[1].beta)}, whole window ${formatFull(p.beta)}`),
];

/** What the table shows before the owner changes it in the Columns menu. */
export const DEFAULT_VISIBILITY: VisibilityState = Object.fromEntries(COLUMNS.map((c) => [c.id!, !c.meta?.hiddenByDefault]));
