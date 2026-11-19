# Architecture — Écran PRIM

## Flux actif

1. Le navigateur charge `GET /api/config`, qui renvoie cinq groupes d'affichage définis dans `shared/services.js`.
2. Pour chaque couple (ligne, référence) il appelle `GET /api/libre?line=<ligne>&ref=<référence>`.
3. Le Worker normalise la référence, appelle `https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...` avec `PRIM_API_KEY`, filtre par ligne, puis renvoie les observations SIRI.
4. Le navigateur filtre localement les destinations selon `group.directions[].matches`, exclut les courses annulées et les passages expirés, dédoublonne, et montre trois prochaines estimations au maximum par carte.
5. Les cartes 163 Plaisance interrogent les **deux références candidates** (`26967`, `483464`) en commun : un appel HTTP unique par couple ligne/ref pendant un cycle de rafraîchissement.

`/api/passages` (filtrage côté Worker par groupe) est conservée, mais n'alimente plus la page principale. L'ancienne `/api/test-ref` a été remplacée par `/api/libre`. Les routes `/api/config`, `/api/discover` et `/api/diagnostics` sont maintenues.

## Endpoints

| Route | Paramètres | Usage |
| --- | --- | --- |
| `/api/libre` | `line`, `ref` | Ligne + référence, sans groupe ; toutes les destinations de la ligne |
| `/api/passages` | `group`, `ref` | Route historique ; filtre selon ligne et direction(s) prédéfinie(s) |
| `/api/config` | aucun | Configuration des cinq cartes |
| `/api/discover` | `group` | Recherche d'arrêts physiques dans l'Open Data IDFM |
| `/api/diagnostics` | aucun | Vérification PRIM sur une référence de démonstration |

## Références utilisées

| Carte | Référence(s) | Statut |
| --- | --- | --- |
| 175 Soljenitsyne → Les Bruyères | `IDFM:71427` | Passages observés antérieurement |
| 175 Courbevoie–Europe → Porte de Saint-Cloud | `IDFM:471433` | Candidat à confirmer |
| 178 Europe → La Défense | `IDFM:72120` | Passages observés antérieurement |
| 163 Plaisance → Porte de Clichy | `IDFM:26967`, `IDFM:483464` | Deux candidats, sens non certifié |
| 163 Plaisance → Nanterre–Préfecture RER | `IDFM:26967`, `IDFM:483464` | Deux candidats, sens non certifié |

Une absence de passages ne suffit pas à invalider une référence ou à identifier un sens.

## Fréquence et sécurité

- Cache Cloudflare : 120 s par URL canonique `/api/libre` (ligne + référence normalisée).
- Navigateur : actualisation toutes les 180 s lorsque la page est visible ; suspension **15 min après l'ouverture**, même si l'onglet est caché ; reprise uniquement par clic explicite sur le bouton jaune.
- Secret `PRIM_API_KEY` stocké en runtime Cloudflare ; jamais transmis au navigateur.
- Protection à ajouter si exposé au public : Cloudflare Access, règle WAF et/ou limitation de débit pour éviter l'épuisement du quota PRIM.
- Aucun horaire artificiel, aucune correspondance quai/sens inventée.

Le déploiement Cloudflare est distinct du commit GitHub. L'URL `https://prim.14ffffff.com/api/libre?line=175&ref=IDFM:471433` sera active une fois le nouveau Worker publié.

Voir `docs/STOP_MAPPING.md` pour le référentiel d'enquête original.
