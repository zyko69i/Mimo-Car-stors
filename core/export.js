import { validerEtat } from "./validation.js";

export const LIMITE_SAUVEGARDE_OCTETS = 100 * 1024 * 1024;

function telecharger(nomFichier, blob) {
  if (typeof window === "undefined") throw new Error("L’export doit être lancé depuis un navigateur.");
  const nomSecurise = String(nomFichier || "export.csv").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120) || "export.csv";
  const url = URL.createObjectURL(blob);
  try {
    const lien = document.createElement("a"); lien.href = url; lien.download = nomSecurise; document.body.append(lien); lien.click(); lien.remove();
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
function protegerFormule(valeur) {
  const brut = String(valeur ?? "");
  return /^[\s\u0000-\u001f]*[=+@\-]/.test(brut) ? `'${brut}` : brut;
}
export function exporterCSV(nomFichier, lignes) {
  if (!Array.isArray(lignes) || lignes.some((ligne) => !Array.isArray(ligne))) throw new Error("Les données CSV doivent être un tableau de lignes.");
  if (lignes.length > 100_001 || lignes.some((ligne) => ligne.length > 100)) throw new Error("L’export CSV dépasse la limite autorisée.");
  const echapper = (valeur) => `"${protegerFormule(valeur).replaceAll('"', '""')}"`;
  const contenu = "\uFEFF" + lignes.map((ligne) => ligne.map(echapper).join(";")).join("\r\n");
  telecharger(nomFichier, new Blob([contenu], { type: "text/csv;charset=utf-8" }));
}
export function exporterSauvegardeJSON(donnees) {
  const validees = validerEtat(donnees, { accepterMeta: false });
  const contenu = JSON.stringify({ version: 1, exporteLe: new Date().toISOString(), ...validees }, null, 2);
  const fichier = new Blob([contenu], { type: "application/json;charset=utf-8" });
  if (fichier.size > LIMITE_SAUVEGARDE_OCTETS) throw new Error("La sauvegarde dépasse la limite autorisée de 100 Mo.");
  telecharger("mimouni-car-store-sauvegarde.json", fichier);
}


function textePDF(valeur) {
  return String(valeur ?? "—")
    .replace(/[€]/g, " EUR")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "?");
}

