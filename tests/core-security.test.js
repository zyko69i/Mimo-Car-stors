import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validerEtat } from "../core/validation.js";
import { creerEpave } from "../core/epaves.js";
import { creerPiece } from "../core/pieces.js";
import { vendrePiece } from "../ventes/ventes.js";
import { chargerDonnees, sauvegarderDonnees, estimerTailleStockage, SEUIL_AVERTISSEMENT_OCTETS } from "../data/storage.js";
import { genererPDF } from "../core/export.js";
import { calculerIndicateursFinanciers } from "../core/finance.js";
import { creerDepense } from "../core/depenses.js";

const ISO = "2026-11-30T12:00:00.000Z";
const fixture = () => ({
  epaves: [{ id: "e1", marque: "Toyota", modele: "Yaris", annee: 2019, prixAchat: 1000, dateAchat: ISO }],
  pieces: [{ id: "p1", nom: "Alternateur", epaveId: "e1", prixVente: 100, emplacement: "A1", etat: "bon", photoUrl: "", seuilCritique: 0, statut: "en stock", dateAjout: ISO }],
  ventes: [], clients: [], depenses: [],
});

describe("persistance locale", () => {
  it("sauvegarde puis recharge un état valide", async () => {
    const store = new Map();
    global.window = { localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    } };
    const etat = fixture();
    await sauvegarderDonnees(etat);
    assert.deepEqual(await chargerDonnees(), etat);
    delete global.window;
  });

  it("estime la taille locale en UTF-16 et expose un seuil de vigilance", () => {
    const taille = estimerTailleStockage(fixture());
    assert.equal(taille, JSON.stringify(fixture()).length * 2);
    assert.equal(SEUIL_AVERTISSEMENT_OCTETS, 4 * 1024 * 1024);
  });

  it("sérialise les sauvegardes concurrentes et conserve toujours la dernière version", async () => {
    const store = new Map();
    global.window = { localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    } };
    const premiere = fixture();
    const derniere = fixture();
    derniere.epaves[0].prixAchat = 2450;
    const a = sauvegarderDonnees(premiere);
    const b = sauvegarderDonnees(derniere);
    await Promise.all([a, b]);
    assert.equal((await chargerDonnees()).epaves[0].prixAchat, 2450);
    delete global.window;
  });

  it("signale un quota dépassé sans effacer les données existantes", async () => {
    const error = new Error("quota");
    error.name = "QuotaExceededError";
    const store = new Map([["pieces-detachees:v1", "ancien état conservé"]]);
    global.window = { localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: () => { throw error; },
    } };
    await assert.rejects(() => sauvegarderDonnees(fixture()), /Exportez immédiatement une sauvegarde JSON/);
    assert.equal(store.get("pieces-detachees:v1"), "ancien état conservé");
    delete global.window;
  });

  it("refuse de charger un JSON local corrompu sans l'effacer", async () => {
    const store = new Map([["pieces-detachees:v1", "{not-json"]]);
    global.window = { localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    } };
    await assert.rejects(() => chargerDonnees(), /données locales sont illisibles/);
    assert.equal(store.get("pieces-detachees:v1"), "{not-json");
    delete global.window;
  });
});

