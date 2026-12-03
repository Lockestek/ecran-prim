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
  assert.deepEqual(GROUPS.map(group => [group.stop, group.line, group.refs]), [
    ["Europe", "175", ["IDFM:36863"]],
    ["Europe", "178", ["IDFM:72120"]],
    ["Plaisance", "163", ["IDFM:483464"]],
    ["Plaisance", "163", ["IDFM:26967"]],
    ["Soljenitsyne", "175", ["IDFM:71427"]]
  ]);
});
