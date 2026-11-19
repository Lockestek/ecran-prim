import { plain, normalizeRef } from "./siri.js";

const ODS_URL = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets";
const STOP_FIELDS = {
  "175-soljenitsyne": { town: "Puteaux", aliases: ["soljenitsyne"] },
  "175-courbevoie-europe": { town: "Courbevoie", aliases: ["europe", "courbevoie europe"] },
  "178-europe": { town: "Courbevoie", aliases: ["europe", "courbevoie europe"] },
  "163-plaisance-clichy": { town: "La Garenne-Colombes", aliases: ["plaisance"] },
  "163-plaisance-nanterre": { town: "La Garenne-Colombes", aliases: ["plaisance"] }
};

/** Public open-data endpoint (no PRIM secret). Offset pagination avoids missing stops. */
export async function getRecords(dataset, where, fetcher = fetch) {
  const collected = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const url = new URL(`${ODS_URL}/${dataset}/records`);
    url.searchParams.set("where", where);
    url.searchParams.set("limit", "100");
    url.searchParams.set("offset", String(offset));
    const response = await fetcher(url.toString(), {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`IDFM_OPENDATA_HTTP_${response.status}`);
    const json = await response.json();
    if (!Array.isArray(json?.results)) throw new Error("IDFM_OPENDATA_FORMAT_INCONNU");
    collected.push(...json.results);
    if (json.results.length < 100) return collected;
    if (typeof json.total_count === "number" && collected.length >= json.total_count) return collected;
  }
  throw new Error("IDFM_OPENDATA_PAGINATION_TROP_LONGUE");
}

/**
 * Official IDFM "arrets-lignes" associates each bus route with physical stop IDs
 * (IDFM:<ArRId>). The "arrets" dataset independently confirms ArRId / town.
 * Neither dataset specifies the operational direction. Never infer it.
 */
export async function findOfficialStopCandidates(group, fetcher = fetch) {
  const config = STOP_FIELDS[group.id];
  if (!config) throw new Error("GROUPE_INCONNU");
  const lineId = group.lineRef.match(/C[0-9]+/)?.[0];
  if (!lineId) throw new Error("LIGNE_SANS_IDENTIFIANT");

  const lineStops = await getRecords("arrets-lignes", `route_id = 'IDFM:${lineId}'`, fetcher);
  // Le référentiel ArR enrichit les données, mais sa disponibilité ne doit
  // pas empêcher de découvrir les StopPoint officiels par ligne.
  let physicalStops = [];
  let physicalRegistryAvailable = true;
  try {
    physicalStops = await getRecords("arrets", `arrtown = '${config.town.replace(/'/g, "''")}'`, fetcher);
  } catch {
    physicalRegistryAvailable = false;
  }
  const byId = new Map(physicalStops.map(stop => [String(stop.arrid), stop]));
  const candidates = [];
  let sameTownCount = 0;
  for (const row of lineStops) {
    const name = row.stop_name || "";
    const town = row.nom_commune || "";
    const stopName = plain(name);
    if (plain(town) !== plain(config.town)) continue;
    sameTownCount++;
    if (!config.aliases.some(alias => stopName === alias || stopName.endsWith(" " + alias))) continue;
    const stopId = /^IDFM:([0-9]+)$/.exec(String(row.stop_id || ""));
    if (!stopId) continue;
    const physical = byId.get(stopId[1]);
    // A stop may have a parent commercial name different from its physical name.
    // Still report the code from the official route association even if not found
    // in the supplementary "arrets" dataset.
    const ref = normalizeRef(row.stop_id);
    if (!ref || candidates.some(c => c.ref === ref)) continue;
    candidates.push({
      ref,
      arrid: stopId[1],
      name,
      town,
      routeId: row.route_id,
      physicalName: physical?.arrname || null,
      verifiedInPhysicalRegistry: !!physical,
      type: physical?.arrtype || null,
      source: "IDFM arrets-lignes",
      direction: null,
      directionStatus: "A vérifier dans PRIM stop-monitoring"
    });
  }
  candidates.sort((a, b) =>
    Number(b.verifiedInPhysicalRegistry) - Number(a.verifiedInPhysicalRegistry) ||
    a.arrid.localeCompare(b.arrid, "fr", { numeric: true }));
  return {
    candidates,
    diagnostics: {
      lineId, lineStopsReturned: lineStops.length, inRequestedTown: sameTownCount,
      matchedStopPoints: candidates.length, physicalRegistryAvailable,
      physicalStopsReturned: physicalStops.length
    }
  };
}
