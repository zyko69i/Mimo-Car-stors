export function creerPiece({ nom, epaveId, prixVente = 0, emplacement = "", etat = "", photoUrl = "", seuilCritique = 0, categorie = "", rubrique = "", referenceConstructeur = "", fabricant = "", compatibilite = "", notes = "", photos = [] }) {
  const nomPiece = String(nom ?? "").trim();
  const origine = String(epaveId ?? "").trim();
  if (!nomPiece || nomPiece.length > 120 || !origine || origine.length > 100) throw new Error("Le nom (120 caractères max.) et l’épave d’origine sont obligatoires.");
  const prix = Number(prixVente);
  if (!Number.isFinite(prix) || prix < 0 || prix > 1_000_000_000 || Math.round(prix * 100) !== prix * 100) throw new Error("Le prix de vente doit être valide, positif ou nul, et limité à deux décimales.");
  const seuil = Number(seuilCritique);
  if (!Number.isInteger(seuil) || seuil < 0 || seuil > 1_000_000) throw new Error("Le seuil critique doit être un entier positif ou nul.");
  const texteLimite = (valeur, libelle) => { const texte = String(valeur ?? "").trim(); if (texte.length > 120) throw new Error(`${libelle} ne peut pas dépasser 120 caractères.`); return texte; };
  const photo = String(photoUrl ?? "").trim();
  if (photo) { let url; try { url = new URL(photo); } catch { throw new Error("Le lien photo est invalide."); } if (!["http:", "https:"].includes(url.protocol)) throw new Error("Le lien photo doit commencer par http:// ou https://."); }
  const piece = { id: globalThis.crypto.randomUUID(), reference: `MC-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`, nom: nomPiece, epaveId: origine, categorie: texteLimite(categorie, "La catégorie"), rubrique: texteLimite(rubrique, "La rubrique"), referenceConstructeur: texteLimite(referenceConstructeur, "La référence constructeur"), fabricant: texteLimite(fabricant, "Le fabricant"), compatibilite: texteLimite(compatibilite, "La compatibilité"), notes: texteLimite(notes, "Les notes"), prixVente: prix, emplacement: texteLimite(emplacement, "L’emplacement"), etat: texteLimite(etat, "L’état"), photoUrl: photo, photos, seuilCritique: seuil, statut: "en stock", dateAjout: new Date().toISOString() };
  return piece;
}
