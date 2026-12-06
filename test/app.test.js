import { IDFM_BUS_ROUTES } from "../shared/idfm-bus-routes.js";
import { busRoutesForLine, resolveBusRoute, lineRefForRoute, badgeForRoute } from "../shared/idfm-lines.js";
import test from "node:test";
import { previewUrl, validPreviewUrl } from "../scripts/preview-url.js";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { STOPS } from "../shared/stops.js";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS, groupsFromConfig } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { normalizeDirectionName, fetchStopOnce, passagesFromLibre, nextPassages } from "../public/libre-passages.js";
import { inspectStopMonitoring, normalizeLineRef } from "../shared/test-ref.js";
import worker from "../worker/src/index.js";

const text = value => typeof value === "string" && value.trim().length > 0;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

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

async function config(env = {}) {
  const response = await worker.fetch(
    new Request("https://prim.example.test/api/config"), env, { waitUntil() {} }
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return response.json();
}

// Test d'intégration de la politique de rafraîchissement sur app.js,
// avec une horloge et des minuteries simulées, sans appels réseau.
async function createPage(config = {}) {
  let timestamp = 1_800_000_000_000;
  let nextId = 1;
  const scheduled = new Map();
  const listeners = {};
  const classes = new Set();
  const button = {
    textContent: "Actualiser", disabled: false, title: "",
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    addEventListener(name, cb) { listeners["button:" + name] = cb; }
  };
  const clock = { textContent: "" };
  const notice = { textContent: "" };
  const board = { replaceChildren() {} };
  const elements = {
    refresh: button, clock, notice, board,
    "refresh-label": { textContent: "Actualiser" },
    "last-updated": { textContent: "" }
  };
  const document = {
    hidden: false,
    getElementById(id) { return elements[id]; },
    addEventListener(name, cb) { listeners["document:" + name] = cb; }
  };

  function schedule(callback, duration, interval) {
    const id = nextId++;
    scheduled.set(id, { callback, when: timestamp + duration, interval });
    return id;
  }
  const setTimeout = (callback, delay) => schedule(callback, delay, 0);
  const setInterval = (callback, delay) => schedule(callback, delay, delay);
  const clearTimeout = id => scheduled.delete(id);
  const clearInterval = clearTimeout;

  class MockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [timestamp])); }
    static now() { return timestamp; }
  }
  const source = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  // Les imports ES modules sont simulés par injection dans la VM du navigateur.
  runInNewContext(source.slice(source.indexOf("\n") + 1), {
    document, Date: MockDate, Intl, Map, Set, JSON, Promise,
    passagesFromLibre, nextPassages, fetchStopOnce,
    setInterval, clearInterval, setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => ({
      groups: [], keyConfigured: true, ...config
    }) })
  });
  // /api/config est asynchrone : laisser l'initialisation se terminer.
  await new Promise(resolve => setImmediate(resolve));

  async function advance(ms) {
    const end = timestamp + ms;
    while (true) {
      const next = [...scheduled.entries()]
        .filter(([, task]) => task.when <= end)
        .sort((a, b) => a[1].when - b[1].when)[0];
      if (!next) break;
      const [id, task] = next;
      timestamp = task.when;
      if (task.interval) task.when += task.interval;
      else scheduled.delete(id);
      task.callback();
      await new Promise(resolve => setImmediate(resolve));
    }
    timestamp = end;
    await new Promise(resolve => setImmediate(resolve));
  }
  return {button, document, notice, refreshLabel: elements["refresh-label"], advance,
    intervals: () => [...scheduled.values()].filter(task => task.interval).map(task => task.interval),
    click: () => listeners["button:click"](),
    visibilityChange: () => listeners["document:visibilitychange"]()};
}


