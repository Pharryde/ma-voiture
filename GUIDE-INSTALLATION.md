# Installer « Ma voiture » — guide pas à pas

Il y a trois étapes :

1. **Mettre l'app en ligne sur GitHub** : une seule fois, sur l'ordinateur, environ 15 minutes.
2. **L'installer sur l'Android.**
3. **L'installer sur l'iPhone.**

L'app est un site web qu'on « installe » sur l'écran d'accueil. Elle ne passe pas par le Play Store ni l'App Store et c'est **gratuit**.

---

## Partie 1 — Mettre l'app en ligne (ordinateur, une seule fois)

### 1.1 Créer le dépôt

1. Va sur <https://github.com> et connecte-toi.
2. En haut à droite : **+** › **New repository**.
3. **Repository name** : `ma-voiture`.
4. Choisis **Public**. C'est obligatoire pour avoir l'hébergement gratuit (GitHub Pages). Seuls le code et des données publiques sont visibles : secteurs open data et plan OpenStreetMap. **Aucune donnée personnelle** n'est dans le dépôt : elles restent dans les téléphones.
5. Ne coche rien d'autre, puis clique sur **Create repository**.

### 1.2 Activer l'hébergement (avant d'envoyer les fichiers)

1. Dans le dépôt : **Settings** › menu de gauche **Pages**.
2. Sous **Build and deployment** › **Source**, choisis **GitHub Actions**. Il n'y a rien d'autre à régler.

### 1.3 Envoyer les fichiers

**Méthode A — par le navigateur (sans rien installer)**

1. Retourne sur la page d'accueil du dépôt et clique sur le lien **uploading an existing file**.
2. Ouvre le dossier `ma-voiture` dans l'Explorateur Windows. Sélectionne **uniquement** les éléments suivants, puis glisse-les dans la page GitHub :
   - les dossiers `.github`, `app`, `outils`, `tests` ;
   - les fichiers `.gitignore`, `package.json`, `package-lock.json`, `README.md`, `GUIDE-INSTALLATION.md`.

   ⚠️ **Ne prends pas** le dossier `node_modules` : il est très gros et inutile en ligne.
3. Attends la fin du chargement (le plan `montpellier.pmtiles` fait 12 Mo), puis clique sur **Commit changes**.
4. Vérifie que le dossier `.github` apparaît bien dans la liste des fichiers du dépôt. S'il manque :
   1. clique sur **Add file** › **Create new file** ;
   2. tape le nom `.github/workflows/publier.yml` ;
   3. colle le contenu du fichier `ma-voiture\.github\workflows\publier.yml` (ouvre-le dans le Bloc-notes) ;
   4. clique sur **Commit changes**.

**Méthode B — avec git (déjà installé sur ton PC)**

Ouvre PowerShell dans le dossier `ma-voiture` et lance les commandes ci-dessous une par une. Remplace `TON-PSEUDO` par ton nom d'utilisateur GitHub.

```powershell
git init -b main
```
```powershell
git add .
```
```powershell
git commit -m "Ma voiture v2"
```
```powershell
git remote add origin https://github.com/TON-PSEUDO/ma-voiture.git
```
```powershell
git push -u origin main
```

À la dernière commande, une fenêtre de connexion GitHub s'ouvre : connecte-toi. Le fichier `.gitignore` écarte automatiquement `node_modules`.

### 1.4 Vérifier la publication

