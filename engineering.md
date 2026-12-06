# Engineering

- **One command checks everything:** `bun run check` runs type checks and every test. Every change keeps it green.
- **Tests:** every behavior change comes with a test that fails without it. Tests are `*.test.ts` beside the code, run by `bun test`. API tests call the Hono app directly against a temporary SQLite file, with a fake Bybit client.
- **Statistics are proven, not eyeballed:** every function in `src/stats/` has a test that compares its output with the committed reference answers in `reference/` within the tolerance in `architecture.md`. A new or changed statistic updates `reference/generate.py` and its answers in the same pull request.
- **No look-ahead:** any function that computes a value for a day takes only data up to that day; a test proves it by showing that appending later data doesn't change the result.
- **Pure statistics:** `src/stats/` does no I/O, no clock reads and no randomness without a seed passed in.
- **Runs everywhere:** commands and scripts work on Windows, macOS and Linux, and CI runs the checks on Linux and Windows. No bash-only scripts in the app, and no hard-coded paths or path separators. Tests close every file and database handle before deleting their temporary folders (Windows refuses to delete an open file).
- **Dependencies:** add one only when it removes real work. Say why in the pull request. No statistics library replaces a tested function without the reference tests still passing.
- **Data:** never commit `data/`. Schema changes are additive.
- **Failures are never silent:** a failed fetch or refresh shows an error in the UI and keeps the last screen. A coin left out is listed with its reason. Once a screen is saved, a failed follow-up write (an event) is logged, not reported as a failed refresh.
- **UI state follows the server:** after each request, update the screen from what the server returned (or a functional state update), never from a copy taken before the request.
- **Event and status names live in one list** (`EVENT_TYPES` in `src/server/db.ts`); code imports it rather than typing the strings.
- **Numbers on screen:** show a value with enough digits to compare with the reference answers on hover or in the detail view; rounding is for display only, never for storage.
- **UI:** every screen follows `design.md` (tokens, layout, states, keyboard, plain English); the product review checks it with screenshots. The table works at 1280 px wide and scrolls horizontally below that; every control is reachable by keyboard.
- **Small changes:** one outcome per pull request.
