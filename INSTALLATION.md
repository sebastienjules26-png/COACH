# COACH — Installation

## 1. Firebase (une seule fois)

Utiliser un projet Firebase **nouveau**, pas celui d'EPO (les règles ci-dessous remplacent toutes les règles du projet).

1. https://console.firebase.google.com → Ajouter un projet → nom `coach` (Google Analytics inutile).
2. Créer → Authentication → Commencer → Fournisseur « Adresse e-mail/Mot de passe » → Activer.
3. Authentication → Utilisateurs → Ajouter un utilisateur : ton e-mail + un mot de passe. Noter son **UID**.
4. Firestore Database → Créer une base de données → emplacement `europe-west` → mode production.
5. Paramètres du projet (roue dentée) → Vos applications → icône Web `</>` → nom `COACH` → Enregistrer. Copier l'objet `firebaseConfig` et le donner au coach (ou le coller dans `firebase-config.js`).
6. Firestore → Règles : coller le contenu de `firestore.rules` avec les deux UID remplacés → Publier.
7. Authentication → Paramètres → Domaines autorisés : ajouter `sebastienjules26-png.github.io`.

## 2. GitHub Pages

Settings → Pages → « Deploy from a branch » → `main` / `/ (root)` → Save. L'adresse sera https://sebastienjules26-png.github.io/coach/ (ou /COACH/ selon la casse du dépôt).

## 3. Installer sur Android

Ouvrir l'adresse dans Chrome → se connecter → onglet Objectifs → « Installer COACH », ou menu ⋮ → Installer l'application.

## Mises à jour

À chaque version, changer `VERSION` dans `sw.js`. Un bouton « Mettre à jour » apparaît dans l'appli.
