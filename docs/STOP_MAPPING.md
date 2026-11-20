# Références de lignes et d'arrêts — Écran PRIM

> **Mis à jour le 20 novembre 2026** à partir de \`shared/services.js\` sur \`main\` (commit de code de référence \`41dd0f0\`), des essais PRIM transmis les 19–20/11/2026 et du référentiel public IDFM. Trois niveaux sont à distinguer : **(1)** référence configurée dans le code, **(2)** réponse SIRI observée avec la ligne et la destination attendues, **(3)** quai physique effectivement identifié dans le référentiel et sur le terrain. Une référence « utilisée » n'implique pas automatiquement les niveaux 2 et 3.

## 1. Mapping opérationnel actuellement codé

| Groupe de carte | Arrêt affiché | Ligne / LineRef PRIM | Sens retenu | Référence configurée (\`/api/libre\`) | Niveau de validation |
| --- | --- | --- | --- | --- | --- |
| \`175-soljenitsyne\` | Soljenitsyne | 175 / \`STIF:Line::C01196:\` | Les Bruyères | \`IDFM:71427\` | Référence historique utilisée et passages rapportés lors d'essais antérieurs ; **quai physique / sens à revalider** |
| \`175-courbevoie-europe\` | Courbevoie – Europe | 175 / \`STIF:Line::C01196:\` | Porte de Saint-Cloud | **\`IDFM:36863\`** | **Référence actuelle depuis le 20/11**, sélectionnée pour la carte ; réponse live et position physique **non revérifiées** dans cet audit |
| \`178-europe\` | Europe | 178 / \`STIF:Line::C01199:\` | La Défense uniquement | \`IDFM:72120\` | Référence issue des essais antérieurs ; **nature quai / zone et sens à revalider** |
| \`163-plaisance-clichy\` | Plaisance | 163 / \`STIF:Line::C01185:\` | Porte de Clichy | **\`IDFM:483464\`** | **Ligne + destination observées dans PRIM le 19/11/2026** ; côté physique à confirmer sur place |
| \`163-plaisance-nanterre\` | Plaisance | 163 / \`STIF:Line::C01185:\` | Nanterre – Préfecture RER | **\`IDFM:26967\`** | **Ligne + destination observées dans PRIM le 19/11/2026** ; côté physique à confirmer sur place |

Les valeurs \`IDFM:...\` dans la colonne « configurée » sont exactement celles de \`shared/services.js\`, **pas** nécessairement des \`ArRId\` physiques certifiés. Le Worker convertit actuellement \`IDFM:<nombre>\` en \`STIF:StopPoint:Q:<nombre>:\` pour le test \`stop-monitoring\` ; la transformation de chaîne n'apporte pas de garantie sémantique.

### Confirmation détaillée du 163 Plaisance

Les réponses JSON \`/api/libre\` communiquées le **19 novembre 2026** associent :

- \`IDFM:483464\` → \`STIF:StopPoint:Q:483464:\` → \`STIF:Line::C01185:\` → \`directionName: Porte de Clichy\` (affichage possible \`Pte de Clichy\`).
- \`IDFM:26967\` → \`STIF:StopPoint:Q:26967:\` → \`STIF:Line::C01185:\` → \`directionName: Nanterre - Préfecture RER\` (affichage possible \`Nant.pref. RER\`).

Le sens 163 est donc **confirmé au niveau des observations SIRI**. Ce résultat ne remplace pas un contrôle du poteau physique, de l'orientation routière et de la date de validité du référentiel.

### Historique utile : Europe 175

\`IDFM:471433\` figurait dans les essais et les anciennes documentations pour **175 → Porte de Saint-Cloud**. La carte a ensuite été modifiée pour utiliser **\`IDFM:36863\`**, dans la version de \`main\` examinée le 20 novembre. Les identifiants \`471433\`, \`39426\`, \`39427\`, \`36808\` et \`420557\` restent **des pistes d'enquête**, pas des équivalents certifiés du quai ciblé. Ne pas réintroduire automatiquement \`471433\` en se fondant sur une documentation antérieure.

La présence de \`IDFM:72120\` dans le contexte d'Europe (175 et 178) provient aussi d'un **pôle GTFS** ; ne pas en déduire que les deux lignes partagent un quai unique. Le groupe visuel « Europe » dans le navigateur ne constitue qu'un regroupement d'affichage.

## 2. GTFS historique ≠ référentiel officiel des quais ≠ SIRI PRIM

Les recherches du 19/11 dans un export GTFS public ont identifié les regroupements historiques suivants :

| Arrêt recherché | Pôle GTFS (\`parent_station\`) | Codes GTFS repérés autour du pôle | Réserve |
| --- | --- | --- | --- |
| Soljenitsyne (175) | \`IDFM:71427\` | \`IDFM:28786\`, \`IDFM:29007\`, \`IDFM:37781\` | Le parent \`71427\` n'est pas un \`ArRId\` physique démontré |
| Europe / Courbevoie–Europe (175, 178) | \`IDFM:72120\` | \`IDFM:36808\`, \`IDFM:36863\`, \`IDFM:39426\`, \`IDFM:39427\`, \`IDFM:420557\`, \`IDFM:471433\` | Tous ces quais ne sont pas desservis par chaque ligne ni dans le même sens |
| Plaisance (163) | \`IDFM:73876\` | \`IDFM:26967\`, \`IDFM:483464\` | Les deux références Plaisance ont ensuite été confirmées par destination PRIM |

**Provenance du contexte historique :** export \`stops.txt\` IDFM trouvé dans \`setec-labs/hackaviz-2026/data/input/IDFM-gtfs-0511/\`. Son horodatage exact et sa correspondance au référentiel actuel n'ont pas été établis. Ne pas confondre un \`parent_station\` GTFS (\`IDFM:73876\`, etc.), un \`zdaid\` du jeu de données \`arrets\` et le \`arrid\` du quai.

Le format de quai SIRI à tester est **\`STIF:StopPoint:Q:<arrid>:\`**. Une référence de zone, si nécessaire et acceptée par PRIM, peut avoir une autre sémantique (p. ex. \`STIF:StopArea:SP:<id>:\`) ; **ne pas convertir un identifiant de pôle GTFS en quai par supposition**.

## 3. Extraction directe depuis le référentiel officiel IDFM

Le jeu de données officiel [**Référentiel des arrêts : Arrêts**](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/) fournit notamment \`arrid\`, \`arrname\`, \`arrtown\`, \`zdaid\`, \`arrtype\` et les coordonnées \`arrgeopoint\`. Le référentiel public permet de consulter les identifiants des quais **sans clé PRIM**, à la différence de l'API des prochains passages.

**Procédure Firefox :** ouvrir la page du référentiel ci-dessus, puis **F12 → Console** et exécuter le script suivant. Il recherche les arrêts de type bus de **Courbevoie** et **La Garenne-Colombes** dont le nom contient **Europe** ou **Plaisance**. Adapter les deux clauses de communes et de noms pour les prochains arrêts à ajouter.

\`\`\`javascript
(async () => {
  const url = new URL(
    "/api/explore/v2.1/catalog/datasets/arrets/records",
    "https://data.iledefrance-mobilites.fr"
  );

  url.searchParams.set("where", \`
    arrtype = 'bus'
    AND (
      arrtown = 'Courbevoie'
      OR arrtown = 'La Garenne-Colombes'
    )
    AND (
      arrname LIKE '%Europe%'
      OR arrname LIKE '%Plaisance%'
    )
  \`);
  url.searchParams.set("limit", "100");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(\`IDFM HTTP \${response.status}\`);
  }

  const data = await response.json();

  console.table(data.results.map(r => ({
    arret: r.arrname,
    commune: r.arrtown,
    arrid: r.arrid,
    referencePRIM: \`STIF:StopPoint:Q:\${r.arrid}:\`,
    zone: r.zdaid,
    latitude: r.arrgeopoint?.lat,
    longitude: r.arrgeopoint?.lon
  })));
})();
\`\`\`

**À contrôler après l'extraction :** les champs \`arrid\` et \`zdaid\` ont des rôles différents ; une coordonnée proche n'identifie pas la ligne ni le sens. Si le format de \`arrgeopoint\` change, vérifier la structure renvoyée par l'API avant d'utiliser les colonnes latitude/longitude. Ce script **ne permet pas, à lui seul, d'attribuer chaque quai à sa direction**.

Quelques références de Plaisance précédemment observées dans le référentiel (à reconfirmer lors d'une nouvelle extraction) :

| \`arrid\` | Arrêt / commune | \`zdaid\` | Latitude | Longitude |
| --- | --- | --- | --- | --- |
| \`483464\` | Plaisance — La Garenne-Colombes | \`46448\` | \`48.90578579907791\` | \`2.2524765159223645\` |
| \`26967\` | Plaisance — La Garenne-Colombes | \`46448\` | \`48.90575816493271\` | \`2.253813861559653\` |

Ces deux points, espacés physiquement, sont cohérents avec l'existence de deux quais à examiner. **Ne pas confondre \`zdaid: 46448\` (référentiel Arrêts) avec \`parent_station: IDFM:73876\` (GTFS historique).**

### Découverte intégrée : \`/api/discover\`

Pour un groupe **déjà défini** dans \`shared/services.js\` :

\`\`\`text
https://prim.14ffffff.com/api/discover?group=175-courbevoie-europe
https://prim.14ffffff.com/api/discover?group=163-plaisance-clichy
\`\`\`

Le Worker combine [\`arrets-lignes\`](https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/) (arrêts desservis par \`route_id\`) et [\`arrets\`](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/) (vérification du \`arrid\` physique, de sa commune, etc.), sans secret PRIM. Il renvoie \`candidates\`, \`verifiedInPhysicalRegistry\`, \`directionStatus\` et \`diagnostics\`. Les candidats n'ont **pas de sens certifié** ; un \`candidates: []\` peut résulter du filtrage ligne, commune ou libellé et doit être interprété avec \`diagnostics.lineStopsReturned\` / \`diagnostics.inRequestedTown\`.

## 4. Essais opérationnels : méthode \`/api/libre\` recommandée

L'URL de référence pour vérifier un **couple ligne/quai** est :

\`\`\`text
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:36863
\`\`\`

Exemples correspondant aux **cinq cartes configurées actuellement** :

\`\`\`text
175 Soljenitsyne → Les Bruyères
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:71427

175 Courbevoie – Europe → Porte de Saint-Cloud
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:36863

178 Europe → La Défense
https://prim.14ffffff.com/api/libre?line=178&ref=IDFM:72120

163 Plaisance → Porte de Clichy
https://prim.14ffffff.com/api/libre?line=163&ref=IDFM:483464

163 Plaisance → Nanterre – Préfecture RER
https://prim.14ffffff.com/api/libre?line=163&ref=IDFM:26967
\`\`\`

Les requêtes peuvent utiliser directement la forme \`ref=STIF:StopPoint:Q:26967:\` (encodage d'URL normal recommandé). Analyser dans la réponse \`expectedLineRef\`, \`totalVisits\` (toutes lignes), \`matchedVisits\` (ligne demandée), \`observedLines\`, \`destinations\`, et les détails \`passages[].directionName\`, \`destinationName\`, \`destinationDisplay\`, \`monitoringRef\`, \`expectedQuayRef\`, \`expectedDepartureTime\`, \`departureStatus\`.

**Important :** \`/api/libre\` n'a pas besoin d'un identifiant \`group\`. Inversement, \`/api/passages?group=...&ref=...\` n'accepte que les cinq groupes connus ; \`GROUPE_INCONNU\` ne veut **pas** dire que le quai PRIM est invalide. L'ancienne route \`/api/test-ref\` a été renommée \`/api/libre\`.

Une absence de passages, une référence silencieuse hors période de service ou un sens non observé pendant un test ne suffisent pas à rejeter le quai. Les réponses sont mises en cache **120 secondes** : tenir compte de \`fetchedAt\` et tester de nouveau à une heure où la ligne circule.

## 5. Procédure reproductible pour ajouter un arrêt

1. **Définir le besoin** : numéro de ligne, arrêt affiché, sens/terminus attendu, commune, libellés alternatifs.
2. **Interroger le référentiel IDFM** : script Firefox ci-dessus, ou jeux \`arrets\` + \`arrets-lignes\` ; enregistrer \`arrid\`, \`arrname\`, \`arrtown\`, \`zdaid\`, coordonnées et date de consultation. Ne pas prendre un \`parent_station\` GTFS comme \`arrid\` sans confirmation.
3. **Constituer les candidats** : \`STIF:StopPoint:Q:<arrid>:\` pour chaque quai physique plausible, en comparant les coordonnées à la voirie. \`/api/discover\` peut aider pour un groupe existant, mais ne déduit pas le sens.
4. **Interroger chaque candidat avec \`/api/libre?line=<ligne>&ref=<référence>\`**. Vérifier la **bonne ligne**, la destination attendue et la direction dans \`passages\`. Recommencer à un horaire où des bus circulent, et distinguer les deux sens.
5. **Vérifier physiquement si possible** : côté de rue, panneau, direction de circulation, correspondance des coordonnées et du poteau. Ne pas marquer « certifié physiquement » sur un résultat SIRI seul.
6. **Enregistrer le mapping** dans ce fichier avec code, sens, méthode, date, preuve SIRI et statut (candidat / confirmé SIRI / confirmé physiquement).
7. **Ajouter la carte** dans \`shared/services.js\` (ID de groupe unique, \`line\`, \`lineRef\`, \`stop\`, \`refs\`, \`directions[].matches\`). Pour une **nouvelle ligne**, compléter aussi \`LINE_REFS\` dans \`shared/test-ref.js\` et, si nécessaire, les paramètres de recherche de \`shared/idfm.js\`.
8. **Tester** : \`npm test\`, appels \`/api/config\` et \`/api/libre\`, rendu des destinations, absence de doublons, rafraîchissement mobile et état après 15 minutes ; puis déployer explicitement le Worker et revérifier le domaine de production.

Ne jamais inventer un \`MonitoringRef\`, une destination observée ou une heure de passage pour « compléter » une carte.

## 6. Sources et maintenance

- [Référentiel des arrêts : Arrêts — source principale pour les \`ArRId\`](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/)
- [Référentiel des arrêts desservis par ligne — \`arrets-lignes\`](https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/)
- [Documentation PRIM — identification des objets](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/identification-des-objets)
- [Configuration des cartes dans le code](../shared/services.js)
- [Normalisation de références SIRI](../shared/siri.js)
- [Inspecteur des références](../shared/test-ref.js)
- [Architecture et état d'exposition des API](ARCHITECTURE.md)

**À revalider avant de considérer le mapping entièrement certifié :** \`IDFM:71427\` (175 Soljenitsyne), \`IDFM:36863\` (175 Europe) et \`IDFM:72120\` (178 Europe), avec captures de réponses PRIM datées, résolution de leur nature réelle (quai/zone) et concordance terrain. Les deux références Plaisance sont confirmées **fonctionnellement** par SIRI, mais pas encore par observation physique du poteau.
