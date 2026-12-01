import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validerEtat } from "../core/validation.js";
import { creerEpave } from "../core/epaves.js";
import { creerPiece } from "../core/pieces.js";
import { vendrePiece } from "../ventes/ventes.js";

const ISO = "2026-11-30T12:00:00.000Z";
const fixture = () => ({
  epaves: [{ id: "e1", marque: "Toyota", modele: "Yaris", annee: 2019, prixAchat: 1000, dateAchat: ISO }],
  pieces: [{ id: "p1", nom: "Alternateur", epaveId: "e1", prixVente: 100, emplacement: "A1", etat: "bon", photoUrl: "", seuilCritique: 0, statut: "en stock", dateAjout: ISO }],
  ventes: [], clients: [],
});

describe("noyau sécurisé", () => {
  it("accepte un état valide et vide", () => {
    assert.deepEqual(validerEtat({ epaves: [], pieces: [], ventes: [], clients: [] }), { epaves: [], pieces: [], ventes: [], clients: [] });
    assert.equal(validerEtat(fixture()).pieces.length, 1);
  });
  it("rejette les champs inattendus, listes absentes et versions inconnues", () => {
    assert.throws(() => validerEtat({ ...fixture(), admin: true }), /inattendu/);
    assert.throws(() => validerEtat({ epaves: [], pieces: [], ventes: [] }), /clients/);
    assert.throws(() => validerEtat({ ...fixture(), version: 2 }), /Version/);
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
    assert.equal(vendu.ventes[0].benefice, -900);
    assert.throws(() => vendrePiece(vendu, { pieceId: "p1", client: { nom: "Client" } }), /plus disponible/);
    assert.equal(initial.pieces[0].statut, "en stock", "l’état d’entrée doit rester immuable");
  });
  it("crée correctement une pièce valide", () => {\n    const piece = creerPiece({ nom: "Alternateur", epaveId: "e1", prixVente: 100, emplacement: "A1", seuilCritique: 2 });\n    assert.equal(piece.statut, "en stock");\n    assert.equal(piece.epaveId, "e1");\n    assert.equal(piece.prixVente, 100);\n  });\n  it("refuse les entrées invalides pour les épaves et les pièces", () => {
    assert.throws(() => creerEpave({ marque: " ", modele: "Yaris", prixAchat: 10 }), /obligatoires/);
    assert.throws(() => creerEpave({ marque: "Toyota", modele: "Yaris", prixAchat: Infinity }), /prix d’achat/);
    assert.throws(() => creerPiece({ nom: "Alternateur", epaveId: "e1", prixVente: -1 }), /prix de vente/);
    assert.throws(() => creerPiece({ nom: "Alternateur", epaveId: "e1", photoUrl: "javascript:alert(1)" }), /HTTP/);
  });
});
