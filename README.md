# Écran PRIM — Mes bus

Écran de prochains passages des bus 163, 175 et 178, servi par un Cloudflare Worker.

## Cinq cartes

- 175 · Soljenitsyne → Les Bruyères : `IDFM:71427`
- 175 · Courbevoie – Europe → Porte de Saint-Cloud : `IDFM:471433` (**candidat**)
- 178 · Europe → La Défense : `IDFM:72120`
- 163 · Plaisance → Porte de Clichy : `IDFM:483464`
- 163 · Plaisance → Nanterre – Préfecture RER : `IDFM:483464`

Les références candidates ne sont pas encore certifiées pour le sens demandé. Les deux cartes Plaisance consultent uniquement `IDFM:483464` via `/api/libre?line=163&ref=IDFM:483464`, en mutualisant la requête et en filtrant localement la destination. Si ce quai ne renvoie aucun passage pour l'un des sens, la carte correspondante reste vide. Aucun horaire n'est simulé.

## API

- **`GET /api/libre?line=175&ref=IDFM:471433`** : interrogation libre par ligne/référence, sans groupe. Retourne `passages`, `destinations`, `observedLines`, `totalVisits`, `matchedVisits`.
- **`GET /api/passages?group=175-courbevoie-europe&ref=IDFM:471433`** : ancien endpoint métier, conservé, filtrant ligne et sens selon `shared/services.js`.
- `GET /api/config` : configuration des cinq cartes et métadonnées.
- `GET /api/diagnostics` : diagnostic technique de la connexion PRIM.
- `GET /api/discover?group=175-soljenitsyne` : recherche de références IDFM.

L'ancienne route `/api/test-ref` est renommée en `/api/libre` ; elle n'est plus exposée après déploiement. La page principale utilise uniquement `/api/libre`, filtre les terminus dans le navigateur, ignore les courses annulées, et affiche jusqu'à trois passages par carte. Elle mutualise les requêtes identiques entre les deux cartes Plaisance.

La clé `PRIM_API_KEY` ne quitte jamais le Worker. Cache HTTP Worker de 120 s, rafraîchissement navigateur toutes les 180 s pendant 15 min au maximum ; le bouton jaune relance une nouvelle session. L'API libre est publique : ajouter authentification ou limitation de débit pour protéger le quota PRIM.

## Développement et déploiement

```sh
npm install
cp .env.example .dev.vars
# Renseigner PRIM_API_KEY dans .dev.vars
npm test
npm run dev
```

Pour déployer :

```sh
npx wrangler login
npx wrangler secret put PRIM_API_KEY
npm run deploy
```

Le secret existant configuré sur Cloudflare n'a pas besoin d'être changé si le Worker utilise le même nom/binding. La publication sur GitHub ne déploie pas le Worker sans intégration CI/CD.

Domaine : https://prim.14ffffff.com/

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Mapping des arrêts](docs/STOP_MAPPING.md)
