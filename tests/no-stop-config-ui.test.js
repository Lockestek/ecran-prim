import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("configuration des quais retirée de l'interface et des écritures locales", () => {
  const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /Configurer les identifiants PRIM|localStorage\.(?:getItem|setItem)|saveRefs|Chercher les quais IDFM/);
  assert.match(app, /group\.refs/);
  assert.match(app, /Identifiant PRIM non validé/);
});
