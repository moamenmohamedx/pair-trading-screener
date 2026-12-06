import { join } from "node:path";
import { serveStatic } from "hono/bun";
import { createApp, serve } from "./app";
import { bybitClient } from "./bybit";
import { openDb } from "./db";

// Production mode: one process serves the API and the built UI from dist/.
const port = Number(process.env.PORT ?? 3000);
const dataDir = process.env.DATA_DIR ?? "data";
const db = openDb(join(dataDir, "app.db"));
const app = createApp(db, bybitClient());
app.use("/*", serveStatic({ root: "./dist" }));
app.get("*", serveStatic({ path: "./dist/index.html" }));

serve(app, port);
console.log(`App on http://127.0.0.1:${port}`);
