// Champs PRIM utilisés par la vue en trois lignes.
// La configuration des groupes ne sert qu'à filtrer les directions.
function fieldText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeDestination(text) {
  return String(text || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function passagesFromLibre(result, group, now = Date.now()) {
  if (result.line !== group.line || !Array.isArray(result.passages)) {
    throw new Error("FORMAT_LIBRE_INVALIDE");
  }

  const arrivals = [];
  for (const visit of result.passages) {
    const status = fieldText(visit.departureStatus).toLowerCase();
    if (status === "cancelled" || status === "canceled") continue;

    // Comparer les libellés PRIM complets et abrégés uniquement pour
    // identifier le bon sens, sans les substituer au contenu affiché.
    const names = [
      visit.destinationDisplay, visit.destinationName,
      visit.directionName, visit.destination
    ].map(normalizeDestination).filter(Boolean);
    const direction = group.directions.find(d =>
      d.matches.some(word => names.some(name =>
        name.includes(normalizeDestination(word)))));
    if (!direction) continue;

    const rawTime = visit.expectedDepartureTime || visit.expectedArrivalTime ||
      visit.aimedDepartureTime;
    const atMs = Date.parse(rawTime || "");
    if (!Number.isFinite(atMs) || atMs < now - 90000) continue;

    arrivals.push({
      directionId: direction.id,
      // Chaque champ vient de la visite PRIM correspondante.
      directionName: fieldText(visit.directionName),
      destinationName: fieldText(visit.destinationName) ||
        fieldText(visit.destinationDisplay),
      at: new Date(atMs).toISOString(),
      source: "PRIM"
    });
  }
  return arrivals;
}

export function nextPassages(passages, directionId, limit = 2) {
  return passages.filter(p => p.directionId === directionId)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, limit);
}
