# Trouver un arrêt, une ligne et une direction

[Accueil](../README.md) · [Modifier la configuration](CONFIGURATION.md)

## 1. Utiliser l'outil interactif officiel IDFM

**Outil recommandé : [PRIM — Arrêts et lignes associées](https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/arrets-lignes).**

Ce jeu de données associe les lignes franciliennes aux arrêts desservis. Il permet de rechercher un arrêt et sa ligne sans écrire de script ni consommer le quota de l'API temps réel.

Si l'exploration sur PRIM n'est pas pratique, ouvrir directement la [table interactive Open Data IDFM](https://data.iledefrance-mobilites.fr/explore/dataset/arrets-lignes/table/).

1. Rechercher le nom de l'arrêt ou le numéro de la ligne, puis filtrer les résultats pour identifier la bonne desserte.
2. Relever l'identifiant de l'arrêt de référence au format `IDFM:...` et l'identifiant de ligne associé.
3. S'il existe plusieurs résultats portant le même nom, comparer les quais et la commune avec le [référentiel des arrêts](https://data.iledefrance-mobilites.fr/explore/dataset/arrets/table/).
4. Pour une ligne homonyme, consulter le [référentiel des lignes](https://data.iledefrance-mobilites.fr/explore/dataset/referentiel-des-lignes/table/) et relever le `route_id` correspondant.

Le référencement indique une desserte théorique. Il ne prouve pas que le quai fournit des horaires en temps réel ni que son sens correspond à votre trajet.

## 2. Vérifier le quai et le sens via son Worker

Une fois son Worker déployé ([guide d'installation](DEPLOYMENT.md)), ouvrir dans le navigateur une URL de ce type, en remplaçant le domaine par celui de son installation :

```text
https://VOTRE-WORKER/api/libre?ref=IDFM:36863
```

Cette requête retourne tous les passages disponibles pour la référence. Pour ne consulter qu'une ligne :

```text
https://VOTRE-WORKER/api/libre?line=175&ref=IDFM:36863
```

Ou filtrer directement par identifiant de ligne officiel (utile si le numéro est ambigu) :

```text
https://VOTRE-WORKER/api/libre?lineRef=C01196&ref=IDFM:36863
```

Ces requêtes utilisent la clé PRIM déjà stockée sur votre Worker. Inutile de la copier dans le navigateur.

Dans le JSON retourné, examiner :

| Champ | Utilisation |
| --- | --- |
| `observedLines` | Lignes réellement observées pour ce quai. |
| `matchedVisits` | Nombre de passages retournés après filtrage. |
| `passages[].lineRef` | Identifiant SIRI de la ligne. |
| `passages[].directionName` | **Nom à copier dans `directions`**. |
| `passages[].destinationName` | Terminus du véhicule ; peut différer du nom de direction. |
| `passages[].destinationDisplay` | Libellé de destination affiché par le transporteur. |
| `fetchedAt` | Date du dernier appel PRIM, utile pour tenir compte du cache. |

Un résultat vide n'invalide pas un arrêt : tester pendant les heures de circulation et vérifier l'autre quai si nécessaire. Une course annulée ne constitue pas un passage exploitable.

## 3. Ajouter le résultat dans l'écran

Exemple : bus 175, arrêt Europe, direction Porte de Saint-Cloud.

```js
{
  line: "175",
  stop_id: ["IDFM:36863"],
  directions: ["Porte de Saint-Cloud"]
}
```

Ajouter ce service au bloc de l'arrêt dans [`shared/stops.js`](../shared/stops.js). Pour créer un arrêt entier, voir le [guide de configuration](CONFIGURATION.md).

Le mapping utilise le nom complet de direction, pas le terminus ni son abréviation. La casse, les accents et la ponctuation sont normalisés ; une correspondance partielle ne suffit pas.

## 4. Comprendre les références IDFM

| Identifiant | Signification |
| --- | --- |
| `IDFM:36863` | Identifiant de référence candidat pour un quai de bus. |
| `STIF:StopPoint:Q:36863:` | Forme SIRI utilisée pour interroger ce quai. |
| `arrid` | Identifiant de l'arrêt de référence dans le jeu de données Arrêts. |
| `zdaid` | Zone de desserte regroupant des arrêts ; ne pas la convertir automatiquement en quai. |
| `IDFM:C01196` | Identifiant officiel de la ligne 175. |
| `STIF:Line::C01196:` | Forme SIRI de cette ligne. |

Les formes `IDFM:<numéro>` sont converties syntaxiquement en références de quai. Cette conversion ne prouve ni l'emplacement physique ni la desserte. Le projet est conçu pour les bus, pas pour les zones d'arrêt spécifiques aux trains.

## 5. Exemples du fichier fourni

| Arrêt | Ligne | Direction | Référence |
| --- | --- | --- | --- |
| Europe | 175 | Porte de Saint-Cloud | `IDFM:36863` |
| Europe | 178 | La Défense | `IDFM:36863` |
| Plaisance | 163 | Porte de Clichy | `IDFM:483464` |
| Plaisance | 163 | Nanterre - Préfecture RER | `IDFM:26967` |
| Soljenitsyne | 175 | Les Bruyères | `IDFM:37781` |

Ces cinq services utilisent quatre références distinctes. Les deux sens de Plaisance ont des références différentes ; les correspondances ligne/destination ont été observées dans SIRI, sans confirmation physique du poteau. Les exemples ne constituent pas une garantie de desserte future. La source de vérité reste `shared/stops.js`.

## Liens utiles

- [Arrêts et lignes associées (PRIM)](https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/arrets-lignes)
- [Périmètre des données temps réel disponibles](https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/perimetre-des-donnees-tr-disponibles-plateforme-idfm)
- [Documentation PRIM — Identification des objets](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/identification-des-objets)
- [Documentation PRIM — Paramètres des requêtes](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/prise-en-main-des-api/prise-en-main-des-api-prochains-passages/structure-des-requetes-parametres-dappel)
