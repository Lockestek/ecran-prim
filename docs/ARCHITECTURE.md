# Architecture technique — Écran PRIM

> **Référence :** configuration de `STOPS` et de `BOARD_CONFIG.display` dans cette révision du dépôt. La révision effectivement servie par le domaine Cloudflare doit être contrôlée séparément.

## 1. Fonctionnement

Écran public de prochains passages des lignes **163, 172, 175, 178 et 192**, basé exclusivement sur les réponses PRIM/SIRI. Sept cartes directionnelles sont réparties en quatre sections repliables, ouvertes par défaut : **Institut Notre-Dame**, **Europe**, **Plaisance** et **Soljenitsyne**. Les lignes 175 et 178 à Europe utilisent la même référence PRIM (`IDFM:36863`) ; la correspondance avec le quai physique reste à confirmer.

Les éléments principaux sont :
- `public/index.html`, `public/style.css`, `public/app.js` : interface et actualisation navigateur, fond sombre, cartes claires, mise en page mobile.
- `shared/stops.js` : liste ordonnée des arrêts, lignes, références et noms de direction (`STOPS`).
- `shared/services.js` : paramètres de présentation, assemblage de `BOARD_CONFIG` et contrôle des doublons par route IDFM, références et directions.
- `shared/idfm-bus-routes.js` : instantané officiel des lignes de bus IDFM (route_id, nom court, couleurs, statut), embarqué dans le Worker ; `shared/idfm-lines.js` résout le numéro en `LineRef` et badge. Source et actualisation documentées dans le README.
- `public/app.js` conserve un tableau d'objets d'état (un par carte), utilisés directement pour les rafraîchissements et le rendu ; aucun identifiant de service n'est nécessaire.
- `worker/src/index.js` : routage HTTP, cache Cloudflare, accès à PRIM et réponse JSON.
- `shared/siri.js` : normalisation des références de quai.
- `shared/test-ref.js` : inspection SIRI du quai entier ou filtrée par nom/référence de ligne, sans groupe imposé.

### Flux réellement implémenté

```text
Navigateur
  ├─ GET /api/config       → configuration des cartes
  └─ GET /api/libre?ref=... (une requête par quai normalisé et par cycle)
           │
           ▼
    Cloudflare Worker
      ├─ normalise MonitoringRef
      ├─ vérifie caches.default (TTL configurable pour /api/libre, 120 s par défaut)
      ├─ GET PRIM stop-monitoring avec secret PRIM_API_KEY
      └─ stocke le SIRI brut par quai, puis applique le filtre éventuel
           │
           ▼
    Navigateur : sélectionne la ligne et la destination de chaque carte,
    élimine annulations et temps périmés, dédoublonne,
    trie et affiche deux prochains passages par direction par défaut (valeur configurable).
```

L'API amont est `https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...`. L'en-tête `apikey` n'est envoyé que du Worker vers PRIM. Le navigateur ne reçoit pas le secret.

Le mode `line` reconnaît les lignes à partir du référentiel IDFM, indépendamment des cartes affichées. Le mode `lineRef` filtre directement sur la référence SIRI (ou `route_id` IDFM), et le mode sans filtre restitue tous les passages du quai. Les lignes utilisées par l'écran sont :
- **163** : `STIF:Line::C01185:`
- **172** : `STIF:Line::C01193:`
- **175** : `STIF:Line::C01196:`
- **178** : `STIF:Line::C01199:`
- **192** : `STIF:Line::C01213:`

Le navigateur filtre les sens en comparant exclusivement `passages[].directionName` (`MonitoredVehicleJourney.DirectionName`) aux chaînes de `directions`. La comparaison est une égalité après normalisation de la casse, des accents, de la ponctuation et des espaces, jamais une recherche partielle dans les destinations. Le titre visible est le `directionName` du prochain passage retenu ; sans passage, le nom configuré sert de titre. Les lignes horaires affichent `destinationName` ou, s'il manque, `destinationDisplay`. Les annulations sont exclues ; les horaires absents ou dépassés de plus de 90 secondes sont ignorés. Un passage affiché provient toujours de PRIM, jamais d'une simulation.

