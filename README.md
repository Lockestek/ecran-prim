# Écran PRIM — Mes bus

Écran configurable de prochains passages des bus, servi par un Cloudflare Worker.

## Configuration des arrêts, lignes et cartes

Pour **ajouter, supprimer ou modifier une ligne, un arrêt, un quai, une direction ou l'ordre d'affichage**, éditer uniquement `STOPS` dans [`shared/stops.js`](shared/stops.js) via GitHub. Le Worker résout automatiquement le `route_id`, le `LineRef` et les couleurs à partir du référentiel local [`shared/idfm-bus-routes.js`](shared/idfm-bus-routes.js), puis transmet la configuration à la page par `/api/config`. Pour un numéro partagé par plusieurs lignes, préciser `route_id` dans le service. Voir [guide de configuration](docs/CONFIGURATION.md).

Les paramètres de présentation restent dans [`shared/services.js`](shared/services.js), objet `BOARD_CONFIG.display`.

La présentation par défaut reste : **2 passages, minutes restantes uniquement, nom de l'arrêt affiché**.

## Référentiel des lignes

Source : [Île-de-France Mobilités — Référentiel des lignes](https://data.iledefrance-mobilites.fr/explore/dataset/referentiel-des-lignes/), licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Instantané des lignes de bus, actives et prochainement actives, versionné dans Git ; aucun appel supplémentaire en production. Actualiser manuellement avec `npm run update:lines` (ou `npm run update:lines -- chemin/export.json`), puis `npm test` et commiter le fichier généré.

## Cartes configurées

- 172 · Institut Notre-Dame → Hôpital Henri Mondor : `IDFM:420278`
- 192 · Institut Notre-Dame → Marché International de Rungis : `IDFM:420278`
- 175 · Europe → Porte de Saint-Cloud : `IDFM:36863`
- 178 · Europe → La Défense : `IDFM:36863`
- 163 · Plaisance → Porte de Clichy : `IDFM:483464`
- 163 · Plaisance → Nanterre – Préfecture RER : `IDFM:26967`
- 175 · Soljenitsyne → Les Bruyères : `IDFM:37781`

Le navigateur interroge le quai entier via `/api/libre?ref=...` une seule fois par référence normalisée et par cycle, puis filtre localement la ligne et la direction. Les cartes 175 et 178 à Europe et les cartes 172 et 192 à Institut Notre-Dame partagent chacune une seule requête par quai (`IDFM:36863` et `IDFM:420278`), soit cinq requêtes par cycle.

Pour chaque service, `directions` est un tableau de noms correspondant à `passages[].directionName` (`MonitoredVehicleJourney.DirectionName` dans PRIM), par exemple `directions: ["Porte de Clichy"]`. Le navigateur compare les noms complets après normalisation de la casse, des accents et de la ponctuation. Les terminus affichés proviennent toujours de PRIM et ne participent pas au filtrage du sens.

## API

- **`GET /api/libre?ref=IDFM:483463`** : tous les passages du quai retournés par PRIM, sans filtre de ligne.
- **`GET /api/libre?lineRef=C01108&ref=IDFM:483463`** : filtrage direct par référence SIRI (forme courte ou `STIF:Line::C01108:`), même pour une ligne absente de la configuration.
- **`GET /api/libre?line=175&ref=IDFM:36863`** : filtrage par numéro dans le référentiel IDFM (même hors écran), ou `PublishedLineName` pour une ligne absente du référentiel. Un numéro ambigu renvoie les références candidates ; utiliser `lineRef` pour cibler une seule ligne. `line` et `lineRef` sont exclusifs. Les trois modes retournent `passages`, `destinations`, `observedLines`, `totalVisits`, `matchedVisits`, sans limitation locale à 30 passages.
- `GET /api/config` : configuration des cartes et métadonnées.
- `GET /api/diagnostics` : diagnostic technique de la connexion PRIM.

Les routes `/api/passages` et `/api/discover` sont supprimées ; elles retournent désormais `404 ROUTE_INCONNUE` après déploiement. La page principale utilise uniquement `/api/libre`, filtre les directions dans le navigateur, ignore les courses annulées, et affiche jusqu'à deux passages par direction (réglage configurable). Elle utilise deux références de quais distinctes pour les deux sens de Plaisance.

La clé `PRIM_API_KEY` ne quitte jamais le Worker. Cache Worker de 120 s par défaut sur `/api/libre`, mutualisé par quai normalisé avant filtrage. Les requêtes successives pour différentes lignes du même quai réutilisent le même SIRI brut et le même `fetchedAt`. Par défaut, le navigateur actualise toutes les 180 s pendant 15 min au maximum ; le bouton jaune relance une nouvelle session. Ces trois paramètres sont pilotés par les variables runtime du Worker. L'API libre est publique : ajouter authentification ou limitation de débit pour protéger le quota PRIM.

## Paramètres d'actualisation et de cache depuis Cloudflare

Dans **Workers & Pages → ecran-prim → Settings → Variables and Secrets**, créer trois variables de type **texte** (non secrètes) :

| Nom | Par défaut | Plage acceptée |
| --- | --- | --- |
| `AUTO_REFRESH_INTERVAL_SECONDS` | `180` secondes | 60–3600 secondes |
| `AUTO_REFRESH_ACTIVE_MINUTES` | `15` minutes | 1–1440 minutes |
| `LIBRE_CACHE_TTL_SECONDS` | `120` secondes | 0–3600 secondes ; `0` désactive le cache |

Le Worker valide les trois valeurs, utilise les valeurs par défaut si elles sont absentes/invalides, puis expose `refreshSeconds`, `autoRefreshActiveMinutes` et `libreCacheSeconds` via `GET /api/config` (`Cache-Control: no-store`). Le cache de `/api/libre` utilise `LIBRE_CACHE_TTL_SECONDS` pour `caches.default` ; l'en-tête `Cache-Control` de la réponse filtrée ne dépasse pas le TTL restant ; `0` saute complètement le cache, même en présence d'anciennes entrées. Le TTL est également intégré à la clé interne de cache pour éviter la réutilisation d'une entrée créée avec un ancien réglage. Le navigateur attend la configuration avant de démarrer l'actualisation. Le bouton jaune permet de reprendre une nouvelle fenêtre configurée. Une page déjà ouverte garde ses durées jusqu'à son rechargement.

Les trois variables doivent rester dans le dashboard plutôt que dans `[vars]` du dépôt. L'option `keep_vars = true` dans `wrangler.toml` permet de préserver les variables du dashboard à chaque `wrangler deploy`. Les modifications de variables nécessitent l'activation de la configuration Cloudflare correspondante.

## Développement et déploiement

La CI exécute `npm test` hors ligne pour tous les événements. Pour les PR internes hors Dependabot, elle attend le check Cloudflare Workers Builds réussi pour le SHA source, puis construit l'alias Preview permanent à partir du nom de branche (minuscules, caractères non DNS remplacés par des tirets) : `https://<branche>-ecran-prim.helloscript.workers.dev`. Les noms incompatibles ou trop longs pour un label DNS sont rejetés explicitement. Elle exécute `npm run test:api` via `WORKER_BASE_URL` et les secrets `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`, sans lire les commentaires GitHub ni utiliser une URL de commit. Les tests sont regroupés dans `test/` : `app.test.js` couvre neuf scénarios hors ligne (configuration, référentiel, SIRI, filtrage navigateur, mutualisation, cache, runtime, session et HTTP), dont les filtres `line` et `lineRef` simulés. `api.test.js` valide `/api/config` par comparaison avec la configuration du commit, puis `/api/libre` sans filtre une seule fois par référence de quai normalisée distincte. HTTP 200, contrat JSON et compteurs cohérents requis ; zéro passage accepté. Aucun test de dimensions CSS ni appel réel supplémentaire par ligne. Aucun repli production. L'alias pointe vers le dernier déploiement de la branche et ne garantit pas une version immuable. Les pushes sur main, déclenchements manuels et PR externes ne lancent que les tests hors ligne. Hors CI, fournir l'URL Preview de branche et les deux secrets pour `npm run test:api`. Si le build n'est pas confirmé après dix minutes, la CI échoue.

```sh
npm install
cp .env.example .dev.vars
# Renseigner PRIM_API_KEY dans .dev.vars
npm test
npm run dev
```

Pour déployer :

```sh
npx wrangler login
npx wrangler secret put PRIM_API_KEY
npm run deploy
```

Le secret existant configuré sur Cloudflare n'a pas besoin d'être changé si le Worker utilise le même nom/binding. La publication sur GitHub ne déploie pas le Worker sans intégration CI/CD.

Domaine : https://prim.14ffffff.com/

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Mapping des arrêts](docs/STOP_MAPPING.md)
