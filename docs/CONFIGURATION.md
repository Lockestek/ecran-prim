# Configurer l'écran depuis GitHub

**Fichier unique à modifier pour les arrêts : [`shared/stops.js`](../shared/stops.js)**, tableau `STOPS`. Les paramètres de présentation restent dans [`shared/services.js`](../shared/services.js), objet `BOARD_CONFIG.display`. Aucun développement de composant ni modification CSS/Worker n'est requis pour ajouter, modifier ou supprimer une carte de bus.

## Organisation

- `BOARD_CONFIG.display` : `timeDisplay: "minutes"`, `passagesPerDirection: 2`, `showStopName: true`. Options d'heure : `"hour"` ou `"both"`.
- Le référentiel [`shared/idfm-bus-routes.js`](../shared/idfm-bus-routes.js) fournit automatiquement le `route_id`, le `LineRef` et les couleurs du badge. Fond noir et texte blanc restent le repli si les couleurs manquent. Il ne faut plus déclarer de bloc `lines`.
- `STOPS` : liste ordonnée des sections d'arrêt ; `name` affiché. Les paramètres de découverte `id`, `town` et `aliases` ont été retirés.
- `services` : une carte pour le couple arrêt/ligne/référence(s). `line` (numéro ou nom court du référentiel IDFM), `route_id` facultatif si plusieurs lignes ont le même nom, `refs` (références de quais validées), et `directions`. Aucun identifiant de service à déclarer ; les doublons sont contrôlés par la combinaison route IDFM, références et noms de direction normalisés, indépendamment de leur ordre. Les états des cartes sont gérés directement dans le navigateur.
- `directions` : tableau de chaînes uniques, chacune correspondant au nom complet `passages[].directionName` issu de `MonitoredVehicleJourney.DirectionName`. Comparaison exacte après normalisation de la casse, des accents, des espaces et de la ponctuation. La chaîne sert aussi de titre lorsque aucun passage n’est disponible. Les destinations et horaires restent fournis par PRIM.

Les tableaux `STOPS`, `services` et `directions` déterminent l'ordre de l'écran. Deux services de la même ligne et du même arrêt peuvent cibler des quais différents.

## Exemple : ajouter une nouvelle ligne et un nouvel arrêt

Dans `STOPS`, ajouter directement un élément (à l'endroit souhaité) :

```js
{
  name: "Nouvel arrêt",
  services: [{
    line: "482", refs: ["IDFM:99999"],
    directions: ["Centre", "Gare"]
  }]
}
```

**Exemple de structure :** la ligne 482 existe dans le référentiel ; le quai 99999 et les directions sont fictifs et doivent être remplacés par des observations PRIM. Si un numéro est ambigu, ajouter `route_id: "IDFM:C…"` dans le service après validation avec PRIM ; ne pas choisir arbitrairement une référence.

## Ajouter / retirer / modifier

1. **Ajouter un arrêt** : insérer un objet dans `STOPS`, avec au moins un `service`. L'ordre de la liste est celui des sections.
2. **Ajouter une carte à un arrêt** : insérer un `service` dans son tableau `services`, avec `line`, `refs` et `directions`.
3. **Ajouter une direction à une carte** : insérer un élément dans `directions`. Copier le nom complet observé dans `passages[].directionName` ; ne pas utiliser une abréviation de terminus ni un fragment du nom.
4. **Changer de ligne, de quai, de nom ou de direction** : modifier les valeurs correspondantes. Une ligne nouvelle est résolue automatiquement ; si elle est absente, actualiser le référentiel avec `npm run update:lines`.
5. **Supprimer** : retirer le `service` ou l'arrêt de la liste.
6. **Affichage** : modifier `BOARD_CONFIG.display` dans `shared/services.js` pour changer le nombre de passages et l'heure affichée sans toucher aux composants.

## Validation avant fusion

Avant de configurer une nouvelle ligne, tester `/api/libre?ref=...` (quai entier) ou `/api/libre?lineRef=C...&ref=...` (filtrage direct indépendant de `BOARD_CONFIG`). Tester les vrais couples ligne/quai avec `/api/libre?line=...&ref=...` et vérifier `directionName`, `destinationDisplay`, `destinationName` ainsi que `LineRef`. Le référentiel IDFM fournit des candidats, mais ne valide pas le sens à lui seul. Voir [STOP_MAPPING.md](STOP_MAPPING.md).

La CI exécute `npm test` hors ligne pour tous les événements. Pour les PR internes hors Dependabot, elle attend le check Cloudflare Workers Builds réussi pour le SHA source, puis construit l'alias Preview permanent à partir du nom de branche (minuscules, caractères non DNS remplacés par des tirets) : `https://<branche>-ecran-prim.helloscript.workers.dev`. Les noms incompatibles ou trop longs pour un label DNS sont rejetés explicitement. Elle exécute `npm run test:api` via `WORKER_BASE_URL` et les secrets `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`, sans lire les commentaires GitHub ni utiliser une URL de commit. Les tests sont regroupés dans `test/` : `app.test.js` couvre neuf scénarios hors ligne (configuration, référentiel, SIRI, filtrage navigateur, mutualisation, cache, runtime, session et HTTP), dont les filtres `line` et `lineRef` simulés. `api.test.js` valide `/api/config` par comparaison avec la configuration du commit, puis `/api/libre` sans filtre une seule fois par référence de quai normalisée distincte. HTTP 200, contrat JSON et compteurs cohérents requis ; zéro passage accepté. Aucun test de dimensions CSS ni appel réel supplémentaire par ligne. Aucun repli production. L'alias pointe vers le dernier déploiement de la branche et ne garantit pas une version immuable. Les pushes sur main, déclenchements manuels et PR externes ne lancent que les tests hors ligne. Hors CI, fournir l'URL Preview de branche et les deux secrets pour `npm run test:api`. Si le build n'est pas confirmé après dix minutes, la CI échoue.

Exécuter `npm test` puis contrôler `/api/config` et la page sur desktop/tablette/mobile. Une modification GitHub du fichier nécessite un nouveau déploiement du Worker pour être visible sur le domaine ; aucune interface d'administration n'est ajoutée. La configuration conserve le fonctionnement du cache et du rafraîchissement existants.

**Note :** `/api/passages` et `/api/discover` ont été supprimés. La page publique utilise `/api/libre` ; la recherche de références candidates reste possible directement dans le référentiel officiel IDFM (voir [STOP_MAPPING.md](STOP_MAPPING.md)).
