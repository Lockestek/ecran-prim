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

test("route /api/libre : appel PRIM et filtrage sans group", async () => {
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
      new Request("https://example.test/api/libre?line=175&ref=IDFM:471433"),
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

test("route /api/libre : validation de line et ref", async () => {
  const env = { PRIM_API_KEY: "any" };
  const ctx = {waitUntil() {}};
  const a = await worker.fetch(new Request("https://example.test/api/libre?line=175&ref=javascript:alert(1)"), env, ctx);
  const b = await worker.fetch(new Request("https://example.test/api/libre?ref=IDFM:471433"), env, ctx);
  const c = await worker.fetch(new Request("https://example.test/api/libre?line=175&ref=IDFM:471433", {method:"POST"}), env, ctx);
  assert.equal(a.status, 400);
  assert.equal((await a.json()).error, "REFERENCE_ARRET_INVALIDE");
  assert.equal(b.status, 400);
  assert.equal((await b.json()).error, "LIGNE_INVALIDE");
  assert.equal(c.status, 405);
});

test("cache /api/libre : TTL runtime, isolation des politiques et désactivation", async () => {
  const previousFetch = globalThis.fetch;
  const previousCaches = globalThis.caches;
  const entries = new Map();
  const keys = [];
  let primCalls = 0;
  globalThis.caches = { default: {
    match: async request => {
      keys.push(new URL(request.url));
      return entries.get(request.url)?.clone() || null;
    },
    put: async (request, response) => { entries.set(request.url, response.clone()); }
  } };
  globalThis.fetch = async () => {
    primCalls++;
    return new Response(JSON.stringify(siri([])), { status: 200 });
  };
  const url = "https://example.test/api/libre?line=175&ref=IDFM:471433";
  async function read(ttl) {
    const pending = [];
    const response = await worker.fetch(
      new Request(url), { PRIM_API_KEY: "test", LIBRE_CACHE_TTL_SECONDS: ttl },
      { waitUntil: promise => pending.push(promise) }
    );
    const body = await response.json();
    await Promise.all(pending);
    assert.equal(body.line, "175");
    return response;
  }
  try {
    assert.equal((await read("120")).headers.get("Cache-Control"), "public, max-age=120");
    await read("120");
    assert.equal(primCalls, 1, "TTL 120 : deuxième appel servi du cache");
    assert.equal(keys[0].searchParams.get("_cache_ttl"), "120");

    assert.equal((await read("240")).headers.get("Cache-Control"), "public, max-age=240");
    await read("240");
    assert.equal(primCalls, 2, "TTL modifié : cache distinct");
    assert.equal(keys[2].searchParams.get("_cache_ttl"), "240");

    assert.equal((await read("0")).headers.get("Cache-Control"), "no-store");
    await read("0");
    assert.equal(primCalls, 4, "TTL 0 : aucune lecture ni écriture du cache");
    assert.equal(entries.size, 2);

    assert.equal((await read("-1")).headers.get("Cache-Control"), "public, max-age=120");
    assert.equal(primCalls, 4, "valeur incorrecte : repli sur le cache 120 s");
    assert.ok(keys.every(key => key.searchParams.get("ref") === "STIF:StopPoint:Q:471433:"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  }
});

test("le TTL de /api/libre ne modifie pas celui de /api/passages", async () => {
  const previousFetch = globalThis.fetch;
  const previousCaches = globalThis.caches;
  globalThis.caches = { default: { match: async () => null, put: async () => {} } };
  globalThis.fetch = async () => new Response(JSON.stringify(siri([])), { status: 200 });
  try {
    const pending = [];
    const response = await worker.fetch(
      new Request("https://example.test/api/passages?group=175-soljenitsyne&ref=IDFM:71427"),
      { PRIM_API_KEY: "test", LIBRE_CACHE_TTL_SECONDS: "600" },
      { waitUntil: promise => pending.push(promise) }
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=120");
    await Promise.all(pending);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousCaches === undefined) delete globalThis.caches;
    else globalThis.caches = previousCaches;
  }
});
