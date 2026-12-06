# Design standard: Pair Screener

The interface is a **professional trading terminal**: dark, dense, calm and fast, in the class of Bloomberg Terminal, TradingView and Linear. Every screen is built and reviewed against this document. A change that works but breaks this standard is not done.

## Principles

1. **The answer first.** The owner opens the app to learn "is there a setup today?". The first thing on screen answers it: the number of setups and the best ones, before any table.
2. **Calm, not loud.** One accent colour. Green and red carry only one meaning, the direction of the stretch, and nothing else. No gradients, no glow, no decoration that carries no information.
3. **Numbers are the interface.** Every number is aligned, tabular and readable at a glance. Units and meaning are one hover away, in plain English.
4. **Dense but breathable.** Many rows fit on screen, but each row reads cleanly: a clear rhythm, quiet dividers, strong alignment.
5. **Instant.** Filtering, sorting and search respond within 50 ms, with no visible wait, even at 10,000 rows. Refresh shows real progress, not a frozen page.
6. **Honest states.** Loading, empty, error, stale data and skipped coins each have a designed state that says what happened and what to do.

## Tokens

Defined once as CSS variables (Tailwind v4 `@theme`) and never hard-coded in components.

| Token | Value | Use |
|---|---|---|
| `bg` | `#0B0D10` | App canvas |
| `surface` | `#12151A` | Panels, table, cards |
| `surface-2` | `#181C22` | Hover rows, inputs, menus |
| `border` | `#232831` | Dividers, 1 px only |
| `text` | `#E6E8EB` | Primary text and numbers |
| `text-muted` | `#8A93A0` | Labels, secondary text |
| `text-faint` | `#5B6370` | Disabled, hints |
| `accent` | `#2DD4BF` (teal) | Focus, selection, primary action, links |
| `up` | `#22C55E` | Positive stretch (A rich vs B) |
| `down` | `#EF4444` | Negative stretch (A cheap vs B) |
| `strong` | `#2DD4BF` | Strong label |
| `moderate` | `#F59E0B` | Moderate label |
| `weak` | `#5B6370` | Weak label |
| `warn` | `#F59E0B` | Stale data, skipped coins |
| `danger` | `#EF4444` | Errors |

Every text and background pair meets WCAG AA contrast (4.5:1 for body text, 3:1 for large text and UI parts).

- **Type:**
  - **Inter** for interface text.
  - **JetBrains Mono** with tabular figures for every number, symbol and date.
  - Both fonts are bundled with the app (no font CDN; the app is local only).
  - Sizes: 12 / 13 / 14 / 16 / 20 / 28 px. Table text is 13 px.
- **Spacing:** a 4 px grid. Radius is 6 px for controls and 8 px for panels.
- **Motion:** 120–180 ms ease-out, only for state changes (hover, open, sort). Nothing moves on its own. Motion is off when the OS asks for reduced motion.

## Layout

At 1280 × 800, from the top:

1. **Top bar** (48 px).
   - Left: product name.
   - Centre: the data date, the lookback window and the universe ("546 coins · 148,785 pairs tested · 1,204 cointegrated · 180 days · closes to 5 Dec 2026"). When the data date is older than the latest daily close, it is shown in `warn` with "stale".
   - Right: **Refresh**, with live progress while running ("Fetching 37/100…", then "Testing pairs…").
2. **Summary strip.** Four quiet stat tiles: Setups today, Strong pairs, Cointegrated pairs (of pairs tested), Skipped coins. Clicking a tile applies its filter. The Setups tile is the visual anchor (accent colour, largest number).
3. **Filter bar.**
   - The **Setups** preset as a toggle, minimum |stretch|, minimum score, label chips, days-to-half-close range and coin search.
   - Active filters show as removable chips with a "Clear all".
   - The row count updates live ("Showing 7 of 1,204 cointegrated pairs"). Non-cointegrated pairs are never listed.
4. **The table.** Fills the remaining height. The header is sticky; rows are virtualised.

## The table

- **Columns, in order:** Pair · Score · Label · Stretch · Days to half-close · Hedge ratio · Adjusted p-value. The statistical columns (test statistic, raw p-value) are hidden by default and can be turned on from a "Columns" menu.
- **Pair:** `ETH / BTC` in mono, base symbols only (no `USDT`).
- **Score:** the number (0–10) plus a 10-segment bar, filled in the label's colour. Hover shows the four checks and their points in plain English.
- **Label:** a small pill (Strong, Moderate, Weak) in its token colour.
- **Stretch:**
  - signed, two decimals, coloured `up`/`down`, with a ▲/▼ glyph so colour is never the only signal;
  - |stretch| ≥ 2 is bold;
  - a thin inline bar shows the size on a −4…+4 scale.
- **Numbers:** right-aligned, tabular, never scientific notation. A full-precision value is available on hover.
- **Rows:** 32 px tall, with a hover highlight (`surface-2`). A selected row gets a 2 px accent bar on its left edge.
- **Sorting:** clicking a header sorts; a second click reverses. The sorted column shows its arrow. The default sort is |stretch|, descending.
- **Keyboard:**
  - `↑`/`↓` move the selection and `Enter` opens the pair.
  - `/` focuses search and `S` toggles Setups.
  - `Esc` clears search, or closes the open panel.
  - Every control is reachable by Tab, with a visible accent focus ring.
- **Width:** the table works at 1280 px wide and scrolls horizontally below that.

## States

- **First run (no screen yet):** a centred panel explains in one sentence what the app does, with a primary "Run first screen" button.
- **Refreshing:** the last screen stays visible and usable, and the top bar shows progress. When the refresh finishes, the new screen replaces the old one without a page jump.
- **Refresh failed:** an inline banner under the top bar says what failed in plain English ("Bybit did not answer. Showing your last screen from 5 Dec.") and offers Retry. It is never a browser alert.
- **No rows after filtering:** "No pairs match these filters", with the active filters and "Clear all".
- **No setups today:** "No setups today. 42 pairs are Strong but none are stretched past 2." It is calm, not an error.
- **Skipped coins:** the Skipped tile opens a panel listing each coin with its reason ("Only 96 days of history").

## Plain English

- Every column header has a hover card: one sentence in plain English, then the statistical name in `text-faint`.
- The interface never says buy, sell, long or short. It describes: "ETH is unusually expensive against BTC".
- Dates are written as "5 Dec 2026". Days are written as "9 days", not "9.0".

## Stack for the interface

- Tailwind CSS v4 for the tokens and styling. No inline `style=` except for computed widths.
- shadcn/ui on Radix for the menu, popover, hover card, dialog, toggle, slider and tooltip. Each one is themed with the tokens above.
- TanStack Table for sorting and filtering. TanStack Virtual for the rows.
- lucide-react for icons.
- TradingView `lightweight-charts` for every chart (Phase 3 onwards).

## How a change is checked against this

- **Screenshot check:** the product review opens the app at 1280 × 800 and at 1920 × 1080 and checks the layout, states and keyboard paths above. It attaches screenshots of the main screen, a filtered state and an empty state.
- **Contrast check:** every token pair in use meets WCAG AA.
- **Speed check:** with 10,000 rows loaded, typing in search, toggling Setups and sorting each update the table within 50 ms.
