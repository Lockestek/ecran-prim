import test from "node:test";
import assert from "node:assert/strict";
import { inspectStopMonitoring } from "../shared/test-ref.js";
import worker from "../worker/src/index.js";

const at = "2026-11-19T22:00:00.000Z";
const visit = (lineRef, destination, publishedLineName = null) => ({
  MonitoringRef: { value: "STIF:StopPoint:Q:471433:" },
  MonitoredVehicleJourney: {
    LineRef: { value: lineRef },
    ...(publishedLineName ? { PublishedLineName: [{ value: publishedLineName }] } : {}),
    DirectionName: [{ value: destination }],
    MonitoredCall: { ExpectedDepartureTime: at, DestinationDisplay: [{ value: destination }] }
  }
});
const siri = (visits) => ({
  Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: visits }] } }
});

test("diagnostic 175 : récupère les directions sans groupe prédéfini", () => {
  const result = inspectStopMonitoring(siri([
    visit("STIF:Line::C01196:", "Porte de Saint-Cloud"),
    visit("STIF:Line::C01196:", "Les Bruyères"),
    visit("STIF:Line::C01199:", "La Défense")
  ]), "175");
  assert.equal(result.totalVisits, 3);
  assert.equal(result.matchedVisits, 2);
  assert.deepEqual(result.destinations, ["Porte de Saint-Cloud", "Les Bruyères"]);
  assert.equal(result.passages[0].monitoringRef, "STIF:StopPoint:Q:471433:");
  assert.equal(result.passages[0].expectedDepartureTime, at);
  assert.equal(result.observedLines.length, 2);
});

test("nom de ligne publié : permet de diagnostiquer des lignes non déclarées", () => {
  const result = inspectStopMonitoring(siri([
    visit("IDFM:Line:other:", "Gare centrale", "N24")
  ]), "N24");
  assert.equal(result.expectedLineRef, null);
  assert.equal(result.matchedVisits, 1);
});

test("un quai sans passage est un résultat valide", () => {
  const result = inspectStopMonitoring(siri([]), "175");
  assert.equal(result.matchedVisits, 0);
  assert.match(result.note, /ne prouve pas/);
});

test("refuse un contenu SIRI mal formé", () => {
  assert.throws(() => inspectStopMonitoring({}, "175"), /FORMAT_SIRI_INVALIDE/);
  assert.throws(() => inspectStopMonitoring({
    Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: {} }] } }
  }, "175"), /FORMAT_SIRI_INVALIDE/);
});

test("route /api/test-ref : appel PRIM et filtrage sans group", async () => {
  const previousFetch = globalThis.fetch;
  const previousCaches = globalThis.caches;
  const pending = [];
  let fetchCount = 0;
  let cacheRequest;
  globalThis.caches = { default: {
    match: async (request) => { cacheRequest = request; return null; },
    put: async () => {}
  } };
  globalThis.fetch = async (url, options) => {
    fetchCount += 1;
    const upstream = new URL(url);
    assert.equal(upstream.pathname, "/marketplace/stop-monitoring");
    assert.equal(upstream.searchParams.get("MonitoringRef"), "STIF:StopPoint:Q:471433:");
    assert.equal(options.headers.apikey, "secret-unit-test");
    return new Response(JSON.stringify(siri([
      visit("STIF:Line::C01196:", "Porte de Saint-Cloud"),
      visit("STIF:Line::C01199:", "La Défense")
    ])), {status: 200, headers: {"Content-Type": "application/json"}});
  };
  try {
    const response = await worker.fetch(
      new Request("https://example.test/api/test-ref?line=175&ref=IDFM:471433"),
      {PRIM_API_KEY: "secret-unit-test"}, {waitUntil: p => pending.push(p)}
    );
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.ref, "STIF:StopPoint:Q:471433:");
    assert.equal(data.line, "175");
    assert.equal(data.matchedVisits, 1);
    assert.deepEqual(data.destinations, ["Porte de Saint-Cloud"]);
    assert.equal(data.passages.length, 1);
    assert.equal(data.PRIM_API_KEY, undefined);
    assert.equal(fetchCount, 1);
    assert.equal(new URL(cacheRequest.url).searchParams.get("ref"), "STIF:StopPoint:Q:471433:");
    await Promise.all(pending);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  }
});

test("route /api/test-ref : validation de line et ref", async () => {
  const env = { PRIM_API_KEY: "any" };
  const ctx = {waitUntil() {}};
  const a = await worker.fetch(new Request("https://example.test/api/test-ref?line=175&ref=javascript:alert(1)"), env, ctx);
  const b = await worker.fetch(new Request("https://example.test/api/test-ref?ref=IDFM:471433"), env, ctx);
  const c = await worker.fetch(new Request("https://example.test/api/test-ref?line=175&ref=IDFM:471433", {method:"POST"}), env, ctx);
  assert.equal(a.status, 400);
  assert.equal((await a.json()).error, "REFERENCE_ARRET_INVALIDE");
  assert.equal(b.status, 400);
  assert.equal((await b.json()).error, "LIGNE_INVALIDE");
  assert.equal(c.status, 405);
});
