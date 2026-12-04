import { IDFM_BUS_ROUTES } from "./idfm-bus-routes.js";

export const normalizeLineName = name => String(name ?? "").replace(/\s/g, "").toUpperCase();
const byName = new Map();
for (const route of IDFM_BUS_ROUTES) {
  const name = normalizeLineName(route.route_short_name);
  if (!byName.has(name)) byName.set(name, []);
  byName.get(name).push(route);
}
export const busRoutesForLine = line => byName.get(normalizeLineName(line)) || [];
export const lineRefForRoute = route => "STIF:Line::" + route.route_id.slice(5) + ":";

export function resolveBusRoute(line, routeId) {
  const candidates = busRoutesForLine(line);
  if (routeId !== undefined) {
    const route = candidates.find(r => r.route_id === routeId);
    if (!route) throw new Error("ROUTE_ID_INVALIDE: " + line + " / " + routeId);
    return route;
  }
  if (!candidates.length) throw new Error("LIGNE_INCONNUE_IDFM: " + line);
  if (candidates.length > 1) throw new Error("LIGNE_AMBIGUE_IDFM: " + line + " / " +
    candidates.map(r => r.route_id).join(", "));
  return candidates[0];
}

export function badgeForRoute(route) {
  return route.route_color && route.route_text_color
    ? { background: "#" + route.route_color, color: "#" + route.route_text_color }
    : null;
}
