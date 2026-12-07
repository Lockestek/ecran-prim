import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { validPreviewUrl } from "../scripts/preview-url.js";

const baseUrl = process.env.WORKER_BASE_URL;
assert.ok(baseUrl && validPreviewUrl(baseUrl, process.env.CF_PREVIEW_SUBDOMAIN, process.env.CF_WORKER_NAME || "ecran-prim"),
  "WORKER_BASE_URL doit être une URL Preview de branche autorisée pour ce Worker");
console.log("Worker testé : " + new URL(baseUrl).origin);
const clientId = process.env.CF_ACCESS_CLIENT_ID;
const clientSecret = process.env.CF_ACCESS_CLIENT_SECRET;
assert.ok(clientId && clientSecret, "Configurer CF_ACCESS_CLIENT_ID et CF_ACCESS_CLIENT_SECRET avant les tests API.");

async function get(path, params = {}) {
  const url = new URL(path, baseUrl);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000), redirect: "error",
    headers: {
      "CF-Access-Client-Id": clientId,
      "CF-Access-Client-Secret": clientSecret,
      "Accept": "application/json"
    }
  });
  assert.equal(response.status, 200, "HTTP " + response.status + " : " + url);
  assert.match(response.headers.get("content-type") || "", /application\/json/i);
  const data = await response.json();
  assert.ok(data && typeof data === "object" && !Array.isArray(data) && !Object.hasOwn(data, "error"), "Erreur API ou réponse JSON invalide");
  return data;
}

function checkLibre(data, ref) {
  assert.equal(data.ref, ref);
  assert.equal(data.line, null);
  assert.equal(data.expectedLineRef, null);
  assert.deepEqual(data.expectedLineRefs, []);
  assert.ok(Number.isFinite(Date.parse(data.fetchedAt)));
  assert.ok(Number.isInteger(data.totalVisits) && data.totalVisits >= 0);
  assert.ok(Array.isArray(data.passages));
  assert.ok(Array.isArray(data.observedLines));
  assert.ok(Array.isArray(data.destinations));
  assert.equal(data.matchedVisits, data.passages.length);
  assert.ok(data.matchedVisits <= data.totalVisits);
  assert.equal(data.truncated, false);
  for (const p of data.passages) {
    assert.ok(p && typeof p === "object");
    for (const key of ["lineRef", "publishedLineName", "directionName", "destinationName", "destinationDisplay",
      "expectedDepartureTime", "expectedArrivalTime", "aimedDepartureTime", "departureStatus"]) {
      assert.ok(Object.hasOwn(p, key), "Champ passage absent : " + key);
    }
  }
}

function report(t, data) {
  t.diagnostic("HTTP 200 ; " + data.passages.length + " passage(s)" +
    (data.passages.length === 0 ? " (aucun passage observé, pas une erreur API)" : ""));
}

const quays = new Set(GROUPS.flatMap(group => group.stop_id.map(normalizeRef)));

test("T10 — API réelle : configuration de la preview conforme au commit", async () => {
  const data = await get("/api/config");
  assert.deepEqual(data.groups, GROUPS);
  assert.deepEqual(data.display, BOARD_CONFIG.display);
  assert.equal(data.keyConfigured, true);
  for (const [key, min, max] of [
    ["refreshSeconds", 60, 3600], ["autoRefreshActiveMinutes", 1, 1440], ["libreCacheSeconds", 0, 3600]
  ]) assert.ok(Number.isInteger(data[key]) && data[key] >= min && data[key] <= max, key);
});

for (const ref of quays) {
  test("T11 — API réelle : quai entier " + ref, async t => {
    const data = await get("/api/libre", { ref });
    checkLibre(data, ref);
    assert.equal(data.matchedVisits, data.totalVisits);
    report(t, data);
  });
}
