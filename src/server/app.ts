import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import type { MarketData } from "./bybit";
import { latestScreen, runScreen, type Progress } from "./screen";

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
// `screen` sets the screen's window; tests use short ones, the app the default.
export function createApp(db: Database, market: MarketData, screen?: { lookback?: number }): Hono {
  const app = new Hono();
  // Where the running refresh is, or null when none is running. One refresh at a time.
  let progress: Progress | null = null;
  app.get("/health", (c) => c.text("ok"));
  // The latest screen: its cointegrated pairs and how many pairs were tested, nothing more.
  app.get("/api/screen/latest", (c) => c.json({ screen: latestScreen(db) }));
  // Runs a fresh screen and answers when it is saved. On failure nothing is written, so the
  // last screen stays as it was.
  app.post("/api/screen/refresh", async (c) => {
    if (progress !== null) return c.json({ error: "a refresh is already running" }, 409);
    progress = { stage: "listing" };
    try {
      const result = await runScreen(db, market, new Date(), { ...screen, onProgress: (p) => (progress = p) });
      return result.ok ? c.json({ screen: result.screen }) : c.json({ error: result.reason }, 502);
    } finally {
      progress = null;
    }
  });
  // How far the running refresh has got, for the UI to show while it waits.
  app.get("/api/screen/refresh", (c) => c.json({ progress }));
  return app;
}

// Serves the app on localhost only. A refresh against live Bybit takes from seconds to a few minutes and
// sends nothing until it is done, which Bun's default 10-second idle timeout would cut off.
// Each Bybit request has its own 10-second timeout, so the idle timeout is turned off.
export function serve(app: Hono, port: number) {
  return Bun.serve({ port, hostname: "127.0.0.1", idleTimeout: 0, fetch: app.fetch });
}
