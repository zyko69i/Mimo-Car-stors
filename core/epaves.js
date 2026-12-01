import { validerEtat } from "./validation.js";

export function creerEpave({ marque, modele, annee = "", prixAchat, photos = [] }) {
  const nomMarque = String(marque ?? "").trim();
  const nomModele = String(modele ?? "").trim();
  if (!nomMarque || nomMarque.length > 80 || !nomModele || nomModele.length > 100) throw new Error("La marque (80 caractères max.) et le modèle (100 caractères max.) sont obligatoires.");
  const anneeNombre = annee === "" || annee == null ? null : Number(annee);
  if (anneeNombre !== null && (!Number.isInteger(anneeNombre) || anneeNombre < 1900 || anneeNombre > 2100)) throw new Error("L’année doit être comprise entre 1900 et 2100.");
  const achat = Number(prixAchat);
  if (!Number.isFinite(achat) || achat < 0 || achat > 1_000_000_000 || Math.round(achat * 100) !== achat * 100) throw new Error("Le prix d’achat doit être valide, positif ou nul, et limité à deux décimales.");
  const epave = { id: globalThis.crypto.randomUUID(), marque: nomMarque, modele: nomModele, annee: anneeNombre, prixAchat: achat, dateAchat: new Date().toISOString(), photos };
  validerEtat({ epaves: [epave], pieces: [], ventes: [], clients: [] }, { accepterMeta: false });
  return epave;
}