test("T01 — Configuration des arrêts et unicité", () => {
  const { display, stops } = BOARD_CONFIG;
  assert.equal(stops, STOPS);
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
      assert.ok(text(service.line), "Ligne invalide : " + label);
      assert.ok(resolveBusRoute(service.line, service.route_id), "Ligne non résolue : " + label);
      assert.ok(Array.isArray(service.stop_id) && service.stop_id.length > 0 &&
        service.stop_id.every(ref => text(ref) && normalizeRef(ref)), "Référence invalide : " + label);
      assert.ok(Array.isArray(service.directions) && service.directions.length > 0, "Directions absentes : " + label);
      const names = new Set();
      for (const direction of service.directions) {
        const name = normalizeDirectionName(direction);
        assert.ok(text(direction) && name && !names.has(name), "Direction absente ou dupliquée : " + label);
        names.add(name);
      }
    }
  }
  assert.deepEqual(groupsFromConfig(BOARD_CONFIG), GROUPS);
  const service = { line: knownLine, stop_id: ["IDFM:483463"], directions: ["Centre"] };
  assert.throws(() => groupsFromConfig({ stops: [{ name: "Test", services: [
    service, { ...service, directions: ["CENTRE"] }
  ] }] }), /CARTE_DUPLIQUEE/);
});

test("T02 — Référentiel IDFM et lignes homonymes", () => {
  assert.ok(IDFM_BUS_ROUTES.length > 1000);
  assert.equal(new Set(IDFM_BUS_ROUTES.map(r => r.route_id)).size, IDFM_BUS_ROUTES.length);
  for (const route of IDFM_BUS_ROUTES) {
    assert.match(route.route_id, /^IDFM:C[0-9]+$/);
    assert.ok(text(route.route_short_name));
    for (const color of [route.route_color, route.route_text_color]) {
      if (color !== null) assert.match(color, /^[0-9A-F]{6}$/);
    }
    assert.equal(lineRefForRoute(route), "STIF:Line::" + route.route_id.slice(5) + ":");
    assert.deepEqual(badgeForRoute(route), route.route_color && route.route_text_color
      ? { background: "#" + route.route_color, color: "#" + route.route_text_color } : null);
  }
  for (const group of GROUPS) {
    const route = resolveBusRoute(group.line, group.route_id);
    assert.equal(group.lineRef, lineRefForRoute(route));
    assert.deepEqual(group.badge, badgeForRoute(route));
  }
  assert.equal(badgeForRoute({ route_color: null, route_text_color: null }), null);
  const candidates = busRoutesForLine("1");
  assert.ok(candidates.length > 1);
  assert.throws(() => resolveBusRoute("1"), /LIGNE_AMBIGUE_IDFM/);
  assert.throws(() => resolveBusRoute("1", "invalide"), /ROUTE_ID_INVALIDE/);
  assert.throws(() => resolveBusRoute("X999999"), /LIGNE_INCONNUE_IDFM/);
  const [a, b] = candidates;
  const service = { line: "1", stop_id: ["IDFM:483463"], directions: ["Centre"] };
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

test("T03 — Extraction SIRI et modes API", async t => {
  {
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
  }
  {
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
    assert.throws(() => inspectStopMonitoring({}), /FORMAT_SIRI_INVALIDE/);
  }
});

test("T04 — Filtrage navigateur, horaires et directions", () => {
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
    entry("Nanterre - Préfecture RER bis", "Nanterre - Préfecture RER", "30"),
    { ...entry("Porte de Clichy", "Pte de Clichy", "35"), lineRef: unknownRef },
    { ...entry("Porte de Clichy", "Pte de Clichy", "40"), departureStatus: "cancelled" },
    { ...entry("Porte de Clichy", "Pte de Clichy", "45"), expectedDepartureTime: "2026-12-04T12:50:00Z" },
    { ...entry("Porte de Clichy", "Pte de Clichy", "50"), expectedDepartureTime: "invalide" }
  ] };
  const passages = passagesFromLibre(result, group, now);
  assert.equal(passages.length, 2);
  assert.equal(nextPassages(passages, group.directions[0])[0].directionName, "Nanterre – PREFECTURE RER");
  assert.equal(nextPassages(passages, group.directions[0])[0].destinationName, "Charlebourg");
  assert.equal(nextPassages(passages, group.directions[1])[0].destinationName, "Pte de Clichy");
  assert.equal(normalizeDirectionName("  Nanterre – Préfecture RER "), "nanterre prefecture rer");
  const later = { ...passages[1], at: "2026-12-04T13:45:00.000Z" };
  assert.deepEqual(nextPassages([later, passages[1]], group.directions[1], 1), [passages[1]]);
});

