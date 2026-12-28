# Paris

Assistant personnel de sorties à Paris. Application web statique, sans compilation : modules JavaScript natifs, installable sur le téléphone, utilisable hors connexion.

- `app/` : code. `plan.js` (déroulé, parkings, budget, optimisation), `compose.js` (création de sorties et phrases), `services.js` (météo, trajets, événements), `store.js` (sauvegarde), `map.js` (carte), `views-*.js` (écrans), `ui.js` (briques communes).
- `css/tokens.css` : couleurs, typographies et ombres, clair et sombre. `css/app.css` : composants.
- `data/` : lieux OpenStreetMap et parkings de la Ville de Paris, relevés datés. `tools/` : scripts qui les fabriquent.
- `tests/` : `npm test`, sans réseau. `tests/navigateur/` : parcours Playwright, avec l'appli servie sur le port 8123.
- `28.html` et `22.html` : anciennes versions, gardées telles quelles.

Les données personnelles et les clés restent sur le téléphone. Aucune clé n'est dans ce dépôt.

Sources : contributeurs OpenStreetMap (ODbL), OpenFreeMap, Ville de Paris (ODbL), Open-Meteo, Transitous, OSRM par FOSSGIS, Géoplateforme, Wikimedia Commons (crédit sur chaque fiche). Bibliothèques : MapLibre GL, morphdom. Polices : Jost et Geist (OFL).