export function genererPDF(lignes) {
  if (!Array.isArray(lignes) || lignes.some((ligne) => typeof ligne !== "string")) throw new Error("Le contenu PDF est invalide.");
  const lignesPreparees = lignes.flatMap((ligne) => {
    const texte = textePDF(ligne);
    if (!texte) return [""];
    const morceaux = [];
    for (let i = 0; i < texte.length; i += 92) morceaux.push(texte.slice(i, i + 92));
    return morceaux;
  });
  const pages = [];
  for (let i = 0; i < lignesPreparees.length; i += 50) pages.push(lignesPreparees.slice(i, i + 50));
  if (!pages.length) pages.push(["Aucune donnee"]);
  const objets = [];
  const pageRefs = [];
  objets[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objets[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  pages.forEach((lignesPage, index) => {
    const pageId = 4 + index * 2;
    const contenuId = pageId + 1;
    pageRefs.push(pageId + " 0 R");
    const commandes = ["BT", "/F1 9 Tf", "48 790 Td", "13 TL"];
    lignesPage.forEach((ligne) => {
      const safe = ligne.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      commandes.push("(" + safe + ") Tj", "T*");
    });
    commandes.push("ET");
    const stream = commandes.join("\n");
    objets[pageId] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + contenuId + " 0 R >>";
    objets[contenuId] = "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream";
  });
  objets[2] = "<< /Type /Pages /Kids [" + pageRefs.join(" ") + "] /Count " + pages.length + " >>";
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 1; i < objets.length; i++) {
    offsets[i] = new TextEncoder().encode(pdf).length;
    pdf += i + " 0 obj\n" + objets[i] + "\nendobj\n";
  }
  const xref = new TextEncoder().encode(pdf).length;
  pdf += "xref\n0 " + objets.length + "\n0000000000 65535 f \n";
  for (let i = 1; i < objets.length; i++) pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + objets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(pdf);
}

export function exporterPDF(nomFichier, titre, lignes) {
  const contenu = genererPDF([titre, "=".repeat(Math.min(70, titre.length)), "", ...lignes]);
  telecharger(nomFichier, new Blob([contenu], { type: "application/pdf" }));
}

export function exporterPDFVehicules(epaves, pieces) {
  const lignes = epaves.flatMap((epave, index) => {
    const associees = pieces.filter((piece) => piece.epaveId === epave.id);
    return [
      (index + 1) + ". " + epave.marque + " " + epave.modele + (epave.annee ? " - " + epave.annee : ""),
      "Immatriculation: " + (epave.immatriculation || "—") + " | VIN: " + (epave.vin || "—"),
      "Motorisation: " + (epave.motorisation || "—") + " | Carburant: " + (epave.carburant || "—") + " | Boite: " + (epave.boite || "—"),
      "Kilometrage: " + (epave.kilometrage ?? "—") + " km | Achat: " + epave.prixAchat + " EUR | Pieces rattachees: " + associees.length,
      ...associees.map((piece) => "  - " + piece.reference + " | " + piece.nom + " | " + piece.statut),
      ""
    ];
  });
  exporterPDF("mimouni-car-store-vehicules.pdf", "Liste des vehicules en stock (" + epaves.length + ")", lignes.length ? lignes : ["Aucun vehicule enregistre."]);
}

export function exporterPDFPieces(pieces, epaves) {
  const lignes = pieces.flatMap((piece, index) => {
    const epave = epaves.find((item) => item.id === piece.epaveId);
    return [
      (index + 1) + ". " + piece.nom + " | " + (piece.reference || "Sans reference"),
      "Vehicule donneur: " + (epave ? epave.marque + " " + epave.modele : "Introuvable"),
      "Categorie: " + (piece.categorie || "—") + " / " + (piece.rubrique || "—") + " | Fabricant: " + (piece.fabricant || "—"),
      "OEM: " + (piece.referenceConstructeur || "—") + " | Compatibilite: " + (piece.compatibilite || "—"),
      "Etat: " + (piece.etat || "—") + " | Statut: " + piece.statut + " | Emplacement: " + (piece.emplacement || "—"),
      "Prix prevu: " + piece.prixVente + " EUR | Photos: " + (piece.photos?.length || (piece.photoUrl ? 1 : 0)),
      "Observations: " + (piece.notes || "—"),
      ""
    ];
  });
  exporterPDF("mimouni-car-store-pieces.pdf", "Liste complete des pieces (" + pieces.length + ")", lignes.length ? lignes : ["Aucune piece enregistree."]);
}

export function exporterPDFFichePiece(piece, epave) {
  const lignes = [
    "Reference interne: " + (piece.reference || "Ancienne reference"),
    "Designation: " + piece.nom,
    "Vehicule donneur: " + (epave ? epave.marque + " " + epave.modele + " " + (epave.annee || "") : "Introuvable"),
    "Categorie: " + (piece.categorie || "—") + " / " + (piece.rubrique || "—"),
    "Reference constructeur: " + (piece.referenceConstructeur || "—"),
    "Fabricant: " + (piece.fabricant || "—"),
    "Compatibilite: " + (piece.compatibilite || "—"),
    "Etat: " + (piece.etat || "—") + " | Statut: " + piece.statut,
    "Emplacement: " + (piece.emplacement || "—"),
    "Prix de vente prevu: " + piece.prixVente + " EUR",
    "Seuil d'alerte: " + piece.seuilCritique,
    "Nombre de photos: " + (piece.photos?.length || (piece.photoUrl ? 1 : 0)),
    "Observations: " + (piece.notes || "—"),
    "Date d'ajout: " + (piece.dateAjout || "—")
  ];
  exporterPDF("fiche-" + (piece.reference || piece.id) + ".pdf", "Fiche complete de la piece", lignes);
}
