import test from "node:test";
import assert from "node:assert/strict";
import { passagesFromLibre, nextPassages } from "../public/libre-passages.js";

const group = {
  line: "175",
  directions: [
    { id: "saint-cloud", matches: ["porte de saint cloud", "porte de st cloud"] }
  ]
};
const now = Date.parse("2026-11-20T09:00:00.000Z");
function visit(directionName, destinationName, destinationDisplay, time, departureStatus = "onTime") {
  return {
    directionName, destinationName, destinationDisplay,
    expectedDepartureTime: time, departureStatus
  };
}

test("each passage keeps its own PRIM directionName and destinationName", () => {
  const result = {
    line: "175", passages: [
      visit("Porte de Saint-Cloud", "Porte de Saint-Cloud", "Pte de St-Cloud", "2026-11-20T09:12:00Z"),
      visit("Porte de Saint-Cloud", "Porte de Saint-Cloud via Parc", "Pte de St-Cloud", "2026-11-20T09:05:00Z"),
      visit("Les Bruyères", "Les Bruyères", "Les Bruyères", "2026-11-20T09:03:00Z")
    ]
  };
  const selected = nextPassages(passagesFromLibre(result, group, now), "saint-cloud");
  assert.deepEqual(selected.map(p => p.destinationName), [
    "Porte de Saint-Cloud via Parc", "Porte de Saint-Cloud"
  ]);
  assert.ok(selected.every(p => p.directionName === "Porte de Saint-Cloud"));
});

test("only the first two upcoming passages are shown; cancelled and past ones are skipped", () => {
  const result = {
    line: "175", passages: [
      visit("Porte de Saint-Cloud", "A", "Pte de St-Cloud", "2026-11-20T08:55:00Z"),
      visit("Porte de Saint-Cloud", "B", "Pte de St-Cloud", "2026-11-20T09:02:00Z", "cancelled"),
      visit("Porte de Saint-Cloud", "C", "Pte de St-Cloud", "2026-11-20T09:03:00Z"),
      visit("Porte de Saint-Cloud", "D", "Pte de St-Cloud", "2026-11-20T09:08:00Z"),
      visit("Porte de Saint-Cloud", "E", "Pte de St-Cloud", "2026-11-20T09:11:00Z")
    ]
  };
  const selected = nextPassages(passagesFromLibre(result, group, now), "saint-cloud");
  assert.deepEqual(selected.map(p => p.destinationName), ["C", "D"]);
});

test("abbreviated destinationDisplay filters direction but destinationName is displayed", () => {
  const result = { line: "175", passages: [
    visit("Porte de Saint-Cloud", "Porte de Saint-Cloud", "Pte de St-Cloud", "2026-11-20T09:04:00Z")
  ] };
  assert.equal(passagesFromLibre(result, group, now)[0].destinationName, "Porte de Saint-Cloud");
});

test("missing destinationName falls back only to PRIM destinationDisplay", () => {
  const result = { line: "175", passages: [
    visit("Porte de Saint-Cloud", null, "Pte de St-Cloud", "2026-11-20T09:04:00Z")
  ] };
  assert.equal(passagesFromLibre(result, group, now)[0].destinationName, "Pte de St-Cloud");
});

test("invalid format is rejected", () => {
  assert.throws(() => passagesFromLibre({ line: "163", passages: [] }, group, now), /FORMAT_LIBRE_INVALIDE/);
});
