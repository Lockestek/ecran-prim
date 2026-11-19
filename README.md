# Écran PRIM — Mes bus

Première version technique d'un tableau de prochains passages à consulter dans un navigateur, inspiré du besoin couvert par **Tablo** d'Île-de-France Mobilités. Le travail sur l'apparence viendra ensuite.

## Périmètre
- 175 · Soljenitsyne → Les Bruyères
- 175 · Courbevoie – Europe → Porte de Saint-Cloud
- 178 · Europe → La Défense **et** Gennevilliers
- 163 · Plaisance → Porte de Clichy **et** Nanterre – Préfecture RER

## Statut (19/11/2026)
**MVP codé, intégration PRIM non encore validée en conditions réelles.** Le code gère l'affichage navigateur, la recherche de candidats d'arrêts, la collecte et le filtrage SIRI Lite, la mise en cache, ainsi que les erreurs. Les **identifiants précis des quais restent à confirmer** et aucune clé API n'est incluse. Les horaires ne sont jamais simulés.

## Lancer
Pré-requis : Node.js récent, compte PRIM avec accès au service Prochains passages et clé API.

```sh
npm install
cp .env.example .dev.vars
# Remplacer la valeur PRIM_API_KEY dans .dev.vars
npm run dev
```

Ouvrir l'adresse locale indiquée par Wrangler. Dans chaque carte, déplier **Configurer les identifiants PRIM**, lancer éventuellement **Chercher les candidats**, sélectionner les bons quais (ou saisir les références), puis enregistrer. Les références sont conservées dans le stockage local de ce navigateur et ne sont **pas** synchronisées entre appareils.

Si la recherche Navitia n'est pas disponible avec l'abonnement PRIM, utiliser le référentiel et saisir les `MonitoringRef` manuellement. Pour les groupes en double sens, choisir une référence de zone couvrant les deux directions ou ajouter **deux** références de quai.

## Déployer sur Cloudflare
```sh
npx wrangler login
npx wrangler secret put PRIM_API_KEY
npm run deploy
```

La clé reste secrète dans Cloudflare. `wrangler.toml` sert les pages statiques et transmet les routes `/api/*` au Worker.

## Vérifier
```sh
npm test
```

Endpoints : `/api/config`, `/api/discover?group=175-soljenitsyne`, `/api/passages?group=175-soljenitsyne&ref=STIF%3AStopPoint%3AQ%3A12345%3A`.

## Documentation
- [Architecture, quotas et limites](docs/ARCHITECTURE.md)
- [Correspondance lignes / arrêts à vérifier](docs/STOP_MAPPING.md)

Pas d'affiliation officielle à Île-de-France Mobilités. Usage de PRIM soumis aux conditions de sa plateforme.
