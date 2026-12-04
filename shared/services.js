import { resolveBusRoute, lineRefForRoute, badgeForRoute } from "./idfm-lines.js";
import { normalizeDirectionName } from "../public/libre-passages.js";

// Configuration unique de l'écran : ordre des arrêts, lignes, directions et présentation.
// Pour ajouter/supprimer une carte, modifier uniquement BOARD_CONFIG ci-dessous.
// Valider les couples ligne/quai et les destinations via /api/libre avant publication.
export const BOARD_CONFIG = {
  display: {
    timeDisplay: "minutes", // "minutes", "hour" ou "both"
    passagesPerDirection: 2,
    showStopName: true
  },
  // L'ordre des arrêts et des services ci-dessous est l'ordre affiché à l'écran.
  stops: [
    {
      name: "Institut Notre-Dame",
      services: [
        {
          line: "172", refs: ["IDFM:420278"],
          directions: ["Hôpital Henri Mondor"]
        },
        {
          line: "192", refs: ["IDFM:420278"],
          directions: ["Marché International de Rungis"]
        }
      ]
    },
    {
      name: "Europe",
      services: [
        {
          line: "175", refs: ["IDFM:36863"],
          directions: ["Porte de Saint-Cloud"]
        },
        {
          line: "178", refs: ["IDFM:36863"],
          directions: ["La Défense"]
        }
      ]
    },
    {
      name: "Plaisance",
      services: [
        {
          line: "163", refs: ["IDFM:483464"],
          directions: ["Porte de Clichy"]
        },
        {
          line: "163", refs: ["IDFM:26967"],
          directions: ["Nanterre - Préfecture RER"]
        }
      ]
    },
    {
      name: "Soljenitsyne",
      services: [
        {
          line: "175", refs: ["IDFM:37781"],
          directions: ["Les Bruyères"]
        }
      ]
    }
  ]
};

// Adaptation vers les groupes utilisés par le Worker et le navigateur.
export function groupsFromConfig(config) {
  const seen = new Set();
  return config.stops.flatMap(stop => stop.services.map(service => {
    const route = resolveBusRoute(service.line, service.route_id);
    const key = JSON.stringify([
      route.route_id,
      [...new Set(service.refs)].sort(),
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
