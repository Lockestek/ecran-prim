// Références de quai utilisées par l'affichage via /api/libre.
// Certaines sont des candidats : un résultat vide ne prouve pas une mauvaise référence.
// Pour Plaisance, la référence IDFM:483464 est interrogée une seule fois,
// puis ses passages sont filtrés localement pour les deux cartes.
export const GROUPS = [
  {
    id: "175-soljenitsyne", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Soljenitsyne", search: "Soljenitsyne", refs: ["IDFM:71427"],
    directions: [{ id: "bruyeres", label: "Les Bruyères", matches: ["bruyere"] }]
  },
  {
    id: "175-courbevoie-europe", line: "175", lineRef: "STIF:Line::C01196:",
    stop: "Courbevoie – Europe", search: "Courbevoie Europe", refs: ["IDFM:471433"], refStatus: "candidate",
    directions: [{ id: "saint-cloud", label: "Porte de Saint-Cloud", matches: ["porte de saint cloud", "porte de st cloud"] }]
  },
  {
    id: "178-europe", line: "178", lineRef: "STIF:Line::C01199:",
    stop: "Europe", search: "Europe La Garenne Colombes", refs: ["IDFM:72120"],
    directions: [{ id: "defense", label: "La Défense", matches: ["la defense"] }]
  },
  {
    id: "163-plaisance-clichy", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: ["IDFM:483464"], refStatus: "candidate",
    directions: [{ id: "clichy", label: "Porte de Clichy", matches: ["porte de clichy"] }]
  },
  {
    id: "163-plaisance-nanterre", line: "163", lineRef: "STIF:Line::C01185:",
    stop: "Plaisance", search: "Plaisance La Garenne Colombes", refs: ["IDFM:483464"], refStatus: "candidate",
    directions: [{ id: "nanterre", label: "Nanterre – Préfecture RER", matches: ["nanterre prefecture", "charlebourg"] }]
  }
];
