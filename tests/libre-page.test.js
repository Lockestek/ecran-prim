import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { GROUPS } from "../shared/services.js";
import { passagesFromLibre, nextPassages } from "../public/libre-passages.js";

function createNode(tag = "div") {
  return {
    tag, children: [], textContent: "", className: "", dataset: {}, style: {}, disabled: false,
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, removeAttribute() {}, setAttribute() {},
    append(...nodes) { this.children.push(...nodes); },
    prepend(...nodes) { this.children.unshift(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    querySelector(selector) { return findByClass(this, selector.slice(1))[0] || null; }
  };
}
function findByClass(root, className) {
  const found = [];
  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (String(node.className || "").split(/\s+/).includes(className)) found.push(node);
    for (const child of node.children || []) walk(child);
  }
  walk(root);
  return found;
}
test("les cinq cartes lisent la destination affichée depuis /api/libre, pas la configuration", async () => {
  const now = Date.now();
  const future = new Date(now + 600000).toISOString();
  const makeVisit = (destination, status = "onTime") => ({
    destination, destinationName: destination, directionName: destination,
    expectedDepartureTime: future, departureStatus: status
  });
  const routes = [];
  const board = createNode();
  const refresh = createNode();
  const nodes = {
    board, refresh, clock: createNode(), notice: createNode(),
    "last-updated": createNode(), "refresh-label": createNode()
  };
  const document = {
    hidden: false,
    createElement: tag => createNode(tag),
    createTextNode: text => ({ textContent: text, children: [] }),
    getElementById: id => nodes[id],
    addEventListener() {}
  };
  const responses = {
    "175|IDFM:71427": [makeVisit("Les Bruyères")],
    "175|IDFM:36863": [
      {
        ...makeVisit("Porte de Saint-Cloud"),
        destinationDisplay: "Pte de St-Cloud",
        destinationName: "Porte de Saint-Cloud",
        directionName: "Porte de Saint-Cloud"
      },
      makeVisit("Porte de Saint-Cloud", "cancelled")
    ],
    "178|IDFM:72120": [makeVisit("La Défense")],
    "163|IDFM:483464": [{
      ...makeVisit("Pte de Clichy"),
      destinationDisplay: "Pte de Clichy",
      destinationName: "Porte de Clichy",
      directionName: "Porte de Clichy"
    }],
    "163|IDFM:26967": [{
      ...makeVisit("Nant.pref. RER"),
      destinationDisplay: "Nant.pref. RER",
      destinationName: "Nanterre - Préfecture <RER>",
      directionName: "Nanterre - Préfecture RER"
    }]
  };
  const fetch = async path => {
    routes.push(path);
    if (path === "/api/config") {
      return { ok: true, json: async () => ({
        groups: GROUPS, keyConfigured: true, refreshSeconds: 180, autoRefreshActiveMinutes: 15
      }) };
    }
    const u = new URL(path, "https://test.invalid");
    assert.equal(u.pathname, "/api/libre");
    const key = u.searchParams.get("line") + "|" + u.searchParams.get("ref");
    assert.ok(key in responses, "Référence inconnue : " + key);
    return { ok: true, json: async () => ({
      line: u.searchParams.get("line"), fetchedAt: new Date(now).toISOString(),
      passages: responses[key]
    }) };
  };
  const source = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  runInNewContext(source.slice(source.indexOf("\n") + 1), {
    document, fetch, Date, Intl, Map, Set, Promise, URL,
    passagesFromLibre, nextPassages,
    setInterval() { return 1; }, setTimeout() { return 2; },
    clearInterval() {}, clearTimeout() {}
  });
  for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve));

  assert.equal(board.children.length, 3, "trois sections par arrêt");
  assert.ok(board.children.every(node => node.tag === "details" && node.open === true), "arrêts ouverts par défaut et repliables");
  assert.equal(findByClass(board, "stop-group-toggle").length, 3, "un bouton natif par arrêt");
  assert.equal(findByClass(board, "stop-group-chevron").length, 3, "chevrons indiquant l’action");
  assert.equal(findByClass(board, "route-card").length, 5);
  assert.equal(routes.filter(r => r.startsWith("/api/libre?")).length, 5);
  assert.equal(routes.filter(r => r.startsWith("/api/passages?")).length, 0);
  const urls175 = routes.filter(r => r.includes("line=175")).map(r => new URL(r, "https://test.invalid"));
  assert.deepEqual(urls175.map(u => u.searchParams.get("ref")).sort(), ["IDFM:36863", "IDFM:71427"]);
  assert.deepEqual(GROUPS.filter(g => g.line === "175").map(g => g.refs),
    [["IDFM:36863"], ["IDFM:71427"]]);
  const urls163 = routes.filter(r => r.includes("line=163")).map(r => new URL(r, "https://test.invalid"));
  assert.deepEqual(urls163.map(u => u.searchParams.get("ref")).sort(), ["IDFM:26967", "IDFM:483464"]);
  assert.deepEqual(GROUPS.filter(g => g.line === "163").map(g => g.refs),
    [["IDFM:483464"], ["IDFM:26967"]]);

  // Le titre provient de directionName ; destinationName alimente les lignes.
  // Les critères de filtrage ne sont pas substitués aux libellés PRIM.
  const headings = findByClass(board, "destination").map(node => node.textContent).sort();
  assert.deepEqual(headings,
    ["Les Bruyères", "Porte de Saint-Cloud", "La Défense", "Porte de Clichy", "Nanterre - Préfecture RER"].sort());
  assert.ok(GROUPS.every(g => g.directions.every(d => d.fallbackLabel)));
  const cards = findByClass(board, "route-card");
  assert.deepEqual(cards.map(card => findByClass(card, "passage-destination")[0].textContent),
    ["Porte de Saint-Cloud", "La Défense", "Porte de Clichy", "Nanterre - Préfecture <RER>", "Les Bruyères"]);
  assert.ok(GROUPS.every(g => !Object.hasOwn(g, "id")));
  const times = findByClass(board, "time");
  assert.equal(times.filter(node => /min/.test(node.textContent)).length, 5, "les passages annulés sont exclus");
});
