# Mapping des arrêts et recherche des références PRIM

> **Référence :** configuration de `STOPS` dans `shared/stops.js` dans cette révision du dépôt. Ne jamais confondre un identifiant **utilisé dans l'application**, une **destination confirmée dans SIRI** et un **quai confirmé physiquement**.

## 1. Références configurées et niveau de validation

| Ligne / `LineRef` | Arrêt et sens recherché | Référence configurée | Statut |
| --- | --- | --- | --- |
| 172 / `STIF:Line::C01193:` | Institut Notre-Dame → Hôpital Henri Mondor | `IDFM:420278` | Configurée ; ligne, sens SIRI et quai à confirmer |
| 192 / `STIF:Line::C01213:` | Institut Notre-Dame → Marché International de Rungis | `IDFM:420278` | Configurée ; ligne, sens SIRI et quai à confirmer |
| 175 / `STIF:Line::C01196:` | Soljenitsyne → Les Bruyères | `IDFM:37781` | Configurée ; quai physique et sens à confirmer |
| 175 / `STIF:Line::C01196:` | Europe → Porte de Saint-Cloud | `IDFM:36863` | Configurée ; destination SIRI et quai à confirmer |
| 178 / `STIF:Line::C01199:` | Europe → La Défense | `IDFM:36863` | Configurée ; nature quai/zone et sens à confirmer |
| 163 / `STIF:Line::C01185:` | Plaisance → Porte de Clichy | `IDFM:483464` | **Ligne + destination confirmées dans SIRI** ; emplacement physique à vérifier |
| 163 / `STIF:Line::C01185:` | Plaisance → Nanterre – Préfecture RER | `IDFM:26967` | **Ligne + destination confirmées dans SIRI** ; emplacement physique à vérifier |

**Nom d'arrêt :** `IDFM:36863` concerne l'arrêt **Europe** pour les lignes **175 et 178** dans la configuration. Le libellé d'affichage dans `shared/stops.js` est « Europe ».

### Correspondances opérationnelles validées : 163 Plaisance

- `STIF:StopPoint:Q:483464:` → `STIF:Line::C01185:` → `directionName: Porte de Clichy` (affichage abrégé possible : `Pte de Clichy`).
- `STIF:StopPoint:Q:26967:` → `STIF:Line::C01185:` → `directionName: Nanterre - Préfecture RER` (affichage abrégé : `Nant.pref. RER`).

Ces correspondances sont confirmées par les observations PRIM/SIRI, **pas par inspection physique des poteaux**.

Données utiles pour distinguer les deux quais physiques de Plaisance (coordonnées à revérifier dans le référentiel IDFM) :

| `arrid` | Commune et arrêt | `zdaid` | Latitude | Longitude |
| --- | --- | --- | --- | --- |
| `483464` | Plaisance, La Garenne-Colombes | `46448` | `48.90578579907791` | `2.2524765159223645` |
| `26967` | Plaisance, La Garenne-Colombes | `46448` | `48.90575816493271` | `2.253813861559653` |

Les cartes 175 et 178 de la section « Europe » utilisent désormais la même référence PRIM `IDFM:36863`. Cette configuration ne constitue pas à elle seule une confirmation du quai physique ni des deux sens de circulation ; vérifier chaque couple ligne/référence séparément dans SIRI.

## 2. Reconnaître les bons identifiants

| Champ | Signification | Utilisation |
| --- | --- | --- |
| `arrid` | Identifiant de l'arrêt physique dans le référentiel `arrets` | Former le candidat PRIM `STIF:StopPoint:Q:<arrid>:` |
| `arrname` / `arrtown` | Nom de l'arrêt / commune | Sélectionner les quais plausibles |
| `arrgeopoint` | Coordonnées géographiques | Distinguer les deux côtés de la rue |
| `zdaid` | Zone de desserte | Regroupement, **pas** une référence de quai |
| `parent_station` (GTFS) | Regroupement d'arrêts dans GTFS | Ne pas convertir automatiquement en quai |
| `LineRef` | Ligne SIRI, ex. `STIF:Line::C01185:` | Vérifier que le passage appartient à la ligne ciblée |
| `MonitoringRef` | Référence interrogée dans `stop-monitoring` | Tester le quai candidat et examiner la destination |

Une conversion de `IDFM:<numéro>` en `STIF:StopPoint:Q:<numéro>:` par `normalizeRef` est **syntaxique** : elle ne valide ni la nature physique du quai, ni la ligne, ni la direction.

## 3. Extraction directe depuis le référentiel officiel IDFM

Ouvrir le jeu de données [**Référentiel des arrêts : Arrêts**](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/), puis la console Firefox (**F12 → Console**). Exécuter le script ci-dessous : il interroge l'API officielle **sans clé PRIM**. Les paramètres `arrtown` et `arrname` peuvent être adaptés au prochain arrêt recherché.

