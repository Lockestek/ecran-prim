import { STOPS } from "./stops.js";
import { resolveBusRoute, lineRefForRoute, badgeForRoute } from "./idfm-lines.js";
import { normalizeDirectionName } from "../public/libre-passages.js";

// Configuration de présentation et assemblage des arrêts définis dans stops.js.
export const BOARD_CONFIG = {
  display: {
    timeDisplay: "minutes", // "minutes", "hour" ou "both"
    passagesPerDirection: 2,
    showStopName: true
  },
  stops: STOPS
};

// Adaptation vers les groupes utilisés par le Worker et le navigateur.
export function groupsFromConfig(config) {
  const seen = new Set();
  return config.stops.flatMap(stop => stop.services.map(service => {
    const route = resolveBusRoute(service.line, service.route_id);
    const key = JSON.stringify([
      route.route_id,
      [...new Set(service.stop_id)].sort(),
      [...new Set(service.directions.map(normalizeDirectionName))].sort()
    ]);
    if (seen.has(key)) throw new Error("CARTE_DUPLIQUEE: " + key);
    seen.add(key);
    return {
      ...service, stop: stop.name,
      lineRef: lineRefForRoute(route), badge: badgeForRoute(route)
    };
  }));
}

export const GROUPS = groupsFromConfig(BOARD_CONFIG);