## 2. Déploiement Cloudflare

| Paramètre | Configuration du dépôt |
| --- | --- |
| Plateforme | Cloudflare Worker + Static Assets |
| Domaine public | https://prim.14ffffff.com/ |
| Nom Wrangler | `ecran-prim` |
| Entrée du Worker | `worker/src/index.js` |
| Fichiers statiques | `public/`, binding `ASSETS` |
| Ordre de routage | `run_worker_first = ["/api/*"]` |
| `compatibility_date` | `2026-11-19` |
| Clé PRIM | `PRIM_API_KEY`, secret Cloudflare côté serveur |
| Durées | `AUTO_REFRESH_INTERVAL_SECONDS`, `AUTO_REFRESH_ACTIVE_MINUTES` (variables runtime texte) |
| Cache `/api/libre` | `LIBRE_CACHE_TTL_SECONDS` (0–3600 s, défaut 120 s ; 0 désactive le cache) |
| Conservation variables dashboard | `keep_vars = true` dans `wrangler.toml` |
| Publication | `npm run deploy` (`wrangler deploy`) |

**Configuration opérationnelle :** définir les trois variables d'actualisation et de cache en texte dans le dashboard du Worker. Ne pas les dupliquer dans `[vars]` de `wrangler.toml` ; `keep_vars = true` les préserve lors de `wrangler deploy`. La page déjà ouverte ne tient compte d'un changement qu'après rechargement.

**Vérification opérationnelle :** confirmer dans Cloudflare que le domaine personnalisé pointe sur ce Worker, que `PRIM_API_KEY` est lié à la version active et que le code déployé correspond à `main`. Un commit GitHub seul ne confirme pas le déploiement.

## 3. API exposées

| Endpoint | Paramètres | Réponse / utilisation | Cache Worker |
| --- | --- | --- | --- |
| `/api/config` | aucun | `groups`, `display`, `refreshSeconds`, `autoRefreshActiveMinutes`, `libreCacheSeconds`, `keyConfigured` | aucun |
| `/api/libre` | `ref` obligatoire ; `line` ou `lineRef` facultatifs et exclusifs | Observations du quai entier ou filtrées par ligne ; source de la page principale | `LIBRE_CACHE_TTL_SECONDS` (défaut 120 s) |
| `/api/diagnostics` | aucun | Statut de la connexion PRIM, validité SIRI et latence (référence sonde `STIF:StopPoint:Q:463158:`) | 5 min |

Exemples :
```text
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:36863
https://prim.14ffffff.com/api/libre?ref=IDFM:483463
https://prim.14ffffff.com/api/libre?lineRef=C01108&ref=IDFM:483463
https://prim.14ffffff.com/api/diagnostics
```

`/api/libre` normalise le nom de ligne éventuel (alphanumérique, 1 à 8 caractères), la référence SIRI de ligne éventuelle (`C01108`, `IDFM:C01108` ou `STIF:Line::C01108:`) et la référence du quai, puis met en cache la réponse SIRI brute par quai normalisé, indépendamment du filtre. Sa réponse contient notamment `ref`, `fetchedAt`, `line`, `expectedLineRef`, `expectedLineRefs`, `totalVisits`, `matchedVisits`, `observedLines`, `destinations`, `passages` (sans troncature locale) et `truncated` (false). Sans filtre, `line` et `expectedLineRef` valent null. En mode `lineRef`, `line` vaut null et `expectedLineRef` contient la référence normalisée. Un numéro ambigu renvoie toutes les références candidates dans `expectedLineRefs`, laisse `expectedLineRef` à null et sélectionne les passages dont le `LineRef` est dans cette liste. Utiliser `lineRef` pour cibler une seule ligne. Un numéro absent du référentiel utilise `PublishedLineName` comme repli ; si celui-ci manque, le champ `note` recommande la référence directe ou le quai entier. Pour l'écran, le filtrage de la **ligne et de la direction** est assuré par le navigateur à partir du quai entier. La clé interne du cache `/api/libre` inclut `_cache_ttl`, pour isoler les anciennes entrées lorsque la durée change. Les paramètres internes `_cache_ttl` et `_cache_version` ne sont pas transmis à PRIM.

