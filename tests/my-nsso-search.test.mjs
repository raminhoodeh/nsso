import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("My nsso search covers job titles and companies from each headline, plus private notes", async () => {
  const table = await readFile(new URL("../src/app/dashboard/components/NetworkTable.tsx", import.meta.url), "utf8");
  assert.match(table, /\[conn\.fullName, conn\.username, conn\.headline, conn\.location, conn\.notes\]/);
  assert.match(table, /Search by name, job, company or place/);
  assert.match(table, /\{conn\.headline && </);
});
