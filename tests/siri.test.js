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

test("cinq cartes : 178 seulement La Défense et 163 séparée par sens", () => {
  assert.equal(GROUPS.length, 5);
  const group178 = GROUPS.find(g => g.id === "178-europe");
  const groupClichy = GROUPS.find(g => g.id === "163-plaisance-clichy");
  const groupNanterre = GROUPS.find(g => g.id === "163-plaisance-nanterre");
  assert.deepEqual(group178.directions.map(d => d.id), ["defense"]);
  assert.deepEqual(groupClichy.directions.map(d => d.id), ["clichy"]);
  assert.deepEqual(groupNanterre.directions.map(d => d.id), ["nanterre"]);

  const at = new Date(Date.now() + 300000).toISOString();
  const visit = (line, destination) => ({
    MonitoredVehicleJourney: {
      LineRef: { value: line },
      DestinationName: [{ value: destination }],
      MonitoredCall: { ExpectedDepartureTime: at }
    }
  });
  const payload = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [{
    MonitoredStopVisit: [
      visit("STIF:Line::C01199:", "La Défense"),
      visit("STIF:Line::C01199:", "Gennevilliers"),
      visit("STIF:Line::C01185:", "Porte de Clichy"),
      visit("STIF:Line::C01185:", "Nanterre – Préfecture RER")
    ]
  }] } } };
  assert.deepEqual(parsePassages(payload, group178).map(p => p.directionId), ["defense"]);
  assert.deepEqual(parsePassages(payload, groupClichy).map(p => p.directionId), ["clichy"]);
  assert.deepEqual(parsePassages(payload, groupNanterre).map(p => p.directionId), ["nanterre"]);
});

test("les cinq cartes exposent leurs références pour l'appel libre", () => {
  const refs = Object.fromEntries(GROUPS.map(g => [g.id, g.refs]));
  assert.deepEqual(refs, {
    "175-soljenitsyne": ["IDFM:71427"],
    "175-courbevoie-europe": ["IDFM:471433"],
    "178-europe": ["IDFM:72120"],
    "163-plaisance-clichy": ["IDFM:26967", "IDFM:483464"],
    "163-plaisance-nanterre": ["IDFM:26967", "IDFM:483464"]
  });
  assert.equal(normalizeRef(refs["175-soljenitsyne"][0]), "STIF:StopPoint:Q:71427:");
  assert.equal(normalizeRef(refs["178-europe"][0]), "STIF:StopPoint:Q:72120:");
});
