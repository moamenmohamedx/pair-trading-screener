import { flexRender, getCoreRowModel, useReactTable, type SortingState, type Updater, type VisibilityState } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PairRow } from "../../server/screen";
import { cn } from "../cn";
import { COLUMNS } from "../columns";
import { pairId, type Sort, type SortKey } from "../filter";
import { HoverCard } from "./ui/hover-card";

const ROW_HEIGHT = 32;

/**
 * The pairs, in the order filter.ts gives them. TanStack Table runs in manual mode: it holds
 * the columns, their visibility and the header-click sort interaction, and draws the cells;
 * filter.ts decides which rows show and in what order. TanStack is given the whole screen once
 * (building its rows takes about 60 ms at 10,000 pairs, too slow to redo on every keystroke),
 * and TanStack Virtual draws only the rows in view.
 */
export function PairTable({
  pairs,
  rows,
  sort,
  onSort,
  columnVisibility,
  selectedId,
  onSelect,
  empty,
}: {
  /** Every pair of the screen. */
  pairs: PairRow[];
  /** The pairs to show, filtered and sorted. */
  rows: PairRow[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  columnVisibility: VisibilityState;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Shown in place of the rows when there are none. */
  empty: ReactNode;
}) {
  const sorting: SortingState = [{ id: sort.key, desc: sort.dir === "desc" }];
  const table = useReactTable({
    data: pairs,
    columns: COLUMNS,
    getRowId: pairId,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualFiltering: true,
    enableSortingRemoval: false,
    enableMultiSort: false,
    sortDescFirst: true,
    state: { sorting, columnVisibility },
    onSortingChange: (updater: Updater<SortingState>) => {
      const [next] = typeof updater === "function" ? updater(sorting) : updater;
      if (next) onSort({ key: next.id as SortKey, dir: next.desc ? "desc" : "asc" });
    },
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  // The rows start below the sticky header, in the same scroll element, and the header covers
  // the top of the view: the virtualiser offsets every row by its height and keeps a selected
  // row clear of it, so ↑/↓ always leave the selected row fully in view.
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useLayoutEffect(() => setHeaderHeight(headerRef.current?.offsetHeight ?? 0), []);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    scrollMargin: headerHeight,
    scrollPaddingStart: headerHeight,
  });

  // The selected row stays in view as ↑/↓ move it.
  const selectedIndex = selectedId === null ? -1 : rows.findIndex((p) => pairId(p) === selectedId);
  useEffect(() => {
    if (selectedIndex >= 0) virtualizer.scrollToIndex(selectedIndex, { align: "auto" });
  }, [selectedIndex, virtualizer]);

  const columns = table.getVisibleLeafColumns();
  const items = virtualizer.getVirtualItems();
  // Row positions count from the top of the scroll element; the spacers count from below the header.
  const before = (items[0]?.start ?? headerHeight) - headerHeight;
  const after = virtualizer.getTotalSize() - ((items[items.length - 1]?.end ?? headerHeight) - headerHeight);

  return (
    <div ref={scrollRef} className="mx-4 mb-4 min-h-0 flex-1 overflow-auto rounded-panel border border-border bg-surface">
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm" style={{ minWidth: table.getTotalSize() }}>
        <thead ref={headerRef}>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const meta = header.column.columnDef.meta!;
                const dir = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    scope="col"
                    style={{ width: header.getSize() }}
                    aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}
                    className={cn(
                      "sticky top-0 z-10 h-9 border-b border-border bg-surface px-3 text-xs font-medium text-text-muted",
                      meta.numeric ? "text-right" : "text-left",
                    )}
                  >
                    <HoverCard
                      align={meta.numeric ? "end" : "start"}
                      content={
                        <>
                          <p>{meta.hint}</p>
                          <p className="mt-1.5 text-text-muted">{meta.statName}</p>
                        </>
                      }
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn("focus-ring motion-state inline-flex items-center gap-1 rounded-control hover:text-text", dir && "text-text")}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span aria-hidden className={cn("num w-2 text-xs", !dir && "invisible")}>
                          {dir === "asc" ? "▲" : "▼"}
                        </span>
                      </button>
                    </HoverCard>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          ) : (
            <>
              {/* Virtualiser spacers: computed heights for the rows out of view. */}
              {before > 0 && <tr aria-hidden style={{ height: before }} />}
              {items.map((item) => {
                const row = table.getRow(pairId(rows[item.index]!));
                const selected = row.id === selectedId;
                return (
                  <tr
                    // Keyed by position in view, so a new filter or sort updates the rows already
                    // drawn rather than building new ones: what keeps it within 50 ms.
                    key={item.index}
                    aria-selected={selected}
                    onClick={() => onSelect(row.id)}
                    className={cn("motion-state h-8 cursor-default hover:bg-surface-2", selected && "bg-surface-2")}
                  >
                    {row.getVisibleCells().map((cell, i) => (
                      <td
                        key={cell.column.id}
                        className={cn(
                          "truncate border-b border-border px-3",
                          cell.column.columnDef.meta?.numeric && "text-right",
                          i === 0 && selected && "shadow-[inset_2px_0_0_var(--color-accent)]",
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {after > 0 && <tr aria-hidden style={{ height: after }} />}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
