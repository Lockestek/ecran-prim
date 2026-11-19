# Architecture et contraintes — 19 novembre 2026

## Objectif
Tableau simple des 5 directions de bus définies dans `shared/services.js`, inspiré du cas d'usage de Tablo. Priorité à l'exactitude des quais/directions et à la disponibilité des prochains passages ; travail graphique dans une autre étape.

## Flux
1. Le navigateur charge les 5 groupes depuis `GET /api/config`, avec leurs tableaux `refs` définis dans `shared/services.js`.
2. Seules deux références confirmées sont activées : `175-soljenitsyne = IDFM:71427` et `178-europe = IDFM:72120`. Les trois autres cartes restent affichées sans interrogation PRIM.
3. Le navigateur appelle `GET /api/passages?group=...&ref=...` pour chacune des références codées. Il n'utilise plus `localStorage` pour cette configuration et n'affiche plus de panneau de configuration.
4. Le Worker appelle `GET https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...`, avec un en-tête `apikey` fourni par le secret Cloudflare.
5. `shared/siri.js` valide la ligne, classe selon la destination, ignore les passages annulés, trie les timestamps, et renvoie des données normalisées.
6. Le navigateur déduplique les passages éventuels et affiche 3 prochaines estimations par direction.

### Sécurité et quotas
- Ne jamais envoyer `PRIM_API_KEY` au navigateur ni la versionner.
- Les `MonitoringRef` sont hardcodées côté configuration de groupe. Le Worker valide et normalise les formats `STIF:StopPoint:Q:<id>:`, `STIF:StopArea:SP:<id>:` ou `IDFM:<id>` converti.
- Les données API sont mises en cache 120 s par URL côté Worker. Le navigateur interroge toutes les 180 s **uniquement tant que l'onglet est visible**, pendant une fenêtre maximale de **15 minutes depuis l'ouverture de la page**. À l'expiration, l'actualisation automatique est interrompue, y compris lors du retour sur l'onglet. Le bouton `Actualiser` devient jaune et affiche `Reprendre l’actualisation` ; un clic relance immédiatement les appels et une nouvelle fenêtre de 15 minutes. Les minutes restantes continuent à être recalculées localement toutes les 15 secondes, sans appel PRIM.
- PRIM annonce pour la requête unitaire un quota standard de 5 requêtes/s et 1000 requêtes/jour ; l'application ne garantit pas de rester sous ce quota en cas d'utilisation prolongée ou multi-utilisateur. Dimensionner la fréquence et demander un quota adapté si l'écran reste allumé en continu.
- L'endpoint proposé est un POC à destination du propriétaire : avant exposition publique, mettre en place un contrôle d'accès et une limitation par client (éviter que des tiers épuisent le quota).

### Hypothèses et limites
- Le nom du terminus peut varier selon les courses partielles. Les règles de correspondance sont centralisées dans `shared/services.js` et doivent être contrôlées sur des données réelles.
- `/api/discover` exploite l'Open Data officiel IDFM : `arrets-lignes` (stop_id par route_id) et `arrets` (ArRId par commune). Les références sont des **codes de quais correspondant à la ligne**, mais la **direction précise** reste à vérifier avec les passages PRIM. Si l'Open Data est indisponible, le service renvoie une erreur explicite.
- Le Worker ne récupère pas d'horaires théoriques hors ligne : absence de réponses = état vide explicite.
- Pas de suivi des perturbations, favorite, sauvegarde cloud ni PWA à ce stade.
- La recherche des identifiants physiques par Open Data ne nécessite plus l'accès à l'API Navitia ; seule la récupération des prochains passages nécessite la clé PRIM.

## Références
- https://prim.iledefrance-mobilites.fr/fr/apis/idfm-ivtr-requete_unitaire
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/structure-des-requetes-parametres-dappel
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/exemple-de-reponses-niveau-quai-retour
- https://prim.iledefrance-mobilites.fr/fr/apis/idfm-navitia-general-v2

