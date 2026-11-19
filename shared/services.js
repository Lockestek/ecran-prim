// Aucune référence de quai n'est présumée : à valider avec le référentiel IDFM.
export const GROUPS = [
  {
    id: "175-soljenitsyne", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Soljenitsyne", search: "Soljenitsyne",
    directions: [{ id: "bruyeres", label: "Les Bruyères", matches: ["bruyere"] }]
  },
  {
    id: "175-courbevoie-europe", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Courbevoie – Europe", search: "Courbevoie Europe",
    directions: [{ id: "saint-cloud", label: "Porte de Saint-Cloud", matches: ["porte de saint cloud"] }]
  },
  {
    id: "178-europe", line: "178", lineRef: "STIF:Line::C01199:",
    stop: "Europe", search: "Europe La Garenne Colombes",
    directions: [{ id: "defense", label: "La Défense", matches: ["la defense"] }]
  },
  {
    id: "163-plaisance-clichy", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes",
    directions: [{ id: "clichy", label: "Porte de Clichy", matches: ["porte de clichy"] }]
  },
  {
    id: "163-plaisance-nanterre", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes",
    directions: [{ id: "nanterre", label: "Nanterre – Préfecture RER", matches: ["nanterre prefecture", "charlebourg"] }]
  }
];
