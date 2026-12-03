import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG, GROUPS, groupsFromConfig } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { LINE_REFS, inspectStopMonitoring } from "../shared/test-ref.js";

function fixture() {
  return {
    lines: {
      "901": { lineRef: "STIF:Line::C09001:", badge: { background: "#123456", color: "#fff" } },
      "902": { lineRef: "STIF:Line::C09002:" }
    },
    stops: [
      { name: "Alpha", services: [
        { line: "901", refs: ["IDFM:10001"], directions: [
          { id: "east", fallbackLabel: "Est", matches: ["est", "east"] },
          { id: "west", fallbackLabel: "Ouest", matches: ["ouest"] }
        ] },
        { line: "902", refs: ["IDFM:10001"], directions: [
          { id: "station", fallbackLabel: "Gare", matches: ["gare"] }
        ] }
      ] },
      { name: "Beta", services: [
        { line: "901", refs: ["IDFM:10002"], directions: [
          { id: "north", fallbackLabel: "Nord", matches: ["nord"] }
        ] }
      ] }
    ]
  };
}

test("les groupes suivent l'ordre de la configuration, sans ID de service", () => {
  const config = fixture();
  const groups = groupsFromConfig(config);
  assert.deepEqual(groups.map(g => [g.stop, g.line]), [
    ["Alpha", "901"], ["Alpha", "902"], ["Beta", "901"]
  ]);
  assert.deepEqual(groups[0].directions, config.stops[0].services[0].directions);
  assert.equal(groups[0].lineRef, config.lines["901"].lineRef);
  assert.deepEqual(groups[0].badge, config.lines["901"].badge);
  assert.equal(groups[1].badge, null);
  assert.ok(groups.every(g => !Object.hasOwn(g, "id")));
});

test("ajouter, retirer et réordonner des cartes ne nécessite que la configuration", () => {
  const config = fixture();
  const removed = config.stops.shift();
  config.stops[0].name = "Beta renommé";
  config.stops.push({ name: "Gamma", services: [removed.services[1]] });
  assert.deepEqual(groupsFromConfig(config).map(g => [g.stop, g.line]), [
    ["Beta renommé", "901"], ["Gamma", "902"]
  ]);
});

test("une ligne non déclarée est rejetée", () => {
  const config = fixture();
  config.stops[0].services[0].line = "404";
  assert.throws(() => groupsFromConfig(config), /LIGNE_NON_CONFIGUREE/);
});

test("un doublon structurel est rejeté indépendamment de l'ordre et des ID de direction", () => {
  const config = fixture();
  const service = config.stops[0].services[0];
  service.refs.push("IDFM:10003");
  const duplicate = structuredClone(service);
  duplicate.refs.reverse();
  duplicate.directions.reverse();
  duplicate.directions[1].matches.reverse();
  duplicate.directions[1].id = "other-id";
  config.stops[0].services.push(duplicate);
  assert.throws(() => groupsFromConfig(config), /CARTE_DUPLIQUEE/);
});

test("une même ligne et un même quai peuvent afficher des directions différentes", () => {
  const config = fixture();
  const service = structuredClone(config.stops[0].services[0]);
  service.directions = [{ id: "other", matches: ["autre"] }];
  config.stops[0].services.push(service);
  assert.equal(groupsFromConfig(config).length, 4);
});

test("la configuration active est structurellement valide et reste librement modifiable", () => {
  const { display, lines, stops } = BOARD_CONFIG;
  assert.ok(["minutes", "hour", "both"].includes(display.timeDisplay));
  assert.ok(Number.isInteger(display.passagesPerDirection) && display.passagesPerDirection > 0);
  assert.equal(typeof display.showStopName, "boolean");
  assert.deepEqual(GROUPS, groupsFromConfig(BOARD_CONFIG));
  assert.equal(GROUPS.length, stops.reduce((n, stop) => n + stop.services.length, 0));
  for (const stop of stops) {
    assert.ok(typeof stop.name === "string" && stop.name.trim());
    for (const service of stop.services) {
      assert.ok(!Object.hasOwn(service, "id"));
      assert.ok(lines[service.line]?.lineRef);
      assert.ok(Array.isArray(service.refs) && service.refs.length > 0);
      assert.ok(service.refs.every(ref => normalizeRef(ref)));
      assert.ok(Array.isArray(service.directions) && service.directions.length > 0);
      const ids = service.directions.map(d => d.id);
      assert.ok(ids.every(id => typeof id === "string" && id.trim()));
      assert.equal(new Set(ids).size, ids.length, "ID de direction uniques dans une carte");
      for (const direction of service.directions) {
        assert.ok(Array.isArray(direction.matches) && direction.matches.length > 0);
        assert.ok(direction.matches.every(word => typeof word === "string" && word.trim()));
      }
    }
  }
});

test("le parseur SIRI utilise les lignes déclarées, sans liste parallèle", () => {
  assert.deepEqual(LINE_REFS, Object.fromEntries(
    Object.entries(BOARD_CONFIG.lines).map(([line, settings]) => [line, settings.lineRef])
  ));
  for (const [line, ref] of Object.entries(LINE_REFS)) {
    const payload = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [] } } };
    assert.equal(inspectStopMonitoring(payload, line).expectedLineRef, ref);
  }
});
