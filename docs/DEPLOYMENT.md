# Installer Écran PRIM sur Cloudflare

[Accueil](../README.md) · [Configurer les arrêts](CONFIGURATION.md)

## Prérequis

- Un compte GitHub et un compte Cloudflare.
- Un compte PRIM Île-de-France Mobilités avec accès aux API de prochains passages.
- Aucun domaine personnalisé ni installation locale obligatoire pour le déploiement depuis GitHub.

## 1. Obtenir sa clé PRIM

1. Ouvrir [PRIM](https://prim.iledefrance-mobilites.fr/) et créer un compte ou se connecter.
2. Accepter les conditions d'utilisation nécessaires à l'accès aux API.
3. Dans le menu personnel, ouvrir **Mes jetons d'authentification**.
4. Dans l'onglet **API**, générer son jeton et copier sa valeur dans un gestionnaire de mots de passe.

[Documentation officielle : générer un jeton API](https://prim.iledefrance-mobilites.fr/fr/aide-et-contact/documentation/donnees-disponibles-2/explorer-les-api/generer-un-jeton-pour-acceder-aux-api).

Le jeton complet n'est affiché qu'à sa création. En générer un nouveau invalide l'ancien : mettre à jour le secret de toutes les installations concernées. L'application utilise l'API [Prochains passages — requête unitaire](https://prim.iledefrance-mobilites.fr/apis/idfm-ivtr-requete_unitaire). Vérifier sur son compte les droits d'accès, les limites d'appels et les conditions de réutilisation.

## 2. Créer son dépôt GitHub

Ouvrir [le dépôt du projet](https://github.com/Lockestek/ecran-prim), cliquer sur **Fork**, choisir son compte GitHub, puis créer le fork. Celui-ci devient votre propre copie du code et de la configuration.

Modifier si souhaité `shared/stops.js` dans le fork ; il est également possible de commencer avec les exemples existants. Voir [Configurer les arrêts](CONFIGURATION.md).

## 3. Créer et connecter un Worker Cloudflare

1. Ouvrir le [dashboard Cloudflare](https://dash.cloudflare.com/).
2. Aller dans **Workers & Pages → Create application** et choisir l'import d'un dépôt GitHub pour créer un **Worker** (pas un site Pages).
3. Autoriser Cloudflare à accéder au fork, puis sélectionner le dépôt.
4. Configurer le build :

| Champ | Valeur |
| --- | --- |
| Nom du Worker | `ecran-prim` (identique à `wrangler.toml`) |
| Branche de production | `main` |
| Répertoire racine | Racine du dépôt |
| Build command | Vide / aucun build personnalisé |
| Deploy command | `npx wrangler deploy` |
| Preview builds | Facultatif ; voir [maintenance](MAINTENANCE.md) |

Cloudflare installe les dépendances du projet. Le fichier `wrangler.toml` décrit déjà le point d'entrée Worker et les fichiers statiques. Si vous choisissez un autre nom de Worker, modifier également `name` dans ce fichier.

5. Lancer le déploiement. Si le Worker existe déjà, connecter le dépôt depuis ses paramètres **Settings → Build**.
6. Relever son URL `workers.dev` (par exemple `https://ecran-prim.votre-sous-domaine.workers.dev`).

[Documentation Cloudflare — Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [Configuration du build](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

## 4. Ajouter la clé API au Worker (indispensable)

Dans Cloudflare, ouvrir **Workers & Pages → ecran-prim → Settings → Variables and Secrets → Add**.

| Champ | Valeur |
| --- | --- |
| Type | **Secret** |
| Variable name | `PRIM_API_KEY` |
| Value | Votre jeton API PRIM, sans préfixe |

Cliquer sur **Deploy** pour activer la nouvelle configuration.

**Ne pas** placer cette clé dans GitHub, `wrangler.toml`, le code JavaScript public ou l'URL. Ne pas la confondre avec un secret de build : elle doit être disponible à l'exécution du Worker. Le code ajoute lui-même l'en-tête `apikey` aux requêtes PRIM.

[Documentation Cloudflare — Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

### Paramètres facultatifs

Dans le même écran, ajouter des variables de type **Text** uniquement si l'on souhaite remplacer les valeurs par défaut :

| Variable | Défaut | Plage |
| --- | --- | --- |
| `AUTO_REFRESH_INTERVAL_SECONDS` | 180 s | 60–3600 s |
| `AUTO_REFRESH_ACTIVE_MINUTES` | 15 min | 1–1440 min |
| `LIBRE_CACHE_TTL_SECONDS` | 120 s | 0–3600 s |

Le cache est désactivé avec 0. Le fichier Wrangler conserve les variables du dashboard via `keep_vars = true`. Recharger l'écran après toute modification.

## 5. Vérifier son installation

Dans les exemples suivants, remplacer le domaine par celui de **votre** Worker.

| URL à ouvrir | Résultat attendu |
| --- | --- |
| `https://VOTRE-WORKER/api/config` | JSON avec `keyConfigured: true`, groupes et réglages. |
| `https://VOTRE-WORKER/api/diagnostics` | Diagnostic PRIM ; vérifier `primHttpStatus: 200` et `primSiriResponseValid: true`. |
| `https://VOTRE-WORKER/api/libre?ref=IDFM:36863` | JSON avec `passages` ; tableau vide possible. |
| `https://VOTRE-WORKER/` | Écran des prochains passages. |

`keyConfigured: true` confirme la présence du secret, pas sa validité. En cas de difficulté :

| Symptôme | Vérification |
| --- | --- |
| `PRIM_API_KEY_ABSENTE` / HTTP 503 | Ajouter le secret runtime et déployer. |
| PRIM refuse la requête (401/403 dans le diagnostic) | Vérifier le jeton et les droits API PRIM. |
| HTTP 429 | Vérifier le quota PRIM, réduire la fréquence des appels. |
| Aucun passage | Vérifier la desserte, l'heure, la référence et le sens ; voir [recherche des arrêts](STOP_MAPPING.md). |
| Configuration inchangée | Vérifier le dernier build de `main` et recharger la page. |

## 6. Protéger son quota

Un secret caché dans le Worker ne rend pas les routes publiques privées : un tiers peut utiliser votre endpoint pour solliciter PRIM. Avant d'exposer l'écran largement, configurer Cloudflare Access et/ou des règles de limitation de débit adaptées à votre compte et à vos domaines. Protéger aussi le domaine `workers.dev` et les éventuelles previews accessibles, pas uniquement un domaine personnalisé.

Le dépôt ne fournit pas de contrôle d'accès ou de rate limit individuel. Les tests API authentifiés sont facultatifs pour une installation personnelle et nécessitent une configuration spécifique ; voir [maintenance](MAINTENANCE.md).

Une fois l'installation validée, passer au [guide de personnalisation](CONFIGURATION.md).
