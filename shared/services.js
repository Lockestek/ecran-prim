// Références validées par des passages PRIM observés le 19/11/2026.
// Les autres directions restent sans référence pour ne pas appeler PRIM inutilement.
export const GROUPS = [
  {
    id: "175-soljenitsyne", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Soljenitsyne", search: "Soljenitsyne", refs: ["IDFM:71427"],
    directions: [{ id: "bruyeres", label: "Les Bruyères", matches: ["bruyere"] }]
  },
  {
    id: "175-courbevoie-europe", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Courbevoie – Europe", search: "Courbevoie Europe", refs: [],
    directions: [{ id: "saint-cloud", label: "Porte de Saint-Cloud", matches: ["porte de saint cloud"] }]
  },
  {
    id: "178-europe", line: "178", lineRef: "STIF:Line::C01199:",
    stop: "Europe", search: "Europe La Garenne Colombes", refs: ["IDFM:72120"],
    directions: [{ id: "defense", label: "La Défense", matches: ["la defense"] }]
  },
  {
    id: "163-plaisance-clichy", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: [],
    directions: [{ id: "clichy", label: "Porte de Clichy", matches: ["porte de clichy"] }]
  },
  {
    id: "163-plaisance-nanterre", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: [],
    directions: [{ id: "nanterre", label: "Nanterre – Préfecture RER", matches: ["nanterre prefecture", "charlebourg"] }]
  }
];
