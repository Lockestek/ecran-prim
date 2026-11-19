# Écran PRIM — Mes bus

Première version technique d'un tableau de prochains passages à consulter dans un navigateur, inspiré du besoin couvert par **Tablo** d'Île-de-France Mobilités. Le travail sur l'apparence viendra ensuite.

## Périmètre
- 175 · Soljenitsyne → Les Bruyères
- 175 · Courbevoie – Europe → Porte de Saint-Cloud
- 178 · Europe → La Défense
- 163 · Plaisance → Porte de Clichy (carte indépendante)
- 163 · Plaisance → Nanterre – Préfecture RER (carte indépendante)

## Statut (19/11/2026)
**Connexion PRIM confirmée sur l'instance Cloudflare par le diagnostic de l'utilisateur (HTTP 200 et SIRI Lite valide).** Les identifiants de zones et plusieurs quais physiques des trois pôles ont été retrouvés dans une copie publique GTFS IDFM ; le lien précis **ligne + quai + sens** reste à confirmer avec le référentiel `arrets-lignes` et des prochains passages réels. Le code gère les erreurs et ne simule aucun horaire.

## Lancer
Pré-requis : Node.js récent, compte PRIM avec accès au service Prochains passages et clé API.

```sh
npm install
cp .env.example .dev.vars
# Remplacer la valeur PRIM_API_KEY dans .dev.vars
npm run dev
```

Ouvrir l'adresse locale indiquée par Wrangler. Les références PRIM sont désormais **définies dans le code** (`shared/services.js`) et ne sont plus modifiables depuis la page. Le panneau « Configurer les identifiants PRIM » et la recherche interactive de quais ont été retirés de l'interface.

Références confirmées par des passages PRIM observés le 19/11/2026 :
- `175-soljenitsyne` → `IDFM:71427` (Les Bruyères)
- `178-europe` → `IDFM:72120` (La Défense)

Pour les trois autres cartes (`175-courbevoie-europe`, `163-plaisance-clichy`, `163-plaisance-nanterre`), aucune référence n'a encore été validée. Elles restent visibles, indiquent « Identifiant PRIM non validé » et **ne déclenchent aucun appel PRIM**. Les anciennes valeurs du `localStorage` sont ignorées, sans être supprimées. Pour ajouter une nouvelle référence, modifier le tableau `refs` de la carte concernée dans `shared/services.js` et redéployer le Worker. Les routes techniques `/api/discover` et `/api/passages` restent disponibles pour les investigations.

Les identifiants `IDFM:<numéro>` sont convertis par `normalizeRef` en `STIF:StopPoint:Q:<numéro>:` lors de l'appel PRIM, conformément au comportement qui a été testé.

## Couleurs des lignes
Les pastilles des bus reprennent les couleurs officielles du GTFS IDFM (champs `route_color` et `route_text_color` de `routes.txt`) : ligne 163 = `#DC9600` / texte noir `#000000` ; lignes 175 et 178 = `#0055C8` / texte blanc `#FFFFFF`. La feuille `public/style.css` contient ces valeurs, uniquement pour les numéros de ligne.

Source : [copie du GTFS IDFM — routes.txt](https://github.com/setec-labs/hackaviz-2026/blob/main/data/input/IDFM-gtfs-0511/routes.txt) (identifiants `C01185`, `C01196`, `C01199`).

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

Endpoints : `/api/config`, `/api/diagnostics` (contrôle du secret et test SIRI sans exposer la clé), `/api/discover?group=175-soljenitsyne` (codes physiques **officiels de la ligne** et compteurs de diagnostic), `/api/passages?group=175-soljenitsyne&ref=STIF%3AStopPoint%3AQ%3A12345%3A` (exemple de format, code de quai fictif).

Après modification sur GitHub, **redéployer le Worker Cloudflare** si aucun déploiement continu n'est branché.

Domaine personnalisé communiqué : https://prim.14ffffff.com/

## Documentation
- [Architecture, quotas et limites](docs/ARCHITECTURE.md)
- [Correspondance lignes / arrêts à vérifier](docs/STOP_MAPPING.md)

Pas d'affiliation officielle à Île-de-France Mobilités. Usage de PRIM soumis aux conditions de sa plateforme.
