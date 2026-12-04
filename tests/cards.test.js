import { IDFM_BUS_ROUTES } from "../shared/idfm-bus-routes.js";
import { busRoutesForLine, resolveBusRoute, lineRefForRoute, badgeForRoute } from "../shared/idfm-lines.js";
import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS, groupsFromConfig } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { normalizeDirectionName, fetchStopOnce, passagesFromLibre, nextPassages } from "../public/libre-passages.js";
import { inspectStopMonitoring, normalizeLineRef } from "../shared/test-ref.js";
import worker from "../worker/src/index.js";

const text = value => typeof value === "string" && value.trim().length > 0;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

test("BOARD_CONFIG : syntaxe et cohérence des cartes", () => {
  const { display, stops } = BOARD_CONFIG;
  assert.ok(!Object.hasOwn(BOARD_CONFIG, "lines"));
  assert.ok(object(display), "display invalide");
  assert.ok(["minutes", "hour", "both"].includes(display.timeDisplay), "timeDisplay invalide");
  assert.ok(Number.isInteger(display.passagesPerDirection) && display.passagesPerDirection > 0, "passagesPerDirection invalide");
  assert.equal(typeof display.showStopName, "boolean", "showStopName invalide");
  assert.ok(Array.isArray(stops), "stops doit être un tableau");
  for (const stop of stops) {
    assert.ok(object(stop) && text(stop.name), "Nom d'arrêt invalide");
    assert.ok(Array.isArray(stop.services) && stop.services.length > 0, "Services absents : " + stop.name);
    for (const service of stop.services) {
      const label = stop.name + " / " + service.line;
      assert.ok(!Object.hasOwn(service, "id"), "ID de service obsolète : " + label);
      assert.ok(text(service.line), "Ligne invalide : " + label);
      assert.ok(resolveBusRoute(service.line, service.route_id), "Ligne non résolue : " + label);
      assert.ok(Array.isArray(service.refs) && service.refs.length > 0 &&
        service.refs.every(ref => text(ref) && normalizeRef(ref)), "Référence invalide : " + label);
      assert.ok(Array.isArray(service.directions) && service.directions.length > 0, "Directions absentes : " + label);
      const names = new Set();
      for (const direction of service.directions) {
        const name = normalizeDirectionName(direction);
        assert.ok(text(direction) && name && !names.has(name), "Direction absente ou dupliquée : " + label);
        names.add(name);
      }
    }
  }
});

const unknownRef = "STIF:Line::C09999:";
const knownLine = "163";
const knownRef = lineRefForRoute(resolveBusRoute(knownLine));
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

