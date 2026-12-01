import { validerEtat } from "./validation.js";

export function creerEpave({ marque, modele, annee = "", prixAchat, immatriculation = "", vin = "", motorisation = "", carburant = "", boite = "", kilometrage = "", photos = [] }) {
  const nomMarque = String(marque ?? "").trim();
  const nomModele = String(modele ?? "").trim();
  if (!nomMarque || nomMarque.length > 80 || !nomModele || nomModele.length > 100) throw new Error("La marque (80 caractères max.) et le modèle (100 caractères max.) sont obligatoires.");
  const anneeNombre = annee === "" || annee == null ? null : Number(annee);
  if (anneeNombre !== null && (!Number.isInteger(anneeNombre) || anneeNombre < 1900 || anneeNombre > 2100)) throw new Error("L’année doit être comprise entre 1900 et 2100.");
  const achat = Number(prixAchat);
  if (!Number.isFinite(achat) || achat < 0 || achat > 1_000_000_000 || Math.round(achat * 100) !== achat * 100) throw new Error("Le prix d’achat doit être valide, positif ou nul, et limité à deux décimales.");
  const texte = (v, max, label) => { const x = String(v ?? "").trim(); if (x.length > max) throw new Error(`${label} ne peut pas dépasser ${max} caractères.`); return x; };
  const km = kilometrage === "" || kilometrage == null ? null : Number(kilometrage);
  if (km !== null && (!Number.isInteger(km) || km < 0 || km > 10_000_000)) throw new Error("Le kilométrage doit être un nombre entier positif valide.");
  const epave = { id: globalThis.crypto.randomUUID(), marque: nomMarque, modele: nomModele, annee: anneeNombre, prixAchat: achat, immatriculation: texte(immatriculation, 20, "L’immatriculation"), vin: texte(vin, 40, "Le numéro VIN"), motorisation: texte(motorisation, 80, "La motorisation"), carburant: texte(carburant, 40, "Le carburant"), boite: texte(boite, 40, "La boîte de vitesses"), kilometrage: km, dateAchat: new Date().toISOString(), photos };
  validerEtat({ epaves: [epave], pieces: [], ventes: [], clients: [] }, { accepterMeta: false });
  return epave;
}
