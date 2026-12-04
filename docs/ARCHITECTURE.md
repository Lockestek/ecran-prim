# Architecture technique

[Accueil](../README.md) · [Déploiement](DEPLOYMENT.md) · [Maintenance](MAINTENANCE.md)

## 1. Flux des données

```mermaid
flowchart TD
    A["Navigateur"] -->|"GET /api/config"| B["Cloudflare Worker"]
    A -->|"GET /api/libre?ref=... (par quai)"| B
    S["stops.js + services.js"] --> B
    R["Référentiel IDFM local"] --> S
    B --> C{"Cache SIRI par quai"}
    C -->|"Cache absent ou expiré"| D["PRIM stop-monitoring"]
    D -->|"SIRI brut"| C
    C -->|"JSON des passages"| A
    A --> E["Filtrage ligne + direction, tri et affichage"]
```

Le Worker sert les fichiers statiques et les API. Le navigateur charge d'abord la configuration, puis interroge chaque quai distinct une fois par cycle. Il filtre localement la ligne et le sens de chaque carte. La clé PRIM reste côté serveur.

L'API amont est `https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...`, avec l'en-tête `apikey`.

## 2. Structure du projet

| Fichier | Responsabilité |
| --- | --- |
| `shared/stops.js` | Liste personnalisable des arrêts, lignes, quais et directions. |
| `shared/services.js` | Présentation, assemblage des groupes et unicité. |
| `shared/idfm-bus-routes.js` | Instantané versionné du référentiel officiel IDFM. |
| `shared/idfm-lines.js` | Résolution du numéro, du route_id, du LineRef et des couleurs. |
| `shared/siri.js`, `public/stop-ref.js` | Normalisation des références. |
| `shared/test-ref.js` | Extraction et filtrage des passages SIRI. |
| `worker/src/index.js` | Routes HTTP, accès PRIM, cache et variables runtime. |
| `public/app.js`, `public/libre-passages.js` | Interface, session, mutualisation par quai et filtrage. |
| `public/index.html`, `public/style.css` | Structure et style responsive. |
| `wrangler.toml` | Point d'entrée Worker, Static Assets, réglages de déploiement. |
| `test/`, `scripts/` | Tests et maintenance ; voir le [guide dédié](MAINTENANCE.md). |

## 3. API du Worker

| Endpoint GET | Rôle | Cache |
| --- | --- | --- |
| `/api/config` | Groupes, présentation, durées et présence de la clé | Aucun |
| `/api/libre?ref=IDFM:36863` | Tous les passages d'un quai | 120 s par défaut |
| `/api/libre?line=175&ref=IDFM:36863` | Passages filtrés par numéro de ligne | Même cache |
| `/api/libre?lineRef=C01196&ref=IDFM:36863` | Passages filtrés par identifiant SIRI | Même cache |
| `/api/diagnostics` | Sonde de connexion PRIM (référence fixe 463158) | 300 s |

Le mode sans filtre est celui utilisé par l'écran. Les deux filtres sont facultatifs et exclusifs ; ils servent notamment à découvrir de nouveaux arrêts. Un numéro ambigu retourne les références candidates dans `expectedLineRefs` ; utiliser `lineRef` pour cibler la bonne ligne. Un numéro absent du référentiel peut être filtré par `PublishedLineName`. Aucune troncature locale à 30 passages.

Les références acceptées sont `STIF:StopPoint:Q:<id>:`, `STIF:StopArea:SP:<id>:`, `IDFM:<id>`, `stop_point:IDFM:<id>` ou un identifiant numérique valide. Voir [la recherche des références](STOP_MAPPING.md).

Le navigateur compare la ligne et `directionName` (égalité normalisée), exclut les annulations et les horaires périmés de plus de 90 secondes, dédoublonne et trie. Le titre utilise la direction observée, ou le nom configuré sans passage. Le terminus affiché vient de `destinationName`, avec repli sur `destinationDisplay`.

## 4. Actualisation et cache

| Paramètre | Défaut | Comportement |
| --- | --- | --- |
| Intervalle automatique | 180 s | Rafraîchissement lorsque l'onglet est visible. |
| Durée de session | 15 min | Suspend l'actualisation après le temps réel écoulé, même si l'onglet était masqué. |
| Cache PRIM | 120 s | SIRI brut partagé par quai normalisé et TTL, avant tout filtrage. |

Un clic sur **Reprendre les horaires** relance la session ; un clic sur **Actualiser** pendant la session ne prolonge pas son délai. Le retour à un onglet visible pendant la session déclenche un rafraîchissement. Horloge et comptes à rebours sont recalculés toutes les 15 secondes (Europe/Paris) sans nouvel appel réseau.

Le cache utilise `caches.default` local au centre de données Cloudflare. Deux clients simultanés à cache froid peuvent encore provoquer plusieurs appels PRIM. Un clic manuel ne force pas l'expiration du cache. `fetchedAt` correspond au dernier appel amont ; le TTL restant borne la réponse HTTP. Une valeur de cache 0 désactive lecture et écriture. Les réglages runtime et leurs limites sont documentés dans [Déploiement](DEPLOYMENT.md#paramètres-facultatifs).

## 5. Sécurité et limites

- Le secret `PRIM_API_KEY` est lu dans `env` et envoyé exclusivement à PRIM par le Worker.
- Le dépôt ne contient pas d'authentification intégrée ni de limitation individuelle de débit. Configurer ces protections sur Cloudflare pour limiter l'usage de son quota.
- Le référentiel local est une photographie, pas une source temps réel. Actualiser manuellement si nécessaire.
- Les tests API valident le contrat et la disponibilité des quais, pas leur emplacement physique, leur sens réel ou la qualité des prédictions.

Le nombre de cartes et de quais est déterminé par `shared/stops.js`. Les valeurs présentes dans les guides sont des exemples.
