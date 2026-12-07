import type { VisibilityState } from "@tanstack/react-table";
import { ChevronDown, Columns3, Search, X, Zap } from "lucide-react";
import { forwardRef } from "react";
import { LABELS, type Label } from "../../stats/score";
import { COLUMNS } from "../columns";
import { activeChips, NO_FILTERS, removeChip, setupsOn, type Chip, type Filters } from "../filter";
import { Button } from "./ui/button";
import { CheckboxMenu } from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { Popover } from "./ui/popover";
import { Slider } from "./ui/slider";
import { Toggle, ToggleGroup, ToggleGroupItem } from "./ui/toggle";
import { Tooltip } from "./ui/tooltip";

/** A minimum set on a slider; 0 means no limit, as a blank filter does. */
function MinimumControl({ name, value, max, step, onChange }: { name: string; value: string; max: number; step: number; onChange: (v: string) => void }) {
  const n = value.trim() === "" ? 0 : Number(value);
  return (
    <Popover
      label={`Minimum ${name.toLowerCase()}`}
      trigger={
        <Button className={n > 0 ? "border-accent text-accent" : "text-text-muted"}>
          {name} ≥ <span className="num">{n > 0 ? n : "any"}</span>
          <ChevronDown size={14} aria-hidden />
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between text-base">
          <span className="text-text-muted">Minimum {name.toLowerCase()}</span>
          <span className="num">{n > 0 ? n : "any"}</span>
        </div>
        <Slider label={`Minimum ${name.toLowerCase()}`} value={n} min={0} max={max} step={step} onChange={(v) => onChange(v === 0 ? "" : String(v))} />
      </div>
    </Popover>
  );
}

/** The active filters as removable chips, and Clear all. */
export function Chips({ chips, onChange }: { chips: Chip[]; onChange: (update: (f: Filters) => Filters) => void }) {
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <span key={c.key} className="inline-flex h-6 items-center gap-1 rounded-control border border-border bg-surface-2 pr-1 pl-2 text-xs">
          {c.text}
          <button
            type="button"
            aria-label={`Remove ${c.text}`}
            onClick={() => onChange((f) => removeChip(f, c.key))}
            className="focus-ring motion-state rounded-control p-0.5 text-text-muted hover:bg-border hover:text-text"
          >
            <X size={12} aria-hidden />
          </button>
        </span>
      ))}
      <Button variant="ghost" className="h-6 px-2 text-xs" onClick={() => onChange(() => NO_FILTERS)}>
        Clear all
      </Button>
    </div>
  );
}

interface FilterBarProps {
  filters: Filters;
  onChange: (update: (f: Filters) => Filters) => void;
  onSetups: (on: boolean) => void;
  rowCount: string;
  /** Said after Enter on a row, read out politely. */
  note: string | null;
  columnVisibility: VisibilityState;
  onColumnVisibility: (v: VisibilityState) => void;
}

/** The Setups toggle, every filter, the active chips and the live row count. */
export const FilterBar = forwardRef<HTMLInputElement, FilterBarProps>(
  ({ filters, onChange, onSetups, rowCount, note, columnVisibility, onColumnVisibility }, searchRef) => {
    const set = (key: keyof Filters) => (value: string) => onChange((f) => ({ ...f, [key]: value }));
    return (
      <section aria-label="Filters" className="flex shrink-0 flex-col gap-2 px-4 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tooltip content="Strong pairs stretched 2 or more either way, most stretched first. Key: S">
            <Toggle pressed={setupsOn(filters)} onPressedChange={onSetups} aria-keyshortcuts="S">
              <Zap size={14} aria-hidden />
              Setups
            </Toggle>
          </Tooltip>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <MinimumControl name="Stretch" value={filters.minStretch} max={4} step={0.5} onChange={set("minStretch")} />
          <MinimumControl name="Score" value={filters.minScore} max={10} step={1} onChange={set("minScore")} />
          <ToggleGroup
            type="single"
            aria-label="Label"
            value={filters.label}
            onValueChange={(v) => set("label")(v as Label | "")}
            className="flex gap-1"
          >
            {LABELS.map((l) => (
              <ToggleGroupItem key={l} value={l}>
                {l}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <label className="flex items-center gap-1.5 text-base text-text-muted">
            Days to half-close
            <Input
              inputMode="decimal"
              aria-label="Days to half-close, from"
              placeholder="from"
              value={filters.minHalfLife}
              onChange={(e) => set("minHalfLife")(e.target.value)}
              className="num w-16"
            />
            <span aria-hidden>–</span>
            <Input
              inputMode="decimal"
              aria-label="Days to half-close, to"
              placeholder="to"
              value={filters.maxHalfLife}
              onChange={(e) => set("maxHalfLife")(e.target.value)}
              className="num w-16"
            />
          </label>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted" aria-hidden />
            <Input
              ref={searchRef}
              type="search"
              aria-label="Coin search"
              aria-keyshortcuts="/"
              placeholder="Coin, e.g. BTC"
              value={filters.coin}
              onChange={(e) => set("coin")(e.target.value)}
              className="w-44 pr-7 pl-8 [&::-webkit-search-cancel-button]:appearance-none"
            />
            <kbd className="num pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-text-muted">/</kbd>
          </div>
          <div className="ml-auto">
            <CheckboxMenu
              label="Columns"
              trigger={
                <Button className="text-text-muted">
                  <Columns3 size={14} aria-hidden />
                  Columns
                </Button>
              }
              items={COLUMNS.filter((c) => c.id !== "pair").map((c) => ({
                id: c.id!,
                text: String(c.header),
                checked: columnVisibility[c.id!] ?? true,
                onChange: (on) => onColumnVisibility({ ...columnVisibility, [c.id!]: on }),
              }))}
            />
          </div>
        </div>
        <div className="flex min-h-6 items-center gap-4">
          <Chips chips={activeChips(filters)} onChange={onChange} />
          <p aria-live="polite" className="ml-auto flex items-center gap-4 text-xs text-text-muted">
            {note && <span className="text-text">{note}</span>}
            <span className="num">{rowCount}</span>
          </p>
        </div>
      </section>
    );
  },
);
FilterBar.displayName = "FilterBar";