describe("noyau sécurisé", () => {
  it("accepte un état valide et vide", () => {
    assert.deepEqual(validerEtat({ epaves: [], pieces: [], ventes: [], clients: [] }), { epaves: [], pieces: [], ventes: [], clients: [], depenses: [] });
    assert.equal(validerEtat(fixture()).pieces.length, 1);
  });
  it("rejette les champs inattendus, listes absentes et versions inconnues", () => {
    assert.throws(() => validerEtat({ ...fixture(), admin: true }), /inattendu/);
    assert.throws(() => validerEtat({ epaves: [], pieces: [], ventes: [] }), /clients/);
    assert.throws(() => validerEtat({ ...fixture(), version: 2 }), /Version/);
  });
  it("accepte les anciennes sauvegardes sans journal de dépenses et les normalise sans perte", () => {
    const ancien = { epaves: [], pieces: [], ventes: [], clients: [] };
    assert.deepEqual(validerEtat(ancien).depenses, []);
    assert.deepEqual(ancien, { epaves: [], pieces: [], ventes: [], clients: [] });
  });
  it("crée et valide une dépense avec une catégorie, un montant et une date", () => {
    const depense = creerDepense({ date: "2026-12-01", categorie: "Remorquage", montant: "145.50", description: "Transport du véhicule", fournisseur: "Garage Martin", epaveId: "e1" });
    assert.equal(depense.montant, 145.5);
    assert.equal(depense.date, "2026-12-01T12:00:00.000Z");
    const etat = fixture();
    etat.depenses.push(depense);
    assert.equal(validerEtat(etat).depenses.length, 1);
    assert.throws(() => creerDepense({ date: "2026-12-01", categorie: "Autre", montant: "12", description: "Frais" }), /catégorie/i);
    assert.throws(() => creerDepense({ date: "2026-12-01", categorie: "Transport", montant: "0", description: "Frais" }), /montant/i);
  });
  it("rejette les clients dupliqués par courriel ou téléphone normalisé", () => {
    const duplicateEmail = fixture();
    duplicateEmail.clients = [
      { id: "c1", nom: "Alice", email: "Alice@example.com", telephone: "", dateCreation: ISO },
      { id: "c2", nom: "Bob", email: "alice@example.com", telephone: "", dateCreation: ISO },
    ];
    assert.throws(() => validerEtat(duplicateEmail), /même adresse courriel/);

    const duplicatePhone = fixture();
    duplicatePhone.clients = [
      { id: "c1", nom: "Alice", email: "", telephone: "06 12 34 56 78", dateCreation: ISO },
      { id: "c2", nom: "Bob", email: "", telephone: "0612345678", dateCreation: ISO },
    ];
    assert.throws(() => validerEtat(duplicatePhone), /même numéro de téléphone/);
  });
  it("rejette les IDs dupliqués, relations cassées et statut vendu incohérent", () => {
    const duplicate = fixture(); duplicate.pieces.push({ ...duplicate.pieces[0] });
    assert.throws(() => validerEtat(duplicate), /Identifiant dupliqué/);
    const broken = fixture(); broken.pieces[0].epaveId = "absent";
    assert.throws(() => validerEtat(broken), /Épave introuvable/);
    const sold = fixture(); sold.pieces[0].statut = "vendu";
    assert.throws(() => validerEtat(sold), /vente associée/);
  });
  it("valide une vente, calcule son résultat, refuse la revente", () => {
    const initial = fixture();
    const vendu = vendrePiece(initial, { pieceId: "p1", client: { nom: "Client", email: "client@example.com" } });
    assert.equal(vendu.pieces[0].statut, "vendu");
    assert.equal(vendu.ventes[0].benefice, -900); assert.equal(vendu.ventes[0].clientNom, "Client");
    assert.throws(() => vendrePiece(vendu, { pieceId: "p1", client: { nom: "Client" } }), /plus disponible/);
    assert.equal(initial.pieces[0].statut, "en stock", "l’état d’entrée doit rester immuable");
  });
  it("refuse de fusionner deux clients lorsque courriel et téléphone désignent des fiches différentes", () => {
    const initial = fixture();
    const p2 = { ...fixture().pieces[0], id: "p2", nom: "Démarreur" };
    const etat = {
      ...initial,
      pieces: [...initial.pieces, p2],
      clients: [
        { id: "c1", nom: "Alice", email: "alice@example.com", telephone: "", dateCreation: ISO },
        { id: "c2", nom: "Bob", email: "", telephone: "0612345678", dateCreation: ISO },
      ],
    };
    assert.throws(() => vendrePiece(etat, { pieceId: "p1", client: { nom: "Test", email: "alice@example.com", telephone: "06 12 34 56 78" } }), /plusieurs clients/);
  });
  it("réutilise un client quand le téléphone est saisi avec une ponctuation différente", () => {
    const initial = fixture();
    const premiere = vendrePiece(initial, { pieceId: "p1", client: { nom: "Client", telephone: "06 12 34 56 78" } });
    const piece2 = { ...fixture().pieces[0], id: "p2", nom: "Démarreur" };
    const etat = {
      ...premiere,
      pieces: [...premiere.pieces, piece2],
    };
    const seconde = vendrePiece(etat, { pieceId: "p2", client: { nom: "Client", telephone: "0612345678" } });
    assert.equal(seconde.clients.length, 1);
    assert.equal(seconde.ventes[1].clientId, seconde.ventes[0].clientId); assert.equal(seconde.ventes[0].clientNom, "Client");
  });
  it("conserve les informations techniques complémentaires des véhicules et pièces", () => {
    const epave = creerEpave({ marque: "Renault", modele: "Clio IV", annee: 2017, prixAchat: 1200, immatriculation: "AB-123-CD", vin: "VF1TEST1234567890", motorisation: "1.5 dCi 90", carburant: "Diesel", boite: "Manuelle", kilometrage: 145000 });
    const piece = creerPiece({ nom: "Alternateur", epaveId: epave.id, referenceConstructeur: "ALT-12345", fabricant: "Valeo", compatibilite: "Clio IV 1.5 dCi", notes: "Testé, bon fonctionnement" });
    const etat = { epaves: [epave], pieces: [piece], ventes: [], clients: [] };
    assert.equal(validerEtat(etat).epaves[0].vin, "VF1TEST1234567890");
    assert.equal(validerEtat(etat).pieces[0].referenceConstructeur, "ALT-12345");
    assert.equal(piece.fabricant, "Valeo");
    assert.equal(piece.notes, "Testé, bon fonctionnement");
    assert.throws(() => creerEpave({ marque: "Renault", modele: "Clio", prixAchat: 10, kilometrage: -1 }), /kilométrage/i);
  });
  it("crée correctement une pièce valide", () => {
    const piece = creerPiece({ nom: "Alternateur", epaveId: "e1", prixVente: 100, emplacement: "A1", seuilCritique: 2 });
    assert.equal(piece.statut, "en stock");
    assert.equal(piece.epaveId, "e1");
    assert.equal(piece.prixVente, 100);
  });
  it("crée des références uniques et conserve catégories et photos des pièces", () => {
    const premiere = creerPiece({ nom: "Alternateur", epaveId: "e1", categorie: "Électricité et électronique", rubrique: "Alternateur", photos: ["data:image/png;base64,AAAA"] });
    const seconde = creerPiece({ nom: "Démarreur", epaveId: "e1" });
    assert.match(premiere.reference, /^MC-[A-F0-9]{8}$/);
    assert.notEqual(premiere.reference, seconde.reference);
    assert.equal(premiere.categorie, "Électricité et électronique");
    assert.equal(premiere.photos.length, 1);
  });
  it("valide les galeries photo et refuse les références de pièce dupliquées", () => {
    const etat = fixture();
    etat.epaves[0].photos = ["data:image/jpeg;base64,AAAA"];
    etat.pieces[0].reference = "MC-12345678";
    etat.pieces[0].categorie = "Moteur";
    etat.pieces[0].rubrique = "Turbo";
    assert.equal(validerEtat(etat).pieces[0].reference, "MC-12345678");
    etat.pieces.push({ ...etat.pieces[0], id: "p2" });
    assert.throws(() => validerEtat(etat), /référence de pièce est utilisée plusieurs fois/);
  });
  it("refuse les entrées invalides pour les épaves et les pièces", () => {
    assert.throws(() => creerEpave({ marque: " ", modele: "Yaris", prixAchat: 10 }), /obligatoires/);
    assert.throws(() => creerEpave({ marque: "Toyota", modele: "Yaris", prixAchat: Infinity }), /prix d’achat/);
    assert.throws(() => creerPiece({ nom: "Alternateur", epaveId: "e1", prixVente: -1 }), /prix de vente/);
    assert.throws(() => creerPiece({ nom: "Alternateur", epaveId: "e1", photoUrl: "javascript:alert(1)" }), /http/i);
  });
});


