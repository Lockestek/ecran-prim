import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { GROUPS } from "../shared/services.js";

function createNode() {
  return {
    children: [], textContent: "", dataset: {}, disabled: false,
    classList: { add() {}, remove() {} },
    addEventListener() {}, removeAttribute() {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; }
  };
}
test("les cinq cartes passent par /api/libre, chaque sens de Plaisance interroge son quai", async () => {
  const now = Date.now();
  const future = new Date(now + 600000).toISOString();
  const makeVisit = (destination, status = "onTime") => ({
    destination, expectedDepartureTime: future, departureStatus: status
  });
  const routes = [];
  const board = createNode();
  const refresh = createNode();
  const nodes = {board, refresh, clock: createNode(), notice: createNode()};
  const document = {
    hidden: false,
    createElement: () => createNode(),
    getElementById: id => nodes[id],
    addEventListener() {}
  };
  const responses = {
    "175|IDFM:71427": [makeVisit("Les Bruyères")],
    "175|IDFM:471433": [makeVisit("Porte de Saint-Cloud"), makeVisit("Porte de Saint-Cloud", "cancelled")],
    "178|IDFM:72120": [makeVisit("La Défense")],
    // Réponse réelle de PRIM : destinationDisplay abrégée, nom complet présent.
    "163|IDFM:483464": [
      {
        ...makeVisit("Pte de Clichy"),
        destinationDisplay: "Pte de Clichy",
        destinationName: "Porte de Clichy",
        directionName: "Porte de Clichy"
      }
    ],
    // Autre quai PRIM : affichage abrégé, terminus complet disponible.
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
      return { ok:true, json:async()=>({groups:GROUPS,keyConfigured:true}) };
    }
    const u = new URL(path,"https://test.invalid");
    assert.equal(u.pathname,"/api/libre");
    const key = u.searchParams.get("line")+"|"+u.searchParams.get("ref");
    assert.ok(key in responses, "Référence inconnue : " + key);
    return {ok:true,json:async()=>({
      line:u.searchParams.get("line"),fetchedAt:new Date(now).toISOString(),
      passages:responses[key]
    })};
  };
  const source = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  runInNewContext(source, {
    document,fetch,Date,Intl,Map,Set,Promise,URL,
    setInterval(){return 1;},setTimeout(){return 2;},clearInterval(){},clearTimeout(){}
  });
  // Attendre que init() ait chargé la config et toutes les requêtes asynchrones.
  for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve));
  assert.equal(board.children.length,5);
  assert.equal(routes.filter(r=>r.startsWith("/api/libre?")).length,5);
  assert.equal(routes.filter(r=>r.startsWith("/api/passages?")).length,0);
  const urls175 = routes.filter(r=>r.includes("line=175")).map(r=>new URL(r,"https://test.invalid"));
  assert.equal(urls175.length, 2);
  assert.deepEqual(urls175.map(u=>u.searchParams.get("ref")).sort(), ["IDFM:471433", "IDFM:71427"]);
  assert.deepEqual(GROUPS.filter(g=>g.line==="175").map(g=>g.refs),
    [["IDFM:71427"], ["IDFM:471433"]]);
  assert.ok(GROUPS.filter(g=>g.line==="175").every(g=>g.refStatus !== "candidate"));
  const urls163 = routes.filter(r=>r.includes("line=163")).map(r=>new URL(r,"https://test.invalid"));
  assert.equal(urls163.length,2);
  assert.deepEqual(urls163.map(u=>u.searchParams.get("ref")).sort(), ["IDFM:26967","IDFM:483464"]);
  assert.deepEqual(GROUPS.filter(g=>g.line==="163").map(g=>g.refs),
    [["IDFM:483464"], ["IDFM:26967"]]);
  for (const card of board.children) {
    const times = card.children[1].children[1];
    assert.equal(times.children.length,1);
    assert.match(times.children[0].textContent,/min/);
  }
});