La normalisation accepte une référence `STIF:StopPoint:Q:<id>:`, `STIF:StopArea:SP:<id>:`, `IDFM:<id>`, `stop_point:IDFM:<id>` ou un identifiant numérique. Les formes `IDFM:<id>` sont converties en références de **quai candidates**, sans prouver qu'il s'agit d'un `arrid` physique.

## 4. Mapping actuellement configuré

| Ligne | Arrêt / direction | `ref` |
| --- | --- | --- |
| 172 | Institut Notre-Dame → Hôpital Henri Mondor | `IDFM:420278` |
| 192 | Institut Notre-Dame → Marché International de Rungis | `IDFM:420278` |
| 175 | Europe → Porte de Saint-Cloud | `IDFM:36863` |
| 178 | Europe → La Défense | `IDFM:36863` |
| 163 | Plaisance → Porte de Clichy | `IDFM:483464` |
| 163 | Plaisance → Nanterre – Préfecture RER | `IDFM:26967` |
| 175 | Soljenitsyne → Les Bruyères | `IDFM:37781` |

**Nommage :** pour `IDFM:36863` (lignes 175 et 178), le nom d'arrêt à retenir est **Europe**, et non « Courbevoie – Europe ». Le nom d'arrêt affiché provient du champ `name: "Europe"` de `STOPS` dans `shared/stops.js`.

Les sept services utilisent cinq références distinctes. Le navigateur effectue cinq requêtes par cycle complet, dont une seule pour Europe et une seule pour Institut Notre-Dame, même à cache froid. Le Worker mutualise aussi les requêtes successives par quai entre les trois modes de l'API. Le Cache API est local au centre de données : des requêtes simultanées de clients indépendants à cache froid peuvent encore provoquer plusieurs appels PRIM.

Les deux correspondances de la **163 Plaisance** sont confirmées au niveau **ligne + destination SIRI**. Pour les trois autres groupes, l'attribution quai/sens et la nature physique de la référence restent à vérifier. Les détails et la méthode de validation se trouvent dans [STOP_MAPPING.md](STOP_MAPPING.md).

## 5. Actualisation et cache

