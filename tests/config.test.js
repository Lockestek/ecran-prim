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
  assert.deepEqual(result.groups, GROUPS);
  assert.deepEqual(result.display, BOARD_CONFIG.display);
  assert.ok(result.groups.every(group => !Object.hasOwn(group, "id")));
  assert.ok(result.groups.every(group => group.directions.every(direction => direction.id)));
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