describe("exports PDF", () => {
  it("génère un PDF valide et répartit les longues listes sur plusieurs pages", () => {
    const pdf = genererPDF(["Inventaire du stock", "Véhicule Renault Clio"]);
    const texte = new TextDecoder().decode(pdf);
    assert.ok(texte.startsWith("%PDF-1.4"));
    assert.match(texte, /\/Type \/Catalog/);
    assert.match(texte, /xref/);
    const multiPage = new TextDecoder().decode(genererPDF(Array.from({ length: 120 }, (_, i) => "Ligne " + i)));
    assert.match(multiPage, /\/Count 3/);
    assert.match(multiPage, /%%EOF$/);
  });

  it("refuse un contenu PDF non textuel", () => {
    assert.throws(() => genererPDF([null]), /contenu PDF est invalide/);
  });
});


describe("tableau de bord financier", () => {
  it("calcule le chiffre d’affaires, le bénéfice et la valeur du stock sans modifier les données", () => {
    const donnees = {
      epaves: [{ id: "e1", marque: "Renault", modele: "Clio", prixAchat: 1200 }],
      pieces: [
        { id: "p1", nom: "Alternateur", epaveId: "e1", categorie: "Électricité", prixVente: 500, statut: "vendu" },
        { id: "p2", nom: "Démarreur", epaveId: "e1", categorie: "Électricité", prixVente: 250, statut: "en stock" },
        { id: "p3", nom: "Phare", epaveId: "e1", categorie: "Éclairage", prixVente: 200, statut: "réservé" },
      ],
      ventes: [{ id: "v1", pieceId: "p1", dateVente: "2026-11-30T12:00:00.000Z", prixVente: 500, cout: 400, benefice: 100 }],
      clients: [],
    };
    const avant = structuredClone(donnees);
    const resultat = calculerIndicateursFinanciers(donnees, 6, new Date("2026-12-01T12:00:00.000Z"));
    assert.equal(resultat.capitalAchats, 1200);
    assert.equal(resultat.chiffreAffaires, 500);
    assert.equal(resultat.beneficeRealise, 100);
    assert.equal(resultat.tauxMarge, 0.2);
    assert.equal(resultat.valeurStock, 250);
    assert.equal(resultat.coutStockEstime, 400);
    assert.equal(resultat.margePotentielleStock, -150);
    assert.equal(resultat.nombrePiecesReservees, 1);
    assert.equal(resultat.evolution.find((mois) => mois.cle === "2026-11").revenu, 500);
    assert.equal(resultat.performancesVehicules[0].nom, "Renault Clio");
    assert.equal(resultat.performancesCategories[0].nom, "Électricité");
    assert.deepEqual(donnees, avant, "le calcul financier ne doit pas modifier les données métier");
  });

  it("déduit les dépenses du bénéfice brut pour calculer le résultat net", () => {
    const donnees = {
      epaves: [], pieces: [], ventes: [{ id: "v1", pieceId: "p1", dateVente: ISO, prixVente: 300, cout: 200, benefice: 100 }],
      clients: [],
      depenses: [
        { id: "d1", date: ISO, categorie: "Transport", montant: 25, description: "Convoyage", fournisseur: "", epaveId: "" },
        { id: "d2", date: ISO, categorie: "Remorquage", montant: 15.5, description: "Dépannage", fournisseur: "", epaveId: "" },
      ],
    };
    const resultat = calculerIndicateursFinanciers(donnees, 6, new Date("2026-12-01T12:00:00.000Z"));
    assert.equal(resultat.totalDepenses, 40.5);
    assert.equal(resultat.resultatNet, 59.5);
    assert.equal(resultat.nombreDepenses, 2);
    assert.equal(resultat.depensesParCategorie.length, 2);
  });

  it("déduit les dépenses affectées à chaque véhicule de sa rentabilité", () => {
    const donnees = {
      epaves: [{ id: "e1", marque: "Renault", modele: "Clio" }, { id: "e2", marque: "Peugeot", modele: "208" }],
      pieces: [
        { id: "p1", nom: "Alternateur", epaveId: "e1", statut: "vendu" },
        { id: "p2", nom: "Phare", epaveId: "e2", statut: "vendu" },
      ],
      ventes: [
        { id: "v1", pieceId: "p1", dateVente: ISO, prixVente: 300, cout: 200, benefice: 100 },
        { id: "v2", pieceId: "p2", dateVente: ISO, prixVente: 250, cout: 150, benefice: 100 },
      ],
      clients: [],
      depenses: [
        { id: "d1", date: ISO, categorie: "Transport", montant: 30, description: "Transport", fournisseur: "", epaveId: "e1" },
        { id: "d2", date: ISO, categorie: "Réparation / préparation", montant: 20, description: "Réparation", fournisseur: "", epaveId: "e2" },
        { id: "d3", date: ISO, categorie: "Administratif", montant: 10, description: "Frais généraux", fournisseur: "", epaveId: "" },
      ],
    };
    const resultat = calculerIndicateursFinanciers(donnees, 6, new Date("2026-12-01T12:00:00.000Z"));
    const clio = resultat.performancesVehicules.find((x) => x.id === "e1");
    const peugeot = resultat.performancesVehicules.find((x) => x.id === "e2");
    assert.equal(clio.depensesDirectes, 30);
    assert.equal(clio.quotePartDepensesGenerales, 5);
    assert.equal(clio.depenses, 35);
    assert.equal(clio.resultatNet, 65);
    assert.equal(peugeot.depensesDirectes, 20);
    assert.equal(peugeot.quotePartDepensesGenerales, 5);
    assert.equal(peugeot.depenses, 25);
    assert.equal(peugeot.resultatNet, 75);
    assert.equal(resultat.resultatNet, 140);
    assert.equal(resultat.performancesVehicules.reduce((somme, ligne) => somme + ligne.resultatNet, 0), resultat.resultatNet);
  });

  it("inclut les véhicules sans vente dans la rentabilité et répartit les frais généraux", () => {
    const donnees = {
      epaves: [{ id: "e1", marque: "Renault", modele: "Clio", prixAchat: 1000 }, { id: "e2", marque: "Peugeot", modele: "208", prixAchat: 1000 }],
      pieces: [], ventes: [], clients: [],
      depenses: [
        { id: "d1", date: ISO, categorie: "Transport", montant: 30, description: "Transport Clio", fournisseur: "", epaveId: "e1" },
        { id: "d2", date: ISO, categorie: "Administratif", montant: 10, description: "Frais généraux", fournisseur: "", epaveId: "" },
      ],
    };
    const resultat = calculerIndicateursFinanciers(donnees, 6, new Date("2026-12-01T12:00:00.000Z"));
    assert.equal(resultat.performancesVehicules.length, 2);
    assert.equal(resultat.performancesVehicules.reduce((somme, ligne) => somme + ligne.resultatNet, 0), -40);
    assert.equal(resultat.resultatNet, -40);
  });

  it("gère un historique vide et ignore les ventes hors période", () => {
    const vide = calculerIndicateursFinanciers({ epaves: [], pieces: [], ventes: [], clients: [] }, 6, new Date("2026-12-01T12:00:00.000Z"));
    assert.equal(vide.chiffreAffaires, 0);
    assert.equal(vide.evolution.length, 6);
    assert.equal(vide.evolution.reduce((somme, mois) => somme + mois.ventes, 0), 0);
    const anciennes = calculerIndicateursFinanciers({
      epaves: [], pieces: [{ id: "p1", nom: "Pièce", epaveId: "e1", statut: "vendu", prixVente: 20 }],
      ventes: [{ id: "v1", pieceId: "p1", dateVente: "2024-01-01T12:00:00.000Z", prixVente: 20, cout: 5, benefice: 15 }],
    }, 6, new Date("2026-12-01T12:00:00.000Z"));
    assert.equal(anciennes.evolution.reduce((somme, mois) => somme + mois.ventes, 0), 0);
    assert.equal(anciennes.chiffreAffaires, 20);
  });
});
