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