## Validation production — 19/11/2026

Hébergement déclaré : https://prim.14ffffff.com/ (même Worker que https://ecran-prim.helloscript.workers.dev/).

L'utilisateur a fourni la réponse JSON de `/api/diagnostics` : `keyConfigured: true`, `primHttpStatus: 200`, `primSiriResponseValid: true`, `latencyMs: 43`, `checkedAt: 2026-11-19T16:18:29.140Z` et `reference: STIF:StopPoint:Q:463158:`.

**Conclusion limitée** : la présence de la clé secrète Cloudflare, l'accessibilité de l'API Prochains passages PRIM pour la référence de démonstration et le format JSON/SIRI ont été confirmés par ce diagnostic. Cette référence est un exemple technique, **pas l'un des arrêts métier demandés**. Les 6 directions 163/175/178 n'ont pas encore été validées avec leurs identifiants de quai.

**Étape suivante** : consulter `/api/discover?group=175-soljenitsyne`, `/api/discover?group=175-courbevoie-europe`, `/api/discover?group=178-europe` et `/api/discover?group=163-plaisance`, confronter les références candidates aux référentiels IDFM et tester `/api/passages` pour chaque quai. Ne pas activer de références non validées par défaut.

**Vigilance quota** : si 6 références sont interrogées toutes les 180 secondes en continu pendant 24 heures et que le cache expire entre deux rafraîchissements, cela peut consommer jusqu'à 2 880 requêtes PRIM/jour. Vérifier le quota réel attribué à la clé (les comptes avec limite de 1 000/jour seraient insuffisants), adapter l'actualisation ou demander une hausse de quota avant un écran permanent.

## Identifiants GTFS relevés (enquête du 19/11/2026)

- Soljenitsyne : `parent_station=IDFM:71427`, plateformes `28786`, `29007`, `37781`.
- Courbevoie – Europe / Europe : `parent_station=IDFM:72120`, plateformes `36808`, `36863`, `39426`, `39427`, `420557`, `471433`.
- Plaisance (La Garenne-Colombes) : `parent_station=IDFM:73876`, plateformes `26967` et `483464`.

Ces données proviennent d'une copie publique du fichier `stops.txt` GTFS IDFM dans `setec-labs/hackaviz-2026`. Les plateformes listées sous un parent ne desservent **pas nécessairement toutes** chacune des lignes. Le mapping précis ligne/quai/direction se fait par `/api/discover` et validation `/api/passages`. Lire `docs/STOP_MAPPING.md`.

### Diagnostic libre par ligne et quai (sans groupe)

`GET /api/test-ref?line=175&ref=IDFM:471433` interroge PRIM avec la clé secrète côté Worker, **sans vérifier que la référence figure dans les groupes**. La valeur `IDFM:471433` est normalisée en `STIF:StopPoint:Q:471433:`. L'appel HTTP doit être de méthode GET.

La réponse JSON fournit `totalVisits`, `matchedVisits`, `observedLines`, `destinations` et `passages` (30 maximum, sans masquer les annulations). La ligne 175 est filtrée sur son `LineRef` SIRI `STIF:Line::C01196:`, indépendamment de sa direction. Les lignes 163 et 178 sont également connues ; les autres lignes peuvent être reconnues par `PublishedLineName` si PRIM le fournit. Aucun passage ne prouve **ni la validité ni l'invalidité** d'un quai ; une validation positive demande le terminus attendu.

Les résultats sont mis en cache côté Cloudflare pendant 120 secondes par couple `line` / `ref` normalisé. L'API reste publique : ajouter Cloudflare Access ou une règle WAF/rate limiting avant toute exposition prolongée pour protéger le quota PRIM. La clé `PRIM_API_KEY` ne figure jamais dans les réponses. L'endpoint n'est disponible sur `prim.14ffffff.com` qu'après déploiement du code actualisé.
