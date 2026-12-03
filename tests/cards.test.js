import test from "node:test";
import assert from "node:assert/strict";
import { BOARD_CONFIG } from "../shared/services.js";
import { normalizeRef } from "../shared/siri.js";
import { normalizeDestination } from "../public/libre-passages.js";

const text = value => typeof value === "string" && value.trim().length > 0;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

test("BOARD_CONFIG : syntaxe et cohérence des cartes", () => {
  const { display, lines, stops } = BOARD_CONFIG;
  assert.ok(object(display), "display invalide");
  assert.ok(["minutes", "hour", "both"].includes(display.timeDisplay), "timeDisplay invalide");
  assert.ok(Number.isInteger(display.passagesPerDirection) && display.passagesPerDirection > 0, "passagesPerDirection invalide");
  assert.equal(typeof display.showStopName, "boolean", "showStopName invalide");
  assert.ok(object(lines), "lines doit être un objet");
  for (const [line, config] of Object.entries(lines)) {
    assert.match(line, /^[A-Z0-9]{1,8}$/, "Numéro de ligne invalide");
    assert.ok(object(config) && text(config.lineRef), "lineRef invalide : " + line);
    if (config.badge != null) {
      assert.ok(object(config.badge) && text(config.badge.background) && text(config.badge.color), "badge invalide : " + line);
    }
  }
  assert.ok(Array.isArray(stops), "stops doit être un tableau");
  for (const stop of stops) {
    assert.ok(object(stop) && text(stop.name), "Nom d'arrêt invalide");
    assert.ok(Array.isArray(stop.services) && stop.services.length > 0, "Services absents : " + stop.name);
    for (const service of stop.services) {
      const label = stop.name + " / " + service.line;
      assert.ok(!Object.hasOwn(service, "id"), "ID de service obsolète : " + label);
      assert.ok(typeof service.line === "string" && Object.hasOwn(lines, service.line), "Ligne non déclarée : " + label);
      assert.ok(Array.isArray(service.refs) && service.refs.length > 0 &&
        service.refs.every(ref => text(ref) && normalizeRef(ref)), "Référence invalide : " + label);
      assert.ok(Array.isArray(service.directions) && service.directions.length > 0, "Directions absentes : " + label);
      const ids = new Set();
      for (const direction of service.directions) {
        assert.ok(object(direction) && text(direction.id) && !ids.has(direction.id), "ID de direction absent ou dupliqué : " + label);
        ids.add(direction.id);
        assert.ok(text(direction.fallbackLabel), "fallbackLabel invalide : " + label);
        assert.ok(Array.isArray(direction.matches) && direction.matches.length > 0 &&
          direction.matches.every(word => text(word) && normalizeDestination(word)), "matches invalide : " + label);
      }
    }
  }
});
