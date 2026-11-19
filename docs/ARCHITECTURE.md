# Architecture et contraintes — 19 novembre 2026

## Objectif
Tableau simple des 6 directions de bus définies dans `shared/services.js`, inspiré du cas d'usage de Tablo. Priorité à l'exactitude des quais/directions et à la disponibilité des prochains passages ; travail graphique dans une autre étape.

## Flux
1. Le navigateur charge les 4 groupes depuis `GET /api/config`.
2. L'utilisateur associe à chaque groupe 1 ou plusieurs références PRIM ; elles sont stockées *localement dans ce navigateur* (`localStorage`).
3. Le navigateur appelle `GET /api/passages?group=...&ref=...` pour chaque référence choisie.
4. Le Worker appelle `GET https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=...`, avec un en-tête `apikey` fourni par le secret Cloudflare.
5. `shared/siri.js` valide la ligne, classe selon la destination, ignore les passages annulés, trie les timestamps, et renvoie des données normalisées.
6. Le navigateur déduplique les passages éventuels et affiche 3 prochaines estimations par direction.

### Sécurité et quotas
- Ne jamais envoyer `PRIM_API_KEY` au navigateur ni la versionner.
- La saisie de `MonitoringRef` est limitée aux motifs `STIF:StopPoint:Q:<id>:` et `STIF:StopArea:SP:<id>:` (ou un identifiant entier converti).
- Les données API sont mises en cache 120 s par URL côté Worker. Le navigateur interroge toutes les 180 s **uniquement tant que l'onglet est visible**.
- PRIM annonce pour la requête unitaire un quota standard de 5 requêtes/s et 1000 requêtes/jour ; l'application ne garantit pas de rester sous ce quota en cas d'utilisation prolongée ou multi-utilisateur. Dimensionner la fréquence et demander un quota adapté si l'écran reste allumé en continu.
- L'endpoint proposé est un POC à destination du propriétaire : avant exposition publique, mettre en place un contrôle d'accès et une limitation par client (éviter que des tiers épuisent le quota).

### Hypothèses et limites
- Le nom du terminus peut varier selon les courses partielles. Les règles de correspondance sont centralisées dans `shared/services.js` et doivent être contrôlées sur des données réelles.
- `/api/discover` utilise la recherche `places` Navitia de PRIM. Ses références sont des **candidats**, pas la preuve qu'un arrêt ArR correspond au bon quai : vérifier sur PRIM et en regardant les destinations réelles.
- Le Worker ne récupère pas d'horaires théoriques hors ligne : absence de réponses = état vide explicite.
- Pas de suivi des perturbations, favorite, sauvegarde cloud ni PWA à ce stade.
- L'API Navitia peut nécessiter une souscription différente de StopMonitoring selon le compte PRIM.

## Références
- https://prim.iledefrance-mobilites.fr/fr/apis/idfm-ivtr-requete_unitaire
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/structure-des-requetes-parametres-dappel
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/exemple-de-reponses-niveau-quai-retour
- https://prim.iledefrance-mobilites.fr/fr/apis/idfm-navitia-general-v2