1. Dans le dépôt, onglet **Actions**. Une exécution **Publier l'app** tourne pendant 1 à 2 minutes.
2. Une **coche verte** veut dire que c'est en ligne.
   Si tu vois une **croix rouge** (par exemple parce que Pages n'était pas encore activé), clique sur l'exécution puis sur **Re-run all jobs**.
3. L'adresse de l'app est **`https://TON-PSEUDO.github.io/ma-voiture/`**. Elle est aussi affichée dans **Settings › Pages**.
4. Ouvre cette adresse sur l'ordinateur : la carte de Montpellier doit s'afficher.

C'est cette adresse que vous ouvrirez sur vos téléphones. Ensuite, tout est automatique : **chaque lundi**, GitHub retélécharge les secteurs open data, les contrôle, relance les tests et republie l'app. Si quelque chose cloche (fichier absent ou invalide), l'ancienne copie est gardée.

---

## Partie 2 — Android (Chrome)

À faire **en Wi-Fi** : à la première ouverture, l'app télécharge le plan de Montpellier (≈ 12 Mo) pour pouvoir marcher sans réseau.

1. Ouvre **Chrome** et va à l'adresse `https://TON-PSEUDO.github.io/ma-voiture/`.
2. Attends que la carte s'affiche.
3. Ouvre le menu **⋮** (en haut à droite) › **Ajouter à l'écran d'accueil** › **Installer**. Selon la version, c'est directement **Installer l'application**.
4. L'icône **Ma voiture** apparaît sur l'écran d'accueil. **À partir de maintenant, ouvre toujours l'app par cette icône.**
5. Dans l'onglet **Compte** :
   - choisis **Secteur 1 : Gares** ;
   - choisis **Secteur 2 : Port Marianne** ou **Saint-Martin**. Seuls les voisins de Gares sont proposés ;
   - si tu veux, ajoute ton prénom, le véhicule, la plaque et la date de fin d'abonnement.
6. Retourne sur **Voiture** et appuie sur **Vérifier ma position sans enregistrer**. Android demande l'accès à la position :
   - choisis **Position exacte** (pas « approximative ») ;
   - puis **Lorsque vous utilisez l'appli**.
7. Laisse l'app ouverte **une minute** pour que le plan finisse de se télécharger.

**Si la position est refusée :**

- dans Chrome : **⋮** › **Paramètres** › **Paramètres des sites** › **Position**, puis autorise le site ;
- dans les réglages Android : **Applications** › **Chrome** › **Autorisations** › **Position**, puis **Autoriser seulement si l'appli est en cours d'utilisation**, avec **Utiliser la position exacte** activé.

---

## Partie 3 — iPhone (Safari)

À faire **en Wi-Fi**, pour la même raison (plan de 12 Mo).

1. Ouvre **Safari** et va à l'adresse `https://TON-PSEUDO.github.io/ma-voiture/`.
2. Appuie sur le bouton **Partager** (le carré avec une flèche vers le haut). Sur les versions récentes d'iOS, il peut être dans le menu **···**.
3. Fais défiler et choisis **Sur l'écran d'accueil**. Si l'option **Ouvrir comme app web** est proposée, laisse-la activée. Appuie sur **Ajouter**.
4. **Ouvre toujours l'app par l'icône Ma voiture**, pas par Safari. L'app installée a ses propres données, séparées de Safari : ce que tu règles dans Safari n'apparaît pas dans l'app, et inversement.
5. Dans l'onglet **Compte**, choisis les secteurs (**Gares** + **Port Marianne** ou **Saint-Martin**).
6. Sur **Voiture**, appuie sur **Vérifier ma position sans enregistrer**, puis sur **Autoriser** quand l'iPhone demande la position.
7. Laisse l'app ouverte **une minute** pour le plan.

**Si la position est refusée ou ne marche pas :**

1. Va dans **Réglages** › **Confidentialité et sécurité** › **Service de localisation** et vérifie qu'il est **activé**.
2. Dans la même liste, ouvre **Sites web Safari**. Choisis **Lorsque l'app est active** et active **Position exacte**.
3. Ferme complètement l'app (balaye-la vers le haut dans le sélecteur d'apps), puis rouvre-la.

Si l'iPhone redemande l'autorisation à certaines ouvertures, c'est un comportement connu d'iOS avec les apps web : réponds **Autoriser**.

