# Ma voiture — Montpellier

Petite app web installable (PWA) pour **retrouver sa voiture** et **vérifier qu'elle est garée dans ses secteurs d'abonnement résident TaM**.

- « Je me gare ici » : position GPS (la plus précise sur quelques secondes) + verdict immédiat
  - 🟢 **Dans ton secteur**
  - 🟠 **Près de la limite** : à moins de max(15 m, précision GPS) d'une limite. La limite commune entre tes 2 secteurs ne compte pas, mais le bord d'une zone rouge à l'intérieur d'un secteur compte.
  - 🔴 **Hors de ton secteur** : avec le nom du secteur où tu es et la distance jusqu'à tes secteurs
  - plus la couleur de la zone (jaune 5 h, orange 7 h, verte 10 h, rouge 30 min)
- « Vérifier ma position sans enregistrer »
- Carte avec la voiture, ta position et tes secteurs, bouton Itinéraire (Apple Plans sur iPhone, Google Maps sur Android), note libre, « Ajuster », « Repartir »
- Historique des **7** derniers stationnements (pour en garder 3 : `MAX_HISTO` dans `app/js/stockage.js`)
- Compte : prénom, véhicule, plaque, secteur 1 + secteur 2 (seuls les voisins du secteur 1 sont proposés), date de fin d'abonnement (simple rappel)
- Fonctionne **sans réseau** (parking souterrain), mode sombre automatique

👉 **Installation pas à pas : [GUIDE-INSTALLATION.md](GUIDE-INSTALLATION.md)**

Le résultat de l'app est indicatif : **les panneaux sur place font foi**.

## Confidentialité

Tout reste sur le téléphone (stockage local du navigateur) : pas de compte, pas de serveur à nous, pas de pub, pas de statistiques.
Ce qui sort du téléphone :

- le téléchargement de l'app, des secteurs et du plan depuis GitHub Pages (l'hébergeur voit l'adresse IP, pas la position) ;
- le bouton **Itinéraire**, qui ouvre Apple Plans ou Google Maps avec la position de la voiture ;
- la localisation du téléphone peut s'aider du Wi-Fi ou du réseau mobile selon les réglages système (Apple / Google).

## Sources et licences

| Quoi | Source | Licence |
|---|---|---|
| Secteurs et zones de stationnement | Montpellier Méditerranée Métropole / TaM, [« Stationnement payant en voirie à Montpellier »](https://data.montpellier3m.fr/dataset/stationnement-payant-en-voirie-montpellier) | ODbL 1.0 |
| Fond de carte | © [les contributeurs d'OpenStreetMap](https://www.openstreetmap.org/copyright), extrait d'un build [Protomaps](https://protomaps.com) | ODbL 1.0 |
| Affichage de la carte | [MapLibre GL JS](https://maplibre.org) 6.22, [PMTiles](https://github.com/protomaps/PMTiles) 4.5, [Protomaps basemaps](https://github.com/protomaps/basemaps) 5.7 | BSD-3-Clause |
| Polices | Noto Sans | SIL OFL 1.1 |
| Icônes de la carte | dérivées de tangrams/icons | MIT |

Les secteurs sont mis à jour **chaque lundi** par GitHub Actions (`.github/workflows/publier.yml`) : téléchargement, contrôle (au moins 10 secteurs, géométries valides dans la région de Montpellier, zones jaune / orange / verte présentes), tests, puis publication. Si le téléchargement échoue ou si le fichier est invalide, **la copie précédente est gardée**. Sur le téléphone, la dernière copie valide reste utilisable hors ligne.

Remarque : à la date de l'étude (décembre 2026), le fichier open data semble en retard sur la carte TaM pour **Figuerolles** et **Celleneuve**. Les secteurs Gares, Port Marianne et Saint-Martin sont identiques.

## Organisation du code

```
app/                 ← le site publié (GitHub Pages)
  index.html, css/, icons/, manifest.webmanifest
  sw.js              ← service worker : hors ligne, plan servi depuis le cache
  js/geo.js          ← géométrie : point dans polygone (trous, MultiPolygon), distances, limites communes
  js/verdict.js      ← verdict vert / orange / rouge, voisins d'un secteur
  js/donnees.js      ← contrôle des fichiers open data
  js/app.js          ← interface
  js/carte.js, gps.js, stockage.js
  donnees/           ← copie des secteurs et zones (mise à jour automatique)
  carte/             ← plan de Montpellier (PMTiles, ≈ 12 Mo), polices, icônes
  vendor/            ← MapLibre, PMTiles, basemaps (copiés depuis npm)
tests/               ← tests automatiques (node --test)
outils/              ← mise à jour des données, extraction du plan, serveur local
```

## Commandes (sur l'ordinateur, Node.js 20 ou plus)

```powershell
npm install          # bibliothèques (une fois)
npm test             # tests du calcul de zone
npm run serveur      # essayer l'app : http://127.0.0.1:8080/
npm run donnees      # retélécharger les secteurs open data
npm run carte        # régénérer le plan de Montpellier (≈ 12 Mo, quelques minutes)
npm run vendor       # recopier MapLibre / PMTiles / basemaps dans app/vendor
```

Les tests couvrent : point dans un polygone avec trous et MultiPolygon, limite commune entre 2 secteurs (même découpée différemment), marge GPS, bord de zone rouge, point hors de tous les secteurs, voisinage (limite partagée oui, simple coin non), contrôle des fichiers, cas réels Gares / Port Marianne / Saint-Martin, et lecture du plan PMTiles.

Le robot GitHub enregistre chaque semaine `app/donnees/meta.json` dans le dépôt : avant de modifier des fichiers depuis l'ordinateur, récupère d'abord la dernière version (`git pull`).
