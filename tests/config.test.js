import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/src/index.js";
import { BOARD_CONFIG, GROUPS } from "../shared/services.js";

async function config(env = {}) {
  const response = await worker.fetch(
    new Request("https://prim.example.test/api/config"), env, { waitUntil() {} }
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return response.json();
}

test("/api/config expose les trois variables runtime sans exposer la clé PRIM", async () => {
  const result = await config({
    AUTO_REFRESH_INTERVAL_SECONDS: "120",
    AUTO_REFRESH_ACTIVE_MINUTES: "4",
    LIBRE_CACHE_TTL_SECONDS: "240",
    PRIM_API_KEY: "secret-test"
  });
  assert.equal(result.refreshSeconds, 120);
  assert.equal(result.autoRefreshActiveMinutes, 4);
  assert.equal(result.libreCacheSeconds, 240);
  assert.equal(result.keyConfigured, true);
  assert.ok(Array.isArray(result.groups));
  assert.doesNotMatch(JSON.stringify(result), /secret-test/);
});

test("absence ou invalidité des variables : repli sur 180 s, 15 min et 120 s", async () => {
  const invalid = [
    {},
    { AUTO_REFRESH_INTERVAL_SECONDS: "0", AUTO_REFRESH_ACTIVE_MINUTES: "-1", LIBRE_CACHE_TTL_SECONDS: "-1" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "59", AUTO_REFRESH_ACTIVE_MINUTES: "1441", LIBRE_CACHE_TTL_SECONDS: "3601" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "3601", AUTO_REFRESH_ACTIVE_MINUTES: "1.5", LIBRE_CACHE_TTL_SECONDS: "1.5" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "invalid", AUTO_REFRESH_ACTIVE_MINUTES: "NaN", LIBRE_CACHE_TTL_SECONDS: "NaN" }
  ];
  for (const env of invalid) {
    const result = await config(env);
    assert.equal(result.refreshSeconds, 180);
    assert.equal(result.autoRefreshActiveMinutes, 15);
    assert.equal(result.libreCacheSeconds, 120);
  }
});

test("bornes acceptées : 60..3600 secondes, 1..1440 minutes", async () => {
  const low = await config({ AUTO_REFRESH_INTERVAL_SECONDS: "60", AUTO_REFRESH_ACTIVE_MINUTES: "1" });
  const high = await config({ AUTO_REFRESH_INTERVAL_SECONDS: "3600", AUTO_REFRESH_ACTIVE_MINUTES: "1440" });
  assert.equal(low.refreshSeconds, 60);
  assert.equal(low.autoRefreshActiveMinutes, 1);
  assert.equal(high.refreshSeconds, 3600);
  assert.equal(high.autoRefreshActiveMinutes, 1440);
});

test("cache libre : 0 désactive, 3600 est accepté", async () => {
  assert.equal((await config({ LIBRE_CACHE_TTL_SECONDS: "0" })).libreCacheSeconds, 0);
  assert.equal((await config({ LIBRE_CACHE_TTL_SECONDS: "3600" })).libreCacheSeconds, 3600);
});

test("/api/config : groupes et affichage conformes à BOARD_CONFIG", async () => {
  const data = await config();
  assert.deepEqual(data.groups, GROUPS);
  assert.deepEqual(data.display, BOARD_CONFIG.display);
  assert.equal(data.keyConfigured, false);
});

test("endpoints retirés : 404 sans appel PRIM", async t => {
  const upstream = t.mock.method(globalThis, "fetch", async () => { throw new Error("Appel PRIM inattendu"); });
  for (const path of ["/api/passages", "/api/discover", "/api/inconnue"]) {
    const response = await worker.fetch(new Request("https://prim.example.test" + path), {}, {});
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "ROUTE_INCONNUE" });
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  assert.equal(upstream.mock.callCount(), 0);
});

test("/api/diagnostics : connexion PRIM, réponse SIRI, cache et clé absente", async t => {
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
