import { validerEtat } from "./validation.js";

export const CATEGORIES_DEPENSES = [
  "Transport",
  "Remorquage",
  "Pièces et fournitures",
  "Réparation / préparation",
  "Stockage",
  "Administratif",
  "Autres",
];

export function creerDepense({ date, categorie, montant, description, fournisseur = "", epaveId = "" }) {
  const jour = String(date ?? "").trim();
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(jour) || Number.isNaN(Date.parse(jour + "T12:00:00.000Z"))) {
    throw new Error("Choisissez une date de dépense valide.");
  }
  const valeur = Number(montant);
  if (!Number.isFinite(valeur) || valeur <= 0 || valeur > 1_000_000_000 || Math.round(valeur * 100) !== valeur * 100) {
    throw new Error("Le montant doit être supérieur à zéro et limité à deux décimales.");
  }
  const libelle = String(description ?? "").trim();
  if (!libelle || libelle.length > 160) throw new Error("La description est obligatoire (160 caractères maximum).");
  const tiers = String(fournisseur ?? "").trim();
  if (tiers.length > 120) throw new Error("Le fournisseur ne peut pas dépasser 120 caractères.");
  if (!CATEGORIES_DEPENSES.includes(categorie)) throw new Error("Choisissez une catégorie de dépense valide.");
  const depense = {
    id: globalThis.crypto.randomUUID(),
    date: new Date(jour + "T12:00:00.000Z").toISOString(),
    categorie,
    montant: valeur,
    description: libelle,
    fournisseur: tiers,
    epaveId: String(epaveId ?? "").trim(),
  };
  validerEtat({ epaves: [], pieces: [], ventes: [], clients: [], depenses: [depense] }, { accepterMeta: false });
  return depense;
}
