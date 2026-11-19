import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GROUPS } from "../shared/services.js";

const css = readFileSync(new URL("../public/style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");

test("chaque ligne utilise une pastille indexée sur le numéro de bus", () => {
  assert.match(app, /lineBadge\.dataset\.line\s*=\s*group\.line/);
  assert.deepEqual([...new Set(GROUPS.map(g => g.line))].sort(), ["163", "175", "178"]);
});

test("couleurs et texte des trois lignes conformes aux champs GTFS IDFM", () => {
  assert.match(css, /\.line\[data-line="163"\]\s*\{\s*background:\s*#DC9600;\s*color:\s*#000000;/);
  assert.match(css, /\.line\[data-line="175"\],\s*\.line\[data-line="178"\]\s*\{\s*background:\s*#0055C8;\s*color:\s*#FFFFFF;/);
});
