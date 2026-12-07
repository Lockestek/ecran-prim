# Écran PRIM — Mes bus

Un tableau d'affichage personnalisable des prochains passages de bus en Île-de-France. Choisissez vos arrêts et vos directions, puis ouvrez votre écran sur ordinateur, tablette ou téléphone.

Projet indépendant, non affilié à Île-de-France Mobilités. Les horaires sont des estimations fournies par PRIM et ne sont pas garantis.

## Aperçu

Illustrations de l'interface sur ordinateur et mobile (horaires fictifs).

![Écran PRIM — aperçu ordinateur, trois colonnes et attribution repliée](docs/images/preview-desktop.svg)

<p align="center"><img src="docs/images/preview-mobile.svg" alt="Écran PRIM — aperçu mobile, cartes empilées et bandeau fixe" width="300"></p>

## Démarrer en trois étapes

| Étape | Action |
| --- | --- |
| 1. Obtenir une clé API | Créer un compte sur [PRIM](https://prim.iledefrance-mobilites.fr/) et générer un jeton API dans **Mes jetons d'authentification → API**. [Guide officiel](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/donnees-disponibles-2/explorer-les-api/generer-un-jeton-pour-acceder-aux-api). |
| 2. Déployer | Faire un fork de ce dépôt sur GitHub, connecter ce fork à Cloudflare Workers et ajouter la clé au secret `PRIM_API_KEY` du Worker. [Guide pas à pas](docs/DEPLOYMENT.md). |
| 3. Personnaliser | Rechercher ses arrêts avec [PRIM — Arrêts et lignes associées](https://prim.iledefrance-mobilites.fr/fr/jeux-de-donnees/arrets-lignes), confirmer le sens via son Worker, puis modifier [`shared/stops.js`](shared/stops.js). [Guide de recherche](docs/STOP_MAPPING.md). |

Aucune base de données, serveur personnel ou clé API dans le navigateur n'est nécessaire. Le Worker interroge PRIM avec votre propre clé. Consultez les conditions et quotas de votre compte PRIM.

## Personnaliser son écran

Le fichier [`shared/stops.js`](shared/stops.js) est le seul à modifier pour ajouter, supprimer ou réorganiser les arrêts et services.

Exemple : afficher la ligne 175 à l'arrêt Europe, direction Porte de Saint-Cloud.

```js
{
  name: "Europe",
  services: [
    {
      line: "175",
      stop_id: ["IDFM:36863"],
      directions: ["Porte de Saint-Cloud"]
    }
  ]
}
```

Le numéro de ligne suffit généralement : le référentiel IDFM embarqué fournit automatiquement son identifiant et ses couleurs. En cas de numéro ambigu, préciser le `route_id` officiel. Le nom de direction doit correspondre à celui retourné par PRIM.

Pour ajouter une ligne à un arrêt, ajouter un service ; pour retirer une carte, retirer son service ; pour retirer un arrêt, retirer son bloc entier. Les modifications nécessitent un nouveau déploiement.

[Configuration complète et exemples](docs/CONFIGURATION.md)

## Fonctionnement

- Deux prochains passages par direction, en minutes, par défaut.
- Une requête par référence de quai distincte à chaque cycle, même si plusieurs lignes utilisent ce quai.
- Actualisation automatique toutes les 3 minutes, pendant 15 minutes ; reprise manuelle avec le bouton.
- Cache Worker de 120 secondes par défaut, partagé par quai.
- Les durées sont personnalisables dans Cloudflare sans modifier le code.

## Documentation

| Guide | Pour quoi faire ? |
| --- | --- |
| [Installation et déploiement](docs/DEPLOYMENT.md) | Créer sa clé PRIM, connecter GitHub à Cloudflare, gérer les secrets et vérifier son écran. |
| [Configuration](docs/CONFIGURATION.md) | Ajouter/supprimer des cartes, modifier l'affichage et les durées. |
| [Recherche des arrêts](docs/STOP_MAPPING.md) | Trouver les références officielles avec les outils IDFM et confirmer les directions. |
| [Architecture technique](docs/ARCHITECTURE.md) | Comprendre le Worker, le cache, les API et les fichiers. |
| [Tests et maintenance](docs/MAINTENANCE.md) | Développement local, CI et mise à jour du référentiel des lignes. |

## Données

- Horaires : [PRIM — Prochains passages, requête unitaire](https://prim.iledefrance-mobilites.fr/apis/idfm-ivtr-requete_unitaire), selon les conditions et la licence applicables à l'API.
- Référentiel embarqué : [IDFM — Référentiel des lignes](https://data.iledefrance-mobilites.fr/explore/dataset/referentiel-des-lignes/), licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Source et date d'extraction dans le fichier généré.

## Licence

Le code applicatif et la documentation originale sont sous [licence MIT](LICENSE). Le référentiel de lignes généré dans `shared/idfm-bus-routes.js` est exclu de la MIT : il reste sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), attribution et périmètre détaillés dans [NOTICE-DATA.md](NOTICE-DATA.md). Les données temps réel demeurent soumises aux conditions de PRIM.