test("Navigateur : un appel par quai normalisé et filtrage des lignes", async () => {
  const requests = new Map();
  let calls = 0;
  const now = Date.parse("2026-12-04T13:00:00Z");
  const result = { line: null, passages: [
    { lineRef: knownRef, directionName: "Centre", destinationName: "Centre", expectedDepartureTime: "2026-12-04T13:10:00Z" },
    { lineRef: unknownRef, directionName: "Centre", destinationName: "Centre", expectedDepartureTime: "2026-12-04T13:20:00Z" },
    { lineRef: "STIF:Line::C09998:", publishedLineName: "X99", directionName: "Centre", destinationName: "Centre", expectedDepartureTime: "2026-12-04T13:30:00Z" }
  ] };
  const getJSON = async () => { calls++; return result; };
  const [a, b, c] = await Promise.all([
    fetchStopOnce(requests, "IDFM:483463", getJSON),
    fetchStopOnce(requests, "STIF:StopPoint:Q:483463:", getJSON),
    fetchStopOnce(requests, "483463", getJSON)
  ]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(a, c);
  const directions = ["Centre"];
  assert.deepEqual(passagesFromLibre(a, { line: knownLine, lineRef: knownRef, directions }, now).map(p => p.at), ["2026-12-04T13:10:00.000Z"]);
  assert.deepEqual(passagesFromLibre(b, { line: "X98", lineRef: unknownRef, directions }, now).map(p => p.at), ["2026-12-04T13:20:00.000Z"]);
  assert.equal(passagesFromLibre(c, { line: "X99", lineRef: "STIF:Line::C00000:", directions }, now).length, 0);
  await fetchStopOnce(requests, "IDFM:27227", getJSON);
  assert.equal(calls, 2);
  await fetchStopOnce(new Map(), "IDFM:483463", getJSON);
  assert.equal(calls, 3);
});

test("Worker : cache partagé entre filtres, TTL et quais distincts", async t => {
  const entries = new Map();
  let calls = 0;
  let now = Date.parse("2026-12-04T13:00:00Z");
  const RealDate = Date;
  t.mock.method(Date, "now", () => now);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { default: {
    async match(request) {
      const entry = entries.get(request.url);
      return entry && entry.expires > now ? entry.response.clone() : undefined;
    },
    async put(request, response) {
      entries.set(request.url, { response: response.clone(), expires: now + Number(response.headers.get("Cache-Control").split("=")[1]) * 1000 });
    }
  } } });
  t.after(() => previous ? Object.defineProperty(globalThis, "caches", previous) : delete globalThis.caches);
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(JSON.stringify(payload));
  });
  const request = async (query, ttl = "120", ref = "IDFM:483463") => {
    const pending = [];
    const response = await worker.fetch(new Request("https://example.test/api/libre?ref=" + encodeURIComponent(ref) + query),
      { PRIM_API_KEY: "test", LIBRE_CACHE_TTL_SECONDS: ttl }, { waitUntil: p => pending.push(p) });
    await Promise.all(pending);
    assert.equal(response.status, 200);
    return { data: await response.json(), header: response.headers.get("Cache-Control") };
  };
  // Date réelle pour fetchedAt ; horloge simulée alignée sur cette date.
  now = new RealDate().getTime();
  const first = await request("&line=" + knownLine);
  now += 30000;
  const second = await request("&lineRef=C09999", "120", "STIF:StopPoint:Q:483463:");
  const all = await request("");
  assert.equal(calls, 1);
  assert.equal(first.data.fetchedAt, second.data.fetchedAt);
  assert.equal(second.data.fetchedAt, all.data.fetchedAt);
  assert.equal(first.data.matchedVisits, 1);
  assert.equal(second.data.passages[0].lineRef, unknownRef);
  assert.equal(all.data.matchedVisits, 3);
  assert.ok(Number(second.header.split("=")[1]) <= 90);
  await request("", "120", "IDFM:27227");
  assert.equal(calls, 2);
  await request("", "60");
  assert.equal(calls, 3);
  assert.equal((await request("", "0")).header, "no-store");
  await request("", "0");
  assert.equal(calls, 5);
  now += 120000;
  await request("");
  assert.equal(calls, 6);
});

test("Directions : correspondance exacte normalisée sur DirectionName uniquement", () => {
  const now = Date.parse("2026-12-04T13:00:00Z");
  const group = { line: knownLine, lineRef: knownRef, directions: ["Nanterre - Préfecture RER", "Porte de Clichy"] };
  const entry = (directionName, destinationName, time) => ({
    lineRef: knownRef, directionName, destinationName, destinationDisplay: destinationName,
    expectedDepartureTime: "2026-12-04T13:" + time + ":00Z"
  });
  const result = { line: knownLine, passages: [
    entry("Nanterre – PREFECTURE RER", "Charlebourg", "10"),
    entry("Porte de Clichy", "Pte de Clichy", "15"),
    entry("Autre direction", "Nanterre - Préfecture RER", "20"),
    entry(null, "Porte de Clichy", "25"),
    entry("Nanterre - Préfecture RER bis", "Nanterre - Préfecture RER", "30")
  ] };
  const passages = passagesFromLibre(result, group, now);
  assert.equal(passages.length, 2);
  assert.equal(nextPassages(passages, group.directions[0])[0].directionName, "Nanterre – PREFECTURE RER");
  assert.equal(nextPassages(passages, group.directions[0])[0].destinationName, "Charlebourg");
  assert.equal(nextPassages(passages, group.directions[1])[0].destinationName, "Pte de Clichy");
  assert.equal(normalizeDirectionName("  Nanterre – Préfecture RER "), "nanterre prefecture rer");
  const config = { stops: [{ name: "Test", services: [
    { line: knownLine, refs: ["IDFM:483463"], directions: ["Nanterre - Préfecture RER"] },
    { line: knownLine, refs: ["IDFM:483463"], directions: ["NANTERRE – PREFECTURE RER"] }
  ] }] };
  assert.throws(() => groupsFromConfig(config), /CARTE_DUPLIQUEE/);
});

