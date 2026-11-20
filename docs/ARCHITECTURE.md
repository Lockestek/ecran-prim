# Architecture technique — Écran PRIM

> **État documenté : 20 novembre 2026.** Source de vérité : code de la branche \`main\` du dépôt \`Lockestek/ecran-prim\`, examiné à partir du commit \`41dd0f0\`. Ce document décrit **ce que le code prévoit de servir** ; l'identité du code actuellement déployé sur Cloudflare n'a pas pu être vérifiée directement le 20/11/2026 (domaine non accessible depuis l'environnement d'audit). Les changements faits dans ces fichiers Markdown seuls n'impliquent aucun redéploiement du Worker.

## 1. Finalité et périmètre

Écran public, indépendant d'Île-de-France Mobilités, des prochains passages PRIM/SIRI des lignes **163, 175 et 178**. Cinq cartes directionnelles sont configurées, regroupées visuellement en trois sections repliables, ouvertes par défaut : **Europe** (175 et 178), **Plaisance** (163 dans les deux sens) et **Soljenitsyne** (175). Le regroupement « Europe » est **une convention d'interface**, pas une preuve d'identité d'un quai physique.

L'interface (\`public/index.html\`, \`public/style.css\`, \`public/app.js\`) conserve un fond sombre, des cartes claires, un rendu adapté au mobile et les couleurs de ligne définies par CSS. La configuration est codée dans \`shared/services.js\`, et aucun éditeur des identifiants PRIM n'est exposé sur la page.

## 2. Hébergement et configuration

| Élément | État constaté dans le dépôt |
| --- | --- |
| Dépôt / branche de référence | \`Lockestek/ecran-prim\` / \`main\` |
| Plateforme | Cloudflare Workers + Static Assets, un seul Worker |
| Nom Wrangler | \`ecran-prim\` |
| Point d'entrée | \`worker/src/index.js\` |
| Assets statiques | \`public/\` ; binding \`ASSETS\` |
| Priorité de routage | \`run_worker_first = ["/api/*"]\` ; les autres routes passent aux assets |
| Date de compatibilité | \`2026-11-19\` dans \`wrangler.toml\` |
| Secret requis | \`PRIM_API_KEY\` (secret Worker Cloudflare ; développement dans \`.dev.vars\`, ignoré de Git) |
| URL publique déclarée | https://prim.14ffffff.com/ |
| URL workers.dev utilisée antérieurement | https://ecran-prim.helloscript.workers.dev/ |
| Publication | \`npm run deploy\` / \`wrangler deploy\` ; aucune configuration de déploiement GitHub Actions présente dans le dépôt inspecté |

**État de déploiement :** un diagnostic PRIM fourni lors des essais précédents renvoyait HTTP 200 et un SIRI valide avec la référence de démonstration \`STIF:StopPoint:Q:463158:\`. Cela valide ce **test daté**, pas la synchronisation actuelle entre \`main\` et le Worker en production. Le nom de Worker dans \`wrangler.toml\` et l'URL \`workers.dev\` ci-dessus doivent aussi être rapprochés de la configuration réelle du compte Cloudflare en cas de différence.

## 3. Flux de données actif

\`\`\`text
Navigateur  GET /, /style.css, /app.js
    │
    ├── GET /api/config                         → 5 groupes codés dans shared/services.js
    │
    └── GET /api/libre?line=...&ref=...         → 1 requête par couple (ligne, référence)
                │                                  partagée entre cartes pendant un cycle
                ▼
        Cloudflare Worker
          ├── normalisation MonitoringRef       shared/siri.js
          ├── cache Cloudflare (120 s)
          ├── appel PRIM stop-monitoring          apikey: env.PRIM_API_KEY
          └── inspection SIRI + filtrage ligne    shared/test-ref.js
                │
                ▼
        Navigateur : filtre le terminus par carte,
        élimine annulations / passages périmés,
        dédoublonne et affiche jusqu'à 3 passages.
\`\`\`

- L'amont est \`https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...\`. La clé PRIM voyage dans l'en-tête \`apikey\` **du Worker vers PRIM uniquement**, jamais dans la page.
- \`/api/libre\` accepte la ligne (1–8 caractères alphanumériques, mise en majuscules) et une référence normalisable. Il filtre la **ligne** côté Worker ; le **sens** est filtré côté navigateur par les variantes \`destinationDisplay\`, \`destinationName\`, \`directionName\` et \`destination\`.
- La reconnaissance de ligne utilise \`shared/test-ref.js\` : 163 → \`STIF:Line::C01185:\`, 175 → \`STIF:Line::C01196:\`, 178 → \`STIF:Line::C01199:\`, ou \`PublishedLineName\` quand renseigné. Pour une nouvelle ligne, ajouter son \`LineRef\` avant de considérer \`matchedVisits = 0\` comme probant.
- La réponse libre expose notamment \`line\`, \`expectedLineRef\`, \`totalVisits\`, \`matchedVisits\`, \`observedLines\`, \`destinations\`, \`passages\`, \`truncated\`, \`ref\`, \`fetchedAt\`. Seuls **30 passages correspondants** au plus sont retournés par l'inspecteur, avec \`truncated: true\` s'il y en a davantage.
- Le rendu retire les courses \`cancelled\`/\`canceled\`, écarte les heures non valides ou antérieures de plus de 90 secondes, dédoublonne sur direction + heure + destination et affiche les trois passages les plus proches par direction. L'heure de passage provient des champs SIRI ; **aucun horaire n'est simulé**.
- Le code \`/api/passages\` reste disponible pour l'ancien flux « groupe + ref », avec filtrage côté Worker par \`shared/siri.js\`. Il **n'est pas appelé** par la page principale.

## 4. Contrat des endpoints

| Endpoint | Entrées | Fonction actuelle | Cache applicatif Worker |
| --- | --- | --- | --- |
| \`GET /api/config\` | — | \`groups\`, \`refreshSeconds: 180\`, \`keyConfigured\` | \`no-store\` |
| \`GET /api/libre\` | \`line\`, \`ref\` | Inspection libre PRIM pour une ligne et une référence ; ne dépend d'aucun groupe | **120 s**, clé canonique ligne/ref normalisées |
| \`GET /api/passages\` | \`group\`, \`ref\` | Ancienne API métier, rejette les groupes inconnus et filtre les destinations | **120 s**, selon la requête entrante |
| \`GET /api/discover\` | \`group\` connu | Candidats de quais via Open Data \`arrets-lignes\` et \`arrets\` ; **sens non certifié** | **21 600 s (6 h)** |
| \`GET /api/diagnostics\` | — | Sonde PRIM sur \`STIF:StopPoint:Q:463158:\` : HTTP, validité SIRI, latence, date | **300 s (5 min)** |
| \`/api/test-ref\` | — | **Ancienne route supprimée**, remplacée par \`/api/libre\` | — |

Exemples :

\`\`\`text
https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:36863
https://prim.14ffffff.com/api/libre?line=163&ref=IDFM:483464
https://prim.14ffffff.com/api/passages?group=163-plaisance-nanterre&ref=IDFM:26967
https://prim.14ffffff.com/api/discover?group=175-courbevoie-europe
https://prim.14ffffff.com/api/diagnostics
\`\`\`

Le Worker retourne du JSON ; les erreurs portent un champ \`error\` et un statut HTTP adapté (400/404/405/429/502/503 selon le cas). Seule **\`/api/libre\` vérifie explicitement la méthode \`GET\`** dans le code actuel : le préfixe « GET » de ce tableau décrit l'usage prévu, pas une restriction uniformément appliquée à toutes les routes.

### Identifiants acceptés

\`normalizeRef\` (dans \`shared/siri.js\`) accepte \`STIF:StopPoint:Q:<id>:\`, \`STIF:StopArea:SP:<id>:\`, \`IDFM:<id>\`, \`stop_point:IDFM:<id>\` ou un entier de 4 à 9 chiffres. Pour les formes \`IDFM:<id>\`/entier, il fabrique \`STIF:StopPoint:Q:<id>:\` **pour les besoins du test** ; cette conversion syntaxique ne démontre pas que l'identifiant initial était un quai physique plutôt qu'une zone ou un pôle GTFS. Voir \`docs/STOP_MAPPING.md\`.

### Découverte des arrêts

\`shared/idfm.js\` interroge les jeux de données officiels \`arrets-lignes\` (recherche \`route_id = 'IDFM:Cxxxxx'\`) et \`arrets\` (commune), avec pagination par blocs de 100, limite de 2 000 enregistrements et délai de 12 s par requête. La sortie inclut \`candidates\` et \`diagnostics\` (\`lineStopsReturned\`, \`inRequestedTown\`, \`matchedStopPoints\`, etc.). Si \`candidates: []\`, lire ces diagnostics : ce n'est **ni une preuve d'absence d'arrêt ni une preuve d'invalidité du quai**.

## 5. Cartes alimentées par le navigateur

| Groupe (\`shared/services.js\`) | Ligne | Sens affiché | \`refs\` sur \`main\` au 20/11 |
| --- | --- | --- | --- |
| \`175-soljenitsyne\` | 175 | Les Bruyères | \`IDFM:71427\` |
| \`175-courbevoie-europe\` | 175 | Porte de Saint-Cloud | **\`IDFM:36863\`** |
| \`178-europe\` | 178 | La Défense | \`IDFM:72120\` |
| \`163-plaisance-clichy\` | 163 | Porte de Clichy | \`IDFM:483464\` |
| \`163-plaisance-nanterre\` | 163 | Nanterre – Préfecture RER | \`IDFM:26967\` |

La documentation antérieure citait encore \`IDFM:471433\` pour la 175 à Courbevoie–Europe : **c'est une référence historique, plus configurée pour la carte actuelle**. Les deux sens de la 163 sont séparés en deux groupes, chacun avec son propre quai ; le navigateur sait mutualiser un même couple ligne/ref quand plusieurs cartes le réutilisent, mais **il n'interroge pas les deux quais 163 pour chaque sens** dans la configuration courante.

La correspondance directionnelle des deux références Plaisance a été observée dans les réponses PRIM du 19/11/2026. Pour les trois autres cartes, le degré de certification (quai réel, sens et origine de la référence) est détaillé dans \`docs/STOP_MAPPING.md\` ; ne pas assimiler la présence d'une référence dans le code à une validation sur site.

## 6. Rafraîchissement et caches

- À l'ouverture : \`GET /api/config\`, création des sections/cartes puis une première récupération des horaires.
- Actualisation automatique **toutes les 180 s**, **uniquement quand l'onglet est visible**. Au retour sur l'onglet avant expiration, un rafraîchissement est déclenché.
- **15 minutes après l'ouverture**, l'automatisme s'arrête, même si l'onglet était masqué ou l'ordinateur en veille. Le bouton devient jaune et indique « Reprendre l'actualisation ».
- Un clic sur le bouton jaune déclenche une actualisation et ouvre une **nouvelle fenêtre de 15 minutes**. Un clic sur « Actualiser » pendant la fenêtre active rafraîchit les horaires **sans prolonger** son échéance.
- Horloge et compte à rebours recalculés toutes les **15 s**, fuseau \`Europe/Paris\`.
- Le navigateur utilise \`fetch(..., { cache: "no-store" })\` ; **cela n'annule pas le cache \`caches.default\` du Worker**. Les temps \`fetchedAt\` peuvent donc être antérieurs au dernier clic. Le cache Cloudflare est local à son fonctionnement edge, pas un verrou distribué garantissant une seule requête PRIM mondiale.
- Appel PRIM : timeout **12 s** ; si HTTP 429, le Worker répercute 429 ; les autres échecs HTTP amont deviennent 502. Seules les réponses HTTP réussies sont mises en cache via \`ctx.waitUntil(cache.put(...))\`.

## 7. Sécurité : état réellement implémenté et limites

**Implémenté :** secret PRIM côté Worker, réponses JSON avec \`X-Content-Type-Options: nosniff\`, validation de la ligne et de la référence sur \`/api/libre\`, liste fermée des groupes sur \`/api/passages\` et \`/api/discover\`, cache pour amortir les appels.

**Non implémenté dans \`main\` au 20/11 :** authentification privée des endpoints de diagnostic, Cloudflare Access, limitation de débit dédiée, quotas par client et autorisations d'administration. **Les cinq routes \`/api/*\` restent publiques** dans le code examiné, y compris \`/api/diagnostics\`, \`/api/discover\` et \`/api/libre\`. L'absence de CORS permissif n'empêche pas un appel HTTP direct. \`keyConfigured\` indique publiquement la présence du secret, **mais pas sa valeur**.

Évolution envisagée, **à ne pas présenter comme déployée** : conserver \`/api/config\` et les horaires nécessaires à la page publique ; protéger ou retirer les diagnostics/découvertes administratives, limiter les demandes libres et mettre des règles Cloudflare WAF / Rate Limiting (voire Access pour les URL privées). Penser aux quotas PRIM et à l'abus de cache par références arbitraires.

## 8. Développement, tests et publication

\`\`\`sh
npm install
cp .env.example .dev.vars
# Renseigner PRIM_API_KEY uniquement dans .dev.vars (ne pas versionner).
npm test
npm run dev
\`\`\`

\`\`\`sh
npx wrangler login
npx wrangler secret put PRIM_API_KEY
npm run deploy
\`\`\`

- Vérifier localement les tests Node \`tests/*.test.js\` (\`npm test\`). Le présent travail documentaire **n'a pas exécuté** ces tests sur un environnement Cloudflare.
- Après déploiement : vérifier \`/api/config\`, \`/api/diagnostics\`, chaque couple ligne/ref de \`/api/libre\`, puis les cinq cartes sur desktop et mobile. Vérifier le nom de route, le domaine custom et les bindings effectifs dans le dashboard Cloudflare.
- Un commit sur \`main\` **ne démontre pas** un déploiement automatique, ni que le domaine sert cette révision. Les Preview Builds et la protection privée des API demandent une configuration / implémentation distinctes.
- Avant d'ajouter une carte ou une nouvelle ligne, suivre impérativement la procédure de \`docs/STOP_MAPPING.md\`.

## 9. Références

- [Configuration Cloudflare](../wrangler.toml)
- [Worker / endpoints](../worker/src/index.js)
- [Configuration des cinq cartes](../shared/services.js)
- [Parser SIRI et normalisation](../shared/siri.js)
- [Inspection par ligne](../shared/test-ref.js)
- [Découverte IDFM](../shared/idfm.js)
- [Client et actualisation](../public/app.js)
- [Mapping et procédure d'ajout des arrêts](STOP_MAPPING.md)
- [Référentiel officiel IDFM — Arrêts](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/)