test("T05 — Une requête par quai normalisé et par cycle", async () => {
  const requests = new Map();
  const result = { line: null, passages: [] };
  const paths = [];
  const getJSON = async path => { paths.push(path); return result; };
  const [a, b, c] = await Promise.all([
    fetchStopOnce(requests, "IDFM:483463", getJSON),
    fetchStopOnce(requests, "STIF:StopPoint:Q:483463:", getJSON),
    fetchStopOnce(requests, "483463", getJSON)
  ]);
  assert.equal(a, result);
  assert.equal(a, b);
  assert.equal(a, c);
  assert.deepEqual(paths, ["/api/libre?ref=" + encodeURIComponent("STIF:StopPoint:Q:483463:")]);
  await fetchStopOnce(requests, "IDFM:27227", getJSON);
  assert.equal(paths.length, 2);
  await fetchStopOnce(new Map(), "IDFM:483463", getJSON);
  assert.equal(paths.length, 3);
});

test("T06 — Cache Worker, TTL et expiration", async t => {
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

test("T07 — Configuration runtime et valeurs de repli", async () => {
  const cases = [
    [{}, [180, 15, 120]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "120", AUTO_REFRESH_ACTIVE_MINUTES: "4", LIBRE_CACHE_TTL_SECONDS: "240", PRIM_API_KEY: "secret-test" }, [120, 4, 240]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "60", AUTO_REFRESH_ACTIVE_MINUTES: "1", LIBRE_CACHE_TTL_SECONDS: "0" }, [60, 1, 0]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "3600", AUTO_REFRESH_ACTIVE_MINUTES: "1440", LIBRE_CACHE_TTL_SECONDS: "3600" }, [3600, 1440, 3600]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "59", AUTO_REFRESH_ACTIVE_MINUTES: "-1", LIBRE_CACHE_TTL_SECONDS: "-1" }, [180, 15, 120]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "3601", AUTO_REFRESH_ACTIVE_MINUTES: "1441", LIBRE_CACHE_TTL_SECONDS: "3601" }, [180, 15, 120]],
    [{ AUTO_REFRESH_INTERVAL_SECONDS: "1.5", AUTO_REFRESH_ACTIVE_MINUTES: "NaN", LIBRE_CACHE_TTL_SECONDS: "invalid" }, [180, 15, 120]]
  ];
  for (const [env, expected] of cases) {
    const data = await config(env);
    assert.deepEqual([data.refreshSeconds, data.autoRefreshActiveMinutes, data.libreCacheSeconds], expected);
    assert.deepEqual(data.groups, GROUPS);
    assert.deepEqual(data.display, BOARD_CONFIG.display);
    assert.equal(data.keyConfigured, !!env.PRIM_API_KEY);
    assert.doesNotMatch(JSON.stringify(data), /secret-test/);
  }
});

test("T08 — Session automatique et reprise manuelle", async () => {
  const page = await createPage();
  assert.ok(page.intervals().includes(180_000));
  await page.advance(10 * 60_000);
  page.click(); // un clic en période active ne prolonge pas la session
  assert.ok(["Actualiser", "Actualisation…"].includes(page.refreshLabel.textContent));
  await page.advance(4 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  assert.equal(page.refreshLabel.textContent, "Reprendre les horaires");
  page.document.hidden = true;
  page.visibilityChange();
  page.document.hidden = false;
  page.visibilityChange();
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  page.click();
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  assert.ok(["Actualiser", "Actualisation…"].includes(page.refreshLabel.textContent));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(page.refreshLabel.textContent, "Actualiser");
  await page.advance(14 * 60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), false);
  await page.advance(60_000);
  assert.equal(page.button.classList.contains("refresh-paused"), true);
  for (const minutes of [1, 2]) {
    const custom = await createPage({ refreshSeconds: 60, autoRefreshActiveMinutes: minutes });
    assert.ok(custom.intervals().includes(60_000));
    await custom.advance(minutes * 60_000 - 1);
    assert.equal(custom.button.classList.contains("refresh-paused"), false);
    await custom.advance(1);
    assert.equal(custom.refreshLabel.textContent, "Reprendre les horaires");
  }
});