test("Référentiel IDFM : intégrité, résolution et couleurs officielles", () => {
  assert.ok(IDFM_BUS_ROUTES.length > 1000);
  assert.equal(new Set(IDFM_BUS_ROUTES.map(r => r.route_id)).size, IDFM_BUS_ROUTES.length);
  for (const r of IDFM_BUS_ROUTES) {
    assert.match(r.route_id, /^IDFM:C[0-9]+$/);
    assert.ok(text(r.route_short_name));
    for (const color of [r.route_color, r.route_text_color]) {
      if (color !== null) assert.match(color, /^[0-9A-F]{6}$/);
    }
  }
  assert.equal(resolveBusRoute("73").route_id, "IDFM:C01108");
  assert.deepEqual(badgeForRoute(resolveBusRoute("73")), { background: "#6E491E", color: "#FFFFFF" });
  assert.equal(lineRefForRoute(resolveBusRoute("175")), "STIF:Line::C01196:");
  assert.equal(GROUPS.find(g => g.line === "178").lineRef, "STIF:Line::C01199:");
  assert.equal(normalizeLineRef("IDFM:C01108"), "STIF:Line::C01108:");
  const route = busRoutesForLine("482").find(r => r.route_id === "IDFM:C00001");
  const groups = groupsFromConfig({ stops: [{ name: "Test", services: [
    { line: "482", refs: ["IDFM:483463"], directions: ["Centre"],
      ...(busRoutesForLine("482").length > 1 ? { route_id: route.route_id } : {}) }
  ] }] });
  assert.equal(groups[0].lineRef, lineRefForRoute(route));
  assert.deepEqual(groups[0].badge, badgeForRoute(route));
  assert.equal(inspectStopMonitoring({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [
    { MonitoredStopVisit: [visit(groups[0].lineRef)] }
  ] } } }, "482").matchedVisits, 1);
});

test("Référentiel IDFM : numéros homonymes, route_id explicite et filtrage sans faux positif", () => {
  const candidates = busRoutesForLine("1");
  assert.ok(candidates.length > 1);
  assert.throws(() => resolveBusRoute("1"), /LIGNE_AMBIGUE_IDFM/);
  assert.throws(() => resolveBusRoute("1", "IDFM:C01185"), /ROUTE_ID_INVALIDE/);
  assert.throws(() => resolveBusRoute("X999999"), /LIGNE_INCONNUE_IDFM/);
  const [a, b] = candidates;
  const service = { line: "1", refs: ["IDFM:483463"], directions: ["Centre"] };
  const groups = groupsFromConfig({ stops: [{ name: "Test", services: [
    { ...service, route_id: a.route_id }, { ...service, route_id: b.route_id }
  ] }] });
  const result = inspectStopMonitoring({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [
    { MonitoredStopVisit: [visit(groups[0].lineRef, "1"), visit(groups[1].lineRef, "1"), visit(knownRef, "1")] }
  ] } } }, "1");
  assert.equal(result.expectedLineRef, null);
  assert.equal(result.expectedLineRefs.length, candidates.length);
  assert.equal(result.matchedVisits, 2);
  assert.match(result.note, /lineRef/);
  const now = Date.parse("2026-12-04T13:00:00Z");
  const filtered = passagesFromLibre({ line: null, passages: result.passages.map(p => ({
    ...p, expectedDepartureTime: "2026-12-04T13:10:00Z"
  })) }, groups[0], now);
  assert.equal(filtered.length, 1);
});
