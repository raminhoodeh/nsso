import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

test("nsso can be installed to a home screen with its own icons", async () => {
  const manifest = await readFile(new URL("../src/app/manifest.ts", import.meta.url), "utf8");
  assert.match(manifest, /display: 'standalone'/);
  for (const icon of ["icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png"]) {
    assert.ok((await stat(new URL(`../public/icons/${icon}`, import.meta.url))).size > 1000, icon);
  }
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /appleWebApp: \{ capable: true/);
});
