import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/src/index.js";

async function config(env = {}) {
  const response = await worker.fetch(
    new Request("https://prim.example.test/api/config"), env, { waitUntil() {} }
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  return response.json();
}

test("/api/config expose les deux variables runtime sans exposer la clé PRIM", async () => {
  const result = await config({
    AUTO_REFRESH_INTERVAL_SECONDS: "120",
    AUTO_REFRESH_ACTIVE_MINUTES: "4",
    PRIM_API_KEY: "secret-test"
  });
  assert.equal(result.refreshSeconds, 120);
  assert.equal(result.autoRefreshActiveMinutes, 4);
  assert.equal(result.keyConfigured, true);
  assert.ok(Array.isArray(result.groups));
  assert.doesNotMatch(JSON.stringify(result), /secret-test/);
});

test("absence ou invalidité des variables : repli sur 180 secondes et 15 minutes", async () => {
  const invalid = [
    {},
    { AUTO_REFRESH_INTERVAL_SECONDS: "0", AUTO_REFRESH_ACTIVE_MINUTES: "-1" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "59", AUTO_REFRESH_ACTIVE_MINUTES: "1441" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "3601", AUTO_REFRESH_ACTIVE_MINUTES: "1.5" },
    { AUTO_REFRESH_INTERVAL_SECONDS: "invalid", AUTO_REFRESH_ACTIVE_MINUTES: "NaN" }
  ];
  for (const env of invalid) {
    const result = await config(env);
    assert.equal(result.refreshSeconds, 180);
    assert.equal(result.autoRefreshActiveMinutes, 15);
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
