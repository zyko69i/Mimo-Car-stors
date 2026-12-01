# Mimouni Car Store

Application de gestion des épaves, pièces détachées et ventes, construite avec Next.js App Router.

## Prérequis

- Node.js 20.9 ou plus récent
- npm

## Installation locale

```bash
git clone https://github.com/zyko69i/Mimo-Car-stors.git
cd Mimo-Car-stors
npm install
npm run dev
```

Ouvrir ensuite <http://localhost:3000>.

Pour vérifier la compilation de production :

```bash
npm run build
npm start
```

## Tests

Le noyau métier est couvert par des tests Node.js (`node --test`) :

```bash
npm test
```

Ils vérifient notamment : le rejet des champs inattendus et des identifiants dupliqués, l'intégrité des relations (épaves, pièces, clients, ventes), l'impossibilité de revendre une pièce vendue, l'immuabilité de l'état d'entrée, et le refus des liens `javascript:`.

## Fonctions disponibles

- Enregistrer des épaves avec marque, modèle, année et prix d'achat.
- Ajouter des pièces et les lier à leur épave d'origine.
- Consulter le stock, les seuils critiques de chaque épave et l'historique des ventes. Le seuil critique est actuellement appliqué au nombre de pièces en stock issues de l'épave.
- Enregistrer une vente et calculer le coût estimé au moment de la vente et le bénéfice brut. Le coût estimé répartit le prix d’achat de l’épave entre les pièces qui lui sont rattachées au moment de la vente.
- Exporter l'inventaire et les ventes en CSV (protection contre l'injection de formules).
- Exporter et restaurer une sauvegarde JSON.

## Limites connues

Les données sont actuellement stockées dans le `localStorage` du navigateur. Elles ne sont pas synchronisées entre appareils ou utilisateurs. Exportez régulièrement une sauvegarde JSON. L'import remplace les données enregistrées dans ce navigateur.

## Historique

La fonctionnalité initiale a été intégrée sur `main` via la PR [#1](https://github.com/zyko69i/Mimo-Car-stors/pull/1) (branche `feature/spare-parts-core`, fusionnée).

## Licence

Distribué sous licence MIT — voir [LICENSE](./LICENSE).