```javascript
(async () => {
  const url = new URL(
    "/api/explore/v2.1/catalog/datasets/arrets/records",
    "https://data.iledefrance-mobilites.fr"
  );

  url.searchParams.set("where", `
    arrtype = 'bus'
    AND (
      arrtown = 'Courbevoie'
      OR arrtown = 'La Garenne-Colombes'
    )
    AND (
      arrname LIKE '%Europe%'
      OR arrname LIKE '%Plaisance%'
    )
  `);
  url.searchParams.set("limit", "100");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`IDFM HTTP ${response.status}`);
  }

  const data = await response.json();

  console.table(data.results.map(r => ({
    arret: r.arrname,
    commune: r.arrtown,
    arrid: r.arrid,
    referencePRIM: `STIF:StopPoint:Q:${r.arrid}:`,
    zone: r.zdaid,
    latitude: r.arrgeopoint?.lat,
    longitude: r.arrgeopoint?.lon
  })));
})();
```

La sortie donne des **candidats de quais** et leurs coordonnées. **Elle ne suffit pas à attribuer les sens de circulation**. Un `arrid` peut être lié à une ligne sans que le terminus voulu soit desservi sur le quai examiné. Si plus de 100 résultats sont attendus, adapter la limite et la pagination de l'API.

## 4. Validation PRIM : méthode `/api/libre`

Forme générale :
```text
https://prim.14ffffff.com/api/libre?ref=STIF:StopPoint:Q:<arrid>:
https://prim.14ffffff.com/api/libre?lineRef=<identifiant C...>&ref=IDFM:<arrid>
https://prim.14ffffff.com/api/libre?line=<numéro>&ref=IDFM:<arrid>
```

Le premier mode restitue tous les passages du quai ; le deuxième filtre par `LineRef` sans déclaration préalable (forme courte ou SIRI complète). Le troisième filtre par numéro du référentiel IDFM, ou nom publié par PRIM en repli. En cas de numéro ambigu, contrôler `expectedLineRefs` et filtrer directement par `lineRef`. `line` et `lineRef` ne peuvent pas être combinés.

Requêtes correspondant aux **sept configurations actuellement utilisées** :
```text
172 · Institut Notre-Dame → Hôpital Henri Mondor
https://prim.14ffffff.com/api/libre?line=172&ref=IDFM:420278

192 · Institut Notre-Dame → Marché International de Rungis
https://prim.14ffffff.com/api/libre?line=192&ref=IDFM:420278

175 · Soljenitsyne → Les Bruyères
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:37781

175 · Europe → Porte de Saint-Cloud
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:36863

178 · Europe → La Défense
https://prim.14ffffff.com/api/libre?line=178&ref=IDFM:36863

163 · Plaisance → Porte de Clichy
https://prim.14ffffff.com/api/libre?line=163&ref=IDFM:483464

163 · Plaisance → Nanterre – Préfecture RER
https://prim.14ffffff.com/api/libre?line=163&ref=IDFM:26967
```

Pour **chaque candidat de quai** :

1. Vérifier `expectedLineRef`, `observedLines` et `matchedVisits` : le quai doit présenter la ligne voulue.
2. Relever le nom complet `passages[].directionName` pour configurer le sens ; `destinationName` et `destinationDisplay` permettent de vérifier les terminus, mais ne servent pas au mapping.
3. Relever `monitoringRef`, `expectedQuayRef`, `expectedDepartureTime` et `departureStatus` si disponibles. Les courses annulées ne constituent pas un passage exploitable.
4. Refaire les observations lorsque la ligne circule et tenir compte de `fetchedAt` (cache de 120 secondes). Un `matchedVisits: 0` ne suffit pas à invalider le quai.
5. Si possible, vérifier les coordonnées, le côté de rue, le panneau de ligne et le sens de circulation sur place.

`/api/libre` ne demande **pas** de `group`. Les anciens endpoints `/api/passages` et `/api/discover` sont supprimés.

## 5. Ajouter un arrêt à l'application

1. Définir **ligne, nom, commune, direction et terminus**.
2. Relever les `arrid` et coordonnées depuis `arrets` ; croiser `arrets-lignes` pour confirmer la desserte par la ligne.
3. Tester chaque `STIF:StopPoint:Q:<arrid>:` via `/api/libre` et contrôler `LineRef`, destination et sens.
4. Consigner dans ce tableau la référence retenue, la preuve SIRI et le niveau de confiance : **candidat / confirmé par SIRI / confirmé physiquement**.
5. Ajouter l'arrêt et son service dans `STOPS` de `shared/stops.js` : `name`, `line`, `refs`, `directions` (tableau de noms complets observés dans `passages[].directionName`, par exemple `["Porte de Clichy"]`).
6. La résolution de la ligne et du badge est automatique via `shared/idfm-bus-routes.js`. Si plusieurs lignes partagent le même numéro, préciser `route_id` dans le service ; si la ligne manque, actualiser le référentiel (`npm run update:lines`).
7. Exécuter `npm test`, vérifier `/api/config` et `/api/libre`, publier le Worker et contrôler la page desktop/mobile.

Ne jamais renseigner une destination ou un quai inventé pour compléter un groupe : conserver la référence en **candidat** tant que le test PRIM n'a pas établi le lien ligne/sens.

## 6. Sources

- [IDFM Open Data — Référentiel Arrêts](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/)
- [IDFM Open Data — Arrêts par ligne](https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/)
- [PRIM — Identification des objets](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/identification-des-objets)
- [Configuration des arrêts](../shared/stops.js) · [Normalisation](../shared/siri.js) · [Inspection SIRI](../shared/test-ref.js) · [Architecture](ARCHITECTURE.md)
