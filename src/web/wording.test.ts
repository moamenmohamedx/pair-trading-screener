// The interface describes; it never says buy, sell, long or short (design.md "Plain English").
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

test("no source of the interface says buy, sell, long or short", () => {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(tsx?|css)$/.test(entry.name) && !entry.name.includes(".test.")) {
        for (const m of readFileSync(path, "utf8").matchAll(/\b(buy|sell|long|short)\b/gi)) found.push(`${entry.name}: ${m[0]}`);
      }
    }
  };
  walk(import.meta.dir);
  expect(found).toEqual([]);
});
