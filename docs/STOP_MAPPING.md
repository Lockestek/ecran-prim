# Référentiel des lignes / quais — à valider avant utilisation

| Groupe | Ligne (LineRef) | Arrêt | Destination(s) | MonitoringRef |
| --- | --- | --- | --- | --- |
| 175-soljenitsyne | STIF:Line::C01196: | Soljenitsyne | Les Bruyères | **À identifier** |
| 175-courbevoie-europe | STIF:Line::C01196: | Courbevoie – Europe | Porte de Saint-Cloud | **À identifier** |
| 178-europe | STIF:Line::C01199: | Europe | La Défense ; Gennevilliers / Vieux Chemin de Saint-Denis | **À identifier, 2 sens** |
| 163-plaisance | STIF:Line::C01185: | Plaisance | Porte de Clichy ; Nanterre – Préfecture RER | **À identifier, 2 sens** |

Les références de **lignes** viennent des pages publiques Bonjour RATP et doivent être revérifiées à l'intégration PRIM :
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-boucle-nord-de-seine-ligne-175-c01196/
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-boucle-nord-de-seine-ligne-178-c01199/
- https://www.bonjour-ratp.fr/lignes-bus/ratp-cap-defense-seine-ouest-ligne-163-c01185/

## Protocole pour établir le mapping
1. Depuis PRIM, obtenir une clé API personnelle et vérifier l'accès `stop-monitoring`.
2. Consulter le référentiel des arrêts et les relations, ou le service de recherche de candidats via `/api/discover?group=<id>`.
3. Identifier **le quai dans le bon sens** : `STIF:StopPoint:Q:<ArRId>:`. Pour une ligne suivie dans les deux sens, préférer une zone `STIF:StopArea:SP:<ZdAId>:` dont le périmètre est confirmé, ou configurer 2 quais.
4. Tester directement l'URL `/api/passages?group=<id>&ref=<ref>` et vérifier les `destination` / `directionId`.
5. Reporter ici les références vérifiées, leur date de vérification et la méthode d'identification. Ne pas renseigner de faux IDs au démarrage.

**Attention** : `Europe` à La Garenne-Colombes et `Courbevoie – Europe` à Courbevoie ne doivent pas être assimilés d'office au même quai.

Sources utiles :
- https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/identification-des-objets
- https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/
- https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/perimetre-des-donnees-tr-disponibles-plateforme-idfm
