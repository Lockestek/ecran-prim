import { BOARD_CONFIG } from "./services.js";

// Une nouvelle ligne ne nécessite plus de modification dans ce module.
export const LINE_REFS = Object.fromEntries(
  Object.entries(BOARD_CONFIG.lines).map(([line, settings]) => [line, settings.lineRef])
);

function siriText(input) {
  if (typeof input === "string") return input;
  if (Array.isArray(input)) return input.map(siriText).find(Boolean) || "";
  if (input && typeof input === "object") return siriText(input.value ?? input.Value);
  return "";
}

/** Inspection du SIRI PRIM sans prédéfinir de groupe ni de destination. */
export function inspectStopMonitoring(payload, line) {
  const deliveries = payload?.Siri?.ServiceDelivery?.StopMonitoringDelivery;
  if (!Array.isArray(deliveries)) throw new Error("FORMAT_SIRI_INVALIDE");

  const expectedLineRef = LINE_REFS[line] || null;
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
      const normalizedLineName = publishedLineName?.replace(/\s/g, "").toUpperCase();
      const matchesLine = (expectedLineRef && lineRef === expectedLineRef) ||
        normalizedLineName === line;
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
    line, expectedLineRef,
    totalVisits: visits.length,
    matchedVisits: matching.length,
    observedLines,
    destinations: [...new Set(matching.map(v => v.destination).filter(Boolean))],
    passages: matching.slice(0, 30).map(({ matchesLine, ...entry }) => entry),
    truncated: matching.length > 30,
    note: matching.length === 0
      ? "Aucun passage observé pour cette ligne ; cela ne prouve pas que le quai soit invalide."
      : "Vérifier la destination et le quai physique avant de valider cette référence."
  };
}
