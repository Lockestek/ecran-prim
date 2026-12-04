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
  lines: {
    "163": { lineRef: "STIF:Line::C01185:", badge: { background: "#dc9600", color: "#000" } },
    "175": { lineRef: "STIF:Line::C01196:", badge: { background: "#0055c8", color: "#fff" } },
    "73": { lineRef: "STIF:Line::C01108:" , badge: { background: "#5a230a", color: "#fff" } },
    "178": { lineRef: "STIF:Line::C01199:", badge: { background: "#0055c8", color: "#fff" } }
  },
  // L'ordre des arrêts et des services ci-dessous est l'ordre affiché à l'écran.
  stops: [
    {
      name: "Charlebourg",
      services: [
        {
          line: "163", refs: ["IDFM:27227"],
          directions: ["Porte de Clichy"]
        },
        {
          line: "73", refs: ["IDFM:483463"],
          directions: ["Musée d'Orsay"]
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
    const line = config.lines[service.line];
    if (!line?.lineRef) throw new Error("LIGNE_NON_CONFIGUREE: " + service.line);
    const key = JSON.stringify([
      service.line,
      [...new Set(service.refs)].sort(),
      [...new Set(service.directions.map(normalizeDirectionName))].sort()
    ]);
    if (seen.has(key)) throw new Error("CARTE_DUPLIQUEE: " + key);
    seen.add(key);
    return {
      ...service, stop: stop.name,
      lineRef: line.lineRef, badge: line.badge || null
    };
  }));
}

export const GROUPS = groupsFromConfig(BOARD_CONFIG);
