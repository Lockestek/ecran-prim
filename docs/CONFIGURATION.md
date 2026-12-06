# Personnaliser les arrêts et l'affichage

[Accueil](../README.md) · [Trouver une référence](STOP_MAPPING.md)

## 1. Ajouter un arrêt

Avant de modifier le code, relever le numéro de bus, le nom de l'arrêt, sa référence IDFM et le nom de direction fourni par PRIM. Le [guide de recherche](STOP_MAPPING.md) explique comment obtenir ces informations sans outil de développement.

Sur votre dépôt GitHub, ouvrir [`shared/stops.js`](../shared/stops.js) et cliquer sur le crayon **Edit this file**. Le tableau `STOPS` définit l'ordre d'affichage.

Exemple complet pour un écran avec un seul arrêt et une seule ligne :

```js
export const STOPS = [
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
];
```

| Champ | Signification |
| --- | --- |
| `name` | Nom d'arrêt affiché, librement choisi. |
| `services` | Cartes de bus rattachées à cet arrêt. |
| `line` | Numéro ou nom court officiel de la ligne, sous forme de chaîne. |
| `stop_id` | Tableau des références de quais à interroger. Une référence suffit généralement. |
| `directions` | Tableau des noms complets de direction observés dans `passages[].directionName`. |
| `route_id` | Facultatif ; identifiant officiel `IDFM:C...` nécessaire si plusieurs lignes portent le même numéro. |

Ajouter un autre arrêt en insérant un objet dans `STOPS`, ou une autre ligne en insérant un objet dans `services`. Respecter les virgules entre objets JavaScript.

## 2. Deux lignes au même arrêt

```js
{
  name: "Europe",
  services: [
    {
      line: "175",
      stop_id: ["IDFM:36863"],
      directions: ["Porte de Saint-Cloud"]
    },
    {
      line: "178",
      stop_id: ["IDFM:36863"],
      directions: ["La Défense"]
    }
  ]
}
```

Les deux cartes interrogent le même quai : une seule requête est envoyée au Worker par cycle. Pour une même ligne dans les deux sens, utiliser des services séparés si les références de quai diffèrent (exemple Plaisance dans le fichier fourni).

## 3. Supprimer, modifier ou réordonner

| Action | Modification dans `shared/stops.js` |
| --- | --- |
| Supprimer une carte | Retirer son objet dans `services`. |
| Supprimer un arrêt entier | Retirer son objet dans `STOPS`. |
| Changer de direction | Remplacer la valeur dans `directions`. |
| Changer de quai | Remplacer la référence dans `stop_id`. |
| Modifier l'ordre | Déplacer les objets dans les tableaux. |

Si un arrêt n'a plus de service, retirer son bloc entier. Enregistrer avec **Commit changes**. Sur un Worker connecté à GitHub, un commit sur la branche de production déclenche un nouveau déploiement. Attendre la réussite du build et recharger l'écran.

La configuration actuelle est toujours celle de [`shared/stops.js`](../shared/stops.js), et non une liste recopiée dans la documentation.

## 4. Modifier l'affichage

Dans [`shared/services.js`](../shared/services.js), modifier uniquement `BOARD_CONFIG.display` :

```js
display: {
  timeDisplay: "minutes", // minutes, hour ou both
  passagesPerDirection: 2,
  showStopName: true
}
```

Les paramètres de rafraîchissement et de cache sont configurables dans Cloudflare, sans modifier ce fichier : [variables runtime](DEPLOYMENT.md#paramètres-facultatifs).

## 5. Valider ses modifications

- Vérifier les références et les directions avec [l'outil de recherche et l'API de son Worker](STOP_MAPPING.md).
- Exécuter `npm test` (ou consulter GitHub Actions).
- Contrôler `/api/config` sur son Worker et tester l'écran sur ordinateur et mobile.

Le référentiel local résout automatiquement le `LineRef` et les couleurs ; si la ligne manque, suivre [la procédure de mise à jour](MAINTENANCE.md#actualiser-le-référentiel-idfm).
