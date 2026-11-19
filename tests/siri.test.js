import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../shared/services.js";
import { normalizeRef, parsePassages } from "../shared/siri.js";
const group = GROUPS[0];
test("références PRIM : formats acceptés et rejetés", () => {
  assert.equal(normalizeRef("STIF:StopArea:SP:4567:"), "STIF:StopArea:SP:4567:");
  assert.equal(normalizeRef("IDFM:12345"), "STIF:StopPoint:Q:12345:");
  assert.equal(normalizeRef("https://evil.test"), null);
});
test("extrait uniquement la ligne et direction demandées, exclut les passages annulés", () => {
  const at = new Date(Date.now() + 420000).toISOString();
  const visit = (line, dest, status = "onTime") => ({
    MonitoredVehicleJourney: {
      LineRef: { value: line },
      DestinationName: [{ value: dest }],
      MonitoredCall: { ExpectedDepartureTime: at, DepartureStatus: status }
    }
  });
  const payload = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [{
    MonitoredStopVisit: [
      visit("STIF:Line::C01196:", "Les Bruyères"),
      visit("STIF:Line::C01196:", "Porte de Saint-Cloud"),
      visit("STIF:Line::C01185:", "Les Bruyères"),
      visit("STIF:Line::C01196:", "Les Bruyères", "cancelled")
    ]
  }] } } };
  const out = parsePassages(payload, group);
  assert.equal(out.length, 1);
  assert.equal(out[0].directionId, "bruyeres");
  assert.equal(out[0].at, at);
});
test("rejet du format SIRI illisible", () => {
  assert.throws(() => parsePassages({}, group), /Format/);
});
