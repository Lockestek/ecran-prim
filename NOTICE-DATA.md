# Données tierces / Third-party data

La licence MIT de ce dépôt couvre le code applicatif et la documentation originale. Elle ne s'applique pas au fichier généré `shared/idfm-bus-routes.js`, ni aux données IDFM qu'il contient.

**Attribution :** contient des informations issues du « Référentiel des lignes » d'Île-de-France Mobilités, mises à disposition sous la licence Open Database License (ODbL) v1.0.

- Producteur : Île-de-France Mobilités.
- Source : https://data.iledefrance-mobilites.fr/explore/dataset/referentiel-des-lignes/
- Licence : https://opendatacommons.org/licenses/odbl/1-0/ (texte intégral officiel).
- Base dérivée : `shared/idfm-bus-routes.js`, extraction des entrées bus, conversion des identifiants, sélection et normalisation des champs. La date d'extraction figure dans son en-tête.
- La redistribution et la réutilisation de cette base dérivée restent soumises à l'ODbL, notamment à ses obligations d'attribution et de partage à l'identique lorsqu'elles s'appliquent.

Les horaires obtenus via PRIM à l'exécution ne sont pas inclus dans le référentiel versionné et restent soumis aux conditions de l'API : https://prim.iledefrance-mobilites.fr/.

This repository's MIT license does not apply to the generated IDFM database. Contains information from Île-de-France Mobilités, Référentiel des lignes, made available under the Open Database License (ODbL) v1.0. The derived database is distributed under the same license.
