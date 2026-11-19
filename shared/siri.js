/** Extraction défensive du SIRI Lite PRIM ; pas d'horaires inventés. */
export const plain = (s) => String(s || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();

function value(input) {
  if (typeof input === "string") return input;
  if (Array.isArray(input)) return input.map(value).find(Boolean) || "";
  if (input && typeof input === "object") return input.value || input.Value || "";
  return "";
}

export function normalizeRef(input) {
  const ref = String(input || "").trim();
  if (/^STIF:Stop(?:Point:Q|Area:SP):[0-9]+:$/.test(ref)) return ref;
  // L'identifiant GTFS/Navitia IDFM:<num> ne prouve pas qu'il s'agit d'un ArR.
  // Conversion proposée pour essai et validation manuelle seulement.
  const match = ref.match(/^(?:stop_point:)?IDFM:([0-9]+)$/i);
  if (match) return `STIF:StopPoint:Q:${match[1]}:`;
  if (/^[0-9]{4,9}$/.test(ref)) return `STIF:StopPoint:Q:${ref}:`;
  return null;
}

export function parsePassages(payload, group, nowMs = Date.now()) {
  const deliveries = payload?.Siri?.ServiceDelivery?.StopMonitoringDelivery;
  if (!Array.isArray(deliveries)) throw new Error("Format de réponse SIRI Lite inattendu");
  const arrivals = [];
  for (const delivery of deliveries) {
    for (const visit of delivery.MonitoredStopVisit || []) {
      const journey = visit.MonitoredVehicleJourney || {};
      if (value(journey.LineRef) !== group.lineRef) continue;
      const call = journey.MonitoredCall || {};
      const destination = value(call.DestinationDisplay) ||
        value(journey.DestinationName) || value(journey.DirectionName);
      const normalized = plain(destination);
      const direction = group.directions.find(d =>
        d.matches.some(keyword => normalized.includes(plain(keyword))));
      if (!direction) continue;
      const rawTime = call.ExpectedDepartureTime || call.ExpectedArrivalTime ||
        call.AimedDepartureTime || call.AimedArrivalTime;
      const atMs = Date.parse(rawTime || "");
      if (!Number.isFinite(atMs) || atMs < nowMs - 90000) continue;
      const status = String(call.DepartureStatus || "").toLowerCase();
      if (status === "cancelled") continue;
      arrivals.push({
        directionId: direction.id, destination, at: new Date(atMs).toISOString(),
        status: call.DepartureStatus || null, source: "PRIM"
      });
    }
  }
  return arrivals.sort((a, b) => a.at.localeCompare(b.at));
}
