// Liste des arrêts, lignes, quais et directions à afficher, dans cet ordre.
// Valider les références et les directions via /api/libre avant publication.
export const STOPS = [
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
];
