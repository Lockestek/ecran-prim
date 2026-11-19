# Référentiel des lignes / quais — enquête GTFS du 19 novembre 2026

## Codes GTFS de regroupement et arrêts physiques identifiés

Les **cinq cartes fonctionnelles** (dont deux pour la 163) correspondent à **trois pôles physiques** : `Courbevoie – Europe` (175) et `Europe` (178) partagent la même zone commerciale `IDFM:72120`.

| Groupe | Commune | Pôle GTFS (parent_station) | Quai(x) GTFS disponibles dans le pôle |
| --- | --- | --- | --- |
| 175-soljenitsyne | Puteaux | `IDFM:71427` | `IDFM:28786`, `IDFM:29007`, `IDFM:37781` |
| 175-courbevoie-europe | Courbevoie | `IDFM:72120` | `IDFM:36808`, `IDFM:36863`, `IDFM:39426`, `IDFM:39427`, `IDFM:420557`, `IDFM:471433` |
| 178-europe | Courbevoie | `IDFM:72120` | mêmes 6 quais que ci-dessus, **pas tous desservis par la 178** |
| 163-plaisance-clichy | La Garenne-Colombes | `IDFM:73876` | `IDFM:26967`, `IDFM:483464` |
| 163-plaisance-nanterre | La Garenne-Colombes | `IDFM:73876` | `IDFM:26967`, `IDFM:483464` |

*Méthode :* lecture du fichier `stops.txt` du GTFS IDFM public recopié dans le dépôt `setec-labs/hackaviz-2026/data/input/IDFM-gtfs-0511/`, avec comparaison des coordonnées et du `parent_station`. La copie GTFS n'est pas une interrogation live de PRIM et sa date exacte de validité n'a pas été corroborée par un appel à la base Open Data aujourd'hui.

**ATTENTION : ce sont des codes de quais du pôle, pas encore des correspondances ligne+sense certifiées.** Une `MonitoringRef` pour un quai physique prend la forme `STIF:StopPoint:Q:<ArRId>:`. Le préfixe `IDFM:<numéro>` n'est pas l'identifiant à passer directement à l'API PRIM. Les zones commerciales (parents `71427`, `72120`, `73876`) ne doivent pas être converties en références de quai ; leur forme de zone pour PRIM, si applicable, est `STIF:StopArea:SP:<id>:` et elle doit être vérifiée.

### Recherche officielle intégrée au Worker

Le service `GET /api/discover?group=<groupe>` interroge désormais **deux jeux de données publics IDFM**, sans passer par Navitia :
- `arrets-lignes` filtré par `route_id` afin d'obtenir directement les `stop_id` desservis par **la ligne** ;
- `arrets` filtré par commune pour recouper chaque `ArRId` physique.

Le résultat inclut le tableau `candidates` (code physique lié à la ligne) et `diagnostics` (nombre de lignes et d'arrêts consultés). Même avec la ligne vérifiée, il faut confirmer le **sens de circulation** via `/api/passages`, car les référentiels statiques ne donnent pas ici une association sûre entre le code du quai et la direction voulue.

Si `candidates=[]`, examiner d'abord `diagnostics.lineStopsReturned` et `diagnostics.inRequestedTown` : ce n'est pas forcément un arrêt inexistant.



| Groupe | Ligne (LineRef) | Arrêt | Destination(s) | MonitoringRef |
| --- | --- | --- | --- | --- |
| 175-soljenitsyne | STIF:Line::C01196: | Soljenitsyne | Les Bruyères | **À identifier** |
| 175-courbevoie-europe | STIF:Line::C01196: | Courbevoie – Europe | Porte de Saint-Cloud | **À identifier** |
| 178-europe | STIF:Line::C01199: | Europe | La Défense uniquement | `IDFM:72120` et `IDFM:36863` : passages observés par l'utilisateur le 19/11/2026 |
| 163-plaisance-clichy | STIF:Line::C01185: | Plaisance | Porte de Clichy | `STIF:StopPoint:Q:483464:` — passages observés le 19/11/2026 |
| 163-plaisance-nanterre | STIF:Line::C01185: | Plaisance | Nanterre – Préfecture RER | `STIF:StopPoint:Q:26967:` — passages observés le 19/11/2026 |

Pour Plaisance, les réponses `/api/libre` fournies le 19/11/2026 confirment la ligne `STIF:Line::C01185:` et les directions : `IDFM:483464` → `Pte de Clichy` (`directionName: Porte de Clichy`) ; `IDFM:26967` → `Nant.pref. RER` (`directionName: Nanterre - Préfecture RER`). La correspondance directionnelle opérationnelle est ainsi vérifiée, sans prétendre à une vérification physique sur place.

Les références de **lignes** viennent des pages publiques Bonjour RATP et doivent être revérifiées à l'intégration PRIM :
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-boucle-nord-de-seine-ligne-175-c01196/
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-boucle-nord-de-seine-ligne-178-c01199/
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-defense-seine-ouest-ligne-163-c01185/

## Protocole pour établir le mapping
1. Depuis PRIM, obtenir une clé API personnelle et vérifier l'accès `stop-monitoring`.
2. Consulter le référentiel des arrêts et les relations, ou le service de recherche de candidats via `/api/discover?group=<id>`.
3. Identifier **le quai dans le bon sens** : `STIF:StopPoint:Q:<ArRId>:`. Chaque carte ne suit désormais qu'une direction ; les références 163 doivent être configurées indépendamment.
4. Tester directement l'URL `/api/passages?group=<id>&ref=<ref>` et vérifier les `destination` / `directionId`.
5. Reporter ici les références vérifiées, leur date de vérification et la méthode d'identification. Ne pas renseigner de faux IDs au démarrage.

**Attention** : `Europe` à La Garenne-Colombes et `Courbevoie – Europe` à Courbevoie ne doivent pas être assimilés d'office au même quai.

Sources utiles :
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/identification-des-objets
- https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/
- https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/perimetre-des-donnees-tr-disponibles-plateforme-idfm