⚠️ **Ne supprime pas l'icône** : cela efface aussi les données de l'app (profil, voiture, historique). Tant que l'app est sur l'écran d'accueil, iOS ne les efface pas.

---

## Premier essai (5 minutes, sur chaque téléphone)

1. **Devant chez vous** (secteur Gares), dehors : appuie sur **Vérifier ma position sans enregistrer**.
   - Attendu : 🟢 **Dans ton secteur**, « Ici : secteur Gares » et la couleur de zone.
   - Regarde la **précision** (« ±… m ») : dehors, elle doit être de l'ordre de **5 à 20 m**.
   - Vérifie que le **point bleu** est au bon endroit sur la carte.
2. Teste **Je me gare ici** puis **Itinéraire** :
   - sur iPhone, Apple Plans doit s'ouvrir en mode à pied ;
   - sur Android, c'est Google Maps.
3. **Mode avion** activé, rouvre l'app : la carte, la voiture et le verdict doivent s'afficher. Le GPS fonctionne sans réseau, mais la première position peut être un peu plus lente.
4. Appuie sur **Repartir** pour effacer l'essai. Il reste dans l'historique.

**Sur l'iPhone en particulier** : des bugs de localisation des apps web ont été signalés sur certaines versions d'iOS 26/27. Si le point bleu reste introuvable ou très imprécis (plus de 100 m) dehors, alors que Plans fonctionne bien, dis-le-moi. La solution de secours est d'emballer la même app dans une vraie app iPhone (Capacitor). Elle demande un Mac avec Xcode et un identifiant Apple : gratuit, mais à réinstaller tous les 7 jours, ou 99 €/an pour un compte développeur.

---

## Au quotidien

- **En te garant** : ouvre l'app et appuie sur **Je me gare ici**. Le verdict s'affiche en quelques secondes. Ajoute une note si besoin (niveau, n° de place…).
- **🟠 Près de la limite** : tu es à quelques mètres d'une limite (ou dans la marge d'erreur du GPS). **Regarde les panneaux.**
- **🔴 Hors de ton secteur** : l'app indique le secteur où tu es et à quelle distance sont les tiens.
- **Pour retrouver la voiture** : ouvre l'app. La carte montre la voiture et ta position ; le bouton **Itinéraire** te guide à pied.
- **Position GPS imprécise** (parking couvert, rue étroite) : appuie sur **Ajuster** et fais glisser le repère à la bonne place.
- **En repartant** : appuie sur **Repartir**.

Le résultat est **indicatif** : en cas de doute, **les panneaux sur place font foi**.

## Mises à jour

- **Secteurs** : automatiques, chaque lundi. Dans **Compte**, la carte « Données des secteurs » donne la date des données. Si l'open data change au point qu'un secteur choisi n'existe plus, ou que le secteur 2 ne touche plus le secteur 1, l'app te prévient.
- **L'app elle-même** : la nouvelle version est téléchargée à la prochaine ouverture avec du réseau, puis utilisée à l'ouverture suivante.
- **Historique** : l'app garde les **7** derniers stationnements. Pour n'en garder que 3, remplace `MAX_HISTO = 7` par `MAX_HISTO = 3` dans `app/js/stockage.js`, puis envoie le fichier sur GitHub (la publication se refait toute seule).

## Problèmes fréquents

| Problème | Solution |
|---|---|
| « Choisis les secteurs de ton abonnement » | Onglet **Compte** : choisis le secteur 1 (et le 2). |
| La carte reste grise hors ligne | Le plan n'avait pas fini de se télécharger. Rouvre l'app en Wi-Fi et laisse-la ouverte une minute. |
| « Secteurs indisponibles » | Ouvre l'app une fois avec du réseau. |
| Le secteur 2 voulu n'est pas proposé | Seuls les secteurs qui **touchent** le secteur 1 sont proposés (règle TaM du « secteur limitrophe »). |
| Tout effacer | **Compte** › **Effacer toutes mes données** : profil, voiture et historique de ce téléphone. |
