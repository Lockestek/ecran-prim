// Références de quai utilisées par l'affichage via /api/libre.
// Une réponse vide ne prouve pas qu'une référence soit invalide.
// Plaisance dispose de deux quais PRIM distincts confirmés par destination :
// 483464 vers Porte de Clichy ; 26967 vers Nanterre – Préfecture RER.
export const GROUPS = [
  {
    id: "175-soljenitsyne", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Soljenitsyne", search: "Soljenitsyne", refs: ["IDFM:71427"],
    directions: [{ id: "bruyeres", fallbackLabel: "Les Bruyères", matches: ["bruyere"] }]
  },
  {
    id: "175-courbevoie-europe", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Europe", search: "Courbevoie Europe", refs: ["IDFM:36863"],
    directions: [{ id: "saint-cloud", fallbackLabel: "Porte de Saint-Cloud", matches: ["porte de saint cloud", "porte de st cloud"] }]
  },
  {
    id: "178-europe", line: "178", lineRef: "STIF:Line::C01199:",
    stop: "Europe", search: "Europe La Garenne Colombes", refs: ["IDFM:72120"],
    directions: [{ id: "defense", fallbackLabel: "La Défense", matches: ["la defense"] }]
  },
  {
    id: "163-plaisance-clichy", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: ["IDFM:483464"],
    directions: [{ id: "clichy", fallbackLabel: "Porte de Clichy", matches: ["porte de clichy"] }]
  },
  {
    id: "163-plaisance-nanterre", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: ["IDFM:26967"],
    directions: [{ id: "nanterre", fallbackLabel: "Nanterre – Préfecture", matches: ["nanterre prefecture", "charlebourg"] }]
  }
];