test("T09 — Contrat HTTP, diagnostic et erreurs", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "caches");
  const entries = new Map();
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { default: {
    async match(request) { return entries.get(request.url)?.clone(); },
    async put(request, response) { entries.set(request.url, response.clone()); }
  } } });
  t.after(() => previous ? Object.defineProperty(globalThis, "caches", previous) : delete globalThis.caches);
  const upstream = t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    assert.equal(target.pathname, "/marketplace/stop-monitoring");
    assert.equal(target.searchParams.get("MonitoringRef"), "STIF:StopPoint:Q:463158:");
    assert.equal(options.headers.apikey, "secret-test");
    return new Response(JSON.stringify({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [] } } }));
  });
  async function diagnostic(env) {
    const pending = [];
    const response = await worker.fetch(new Request("https://prim.example.test/api/diagnostics"), env,
      { waitUntil: p => pending.push(p) });
    await Promise.all(pending);
    return response;
  }
  for (const path of ["/api/passages", "/api/discover", "/api/inconnue"]) {
    const response = await worker.fetch(new Request("https://prim.example.test" + path), {}, {});
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "ROUTE_INCONNUE" });
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  const noKey = await worker.fetch(new Request("https://prim.example.test/api/libre?ref=IDFM:483463"),
    { LIBRE_CACHE_TTL_SECONDS: "0" }, {});
  assert.equal(noKey.status, 503);
  assert.deepEqual(await noKey.json(), { error: "PRIM_API_KEY_ABSENTE" });
  const invalidMethod = await worker.fetch(new Request("https://prim.example.test/api/libre?ref=IDFM:483463",
    { method: "POST" }), {}, {});
  assert.equal(invalidMethod.status, 405);
  const missing = await diagnostic({});
  assert.equal(missing.status, 503);
  assert.deepEqual(await missing.json(), { error: "PRIM_API_KEY_ABSENTE" });
  assert.equal(upstream.mock.callCount(), 0);
  const response = await diagnostic({ PRIM_API_KEY: "secret-test" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=300");
  const data = await response.json();
  assert.equal(data.keyConfigured, true);
  assert.equal(data.primHttpStatus, 200);
  assert.equal(data.primSiriResponseValid, true);
  assert.doesNotMatch(JSON.stringify(data), /secret-test/);
  const cached = await diagnostic({ PRIM_API_KEY: "secret-test" });
  assert.deepEqual(await cached.json(), data);
  assert.equal(upstream.mock.callCount(), 1);
});

test("T12 — Alias Preview portable et protection des secrets Access", () => {
  const subdomain = "compte-exemple";
  const worker = "mes-bus";
  const url = previewUrl("feat/Nouvel-Arret", subdomain, worker);
  assert.equal(url, "https://feat-nouvel-arret-mes-bus.compte-exemple.workers.dev");
  assert.ok(validPreviewUrl(url, subdomain, worker));
  assert.ok(validPreviewUrl(url + "/", subdomain, worker));
  assert.equal(previewUrl("feature", subdomain), "https://feature-ecran-prim.compte-exemple.workers.dev");
  for (const invalid of [
    "https://mes-bus.compte-exemple.workers.dev",
    "https://feat-nouvel-arret-mes-bus.autre-compte.workers.dev",
    "https://feat-nouvel-arret-mes-bus.compte-exemple.workers.dev.example.com",
    "http://feat-nouvel-arret-mes-bus.compte-exemple.workers.dev",
    "https://user:pass@feat-nouvel-arret-mes-bus.compte-exemple.workers.dev",
    url + "/api/config", url + "?x=1", url + "#x"
  ]) assert.equal(validPreviewUrl(invalid, subdomain, worker), false);
  assert.throws(() => previewUrl("feature", ""));
  assert.throws(() => previewUrl("feature", "compte.example"));
  assert.throws(() => previewUrl("---", subdomain));
  assert.throws(() => previewUrl("a".repeat(64), subdomain));
});
