import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { normalizeDestination } from "../public/libre-passages.js";
import { inspectStopMonitoring, normalizeLineRef } from "../shared/test-ref.js";
import worker from "../worker/src/index.js";

const text = value => typeof value === "string" && value.trim().length > 0;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

test("BOARD_CONFIG : syntaxe et cohérence des cartes", () => {
  const { display, lines, stops } = BOARD_CONFIG;
  assert.ok(object(display), "display invalide");
  assert.ok(["minutes", "hour", "both"].includes(display.timeDisplay), "timeDisplay invalide");
  assert.ok(Number.isInteger(display.passagesPerDirection) && display.passagesPerDirection > 0, "passagesPerDirection invalide");
  assert.equal(typeof display.showStopName, "boolean", "showStopName invalide");
  assert.ok(object(lines), "lines doit être un objet");
  for (const [line, config] of Object.entries(lines)) {
    assert.match(line, /^[A-Z0-9]{1,8}$/, "Numéro de ligne invalide");
    assert.ok(object(config) && text(config.lineRef), "lineRef invalide : " + line);
    if (config.badge != null) {
      assert.ok(object(config.badge) && text(config.badge.background) && text(config.badge.color), "badge invalide : " + line);
    }
  }
  assert.ok(Array.isArray(stops), "stops doit être un tableau");
  for (const stop of stops) {
    assert.ok(object(stop) && text(stop.name), "Nom d'arrêt invalide");
    assert.ok(Array.isArray(stop.services) && stop.services.length > 0, "Services absents : " + stop.name);
    for (const service of stop.services) {
      const label = stop.name + " / " + service.line;
      assert.ok(!Object.hasOwn(service, "id"), "ID de service obsolète : " + label);
      assert.ok(typeof service.line === "string" && Object.hasOwn(lines, service.line), "Ligne non déclarée : " + label);
      assert.ok(Array.isArray(service.refs) && service.refs.length > 0 &&
        service.refs.every(ref => text(ref) && normalizeRef(ref)), "Référence invalide : " + label);
      assert.ok(Array.isArray(service.directions) && service.directions.length > 0, "Directions absentes : " + label);
      const ids = new Set();
      for (const direction of service.directions) {
        assert.ok(object(direction) && text(direction.id) && !ids.has(direction.id), "ID de direction absent ou dupliqué : " + label);
        ids.add(direction.id);
        assert.ok(text(direction.fallbackLabel), "fallbackLabel invalide : " + label);
        assert.ok(Array.isArray(direction.matches) && direction.matches.length > 0 &&
          direction.matches.every(word => text(word) && normalizeDestination(word)), "matches invalide : " + label);
      }
    }
  }
});

const unknownRef = "STIF:Line::C09999:";
const knownLine = Object.keys(BOARD_CONFIG.lines)[0];
const knownRef = BOARD_CONFIG.lines[knownLine].lineRef;
const visit = (ref, name) => ({ MonitoredVehicleJourney: {
  LineRef: { value: ref }, ...(name ? { PublishedLineName: [{ value: name }] } : {}),
  DirectionName: [{ value: "Centre" }], MonitoredCall: { DestinationDisplay: [{ value: "Centre" }] }
} });
const payload = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [
  { MonitoredStopVisit: [visit(knownRef), visit(unknownRef), visit("STIF:Line::C09998:", "X99")] }
] } } };

test("API libre : quai entier, ligne configurée, référence directe et nom publié", () => {
  const all = inspectStopMonitoring(payload);
  assert.equal(all.totalVisits, 3);
  assert.equal(all.matchedVisits, 3);
  assert.equal(all.passages.length, 3);
  assert.equal(all.expectedLineRef, null);
  assert.equal(inspectStopMonitoring(payload, knownLine).passages[0].lineRef, knownRef);
  assert.equal(inspectStopMonitoring(payload, null, unknownRef).passages[0].lineRef, unknownRef);
  assert.equal(inspectStopMonitoring(payload, "X99").matchedVisits, 1);
  const unknown = inspectStopMonitoring(payload, "X98");
  assert.equal(unknown.matchedVisits, 0);
  assert.match(unknown.note, /lineRef/);
  assert.equal(normalizeLineRef("c09999"), unknownRef);
  assert.equal(normalizeLineRef(unknownRef), unknownRef);
  assert.equal(normalizeLineRef("invalid"), null);
  const many = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [
    { MonitoredStopVisit: Array.from({ length: 31 }, () => visit(unknownRef)) }
  ] } } };
  assert.equal(inspectStopMonitoring(many).passages.length, 31);
  assert.equal(inspectStopMonitoring(many, null, unknownRef).truncated, false);
});

test("Worker : modes universels et validation des filtres sans appel PRIM réel", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async url => {
    calls++;
    const upstream = new URL(url);
    assert.equal(upstream.pathname, "/marketplace/stop-monitoring");
    assert.equal(upstream.searchParams.get("MonitoringRef"), "STIF:StopPoint:Q:483463:");
    assert.equal(upstream.searchParams.size, 1);
    return new Response(JSON.stringify(payload));
  });
  const request = async query => worker.fetch(
    new Request("https://example.test/api/libre?ref=IDFM:483463" + query),
    { PRIM_API_KEY: "test", LIBRE_CACHE_TTL_SECONDS: "0" }, {}
  );
  for (const [query, count] of [["", 3], ["&lineRef=C09999", 1],
    ["&lineRef=STIF:Line::C09999:", 1], ["&line=" + knownLine, 1], ["&line=X99", 1]]) {
    const response = await request(query);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).matchedVisits, count);
  }
  for (const query of ["&lineRef=invalid", "&line=", "&line=73&lineRef=C09999"]) {
    assert.equal((await request(query)).status, 400);
  }
  assert.equal(calls, 5);
});
