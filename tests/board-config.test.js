import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS, groupsFromConfig } from "../shared/services.js";
import { LINE_REFS, inspectStopMonitoring } from "../shared/test-ref.js";

test("le rendu conserve les arrêts et cartes dans l'ordre de configuration", () => {
  assert.deepEqual(GROUPS.map(group => [group.stop, group.line]), [
    ["Europe", "175"], ["Europe", "178"],
    ["Plaisance", "163"], ["Plaisance", "163"],
    ["Soljenitsyne", "175"]
  ]);
  assert.equal(GROUPS.length, 5);
  assert.ok(GROUPS.every(group => !Object.hasOwn(group, "id")));
  assert.ok(BOARD_CONFIG.stops.every(stop => stop.services.every(service => !Object.hasOwn(service, "id"))));
  assert.deepEqual(BOARD_CONFIG.display, {
    timeDisplay: "minutes", passagesPerDirection: 2, showStopName: true
  });
  assert.deepEqual(BOARD_CONFIG.lines["163"].badge, { background: "#dc9600", color: "#000" });
  for (const line of ["175", "178"]) {
    assert.deepEqual(BOARD_CONFIG.lines[line].badge, { background: "#0055c8", color: "#fff" });
  }
});

test("une ligne sans couleurs définies utilise les couleurs par défaut de la CSS", () => {
  const config = structuredClone(BOARD_CONFIG);
  config.lines["999"] = { lineRef: "STIF:Line::C09999:" };
  config.stops[0].services[0].line = "999";
  const [group] = groupsFromConfig(config);
  assert.equal(group.badge, null);
});

test("ajouter, modifier et supprimer arrêts, lignes et directions ne demande que la configuration", () => {
  const config = structuredClone(BOARD_CONFIG);
  config.lines["999"] = {
    lineRef: "STIF:Line::C09999:", badge: { background: "#123456", color: "#fff" }
  };
  config.stops.unshift({
    name: "Nouvel arrêt",
    services: [{
      line: "999", refs: ["IDFM:99999"],
      directions: [
        { id: "centre", fallbackLabel: "Centre", matches: ["centre"] },
        { id: "gare", fallbackLabel: "Gare", matches: ["gare"] }
      ]
    }]
  });
  config.stops = config.stops.filter(stop => stop.name !== "Soljenitsyne");
  config.stops.find(stop => stop.name === "Europe").name = "Europe renommé";
  const groups = groupsFromConfig(config);
  assert.equal(groups.length, 5);
  assert.equal(groups[0].lineRef, "STIF:Line::C09999:");
  assert.equal(groups[0].directions.length, 2);
  assert.deepEqual(groups[0].badge, { background: "#123456", color: "#fff" });
  assert.equal(groups[1].stop, "Europe renommé");
  assert.ok(groups.every(group => group.stop !== "Soljenitsyne"));
});

test("une carte ne peut pas utiliser une ligne absente", () => {
  const missing = structuredClone(BOARD_CONFIG);
  missing.stops[0].services[0].line = "404";
  assert.throws(() => groupsFromConfig(missing), /LIGNE_NON_CONFIGUREE/);
});

test("une carte dupliquée est détectée par ligne, références et critères de direction", () => {
  const config = structuredClone(BOARD_CONFIG);
  const service = config.stops[0].services[0];
  service.refs.push("IDFM:99999");
  service.directions.push({ id: "autre", matches: ["autre"] });
  const duplicate = structuredClone(service);
  duplicate.refs.reverse();
  duplicate.directions.reverse();
  duplicate.directions[1].matches.reverse();
  duplicate.directions[1].id = "autre-id";
  config.stops[0].services.push(duplicate);
  assert.throws(() => groupsFromConfig(config), /CARTE_DUPLIQUEE/);
});

test("une même ligne et un même quai peuvent afficher des directions distinctes", () => {
  const config = structuredClone(BOARD_CONFIG);
  const service = structuredClone(config.stops[0].services[0]);
  service.directions = [{ id: "autre", matches: ["autre"] }];
  config.stops[0].services.push(service);
  assert.equal(groupsFromConfig(config).length, 6);
});

test("le diagnostic SIRI connaît les lignes configurées", () => {
  assert.equal(LINE_REFS["175"], BOARD_CONFIG.lines["175"].lineRef);
  assert.equal(LINE_REFS["163"], BOARD_CONFIG.lines["163"].lineRef);
  const payload = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [] } } };
  assert.equal(inspectStopMonitoring(payload, "175").expectedLineRef, BOARD_CONFIG.lines["175"].lineRef);
});
