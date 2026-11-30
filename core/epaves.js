export function creerEpave({ marque, modele, annee = "", prixAchat }) {
  const nomMarque = String(marque || "").trim();
  const nomModele = String(modele || "").trim();
  if (!nomMarque || !nomModele) throw new Error("La marque et le modèle sont obligatoires.");
  const anneeNombre = annee === "" || annee == null ? null : Number(annee);
  if (anneeNombre !== null && (!Number.isInteger(anneeNombre) || anneeNombre < 1900 || anneeNombre > 2100)) throw new Error("L’année doit être comprise entre 1900 et 2100.");
  const achat = Number(prixAchat);
  if (!Number.isFinite(achat) || achat < 0) throw new Error("Le prix d’achat doit être positif ou nul.");
  return { id: globalThis.crypto.randomUUID(), marque: nomMarque, modele: nomModele, annee: anneeNombre, prixAchat: achat, dateAchat: new Date().toISOString() };
}
