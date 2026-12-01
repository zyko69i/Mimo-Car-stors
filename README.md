# Mimo Car

Application locale de gestion d'activité automobile : véhicules donneurs, pièces détachées, stock, ventes, dépenses et indicateurs financiers. Construite avec Next.js App Router.

## Prérequis

- Node.js 20.9 ou plus récent
- npm

## Installation et lancement

```bash
git clone https://github.com/zyko69i/Mimo-Car-stors.git
cd Mimo-Car-stors
npm install
npm run dev
```

Ouvrir ensuite <http://localhost:3000>.

Pour vérifier le build de production :

```bash
npm run build
npm start
```

## Tests

```bash
npm test
```

La suite couvre les règles métier, les relations entre véhicules/pièces/ventes/clients/dépenses, les sauvegardes locales, la compatibilité des anciennes sauvegardes, les calculs financiers, les exports PDF et la compilation de production (également vérifiée dans GitHub Actions).

## Fonctionnalités

### Véhicules donneurs
- Fiche véhicule avec marque, modèle, année, prix d'achat et informations techniques facultatives.
- Galerie pouvant contenir jusqu'à six photos.
- Liste PDF des véhicules et des pièces qui leur sont rattachées.

### Pièces et inventaire
- Création de pièces rattachées à un véhicule donneur.
- Référence interne générée automatiquement, catégories, rubriques, référence constructeur, fabricant, compatibilité, notes et jusqu'à quatre photos.
- Recherche, filtres de statut et de véhicule, tri et alertes de seuil.
- Consultation de la fiche détaillée et téléchargement PDF.

### Ventes et clients
- Une pièce ne peut être vendue qu'une seule fois.
- La vente conserve le prix, le coût estimé au moment de la vente, le bénéfice brut et les coordonnées du client.\n- Le prix et la date d’une vente peuvent être corrigés ; son bénéfice brut est recalculé. Une vente peut aussi être annulée après confirmation : la pièce revient en stock.
- Export CSV de l'historique des ventes.

### Dépenses
- Journal des frais par date, catégorie, montant, description, fournisseur et véhicule associé.
- Les dépenses peuvent être corrigées ou supprimées depuis le journal ; une confirmation est demandée avant suppression.
- Une dépense peut être affectée à un véhicule ou enregistrée comme frais général.

### Tableau financier
- Chiffre d'affaires, bénéfice brut, dépenses, résultat net, valeur estimée du stock et évolution mensuelle.
- Résultat par véhicule incluant les dépenses directement affectées et une quote-part des frais généraux.
- Les frais généraux sont répartis entre les véhicules selon le bénéfice brut positif ; à défaut, selon le chiffre d'affaires, puis le prix d'achat des véhicules. Si aucun de ces poids n'est disponible, la répartition est égale.
- La somme des résultats nets par véhicule correspond au résultat net global lorsque des véhicules sont enregistrés. En l'absence de véhicule, les dépenses générales restent indiquées comme non affectées.
- Export CSV du rapport financier, avec journaux et rentabilité par véhicule.

## Méthodes de calcul et limites comptables

- **Coût estimé d'une pièce vendue :** le prix d'achat du véhicule donneur est réparti à parts égales entre les pièces rattachées à ce véhicule au moment de la vente. Le coût et le bénéfice brut calculés sont enregistrés dans la vente ; les historiques ne sont pas recalculés lorsque le stock évolue.
- **Bénéfice brut :** prix de vente enregistré moins coût estimé enregistré dans la vente.
- **Résultat net estimé :** somme des bénéfices bruts moins toutes les dépenses saisies.
- **Résultat net par véhicule :** bénéfice brut des ventes du véhicule moins ses dépenses directement affectées et sa part des dépenses générales.
- Le calcul reste un outil de pilotage et non une comptabilité certifiée. La TVA déductible, les charges sociales et fiscales, les impayés, les encaissements réels, la main-d'œuvre et les frais non saisis ne sont pas calculés. Évitez de saisir une dépense déjà incluse dans le coût réparti d'une vente afin de ne pas la compter deux fois.

## Stockage local et sauvegardes

- Les données sont conservées dans le navigateur de l'appareil, sans compte utilisateur, serveur métier ni synchronisation entre appareils.
- **IndexedDB** est utilisé en priorité pour les données structurées et les photos. Si IndexedDB n'est pas disponible, l'application utilise le stockage local du navigateur (`localStorage`), dont la capacité est plus limitée.
- Les écritures automatiques sont ordonnées pour éviter qu'une ancienne sauvegarde écrase une plus récente. Une sauvegarde est également tentée lorsque l'onglet passe en arrière-plan ou se ferme. Le statut affiché dans l'application confirme la fin d'une écriture, pas la création d'une sauvegarde externe.
- Le navigateur peut accorder ou refuser le stockage persistant. Même lorsqu'il est accordé, cela ne protège pas contre l'effacement manuel des données du navigateur, la perte de l'appareil ou une défaillance du support.
- **Exportez régulièrement le fichier JSON** et conservez-en une copie hors de l'appareil. L'import d'un JSON remplace les données locales après validation et confirmation.
- Aucune donnée n'est supprimée automatiquement pour libérer de l'espace. En cas de quota atteint, exportez une sauvegarde et libérez de l'espace manuellement seulement après avoir vérifié votre copie.

## Architecture du projet

- `app/page.js` : interface et parcours utilisateur.
- `app/globals.css` : styles et mise en page.
- `data/storage.js` : persistance navigateur, migration et estimation du quota.
- `core/validation.js` : validation et intégrité des données.
- `core/epaves.js`, `core/pieces.js`, `ventes/ventes.js` : opérations métier.
- `core/depenses.js`, `core/finance.js` : dépenses et indicateurs financiers.
- `core/export.js` : sauvegarde JSON et exports CSV/PDF.
- `tests/core-security.test.js` : tests du noyau métier et des calculs.

## Déploiement

Le service de production est hébergé sur Render et construit avec :

```bash
npm install && npm run build
npm start
```

Le workflow GitHub Actions exécute les tests puis le build de production à chaque push sur `main`.

## Licence

Distribué sous licence MIT — voir [LICENSE](./LICENSE).
