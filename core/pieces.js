export function creerPiece({ nom, epaveId, prixVente = 0, emplacement = "", etat = "", photoUrl = "", seuilCritique = 0 }) {
  const nomPiece = String(nom || "").trim();
  const origine = String(epaveId || "").trim();
  if (!nomPiece || !origine) throw new Error("Le nom de la pièce et son épave d’origine sont obligatoires.");
  const prix = Number(prixVente);
  if (!Number.isFinite(prix) || prix < 0) throw new Error("Le prix de vente doit être un nombre positif ou nul.");
  const seuil = Number(seuilCritique);
  if (!Number.isInteger(seuil) || seuil < 0) throw new Error("Le seuil critique doit être un entier positif ou nul.");
  const photo = String(photoUrl || "").trim();
  if (photo && !/^https?:\/\//i.test(photo)) throw new Error("Le lien photo doit commencer par http:// ou https://.");
  return { id: globalThis.crypto.randomUUID(), nom: nomPiece, epaveId: origine, prixVente: prix, emplacement: String(emplacement || "").trim(), etat: String(etat || "").trim(), photoUrl: photo, seuilCritique: seuil, statut: "en stock", dateAjout: new Date().toISOString() };
}
