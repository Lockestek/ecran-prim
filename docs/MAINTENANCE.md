# Tests et maintenance

[Accueil](../README.md) · [Architecture](ARCHITECTURE.md)

## Développement local (facultatif)

Avec Node.js 22 et un clone de votre dépôt :

```bash
npm install
cp .env.example .dev.vars
# Remplacer PRIM_API_KEY dans .dev.vars par son jeton.
npm test
npm run dev
```

Ouvrir l'URL locale indiquée par Wrangler. Sous Windows, copier le fichier avec `Copy-Item .env.example .dev.vars`. Le fichier `.dev.vars` est ignoré par Git. Ne jamais le commiter.

Alternative au déploiement automatique GitHub/Cloudflare :

```bash
npx wrangler login
npm run deploy
npx wrangler secret put PRIM_API_KEY
```

## Actualiser le référentiel IDFM

Le fichier `shared/idfm-bus-routes.js` contient un instantané des lignes de bus, leurs identifiants, couleurs et statuts. Ne pas le modifier à la main.

```bash
npm run update:lines
npm test
```

`scripts/update-idfm-lines.js` télécharge le [référentiel officiel](https://data.iledefrance-mobilites.fr/explore/dataset/referentiel-des-lignes/), conserve les entrées de type bus, vérifie les identifiants et un volume minimal, normalise les couleurs (ou null si indisponibles), puis régénère le fichier. Un export JSON local peut être fourni avec `npm run update:lines -- export.json`. Le statut est conservé tel que fourni par IDFM, sans filtre supplémentaire.

Examiner le diff avant de commiter le fichier généré. L'opération est manuelle, indépendante du quota PRIM et n'est pas exécutée pendant un build ou une actualisation des horaires. Licence des données : [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).

## Tests hors ligne

`npm test` exécute `test/app.test.js` avec Node.js, sans réseau ni secret. Les neuf scénarios couvrent la configuration, le référentiel, SIRI, le filtrage, la mutualisation, le cache, les variables runtime, la session et le contrat HTTP.

GitHub Actions les lance sur les pull requests, les pushes sur main et les déclenchements manuels.

## Tests réels sur une preview (facultatifs)

**Attention pour un fork :** la CI authentifiée livrée dans cette révision contient des références spécifiques à l'installation d'origine (sous-domaine Cloudflare et nom du Worker). Elle ne fonctionne pas telle quelle avec votre propre preview. Pour une installation simple, retirer les deux étapes « Attendre le build et définir le Preview de branche » et « Validation API réelle (Cloudflare Access) » de `.github/workflows/ci.yml` dans votre fork, en conservant `npm test`. Le déploiement standard et l'application n'en dépendent pas.

Pour conserver les tests réels dans son fork :

1. Activer les [Preview Builds](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/) dans Cloudflare, avec la commande de preview adaptée à la configuration proposée par Cloudflare (par exemple `npx wrangler preview` pour Workers Previews).
2. Configurer le secret PRIM dans les paramètres runtime de preview.
3. Protéger les previews avec Cloudflare Access et autoriser un service token via une politique **Service Auth**. Créer les secrets GitHub `CF_ACCESS_CLIENT_ID` et `CF_ACCESS_CLIENT_SECRET` (Settings → Secrets and variables → Actions). Ce sont des identifiants Access, pas la clé PRIM.
4. Adapter le suffixe de domaine de preview dans `scripts/resolve-preview.js` et la validation de l'URL dans `test/api.test.js` à votre propre Worker. Si le nom du Worker change, adapter aussi le nom du check Cloudflare recherché.
5. Ouvrir une PR interne pour lancer la CI.

[Documentation Cloudflare — Previews](https://developers.cloudflare.com/workers/previews/) · [Service tokens Access](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)

`scripts/resolve-preview.js` attend jusqu'à dix minutes le build Cloudflare réussi du commit testé et fournit l'alias de branche à `npm run test:api`. Un alias reste mutable ; il n'est pas une version immuable. Aucun repli sur la production.

`test/api.test.js` compare `/api/config` à la configuration du commit, puis interroge `/api/libre` une seule fois par référence de quai distincte. Zéro passage est accepté. Les filtres par ligne sont testés hors ligne. Les tests réels ne s'exécutent pas sur main, sur les PR externes ou Dependabot, ni lors d'un déclenchement manuel.

## Avant de publier un changement

Vérifier la CI, le build Cloudflare, puis les directions et l'affichage réel sur le Worker. Les tests ne certifient pas les horaires prédits ni les emplacements physiques.
