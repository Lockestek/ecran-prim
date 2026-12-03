import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";

const endpoint = "https://prim.14ffffff.com/api/libre";
const pairs = new Map();
for (const { line, refs } of GROUPS) {
  for (const ref of refs) {
    const key = line + "|" + normalizeRef(ref);
    if (!pairs.has(key)) pairs.set(key, { line, ref });
  }
}

for (const { line, ref } of pairs.values()) {
  test("API réelle : " + line + " / " + ref, async t => {
    const url = new URL(endpoint);
    url.searchParams.set("line", line);
    url.searchParams.set("ref", ref);
    const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
    assert.equal(response.status, 200, "HTTP " + response.status + " : " + url);
    const data = await response.json();
    assert.ok(data && typeof data === "object" && !Object.hasOwn(data, "error"), "Erreur API : " + JSON.stringify(data?.error));
    assert.equal(data.line, line, "Ligne retournée incorrecte");
    assert.equal(data.ref, normalizeRef(ref), "Référence retournée incorrecte");
    assert.ok(Array.isArray(data.passages), "Réponse API invalide : passages absent");
    t.diagnostic("HTTP 200 ; " + data.passages.length + " passage(s)" +
      (data.passages.length === 0 ? " (aucun passage observé, pas une erreur API)" : ""));
  });
}
