import test from "node:test";
import assert from "node:assert/strict";
import { GROUPS } from "../shared/services.js";
import { findOfficialStopCandidates, getRecords } from "../shared/idfm.js";

function fakeFetch(uri) {
  const url = new URL(uri);
  const route = url.searchParams.get("where");
  if (url.pathname.includes("/arrets-lignes/")) {
    assert.equal(route, "route_id = 'IDFM:C01196'");
    return Promise.resolve({
      ok: true,
      json: async () => ({
        total_count: 4,
        results: [
          { route_id: "IDFM:C01196", stop_id: "IDFM:471433", stop_name: "Europe", nom_commune: "Courbevoie" },
          { route_id: "IDFM:C01196", stop_id: "IDFM:39427", stop_name: "Courbevoie - Europe", nom_commune: "Courbevoie" },
          { route_id: "IDFM:C01196", stop_id: "IDFM:9876", stop_name: "Europe", nom_commune: "Paris" },
          { route_id: "IDFM:C01196", stop_id: "IDFM:555", stop_name: "Soljenitsyne", nom_commune: "Puteaux" }
        ]
      })
    });
  }
  assert.ok(url.pathname.includes("/arrets/"));
  return Promise.resolve({
    ok: true,
    json: async () => ({ total_count: 2, results: [
      { arrid: "39427", arrname: "Europe", arrtown: "Courbevoie", arrtype: "bus" },
      { arrid: "471433", arrname: "Europe", arrtown: "Courbevoie", arrtype: "bus" }
    ] })
  });
}

test("identifiants IDFM correspondant a la ligne et commune, non au seul nom", async () => {
  const group = GROUPS.find(g => g.id === "175-courbevoie-europe");
  const result = await findOfficialStopCandidates(group, fakeFetch);
  assert.deepEqual(result.candidates.map(c => c.ref), [
    "STIF:StopPoint:Q:39427:", "STIF:StopPoint:Q:471433:"
  ]);
  assert.equal(result.diagnostics.lineStopsReturned, 4);
  assert.equal(result.diagnostics.inRequestedTown, 2);
  assert.ok(result.candidates.every(c => c.verifiedInPhysicalRegistry));
  assert.ok(result.candidates.every(c => c.direction === null));
});

test("echec du referentiel complementaire: les codes arrets-lignes restent visibles", async () => {
  const group = GROUPS.find(g => g.id === "175-courbevoie-europe");
  const fetcher = async url => {
    if (url.includes("/arrets/")) return { ok: false, status: 503 };
    return fakeFetch(url);
  };
  const result = await findOfficialStopCandidates(group, fetcher);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.diagnostics.physicalRegistryAvailable, false);
});

test("rejet d'une erreur upstream officielle", async () => {
  await assert.rejects(getRecords("arrets-lignes", "x=1",
    async () => ({ ok: false, status: 502 })), /IDFM_OPENDATA_HTTP_502/);
});
