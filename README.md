# Mimouni Car Store

Application de gestion des épaves, pièces détachées et ventes, construite avec Next.js App Router.

## Prérequis

- Node.js 20.9 ou plus récent
- npm

## Installation locale

```bash
git clone https://github.com/zyko69i/Mimo-Car-stors.git
cd Mimo-Car-stors
git checkout feature/spare-parts-core
npm install
npm run dev
```

Ouvrir ensuite <http://localhost:3000>.

Pour vérifier la compilation de production :

```bash
npm run build
npm start
```

## Fonctions disponibles

- Enregistrer des épaves avec marque, modèle, année et prix d’achat.
- Ajouter des pièces et les lier à leur épave d’origine.
- Consulter le stock, les seuils critiques et l’historique des ventes.
- Enregistrer une vente et calculer le coût estimé et le bénéfice brut.
- Exporter l’inventaire et les ventes en CSV.
- Exporter et restaurer une sauvegarde JSON.

Les données sont actuellement stockées dans le `localStorage` du navigateur. Elles ne sont pas synchronisées entre appareils ou utilisateurs. Exportez régulièrement une sauvegarde JSON. L’import remplace les données enregistrées dans ce navigateur.

## Branche de travail

La fonctionnalité est sur `feature/spare-parts-core` et la PR vers `main` est ouverte : <https://github.com/zyko69i/Mimo-Car-stors/pull/1>.
