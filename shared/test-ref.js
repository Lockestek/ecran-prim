import { busRoutesForLine, lineRefForRoute, normalizeLineName } from "./idfm-lines.js";

function siriText(input) {
  if (typeof input === "string") return input;
  if (Array.isArray(input)) return input.map(siriText).find(Boolean) || "";
  if (input && typeof input === "object") return siriText(input.value ?? input.Value);
  return "";
}

export function normalizeLineRef(input) {
  const value = String(input ?? "").trim().toUpperCase();
  const match = value.match(/^(?:STIF:LINE::|IDFM:)?(C[0-9]+):?$/);
  return match ? `STIF:Line::${match[1]}:` : null;
}

/** Inspection du SIRI PRIM : quai entier, nom de ligne ou LineRef explicite. */
export function inspectStopMonitoring(payload, line = null, requestedLineRef = null) {
  const deliveries = payload?.Siri?.ServiceDelivery?.StopMonitoringDelivery;
  if (!Array.isArray(deliveries)) throw new Error("FORMAT_SIRI_INVALIDE");

  const expectedLineRefs = requestedLineRef ? [requestedLineRef]
    : line ? busRoutesForLine(line).map(lineRefForRoute) : [];
  const expectedLineRef = expectedLineRefs.length === 1 ? expectedLineRefs[0] : null;
  const refs = new Set(expectedLineRefs);
  const visits = [];
  for (const delivery of deliveries) {
    const monitored = delivery?.MonitoredStopVisit ?? [];
    if (!Array.isArray(monitored)) throw new Error("FORMAT_SIRI_INVALIDE");
    for (const visit of monitored) {
      const journey = visit?.MonitoredVehicleJourney || {};
      const call = journey.MonitoredCall || {};
      const lineRef = siriText(journey.LineRef) || null;
      const publishedLineName = siriText(journey.PublishedLineName) || null;
      const directionName = siriText(journey.DirectionName) || null;
      const destinationName = siriText(journey.DestinationName) || null;
      const destinationDisplay = siriText(call.DestinationDisplay) || null;
      const normalizedLineName = normalizeLineName(publishedLineName);
      const matchesLine = requestedLineRef ? lineRef === requestedLineRef
        : !line || (refs.size
          ? (lineRef ? refs.has(lineRef) : refs.size === 1 && normalizedLineName === normalizeLineName(line))
          : normalizedLineName === normalizeLineName(line));
      visits.push({
        matchesLine: !!matchesLine,
        lineRef, publishedLineName, directionName, destinationName,
        destinationDisplay,
        destination: destinationDisplay || destinationName || directionName,
        monitoringRef: siriText(visit?.MonitoringRef) || null,
        expectedQuayRef: siriText(call.DepartureStopAssignment?.ExpectedQuayRef) ||
          siriText(call.ArrivalStopAssignment?.ExpectedQuayRef) || null,
        expectedDepartureTime: call.ExpectedDepartureTime || null,
        expectedArrivalTime: call.ExpectedArrivalTime || null,
        aimedDepartureTime: call.AimedDepartureTime || null,
        departureStatus: call.DepartureStatus || null
      });
    }
  }

  const matching = visits.filter(v => v.matchesLine);
  const observedLines = [...new Map(visits.map(v => [
    `${v.lineRef || ""}|${v.publishedLineName || ""}`,
    { lineRef: v.lineRef, publishedLineName: v.publishedLineName }
  ])).values()];
  return {
    line, expectedLineRef, expectedLineRefs,
    totalVisits: visits.length,
    matchedVisits: matching.length,
    observedLines,
    destinations: [...new Set(matching.map(v => v.destination).filter(Boolean))],
    passages: matching.map(({ matchesLine, ...entry }) => entry),
    truncated: false,
    note: expectedLineRefs.length > 1
      ? "Plusieurs lignes IDFM portent ce numéro ; utiliser lineRef pour sélectionner une ligne unique."
      : matching.length === 0
      ? line && !expectedLineRef
        ? "Ligne absente du référentiel et aucun PublishedLineName correspondant ; utiliser lineRef ou interroger le quai sans filtre."
        : "Aucun passage observé ; cela ne prouve pas que le quai soit invalide."
      : "Vérifier la destination et le quai physique avant de valider cette référence."
  };
}
