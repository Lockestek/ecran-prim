import { normalizeRef } from "./stop-ref.js";

// Champs PRIM utilisés par la vue en trois lignes.
// La configuration des groupes sert à filtrer la ligne et les directions.
function fieldText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeDirectionName(text) {
  return String(text || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

// Une promesse par quai et par cycle, partagée même entre cartes parallèles.
export function fetchStopOnce(requests, ref, getJSON) {
  const key = normalizeRef(ref);
  if (!key) return Promise.reject(new Error("REFERENCE_ARRET_INVALIDE"));
  if (!requests.has(key)) {
    requests.set(key, getJSON("/api/libre?ref=" + encodeURIComponent(key)));
  }
  return requests.get(key);
}

export function passagesFromLibre(result, group, now = Date.now()) {
  if ((result.line !== null && result.line !== group.line) || !Array.isArray(result.passages)) {
    throw new Error("FORMAT_LIBRE_INVALIDE");
  }

  const directions = new Set(group.directions.map(normalizeDirectionName));
  const arrivals = [];
  for (const visit of result.passages) {
    // Une référence SIRI explicite prime sur le numéro, qui peut être partagé.
    if (visit.lineRef ? visit.lineRef !== group.lineRef
      : group.route_id || fieldText(visit.publishedLineName).replace(/\s/g, "").toUpperCase() !== group.line.replace(/\s/g, "").toUpperCase()) continue;
    const status = fieldText(visit.departureStatus).toLowerCase();
    if (status === "cancelled" || status === "canceled") continue;

    // Seul DirectionName identifie le sens ; les terminus ne servent pas au mapping.
    const directionName = fieldText(visit.directionName);
    if (!directionName || !directions.has(normalizeDirectionName(directionName))) continue;

    const rawTime = visit.expectedDepartureTime || visit.expectedArrivalTime ||
      visit.aimedDepartureTime;
    const atMs = Date.parse(rawTime || "");
    if (!Number.isFinite(atMs) || atMs < now - 90000) continue;

    arrivals.push({
      // Chaque champ vient de la visite PRIM correspondante.
      directionName,
      destinationName: fieldText(visit.destinationName) ||
        fieldText(visit.destinationDisplay),
      at: new Date(atMs).toISOString(),
      source: "PRIM"
    });
  }
  return arrivals;
}

export function nextPassages(passages, direction, limit = 2) {
  const name = normalizeDirectionName(direction);
  return passages.filter(p => normalizeDirectionName(p.directionName) === name)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, limit);
}
