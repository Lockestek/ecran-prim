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
    "178": { lineRef: "STIF:Line::C01199:", badge: { background: "#0055c8", color: "#fff" } }
  },
  // L'ordre des arrêts et des services ci-dessous est l'ordre affiché à l'écran.
  stops: [
    {
      name: "Europe",
      services: [
        {
          id: "175-courbevoie-europe", line: "175", refs: ["IDFM:36863"],
          directions: [{ id: "saint-cloud", fallbackLabel: "Porte de Saint-Cloud", matches: ["porte de saint cloud", "porte de st cloud"] }]
        },
        {
          id: "178-europe", line: "178", refs: ["IDFM:72120"],
          directions: [{ id: "defense", fallbackLabel: "La Défense", matches: ["la defense"] }]
        }
      ]
    },
    {
      name: "Plaisance",
      services: [
        {
          id: "163-plaisance-clichy", line: "163", refs: ["IDFM:483464"],
          directions: [{ id: "clichy", fallbackLabel: "Porte de Clichy", matches: ["porte de clichy"] }]
        },
        {
          id: "163-plaisance-nanterre", line: "163", refs: ["IDFM:26967"],
          directions: [{ id: "nanterre", fallbackLabel: "Nanterre – Préfecture", matches: ["nanterre prefecture", "charlebourg"] }]
        }
      ]
    },
    {
      name: "Soljenitsyne",
      services: [
        {
          id: "175-soljenitsyne", line: "175", refs: ["IDFM:71427"],
          directions: [{ id: "bruyeres", fallbackLabel: "Les Bruyères", matches: ["bruyere"] }]
        }
      ]
    }
  ]
};

// Adaptation vers les groupes utilisés par le Worker et le navigateur.
export function groupsFromConfig(config) {
  const ids = new Set();
  return config.stops.flatMap(stop => stop.services.map(service => {
    const line = config.lines[service.line];
    if (!line?.lineRef) throw new Error("LIGNE_NON_CONFIGUREE: " + service.line);
    if (ids.has(service.id)) throw new Error("CARTE_DUPLIQUEE: " + service.id);
    ids.add(service.id);
    return {
      ...service, stop: stop.name,
      lineRef: line.lineRef, badge: line.badge || null
    };
  }));
}

export const GROUPS = groupsFromConfig(BOARD_CONFIG);
