// Liste des arrêts, lignes, quais et directions à afficher, dans cet ordre.
// Valider les références et les directions via /api/libre avant publication.
export const STOPS = [
  {
    name: "Europe",
    services: [
      {
        line: "175", stop_id: ["IDFM:36863"],
        directions: ["Porte de Saint-Cloud"]
      },
      {
        line: "178", stop_id: ["IDFM:36863"],
        directions: ["La Défense"]
      }
    ]
  },
  {
    name: "Plaisance",
    services: [
      {
        line: "163", stop_id: ["IDFM:483464"],
        directions: ["Porte de Clichy"]
      },
      {
        line: "163", stop_id: ["IDFM:26967"],
        directions: ["Nanterre - Préfecture RER"]
      }
    ]
  },
  {
    name: "Soljenitsyne",
    services: [
      {
        line: "175", stop_id: ["IDFM:37781"],
        directions: ["Les Bruyères"]
      }
    ]
  }
];