- Un appel `/api/config` et un premier chargement des passages ont lieu à l'ouverture.
- L'actualisation automatique a lieu toutes les **`AUTO_REFRESH_INTERVAL_SECONDS`** (180 s par défaut, 60–3600 s) tant que l'onglet est visible.
- Elle s'arrête après **`AUTO_REFRESH_ACTIVE_MINUTES` minutes réelles** (15 min par défaut, 1–1440 min), même si l'onglet était masqué ; le bouton devient jaune (« Reprendre l'actualisation »).
- Les trois paramètres sont lus dans `env` à l'exécution du Worker, validés et transmis par `/api/config` sans cache. La page initialise les minuteries après réception de la configuration.
- Le cache de `/api/libre` est piloté par `LIBRE_CACHE_TTL_SECONDS` (120 s par défaut ; 0–3600 s). La valeur contrôle la durée de conservation du SIRI brut dans `caches.default` ; le `Cache-Control` de la réponse finale est borné au TTL restant. Avec 0, le Worker ne lit ni n'écrit le cache. Le cache du diagnostic `/api/diagnostics` reste indépendant.
- Un clic sur le bouton jaune recharge les données et démarre une nouvelle période configurée. Un clic sur « Actualiser » durant la période active ne la prolonge pas.
- Le retour à un onglet visible pendant la période active déclenche un rafraîchissement ; l'horloge et les comptes à rebours sont recalculés toutes les **15 s**, fuseau `Europe/Paris`.
- `fetch(..., { cache: "no-store" })` côté navigateur n'invalide pas `caches.default` côté Worker. Le champ `fetchedAt` indique quand PRIM a réellement été interrogée ; les réponses SIRI valides sont stockées jusqu'à leur TTL ; `fetchedAt` reste identique pour tous les filtres partageant cette entrée.
- Timeout réseau vers PRIM : **12 s**. Les erreurs amont sont répercutées avec un code d'erreur HTTP/JSON, notamment 429 si quota atteint.

## 6. Sécurité et exploitation

**En place dans le code :** clé PRIM côté serveur uniquement, normalisation des références, validation des lignes pour `/api/libre`, en-tête `X-Content-Type-Options: nosniff`, caches limitant les appels externes.

**À protéger :** les trois routes `/api/config`, `/api/libre` et `/api/diagnostics` sont accessibles publiquement dans le Worker de référence. Le dépôt ne contient pas d'authentification pour `/api/diagnostics`, ni de contrôle de débit individuel. Pour réserver le diagnostic à l'administrateur, prévoir Cloudflare Access/WAF ou une authentification spécifique ; pour `/api/libre`, prévoir un plafonnement d'usage afin de préserver le quota PRIM. Une éventuelle règle de sécurité configurée directement dans le dashboard Cloudflare doit être vérifiée séparément.

### Développement / publication

```sh
npm install
cp .env.example .dev.vars
# Renseigner PRIM_API_KEY dans .dev.vars (jamais commiter)
npm test
npm run dev
```

```sh
npx wrangler login
npx wrangler secret put PRIM_API_KEY
npm run deploy
```

La CI exécute `npm test` hors ligne pour tous les événements. Pour les PR internes hors Dependabot, elle attend le check Cloudflare Workers Builds réussi pour le SHA source, puis construit l'alias Preview permanent à partir du nom de branche (minuscules, caractères non DNS remplacés par des tirets) : `https://<branche>-ecran-prim.helloscript.workers.dev`. Les noms incompatibles ou trop longs pour un label DNS sont rejetés explicitement. Elle exécute `npm run test:api` via `WORKER_BASE_URL` et les secrets `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`, sans lire les commentaires GitHub ni utiliser une URL de commit. Les tests sont regroupés dans `test/` : `app.test.js` couvre neuf scénarios hors ligne (configuration, référentiel, SIRI, filtrage navigateur, mutualisation, cache, runtime, session et HTTP), dont les filtres `line` et `lineRef` simulés. `api.test.js` valide `/api/config` par comparaison avec la configuration du commit, puis `/api/libre` sans filtre une seule fois par référence de quai normalisée distincte. HTTP 200, contrat JSON et compteurs cohérents requis ; zéro passage accepté. Aucun test de dimensions CSS ni appel réel supplémentaire par ligne. Aucun repli production. L'alias pointe vers le dernier déploiement de la branche et ne garantit pas une version immuable. Les pushes sur main, déclenchements manuels et PR externes ne lancent que les tests hors ligne. Hors CI, fournir l'URL Preview de branche et les deux secrets pour `npm run test:api`. Si le build n'est pas confirmé après dix minutes, la CI échoue.

Après publication, contrôler `/api/config`, `/api/diagnostics`, chaque couple ligne/ref et le rendu des cartes sur ordinateur et mobile. Pour ajouter une ligne ou un arrêt, suivre [STOP_MAPPING.md](STOP_MAPPING.md).

## 7. Fichiers de référence

- [Worker](../worker/src/index.js) · [Arrêts](../shared/stops.js) · [Services](../shared/services.js) · [SIRI](../shared/siri.js) · [Inspection libre](../shared/test-ref.js) · [Client](../public/app.js) · [Wrangler](../wrangler.toml).
