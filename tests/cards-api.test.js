import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS } from "../shared/services.js";
import { busRoutesForLine, lineRefForRoute, normalizeLineName } from "../shared/idfm-lines.js";
import { normalizeRef } from "../shared/siri.js";

const baseUrl = process.env.WORKER_BASE_URL;
assert.ok(baseUrl && /^https:\/\/[a-z][a-z0-9-]{0,51}-ecran-prim\.helloscript\.workers\.dev\/?$/.test(baseUrl),
  "WORKER_BASE_URL doit être une URL Preview de branche autorisée");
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

function checkLibre(data, ref, line, expectedRefs) {
  assert.equal(data.ref, ref);
  assert.equal(data.line, line);
  assert.equal(data.expectedLineRef, expectedRefs.length === 1 ? expectedRefs[0] : null);
  assert.deepEqual([...data.expectedLineRefs].sort(), [...expectedRefs].sort());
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

const pairs = new Map();
const quays = new Set();
const names = new Map();
for (const { line, lineRef, refs } of GROUPS) {
  for (const raw of refs) {
    const ref = normalizeRef(raw);
    quays.add(ref);
    pairs.set(lineRef + "|" + ref, { lineRef, ref });
    const name = line.trim().toUpperCase();
    if (/^[A-Z0-9]{1,8}$/.test(name)) names.set(name + "|" + ref, { name, ref });
  }
}

test("API réelle : configuration de la preview conforme au commit", async () => {
  const data = await get("/api/config");
  assert.deepEqual(data.groups, GROUPS);
  assert.deepEqual(data.display, BOARD_CONFIG.display);
  assert.equal(data.keyConfigured, true);
  for (const [key, min, max] of [
    ["refreshSeconds", 60, 3600], ["autoRefreshActiveMinutes", 1, 1440], ["libreCacheSeconds", 0, 3600]
  ]) assert.ok(Number.isInteger(data[key]) && data[key] >= min && data[key] <= max, key);
});

for (const ref of quays) {
  test("API réelle : quai entier " + ref, async t => {
    const data = await get("/api/libre", { ref });
    checkLibre(data, ref, null, []);
    assert.equal(data.matchedVisits, data.totalVisits);
    report(t, data);
  });
}

for (const { lineRef, ref } of pairs.values()) {
  test("API réelle : filtre LineRef " + lineRef + " / " + ref, async t => {
    const data = await get("/api/libre", { ref, lineRef });
    checkLibre(data, ref, null, [lineRef]);
    assert.ok(data.passages.every(p => p.lineRef === lineRef), "Passage d'une autre ligne");
    report(t, data);
  });
}

for (const { name, ref } of names.values()) {
  test("API réelle : filtre numéro " + name + " / " + ref, async t => {
    const expectedRefs = busRoutesForLine(name).map(lineRefForRoute);
    const data = await get("/api/libre", { ref, line: name });
    checkLibre(data, ref, name, expectedRefs);
    for (const p of data.passages) {
      // Même repli que le contrat SIRI : un nom publié sans LineRef est
      // acceptable uniquement si la résolution n'est pas ambiguë.
      const publishedMatches = normalizeLineName(p.publishedLineName) === normalizeLineName(name);
      assert.ok(expectedRefs.length
        ? (p.lineRef ? expectedRefs.includes(p.lineRef) : expectedRefs.length === 1 && publishedMatches)
        : publishedMatches, "Passage d'une autre ligne");
    }
    report(t, data);
  });
}
