import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GROUPS } from "../shared/services.js";

const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");

test("chaque ligne utilise une pastille portant le numéro de bus", () => {
  assert.match(app, /el\("span", "line", group\.line\)/);
  assert.deepEqual([...new Set(GROUPS.map(g => g.line))].sort(), ["163", "175", "178"]);
});

test("couleurs déclarées dans la configuration et repli CSS noir et blanc", () => {
  assert.match(app, /lineBadge\.style\.backgroundColor\s*=\s*group\.badge\.background/);
  assert.match(app, /lineBadge\.style\.color\s*=\s*group\.badge\.color/);
  assert.match(css, /\.line\s*\{[^}]*background:\s*#000;\s*color:\s*#fff;/);
});
