import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";

test("références PRIM : formats acceptés et rejetés", () => {
  assert.equal(normalizeRef("STIF:StopArea:SP:4567:"), "STIF:StopArea:SP:4567:");
  assert.equal(normalizeRef("IDFM:12345"), "STIF:StopPoint:Q:12345:");
  assert.equal(normalizeRef("https://evil.test"), null);
});

test("les cinq cartes configurées disposent de leurs références PRIM", () => {
  assert.deepEqual(Object.fromEntries(GROUPS.map(group => [group.id, group.refs])), {
    "175-courbevoie-europe": ["IDFM:36863"],
    "178-europe": ["IDFM:72120"],
    "163-plaisance-clichy": ["IDFM:483464"],
    "163-plaisance-nanterre": ["IDFM:26967"],
    "175-soljenitsyne": ["IDFM:71427"]
  });
});
