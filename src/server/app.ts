import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import type { MarketData } from "./bybit";
import { latestScreen, runScreen } from "./screen";

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
export function createApp(db: Database, market: MarketData): Hono {
  const app = new Hono();
  app.get("/health", (c) => c.text("ok"));
  app.get("/api/screen/latest", (c) => c.json({ screen: latestScreen(db) }));
  // Runs a fresh screen. On failure nothing is written, so the last screen stays as it was.
  app.post("/api/screen/refresh", async (c) => {
    const result = await runScreen(db, market, new Date());
    return result.ok ? c.json({ screen: result.screen }) : c.json({ error: result.reason }, 502);
  });
  return app;
}
