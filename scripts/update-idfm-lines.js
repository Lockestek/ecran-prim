import { readFile, writeFile } from "node:fs/promises";
const source = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/referentiel-des-lignes/exports/json";
// Facultatif : passer le chemin d'un export JSON officiel téléchargé localement.
const input = process.argv[2] ? JSON.parse(await readFile(process.argv[2], "utf8"))
  : await fetch(source, { signal: AbortSignal.timeout(60000) }).then(response => {
    if (!response.ok) throw new Error("IDFM HTTP " + response.status);
    return response.json();
  });
if (!Array.isArray(input)) throw new Error("EXPORT_IDFM_INVALIDE");
const color = value => /^[0-9a-f]{6}$/i.test(value ?? "") ? String(value).toUpperCase() : null;
const ids = new Set();
const routes = [];
for (const record of input) {
  const r = Object.fromEntries(Object.entries(record).map(([key, value]) => [key.toLowerCase(), value]));
  if (r.transportmode !== "bus") continue;
  const name = String(r.shortname_line || r.name_line || "").trim();
  if (!/^C[0-9]+$/.test(r.id_line) || ids.has(r.id_line) || !name) throw new Error("LIGNE_IDFM_INVALIDE: " + r.id_line);
  ids.add(r.id_line);
  routes.push({ route_id: "IDFM:" + r.id_line, route_short_name: name,
    route_color: color(r.colourweb_hexa), route_text_color: color(r.textcolourweb_hexa), status: r.status });
}
if (routes.length < 1000) throw new Error("EXPORT_IDFM_INCOMPLET: " + routes.length);
routes.sort((a, b) => a.route_id.localeCompare(b.route_id));
const date = new Date().toISOString().slice(0, 10);
const content = "// Source : Île-de-France Mobilités, référentiel-des-lignes (bus), ODbL 1.0.\n" +
  "// https://opendatacommons.org/licenses/odbl/1-0/ — voir NOTICE-DATA.md (hors MIT).\n" +
  "// Extraction du " + date + " ; ID_Line converti en route_id GTFS IDFM:C…\n" +
  "// Inclut les lignes actives et prochainement actives. Ne pas modifier à la main.\n" +
  "export const IDFM_BUS_ROUTES = [\n" + routes.map(r => "  " + JSON.stringify(r)).join(",\n") + "\n];\n";
await writeFile(new URL("../shared/idfm-bus-routes.js", import.meta.url), content);
console.log(routes.length + " lignes IDFM importées. Exécuter npm test avant de commiter.");
