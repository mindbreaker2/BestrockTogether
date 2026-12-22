# BestRockTogether — prototype de transfert

Ce prototype de bureau utilise une interface web locale et un serveur Bedrock temporaire. Il envoie un paquet Transfer au client après la connexion. La console doit alors se connecter elle-même à la destination. Aucun relais de jeu permanent n’est créé.

Les polices et le logo sont servis depuis les ressources déjà présentes dans le dépôt Android d’origine, sans copie supplémentaire. L’interface reprend ses boutons, son en-tête vert et sa liste de favoris. Le code Android original reste intact. Ce prototype ne produit pas encore d’APK.

## Démarrage

Depuis ce dossier, avec Node.js 22 LTS ou 24 LTS (tests effectués sur 23.4.0) :

```sh
npm ci --ignore-scripts
npm start
```

Ouvrir http://127.0.0.1:8787 sur l’ordinateur. Saisir l’adresse et le port du serveur cible ainsi que la version Bedrock compatible, puis démarrer le transfert. Le processus ouvre UDP 19132 sur les interfaces réseau. La console et l’ordinateur doivent partager un réseau local autorisant la découverte. Aucune redirection de port sur la box n’est nécessaire.

Sur la console, ouvrir les parties en réseau local et sélectionner BestRockTogether. Attendre la connexion au serveur cible, puis arrêter le transfert. Si la console n’affiche pas le serveur, vérifier la découverte LAN, le pare-feu, la version et les restrictions propres à la console. L’interface ne peut pas confirmer à elle seule que la console a rejoint la destination.

Arrêter avec Ctrl+C. L’interface HTTP écoute uniquement sur localhost. Ne pas exposer ce prototype sur Internet.

## Tests

```sh
npm test
node test/loopback.js
```

Le deuxième test ouvre temporairement UDP 29132 sur localhost et utilise un client et un serveur de test hors ligne. Il vérifie la réception du paquet de transfert. Il ne valide pas les comptes Microsoft, la découverte LAN ni la connexion réelle d’une console au serveur cible.

Le 22 décembre 2026, `npm test` a validé 6 tests, dont un aller-retour du codec Transfer sur les 56 versions annoncées par la bibliothèque, et les chemins de fermeture normale/échec. Ceci valide uniquement l’adresse et le port encodés/décodés localement, pas la compatibilité console ni NetherNet. Le test UDP loopback est également passé.

## Limites

- Le moteur utilise RakNet via jsp-raknet. Il ne prend pas en charge NetherNet. Certaines versions et plateformes récentes peuvent donc être incompatibles.
- La bibliothèque installée annonce 1.26.45 par défaut. Choisir une version ne crée pas une prise en charge absente de ses schémas.
- La bibliothèque et ses dépendances sont volumineuses. Le 22 décembre 2026, l’audit npm signalait 8 vulnérabilités, dont une critique. Les versions transitives corrigées sont épinglées via `overrides`. Avec le verrou de dépendances publié, `npm audit --omit=dev` ne signalait plus de vulnérabilité connue à la date du test. Cela ne garantit pas la sécurité du prototype ni la compatibilité des composants d’authentification non testés. L’installation sans scripts est obligatoire pour ce prototype : elle évite la compilation native inutilisée. Ne pas utiliser `npm audit fix --force`.
- L’authentification réelle dépend du protocole et de la bibliothèque. Aucun identifiant Microsoft n’est demandé par cette interface.
- Les favoris sont conservés dans le stockage local du navigateur.
- La prise en charge Android native et une solution de découverte compatible avec les versions récentes restent à développer.

Le dépôt Android d’origine et ses ressources sont conservés pour référence. Aucun nouvel actif tiers n’est redistribué séparément ; les droits des ressources originales restent à vérifier avant toute distribution binaire.
