import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";

const baseUrl = process.env.WORKER_BASE_URL;
assert.ok(baseUrl && /^https:\/\/[a-z][a-z0-9-]{0,51}-ecran-prim\.helloscript\.workers\.dev\/?$/.test(baseUrl),
  "WORKER_BASE_URL doit être une URL Preview de branche autorisée");
const endpoint = new URL("/api/libre", baseUrl);
console.log("Worker testé : " + endpoint.origin);
const clientId = process.env.CF_ACCESS_CLIENT_ID;
const clientSecret = process.env.CF_ACCESS_CLIENT_SECRET;
assert.ok(clientId && clientSecret, "Configurer CF_ACCESS_CLIENT_ID et CF_ACCESS_CLIENT_SECRET avant les tests API.");
const pairs = new Map();
for (const { line, lineRef, route_id, refs } of GROUPS) {
  for (const ref of refs) {
    const key = lineRef + "|" + normalizeRef(ref);
    if (!pairs.has(key)) pairs.set(key, { line, lineRef, route_id, ref });
  }
}

for (const { line, lineRef, route_id, ref } of pairs.values()) {
  test("API réelle : " + line + " / " + ref, async t => {
    const url = new URL(endpoint);
    if (route_id || !/^[A-Z0-9]{1,8}$/.test(line)) url.searchParams.set("lineRef", lineRef);
    else url.searchParams.set("line", line);
    url.searchParams.set("ref", ref);
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      headers: {
        "CF-Access-Client-Id": clientId,
        "CF-Access-Client-Secret": clientSecret,
        "Accept": "application/json"
      }
    });
    assert.equal(response.status, 200, "HTTP " + response.status + " : " + url);
    const data = await response.json();
    assert.ok(data && typeof data === "object" && !Object.hasOwn(data, "error"), "Erreur API ou réponse JSON invalide");
    assert.equal(data.line, url.searchParams.get("line"), "Ligne retournée incorrecte");
    assert.equal(data.expectedLineRef, lineRef, "LineRef retournée incorrecte");
    assert.equal(data.ref, normalizeRef(ref), "Référence retournée incorrecte");
    assert.ok(Array.isArray(data.passages), "Réponse API invalide : passages absent");
    t.diagnostic("HTTP 200 ; " + data.passages.length + " passage(s)" +
      (data.passages.length === 0 ? " (aucun passage observé, pas une erreur API)" : ""));
  });
}
